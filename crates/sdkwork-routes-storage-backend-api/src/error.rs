use axum::extract::rejection::JsonRejection;
use axum::http::StatusCode;
use axum::Json;
use sdkwork_drive_http::api_problem::{
    map_auth_error as shared_map_auth_error, problem as shared_problem, SdkWorkProblemDetail,
};
use sdkwork_drive_security::DriveAuthError;
use sdkwork_drive_storage_contract::{DriveObjectStoreError, DriveObjectStoreErrorKind};
use sdkwork_drive_workspace_service::DriveServiceError;

pub(crate) type ProblemDetail = SdkWorkProblemDetail;

pub(crate) use sdkwork_drive_http::api_problem::SdkWorkResultCode;

pub(crate) fn not_found_binding_problem() -> (StatusCode, Json<ProblemDetail>) {
    map_service_error(DriveServiceError::NotFound(
        "default storage provider binding not found".to_string(),
    ))
}

pub(crate) fn validation_problem(detail: impl Into<String>) -> (StatusCode, Json<ProblemDetail>) {
    problem(
        StatusCode::BAD_REQUEST,
        "validation failed",
        detail,
        SdkWorkResultCode::ValidationError,
    )
}

pub(crate) fn invalid_json_problem(_rejection: JsonRejection) -> (StatusCode, Json<ProblemDetail>) {
    problem(
        StatusCode::BAD_REQUEST,
        "invalid request body",
        "request body must be valid JSON matching the operation schema",
        SdkWorkResultCode::MalformedRequest,
    )
}

pub(crate) fn payload_too_large_problem(
    detail: impl Into<String>,
) -> (StatusCode, Json<ProblemDetail>) {
    problem(
        StatusCode::PAYLOAD_TOO_LARGE,
        "payload too large",
        detail,
        SdkWorkResultCode::PayloadTooLarge,
    )
}

/// Map an object-store failure onto the admin storage problem shape.
///
/// `DriveObjectStoreErrorKind::PermissionDenied` here is the **vendor** refusing
/// the call — the S3 adapter maps a `AccessDenied` service code onto it, which is
/// what an invalid key pair, a bucket the account cannot create, or a key policy
/// that omits `s3:CreateBucket` all look like on the wire. It is deliberately NOT
/// the platform caller's permission: the operator's session and ACL already passed
/// long before a store was built.
///
/// Reporting it as `403 / 40301 permission required` told every operator "you are
/// not allowed", while the real cause lived in the storage account — so they went
/// auditing their own roles instead of the vendor credential. 422 keeps it a
/// client-visible, non-retryable failure (never a 5xx, which reads as a platform
/// outage) while naming what actually broke. The vendor's own message stays in
/// `detail`, so the operator sees which credential or bucket to fix.
pub(crate) fn map_object_store_route_error(
    error: DriveObjectStoreError,
) -> (StatusCode, Json<ProblemDetail>) {
    match error.kind {
        DriveObjectStoreErrorKind::PermissionDenied => problem(
            StatusCode::UNPROCESSABLE_ENTITY,
            "storage target rejected the request",
            error.message,
            SdkWorkResultCode::UnprocessableEntity,
        ),
        _ => map_service_error(match error.kind {
            DriveObjectStoreErrorKind::NotFound => DriveServiceError::NotFound(error.message),
            DriveObjectStoreErrorKind::InvalidRequest => {
                DriveServiceError::Validation(error.message)
            }
            DriveObjectStoreErrorKind::Conflict => DriveServiceError::Conflict(error.message),
            DriveObjectStoreErrorKind::NotSupported => DriveServiceError::Conflict(error.message),
            // 读到的字节数与 head 声明不一致（对象在读取期间被并发改写）：
            // 映射为冲突而不是 500，调用方可重试而非误判为服务故障。
            DriveObjectStoreErrorKind::IntegrityFailed => {
                DriveServiceError::Conflict(error.message)
            }
            _ => DriveServiceError::Internal(error.message),
        }),
    }
}

pub(crate) fn map_service_error(error: DriveServiceError) -> (StatusCode, Json<ProblemDetail>) {
    match error {
        DriveServiceError::Validation(detail) => {
            let code = if detail.starts_with("provider_kind is invalid;") {
                SdkWorkResultCode::InvalidParameter
            } else {
                SdkWorkResultCode::ValidationError
            };
            problem(StatusCode::BAD_REQUEST, "validation failed", detail, code)
        }
        DriveServiceError::Conflict(detail) => problem(
            StatusCode::CONFLICT,
            "conflict",
            detail,
            SdkWorkResultCode::Conflict,
        ),
        DriveServiceError::NotFound(detail) => problem(
            StatusCode::NOT_FOUND,
            "not found",
            detail,
            SdkWorkResultCode::NotFound,
        ),
        DriveServiceError::PermissionDenied(detail) => problem(
            StatusCode::FORBIDDEN,
            "permission denied",
            detail,
            SdkWorkResultCode::PermissionRequired,
        ),
        DriveServiceError::Internal(detail) => problem(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal error",
            detail,
            SdkWorkResultCode::InternalError,
        ),
    }
}

