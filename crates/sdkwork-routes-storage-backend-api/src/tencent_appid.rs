//! Tencent COS bucket names embed the owning account's APPID as their suffix.
//!
//! Tencent COS does not have a flat, global bucket namespace: a bucket is
//! addressed as `<name>-<APPID>`, where `<APPID>` is the 10-digit Tencent Cloud
//! APPID of the account that owns it. Creating a bucket whose suffix belongs to
//! a different account is refused with `403 AccessDenied` / "Access Denied." —
//! the very same answer a bad SecretKey produces, which is why every operator
//! reads it as "my permission is wrong" and goes auditing their own CAM roles.
//!
//! `BUILTIN_CLOUD_PROVIDERS` seeds this provider with the vendor documentation's
//! *example* APPID (`1250000000`) so a fresh plane has a plausible-looking
//! bucket. No operator's account owns that namespace, so the first bucket
//! operation is always rejected even with a perfectly capable key pair: the
//! request is not under-addressed, it is addressed to somebody else's account.
//!
//! This module closes that gap at the one point where the account's real APPID
//! is knowable — initialization, with the bound credential in hand. The account's
//! own bucket inventory is a read the credential is already authorised for, and
//! every listed bucket carries the account APPID in its name, so the APPID can
//! be derived without a second vendor API. The configured bucket is then
//! repaired to `<name>-<derived APPID>` before the store is asked to create it.
//!
//! The repair is deliberately narrow: only the seeded placeholder suffix (or a
//! name that carries no APPID suffix at all) is rewritten. A suffix that is
//! neither is left alone, because a bucket in another account that the operator
//! was granted cross-account access to is a legitimate configuration, and
//! silently re-pointing it would be worse than failing.

use axum::http::StatusCode;
use axum::Json;
use sdkwork_drive_storage_contract::{
    DriveObjectStoreError, DriveObjectStoreErrorKind, ListBucketsRequest, ListBucketsResponse,
};
use sdkwork_drive_workspace_service::domain::storage_provider::{
    DriveStorageProvider, DriveStorageProviderKind,
};
use sdkwork_drive_workspace_service::DriveServiceError;

use crate::audit::record_storage_provider_audit;
use crate::error::{
    map_object_store_route_error, map_service_error, problem, ProblemDetail, SdkWorkResultCode,
};
use crate::object_store::build_bucket_store_for_provider;
use crate::state::AdminStorageState;

/// The bucket suffix `BUILTIN_CLOUD_PROVIDERS` used to seed.
///
/// It is the APPID from Tencent Cloud's own `PUT Bucket` documentation example,
/// not any real account's. Kept as a named constant because recognizing it is
/// what distinguishes "the default nobody replaced" from "an operator chose a
/// bucket in another account".
pub(crate) const SEEDED_PLACEHOLDER_APPID: &str = "1250000000";

/// Tencent Cloud APPIDs are 10 digits today; the bound accepts the shorter
/// legacy allocations as well without accepting an arbitrary numeric tail.
const MIN_APPID_DIGITS: usize = 8;
const MAX_APPID_DIGITS: usize = 12;

/// S3 bucket name length limit, which Tencent COS also enforces.
const MAX_BUCKET_LEN: usize = 63;

/// Kinds whose bucket namespace is qualified by the owning account's APPID.
pub(crate) fn kind_requires_account_appid(kind: &DriveStorageProviderKind) -> bool {
    match kind {
        DriveStorageProviderKind::TencentCos
        | DriveStorageProviderKind::TencentCloudInternational => true,
        // `custom:tencent_cos` resolves to the same vendor in the contract (and
        // the console's editor already treats it that way), so the server-side
        // repair must not be bypassed just because the key is parameterized.
        DriveStorageProviderKind::Custom(value) => value
            .strip_prefix(DriveStorageProviderKind::CUSTOM_PREFIX)
            .and_then(DriveStorageProviderKind::try_from_str)
            .is_some_and(|resolved| {
                matches!(
                    resolved,
                    DriveStorageProviderKind::TencentCos
                        | DriveStorageProviderKind::TencentCloudInternational
                )
            }),
        _ => false,
    }
}

/// Split `<name>-<APPID>` into its two halves.
///
/// Only the last `-` is considered, and only a numeric tail of a plausible APPID
/// length counts: bucket names may legitimately contain digits and hyphens, so a
/// looser rule would misread `logs-2024-archive` as an APPID-qualified name.
pub(crate) fn split_appid_suffix(bucket: &str) -> Option<(&str, &str)> {
    let (base, suffix) = bucket.rsplit_once('-')?;
    let digits = suffix.len();
    if base.is_empty() || !(MIN_APPID_DIGITS..=MAX_APPID_DIGITS).contains(&digits) {
        return None;
    }
    if !suffix.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    Some((base, suffix))
}

/// The account APPID an inventory implies, when every bucket agrees on one.
///
/// The account-level inventory only ever lists buckets the credential owns, so
/// all of them share one APPID. Taking the most frequent suffix tolerates a
/// vendor that reports one oddly-named bucket; a tie is resolved to the
/// lexicographically largest candidate so the result is stable across runs.
pub(crate) fn appid_from_listed_buckets<'a>(
    buckets: impl IntoIterator<Item = &'a str>,
) -> Option<String> {
    let mut counts: std::collections::BTreeMap<&str, usize> = std::collections::BTreeMap::new();
    for bucket in buckets {
        if let Some((_, appid)) = split_appid_suffix(bucket) {
            *counts.entry(appid).or_insert(0) += 1;
        }
    }
    counts
        .into_iter()
        .max_by(|(left_appid, left_count), (right_appid, right_count)| {
            left_count
                .cmp(right_count)
                .then_with(|| left_appid.cmp(right_appid))
        })
        .map(|(appid, _)| appid.to_owned())
}

/// The bucket name this configuration should use for an account with `appid`.
///
/// `None` means "leave the operator's bucket exactly as it is": either it is
/// already APPID-qualified for this account, or it is qualified for an account
/// the operator deliberately chose (cross-account access), or the remaining name
/// cannot be made into a valid bucket name.
pub(crate) fn align_bucket_name(bucket: &str, appid: &str) -> Option<String> {
    let bucket = bucket.trim();
    if bucket.is_empty() || appid.is_empty() {
        return None;
    }
    let base = match split_appid_suffix(bucket) {
        Some((base, current_appid)) => {
            if current_appid == appid {
                return None;
            }
            if current_appid != SEEDED_PLACEHOLDER_APPID {
                return None;
            }
            base
        }
        None => bucket,
    };
    compose_appid_qualified_bucket(base, appid)
}

/// Join a base name and an APPID into a name that satisfies both the vendor and
/// this application's bucket constraints.
fn compose_appid_qualified_bucket(base: &str, appid: &str) -> Option<String> {
    let base = base.trim_matches(|character: char| character == '-' || character == '.');
    if base.is_empty() {
        return None;
    }
    if !base.bytes().all(|byte| {
        byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-' || byte == b'.'
    }) {
        return None;
    }
    if !base
        .as_bytes()
        .first()
        .is_some_and(u8::is_ascii_alphanumeric)
    {
        return None;
    }
    let max_base_len = MAX_BUCKET_LEN
        .checked_sub(appid.len() + 1)
        .filter(|length| *length > 0)?;
    let truncated = if base.len() > max_base_len {
        let mut cut = &base[..max_base_len];
        // Never end the retained prefix in the middle of a run of separators.
        cut = cut.trim_end_matches(['-', '.']);
        if cut.is_empty() {
            return None;
        }
        cut
    } else {
        base
    };
    if !truncated
        .as_bytes()
        .last()
        .is_some_and(u8::is_ascii_alphanumeric)
    {
        return None;
    }
    Some(format!("{truncated}-{appid}"))
}

/// What initialization learned about the provider's APPID, for error reporting.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct BucketAppidAlignment {
    /// The APPID the bound account's own bucket inventory reports.
    pub(crate) account_appid: Option<String>,
    /// The configured bucket before the repair, when one was applied.
    pub(crate) previous_bucket: Option<String>,
    /// The bucket the provider addresses after the repair.
    pub(crate) bucket: String,
}