pub(crate) fn map_auth_error(error: DriveAuthError) -> (StatusCode, Json<ProblemDetail>) {
    shared_map_auth_error(error)
}

/// Map a platform provider-account-center error onto the admin storage API
/// problem shape. The wire codes stay the account center's own so operators
/// see one consistent failure vocabulary for account operations.
pub(crate) fn map_provider_account_error(
    error: sdkwork_iam_provider_account_service::ProviderAccountError,
) -> (StatusCode, Json<ProblemDetail>) {
    let status = match error {
        sdkwork_iam_provider_account_service::ProviderAccountError::Validation(_) => {
            StatusCode::BAD_REQUEST
        }
        sdkwork_iam_provider_account_service::ProviderAccountError::NotFound(_) => {
            StatusCode::NOT_FOUND
        }
        sdkwork_iam_provider_account_service::ProviderAccountError::Conflict(_) => {
            StatusCode::CONFLICT
        }
        sdkwork_iam_provider_account_service::ProviderAccountError::Unavailable(_) => {
            StatusCode::SERVICE_UNAVAILABLE
        }
        sdkwork_iam_provider_account_service::ProviderAccountError::Cipher(_) => {
            StatusCode::INTERNAL_SERVER_ERROR
        }
    };
    problem(
        status,
        "provider account operation failed",
        error.message(),
        match status {
            StatusCode::BAD_REQUEST => SdkWorkResultCode::ValidationError,
            StatusCode::NOT_FOUND => SdkWorkResultCode::NotFound,
            StatusCode::CONFLICT => SdkWorkResultCode::Conflict,
            StatusCode::SERVICE_UNAVAILABLE => SdkWorkResultCode::ServiceUnavailable,
            _ => SdkWorkResultCode::InternalError,
        },
    )
}

pub(crate) fn problem(
    status: StatusCode,
    title: &str,
    detail: impl Into<String>,
    code: SdkWorkResultCode,
) -> (StatusCode, Json<ProblemDetail>) {
    shared_problem(status, title, detail, code)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A vendor `AccessDenied` must not be reported as the platform caller
    /// lacking permission.
    ///
    /// This is the regression that made the storage-center "initialize" button
    /// fail with `403 permission denied / errors.result.40301` while the
    /// operator's own account was entirely healthy: the S3 adapter classifies a
    /// Tencent COS `AccessDenied` (an unset key pair, or a bucket the account
    /// cannot create) as `PermissionDenied`, and that kind used to be forwarded
    /// verbatim as a 403. Every operator read it as an authorization problem with
    /// their own session and went looking in the wrong system.
    #[test]
    fn a_vendor_access_denied_is_not_the_callers_permission_error() {
        let (status, body) = map_object_store_route_error(DriveObjectStoreError::new(
            DriveObjectStoreErrorKind::PermissionDenied,
            "create bucket failed: Access Denied.",
        ));
        assert_eq!(
            status,
            StatusCode::UNPROCESSABLE_ENTITY,
            "a vendor rejection is a storage-target problem, not a caller-permission 403"
        );
        // `SdkWorkProblemDetail` keeps its fields private to the shared http
        // crate, so assert on the wire shape the client actually receives.
        let wire = serde_json::to_value(&body.0).expect("problem detail must serialize");
        assert_eq!(
            wire["code"],
            serde_json::json!(SdkWorkResultCode::UnprocessableEntity.as_i32()),
            "the wire code must not be the caller-permission code"
        );
        assert_ne!(
            wire["code"],
            serde_json::json!(SdkWorkResultCode::PermissionRequired.as_i32()),
            "40301 told operators to audit their own roles instead of the vendor credential"
        );
        // The vendor's own words must survive so the operator can see which
        // credential or bucket to fix.
        assert!(
            wire["detail"]
                .as_str()
                .is_some_and(|detail| detail.contains("Access Denied.")),
            "the vendor message must reach the operator, got: {}",
            wire["detail"]
        );
    }

    /// The credential-free kinds keep their existing meaning: a missing bucket is
    /// a 404 and a bad request is a 400, so the remap above did not flatten the
    /// whole mapping into one status.
    #[test]
    fn other_object_store_kinds_keep_their_distinct_statuses() {
        let (missing, _) = map_object_store_route_error(DriveObjectStoreError::new(
            DriveObjectStoreErrorKind::NotFound,
            "no such key",
        ));
        assert_eq!(missing, StatusCode::NOT_FOUND);

        let (invalid, _) = map_object_store_route_error(DriveObjectStoreError::new(
            DriveObjectStoreErrorKind::InvalidRequest,
            "bucket must be trimmed",
        ));
        assert_eq!(invalid, StatusCode::BAD_REQUEST);
    }
}