/// Repair the provider's bucket suffix against the APPID its own account owns.
///
/// Runs before any bucket operation during initialization. A failure to read the
/// inventory is not fatal: the bucket operation that follows reports the vendor's
/// own words, which is exactly what the operator needs if the credential cannot
/// list buckets at all. A successful read with no derivable APPID (a brand-new
/// account with no buckets yet) also leaves the row alone and lets the caller
/// explain the requirement.
pub(crate) async fn align_provider_bucket_appid(
    state: &AdminStorageState,
    provider: &mut DriveStorageProvider,
    operator_id: &str,
) -> Result<BucketAppidAlignment, (StatusCode, Json<ProblemDetail>)> {
    let mut alignment = BucketAppidAlignment {
        account_appid: None,
        previous_bucket: None,
        bucket: provider.bucket.clone(),
    };
    if !kind_requires_account_appid(&provider.provider_kind) {
        return Ok(alignment);
    }

    let store = build_bucket_store_for_provider(state, provider).await?;
    let inventory: ListBucketsResponse = match store.list_buckets(ListBucketsRequest).await {
        Ok(inventory) => inventory,
        Err(error) => {
            tracing::warn!(
                provider_id = %provider.id,
                error_kind = ?error.kind,
                "tencent cos bucket inventory is unavailable; keeping the configured bucket name"
            );
            return Ok(alignment);
        }
    };

    let Some(appid) =
        appid_from_listed_buckets(inventory.items.iter().map(|item| item.bucket.as_str()))
    else {
        return Ok(alignment);
    };
    alignment.account_appid = Some(appid.clone());

    let Some(aligned) = align_bucket_name(&provider.bucket, &appid) else {
        return Ok(alignment);
    };

    let updated = sqlx::query(
        "UPDATE dr_drive_storage_provider
            SET bucket = $3,
                version = version + 1,
                updated_by = $4,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
            AND tenant_id = $2
            AND bucket = $5
            AND status = 'active'",
    )
    .bind(&provider.id)
    .bind(&provider.tenant_id)
    .bind(&aligned)
    .bind(operator_id)
    .bind(&provider.bucket)
    .execute(&state.pool)
    .await
    .map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "align storage provider bucket APPID failed: {error}"
        )))
    })?;
    if updated.rows_affected() == 0 {
        return Err(map_service_error(DriveServiceError::Conflict(format!(
            "storage provider {} changed while its bucket APPID was being aligned; retry the operation",
            provider.id
        ))));
    }

    record_storage_provider_audit(
        state,
        sdkwork_drive_contract::drive::domain_events::admin_audit::storage_provider::BUCKET_APPID_ALIGNED,
        &provider.id,
        operator_id,
        &provider.tenant_id,
    )
    .await?;

    let previous_bucket = std::mem::replace(&mut provider.bucket, aligned.clone());
    tracing::info!(
        provider_id = %provider.id,
        account_appid = %appid,
        previous_bucket = %previous_bucket,
        bucket = %provider.bucket,
        "storage provider bucket APPID aligned with the bound account"
    );
    alignment.previous_bucket = Some(previous_bucket);
    alignment.bucket = aligned;
    Ok(alignment)
}

/// Refuse a configuration that still cannot name an account before it reaches
/// the vendor, with the two concrete ways out.
///
/// This only triggers for the seeded placeholder suffix or a name with no APPID
/// at all *and* a key pair that cannot list buckets, because that is the only
/// combination where the address is provably wrong and nothing better can be
/// inferred. A deliberate foreign suffix is left to the vendor: it may be a
/// cross-account grant, which is a legitimate configuration.
pub(crate) fn unresolved_bucket_appid_error(
    provider: &DriveStorageProvider,
    alignment: &BucketAppidAlignment,
) -> Option<(StatusCode, Json<ProblemDetail>)> {
    if !kind_requires_account_appid(&provider.provider_kind) || alignment.account_appid.is_some() {
        return None;
    }
    let suffix = split_appid_suffix(&provider.bucket).map(|(_, suffix)| suffix);
    let unresolved = match suffix {
        Some(suffix) => suffix == SEEDED_PLACEHOLDER_APPID,
        None => true,
    };
    if !unresolved {
        return None;
    }
    let current = match suffix {
        Some(_) => format!(
            "still carries the vendor documentation example APPID {SEEDED_PLACEHOLDER_APPID}"
        ),
        None => "carries no APPID suffix".to_owned(),
    };
    Some(problem(
        StatusCode::UNPROCESSABLE_ENTITY,
        "storage target is not addressable yet",
        format!(
            "Tencent COS bucket '{}' cannot be created as configured: a COS bucket is addressed as \
             '<name>-<APPID>' and this name {current}. The account APPID could not be derived because \
             the key pair cannot list the account's own buckets. Grant cos:GetService so the APPID can \
             be read from the inventory, or set the bucket name to '<name>-<your APPID>' explicitly.",
            provider.bucket
        ),
        SdkWorkResultCode::UnprocessableEntity,
    ))
}

/// Turn a bucket-operation rejection into the explanation the operator needs.
///
/// A Tencent COS `AccessDenied` on a bucket whose suffix does not belong to the
/// configured key pair is a *bucket identity* problem, not a permission problem,
/// so the response must name the APPID it derived instead of repeating the
/// vendor's two words. When the suffix is already correct the same vendor code
/// really is an authorisation problem, and the message names the two bucket-level
/// COS actions the key must carry.
pub(crate) fn map_bucket_operation_error(
    provider: &DriveStorageProvider,
    alignment: &BucketAppidAlignment,
    error: DriveObjectStoreError,
) -> (StatusCode, Json<ProblemDetail>) {
    if !kind_requires_account_appid(&provider.provider_kind)
        || error.kind != DriveObjectStoreErrorKind::PermissionDenied
    {
        return map_object_store_route_error(error);
    }

    let message = match alignment.account_appid.as_deref() {
        Some(appid) if !bucket_matches_appid(&provider.bucket, appid) => format!(
            "Tencent COS refused bucket '{}' ({}): its APPID suffix is not this key pair's account APPID {appid}. \
             Rename the bucket to '<name>-{appid}' in the storage console and initialize again. \
             A bucket in another account works only when that account's bucket policy grants this key access.",
            provider.bucket, error.message
        ),
        Some(appid) => format!(
            "Tencent COS refused bucket '{}' ({}): the bucket name is qualified for account APPID {appid}, \
             so this is a CAM authorisation problem rather than a naming one. Grant the key pair \
             cos:PutBucket (and cos:HeadBucket) on qcs::cos:*:uid/{appid}:* — the 'COS data read/write' presets \
             only cover object operations and cannot create a bucket.",
            provider.bucket, error.message
        ),
        None => format!(
            "Tencent COS refused bucket '{}' ({}). The account APPID could not be derived because the key pair \
             cannot list the account's buckets, so the bucket name cannot be verified; grant cos:GetService \
             and cos:PutBucket, or enter the full '<name>-<APPID>' name explicitly.",
            provider.bucket, error.message
        ),
    };
    problem(
        StatusCode::UNPROCESSABLE_ENTITY,
        "storage target rejected the request",
        message,
        SdkWorkResultCode::UnprocessableEntity,
    )
}

fn bucket_matches_appid(bucket: &str, appid: &str) -> bool {
    matches!(split_appid_suffix(bucket), Some((_, suffix)) if suffix == appid)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_seeded_bucket_carries_the_documentation_example_appid() {
        // This is the defect the module exists to repair, pinned so a future
        // seed edit cannot quietly reintroduce a fabricated namespace.
        assert_eq!(
            split_appid_suffix("sdkwork-drive-cos-1250000000"),
            Some(("sdkwork-drive-cos", "1250000000"))
        );
        assert_eq!(SEEDED_PLACEHOLDER_APPID, "1250000000");
        assert!(
            split_appid_suffix("sdkwork-drive-cos").is_none(),
            "a seed without an APPID suffix is the vendor-neutral default"
        );
    }

    #[test]
    fn a_parameterized_tencent_kind_still_requires_the_account_appid() {
        // The console's editor already treats `custom:tencent_cos` as Tencent;
        // the server-side repair must not bypass it just because the key is
        // parameterized.
        for key in ["custom:tencent_cos", "custom:cos_intl", "custom:tencent"] {
            assert!(
                kind_requires_account_appid(&DriveStorageProviderKind::Custom(key.to_owned())),
                "{key} must require an APPID"
            );
        }
        assert!(!kind_requires_account_appid(
            &DriveStorageProviderKind::Custom("custom:minio".to_owned())
        ));
    }

    #[test]
    fn the_placeholder_suffix_is_replaced_with_the_account_appid() {
        assert_eq!(
            align_bucket_name("sdkwork-drive-cos-1250000000", "1253947560"),
            Some("sdkwork-drive-cos-1253947560".to_owned())
        );
        assert_eq!(
            align_bucket_name("sdkwork-drive-cos-intl-1250000000", "1253947560"),
            Some("sdkwork-drive-cos-intl-1253947560".to_owned())
        );
    }

    #[test]
    fn an_unqualified_bucket_gets_the_account_appid_appended() {
        assert_eq!(
            align_bucket_name("sdkwork-drive-cos", "1253947560"),
            Some("sdkwork-drive-cos-1253947560".to_owned())
        );
    }

    #[test]
    fn a_bucket_already_qualified_for_the_account_is_left_alone() {
        assert_eq!(
            align_bucket_name("sdkwork-drive-cos-1253947560", "1253947560"),
            None
        );
    }

    #[test]
    fn a_deliberate_foreign_appid_is_not_rewritten() {
        // Cross-account access: the operator pointed the provider at a bucket
        // another account owns and was granted access to. Rewriting it would
        // silently re-point their storage, which is worse than failing.
        assert_eq!(
            align_bucket_name("shared-assets-1300000001", "1253947560"),
            None
        );
    }

    #[test]
    fn the_derived_appid_is_the_suffix_every_owned_bucket_shares() {
        let buckets = [
            "ai-1253947560",
            "audio-1253947560",
            "image-1253947560",
            "not-an-appid-bucket",
        ];
        assert_eq!(
            appid_from_listed_buckets(buckets).as_deref(),
            Some("1253947560")
        );
        assert!(appid_from_listed_buckets(Vec::<&str>::new()).is_none());
        assert!(appid_from_listed_buckets(["plain", "plain-2"]).is_none());
    }

    #[test]
    fn a_numeric_tail_shorter_than_an_appid_is_not_a_suffix() {
        assert!(split_appid_suffix("logs-2024").is_none());
        assert_eq!(
            split_appid_suffix("logs-20240101"),
            Some(("logs", "20240101"))
        );
    }

    #[test]
    fn the_composed_name_stays_inside_the_s3_length_limit() {
        let base = "a".repeat(MAX_BUCKET_LEN);
        let aligned = align_bucket_name(&format!("{base}-1250000000"), "1253947560")
            .expect("the placeholder must be replaceable");
        assert_eq!(aligned.len(), MAX_BUCKET_LEN);
        assert!(aligned.ends_with("-1253947560"));
        assert!(!aligned.contains("--"));
    }

    #[test]
    fn a_name_that_cannot_be_qualified_is_not_composed() {
        assert_eq!(align_bucket_name("Bad_Bucket", "1253947560"), None);
        assert_eq!(align_bucket_name("-", "1253947560"), None);
        assert_eq!(align_bucket_name("sdkwork", ""), None);
    }

    #[test]
    fn a_rejection_with_a_foreign_suffix_names_the_expected_appid() {
        let provider = DriveStorageProvider {
            id: "builtin-storage-provider-100001-tencent-cos".to_owned(),
            tenant_id: "100001".to_owned(),
            provider_kind: DriveStorageProviderKind::TencentCos,
            name: "Built-in Tencent Cloud COS".to_owned(),
            endpoint_url: "https://cos.ap-beijing.myqcloud.com".to_owned(),
            region: Some("ap-beijing".to_owned()),
            bucket: "sdkwork-drive-cos-1250000000".to_owned(),
            path_style: false,
            strict_tls: true,
            credential_ref: None,
            provider_account_id: Some("iampacct-test".to_owned()),
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: "active".to_owned(),
            version: 1,
        };
        let alignment = BucketAppidAlignment {
            account_appid: Some("1253947560".to_owned()),
            previous_bucket: None,
            bucket: provider.bucket.clone(),
        };
        let (status, body) = map_bucket_operation_error(
            &provider,
            &alignment,
            DriveObjectStoreError::new(
                DriveObjectStoreErrorKind::PermissionDenied,
                "Access Denied.",
            ),
        );
        assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
        let wire = serde_json::to_value(&body.0).expect("problem detail must serialize");
        let detail = wire["detail"].as_str().unwrap_or_default();
        assert!(
            detail.contains("1253947560"),
            "detail must name the account APPID: {detail}"
        );
        assert!(
            detail.contains("sdkwork-drive-cos-1250000000"),
            "detail must repeat the bucket that was refused: {detail}"
        );
    }

    #[test]
    fn a_rejection_with_the_right_suffix_points_at_cam_instead() {
        let provider = DriveStorageProvider {
            id: "provider".to_owned(),
            tenant_id: "100001".to_owned(),
            provider_kind: DriveStorageProviderKind::TencentCos,
            name: "COS".to_owned(),
            endpoint_url: "https://cos.ap-beijing.myqcloud.com".to_owned(),
            region: Some("ap-beijing".to_owned()),
            bucket: "sdkwork-drive-cos-1253947560".to_owned(),
            path_style: false,
            strict_tls: true,
            credential_ref: None,
            provider_account_id: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: "active".to_owned(),
            version: 1,
        };
        let alignment = BucketAppidAlignment {
            account_appid: Some("1253947560".to_owned()),
            previous_bucket: None,
            bucket: provider.bucket.clone(),
        };
        let (_, body) = map_bucket_operation_error(
            &provider,
            &alignment,
            DriveObjectStoreError::new(
                DriveObjectStoreErrorKind::PermissionDenied,
                "Access Denied.",
            ),
        );
        let wire = serde_json::to_value(&body.0).expect("problem detail must serialize");
        let detail = wire["detail"].as_str().unwrap_or_default();
        assert!(
            detail.contains("cos:PutBucket"),
            "detail must name the missing action: {detail}"
        );
    }
}
