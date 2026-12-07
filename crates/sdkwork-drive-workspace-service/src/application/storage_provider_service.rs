use crate::domain::storage_provider::{DriveStorageProvider, DriveStorageProviderKind};
use crate::ports::storage_provider_store::{
    DriveStorageProviderStore, NewDriveStorageProvider, UpdateDriveStorageProvider,
};
use crate::DriveServiceError;
use sdkwork_drive_config::allows_plain_credential_refs;
use sqlx::PgPool;

#[derive(Debug, Clone)]
pub struct CreateStorageProviderCommand {
    pub id: String,
    pub tenant_id: String,
    pub provider_kind: DriveStorageProviderKind,
    pub name: String,
    pub endpoint_url: String,
    pub region: Option<String>,
    pub bucket: String,
    pub path_style: Option<bool>,
    pub strict_tls: Option<bool>,
    pub credential_ref: Option<String>,
    pub provider_account_id: Option<String>,
    pub server_side_encryption_mode: Option<String>,
    pub default_storage_class: Option<String>,
    pub status: Option<String>,
    pub operator_id: String,
}

#[derive(Debug, Clone)]
pub struct ListStorageProvidersCommand {
    /// Mandatory tenant predicate: the console list is tenant-scoped, never a
    /// cross-tenant inventory.
    pub tenant_id: String,
    /// Stored provider kind to filter by, or `custom` for the whole
    /// `custom:<vendor>` family. `None` lists every kind.
    pub provider_kind: Option<String>,
    pub status: Option<String>,
    pub offset: i64,
    pub limit: i64,
}

#[derive(Debug, Clone)]
pub struct GetStorageProviderCommand {
    pub provider_id: String,
}

#[derive(Debug, Clone)]
pub struct UpdateStorageProviderCommand {
    pub provider_id: String,
    pub name: Option<String>,
    pub endpoint_url: Option<String>,
    pub region: Option<String>,
    pub bucket: Option<String>,
    pub path_style: Option<bool>,
    pub strict_tls: Option<bool>,
    pub credential_ref: Option<String>,
    pub provider_account_id: Option<String>,
    pub server_side_encryption_mode: Option<String>,
    pub default_storage_class: Option<String>,
    pub status: Option<String>,
    pub operator_id: String,
}

#[derive(Debug, Clone)]
pub struct DeleteStorageProviderCommand {
    pub provider_id: String,
    pub operator_id: String,
}

#[derive(Debug, Clone)]
pub struct TestStorageProviderCommand {
    pub provider_id: String,
}

#[derive(Debug, Clone)]
pub struct StorageProviderCapabilitiesCommand {
    pub provider_id: String,
}

#[derive(Debug, Clone)]
pub struct SetStorageProviderStatusCommand {
    pub provider_id: String,
    pub status: String,
    pub operator_id: String,
}

#[derive(Debug, Clone)]
pub struct RotateStorageProviderCredentialCommand {
    pub provider_id: String,
    pub credential_ref: String,
    pub operator_id: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeleteStorageProviderResult {
    pub deleted: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TestStorageProviderResult {
    pub provider_id: String,
    pub reachable: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StorageProviderCapabilities {
    pub provider_id: String,
    pub provider_kind: String,
    pub supports_multipart_upload: bool,
    pub supports_presigned_upload_part: bool,
    pub supports_presigned_download: bool,
    pub supports_server_side_encryption: bool,
    pub supports_storage_class: bool,
    pub supports_credential_rotation: bool,
    /// Whether the vendor exposes bucket CORS through the S3 API.
    pub supports_bucket_cors: bool,
    /// Vendor's documented CORS rule ceiling (`0` when unsupported).
    pub bucket_cors_max_rules: u16,
    pub supported_server_side_encryption_modes: Vec<String>,
    pub supported_storage_classes: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct DriveStorageProviderService<S>
where
    S: DriveStorageProviderStore,
{
    store: S,
}

impl<S> DriveStorageProviderService<S>
where
    S: DriveStorageProviderStore,
{
    const ACTIVE_BINDING_DELETE_CONFLICT: &'static str =
        "storage provider has active bindings; remove or disable bindings before deletion";
    const DELETED_PROVIDER_REACTIVATION_CONFLICT: &'static str =
        "deleted storage provider cannot be reactivated; create a new provider";
    const DELETED_PROVIDER_MODIFICATION_CONFLICT: &'static str =
        "deleted storage provider cannot be modified; create a new provider";
    /// Whether a new configuration of this kind should default to path-style
    /// bucket addressing.
    ///
    /// Delegates to the storage contract's own vendor table so the console's
    /// default and the object store's default cannot drift: whichever side adds
    /// a vendor, the other follows. `LocalFilesystem` is not an S3 store at all,
    /// so the value is inert; `true` keeps the historic answer for it.
    fn default_path_style_for_provider(kind: &DriveStorageProviderKind) -> bool {
        if matches!(kind, DriveStorageProviderKind::LocalFilesystem) {
            return true;
        }
        kind.default_force_path_style()
    }

    fn default_strict_tls_for_endpoint(endpoint_url: &str) -> bool {
        !endpoint_url
            .trim()
            .to_ascii_lowercase()
            .starts_with("http://")
    }

    pub fn new(store: S) -> Self {
        Self { store }
    }

    async fn ensure_storage_provider_can_transition_to_deleted(
        &self,
        provider_id: &str,
        current_status: &str,
        target_status: &str,
    ) -> Result<(), DriveServiceError> {
        if current_status == "deleted" && target_status != "deleted" {
            return Err(DriveServiceError::Conflict(
                Self::DELETED_PROVIDER_REACTIVATION_CONFLICT.to_string(),
            ));
        }
        if current_status == "deleted" || target_status != "deleted" {
            return Ok(());
        }
        self.ensure_provider_holds_no_live_objects(provider_id, "delete", true)
            .await?;
        if self
            .store
            .has_active_storage_provider_bindings(provider_id)
            .await?
        {
            return Err(DriveServiceError::Conflict(
                Self::ACTIVE_BINDING_DELETE_CONFLICT.to_string(),
            ));
        }
        Ok(())
    }

    /// Refuse to retire a provider that is still the physical home of live
    /// objects.
    ///
    /// Both a `disabled` transition and a soft delete take the provider out of
    /// the write path, so both have to be guarded - otherwise an operator can
    /// quietly strand every object the provider holds by disabling it. The
    /// message names the count so the operator knows whether the provider is
    /// truly cold before reaching for it again.
    async fn ensure_provider_holds_no_live_objects(
        &self,
        provider_id: &str,
        action: &str,
        include_retired: bool,
    ) -> Result<(), DriveServiceError> {
        let object_count = if include_retired {
            self.store
                .count_storage_provider_objects(provider_id)
                .await?
        } else {
            self.store
                .count_active_storage_provider_objects(provider_id)
                .await?
        };
        if object_count == 0 {
            return Ok(());
        }
        let qualifier = if include_retired {
            "object(s) (active or pending cleanup)"
        } else {
            "active object(s)"
        };
        Err(DriveServiceError::Conflict(format!(
            "storage provider still holds {object_count} {qualifier}; migrate or delete them before you {action} it"
        )))
    }

    fn ensure_deleted_provider_is_not_modified(
        current_status: &str,
    ) -> Result<(), DriveServiceError> {
        if current_status == "deleted" {
            return Err(DriveServiceError::Conflict(
                Self::DELETED_PROVIDER_MODIFICATION_CONFLICT.to_string(),
            ));
        }
        Ok(())
    }

    async fn ensure_active_bindings_allow_location_update(
        &self,
        provider_id: &str,
        current: &DriveStorageProvider,
        endpoint_url: &str,
        region: Option<&str>,
        path_style: bool,
        strict_tls: bool,
    ) -> Result<(), DriveServiceError> {
        // The configured bucket is a write target, not an access path: every
        // stored object carries its own bucket locator, so switching the target
        // bucket leaves existing bytes readable through the same provider.
        //
        // Endpoint/region/path-style/TLS are the *access path*: the object
        // runtime resolves every historical locator against the provider row as
        // it stands at read time, so flipping one of these fields while objects
        // live on the provider decides whether those objects stay readable.
        // This is why the guard is not "bindings exist, therefore frozen": a
        // binding is a routing rule, and a mistyped endpoint or region has to
        // stay correctable while the plane is live. What actually forbids the
        // edit is changing the address that already-stored bytes resolve to.
        let current_address = StorageAccessAddress::of(current);
        let next_address = StorageAccessAddress::of_parts(
            &current.provider_kind,
            endpoint_url,
            region,
            path_style,
            strict_tls,
        );
        let Some(field_name) = current_address.first_difference(&next_address) else {
            return Ok(());
        };
        if !current_address.reads_the_same_as(&next_address) {
            let stored_object_count = self
                .store
                .count_storage_provider_objects(provider_id)
                .await?;
            if stored_object_count > 0 {
                return Err(DriveServiceError::Conflict(format!(
                    "{field_name} cannot be changed: storage provider still holds {stored_object_count} \
                     object(s) addressed through the current storage configuration; migrate them to \
                     another provider or delete them first"
                )));
            }
            return Ok(());
        }
        // The read address is unchanged, so this edit cannot strand anything by
        // itself: the bytes resolve exactly as before. The only remaining hazard
        // is the physical purge sweep, which re-derives each location from these
        // fields and only runs for a provider that is being retired. Guard that
        // state, and let an `active`/`disabled` provider accept spelling fixes
        // whenever its objects are still being served.
        if current.status == "deleted" {
            let pending_cleanup_object_count = self
                .store
                .count_storage_provider_objects(provider_id)
                .await?;
            if pending_cleanup_object_count > 0 {
                return Err(DriveServiceError::Conflict(format!(
                    "{field_name} cannot be changed while storage provider still holds \
                     {pending_cleanup_object_count} object(s) pending cleanup"
                )));
            }
        }
        Ok(())
    }

    pub async fn create_storage_provider(
        &self,
        command: CreateStorageProviderCommand,
    ) -> Result<DriveStorageProvider, DriveServiceError> {
        if command.id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "storage provider id is required".to_string(),
            ));
        }
        if command.name.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "name is required".to_string(),
            ));
        }
        let endpoint_url = validate_endpoint_url(&command.provider_kind, &command.endpoint_url)?;
        let bucket = validate_bucket_name(&command.provider_kind, &command.bucket)?;
        if command.operator_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "operator_id is required".to_string(),
            ));
        }

        let status = command
            .status
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .unwrap_or("active")
            .to_string();
        let status = normalize_status(&status)?;
        let tenant_id = normalize_tenant_id(&command.tenant_id)?;
        let region = command
            .region
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(ToString::to_string);
        let server_side_encryption_mode = command
            .server_side_encryption_mode
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(ToString::to_string);
        let default_storage_class = command
            .default_storage_class
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(ToString::to_string);
        let strict_tls = command
            .strict_tls
            .unwrap_or_else(|| Self::default_strict_tls_for_endpoint(&endpoint_url));
        validate_strict_tls_endpoint(strict_tls, &endpoint_url)?;

        let credential_ref = command
            .credential_ref
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty() && !is_masked_credential_ref(value))
            .map(ToString::to_string);
        if let Some(ref credential_ref) = credential_ref {
            validate_credential_ref(credential_ref)?;
        }
        let provider_account_id = normalize_provider_account_id(command.provider_account_id)?;
        // A provider reads its credential from exactly one source: either the
        // reusable account center (`provider_account_id`) or a local
        // `credential_ref`. The database enforces the same rule through
        // ck_dr_drive_storage_provider_credential_source.
        if provider_account_id.is_some() && credential_ref.is_some() {
            return Err(DriveServiceError::Validation(
                "credential_ref and provider_account_id are mutually exclusive; choose one credential source"
                    .to_string(),
            ));
        }

        self.store
            .insert_storage_provider(&NewDriveStorageProvider {
                id: command.id,
                tenant_id,
                provider_kind: command.provider_kind.as_str().to_string(),
                name: command.name.trim().to_string(),
                endpoint_url,
                region,
                bucket,
                path_style: command.path_style.unwrap_or_else(|| {
                    Self::default_path_style_for_provider(&command.provider_kind)
                }),
                strict_tls,
                credential_ref,
                provider_account_id,
                server_side_encryption_mode,
                default_storage_class,
                status,
                created_by: command.operator_id.clone(),
                updated_by: command.operator_id,
            })
            .await
    }

    pub async fn list_storage_providers(
        &self,
        command: ListStorageProvidersCommand,
    ) -> Result<Vec<DriveStorageProvider>, DriveServiceError> {
        let provider_kind = normalize_provider_kind_filter(command.provider_kind.as_deref());
        let status = match command.status.as_deref() {
            Some(status) if !status.trim().is_empty() => Some(normalize_status(status)?),
            _ => None,
        };
        self.store
            .list_storage_providers(
                &command.tenant_id,
                provider_kind.as_deref(),
                status.as_deref(),
                command.offset,
                command.limit,
            )
            .await
    }

    pub async fn get_storage_provider(
        &self,
        command: GetStorageProviderCommand,
    ) -> Result<DriveStorageProvider, DriveServiceError> {
        let provider_id = command.provider_id.trim();
        if provider_id.is_empty() {
            return Err(DriveServiceError::Validation(
                "provider_id is required".to_string(),
            ));
        }
        self.store
            .find_storage_provider(provider_id)
            .await?
            .ok_or_else(|| DriveServiceError::NotFound("storage provider not found".to_string()))
    }

    pub async fn update_storage_provider(
        &self,
        command: UpdateStorageProviderCommand,
    ) -> Result<DriveStorageProvider, DriveServiceError> {
        let provider_id = command.provider_id.trim();
        if provider_id.is_empty() {
            return Err(DriveServiceError::Validation(
                "provider_id is required".to_string(),
            ));
        }
        if command.operator_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "operator_id is required".to_string(),
            ));
        }

        let current = self
            .store
            .find_storage_provider(provider_id)
            .await?
            .ok_or_else(|| DriveServiceError::NotFound("storage provider not found".to_string()))?;
        let name = command
            .name
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .unwrap_or(current.name.as_str())
            .to_string();

        let endpoint_url = match command.endpoint_url.as_deref() {
            Some(value) if !value.trim().is_empty() => {
                validate_endpoint_url(&current.provider_kind, value)?
            }
            _ => current.endpoint_url.clone(),
        };
        let bucket = match command.bucket.as_deref() {
            Some(value) if !value.trim().is_empty() => {
                validate_bucket_name(&current.provider_kind, value)?
            }
            _ => current.bucket.clone(),
        };
        let status = command
            .status
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .unwrap_or(current.status.as_str())
            .to_string();
        let status = normalize_status(&status)?;
        self.ensure_storage_provider_can_transition_to_deleted(
            provider_id,
            &current.status,
            &status,
        )
        .await?;
        let path_style = command.path_style.unwrap_or(current.path_style);
        let strict_tls = command.strict_tls.unwrap_or(current.strict_tls);
        let region = match command.region {
            Some(region) if region.trim().is_empty() => None,
            Some(region) => Some(region.trim().to_string()),
            None => current.region.clone(),
        };
        self.ensure_active_bindings_allow_location_update(
            provider_id,
            &current,
            &endpoint_url,
            region.as_deref(),
            path_style,
            strict_tls,
        )
        .await?;
        validate_strict_tls_endpoint(strict_tls, &endpoint_url)?;
        let server_side_encryption_mode = match command.server_side_encryption_mode {
            Some(mode) if mode.trim().is_empty() => None,
            Some(mode) => Some(mode.trim().to_string()),
            None => current.server_side_encryption_mode,
        };
        let default_storage_class = match command.default_storage_class {
            Some(class) if class.trim().is_empty() => None,
            Some(class) => Some(class.trim().to_string()),
            None => current.default_storage_class,
        };

        // Credential source switching: whichever source the request carries
        // wins over the other, so an operator can move a provider from a
        // local credential_ref to the account center (or back) in a single
        // request without the database mutual-exclusion check rejecting the
        // patch. An empty string explicitly clears that source.
        let incoming_credential_ref = command.credential_ref.as_deref().map(str::trim);
        // A masked reference (`env:***`) is the API's redacted projection of
        // the stored credential. Clients that echo it back unchanged mean
        // "keep the current credential", never "store this literal"; storing
        // it would silently break runtime credential resolution.
        let credential_ref_is_masked =
            incoming_credential_ref.is_some_and(is_masked_credential_ref);
        let raw_credential_ref = incoming_credential_ref
            .filter(|value| !value.is_empty() && !credential_ref_is_masked)
            .map(ToString::to_string);
        if let Some(ref value) = raw_credential_ref {
            validate_credential_ref(value)?;
        }
        let carries_credential_ref = incoming_credential_ref.is_some() && !credential_ref_is_masked;
        let carries_provider_account = command.provider_account_id.is_some();
        let raw_provider_account_id = normalize_provider_account_id(command.provider_account_id)?;

        let (credential_ref, provider_account_id) = if raw_provider_account_id.is_some() {
            // Switching to the account center clears the local ref.
            (None, raw_provider_account_id)
        } else if raw_credential_ref.is_some() {
            // Switching to a local ref clears the account reference.
            (raw_credential_ref, None)
        } else if carries_provider_account {
            // Explicit clear of the account source; the local ref is kept
            // (it is NULL anyway while an account is set).
            (current.credential_ref.clone(), None)
        } else if carries_credential_ref {
            // Explicit clear of the local ref.
            (None, current.provider_account_id.clone())
        } else {
            (
                current.credential_ref.clone(),
                current.provider_account_id.clone(),
            )
        };

        self.store
            .update_storage_provider(
                provider_id,
                &UpdateDriveStorageProvider {
                    name,
                    endpoint_url,
                    region,
                    bucket,
                    path_style,
                    strict_tls,
                    credential_ref,
                    provider_account_id,
                    server_side_encryption_mode,
                    default_storage_class,
                    status,
                    updated_by: command.operator_id,
                },
            )
            .await
    }

    pub async fn get_storage_provider_capabilities(
        &self,
        command: StorageProviderCapabilitiesCommand,
    ) -> Result<StorageProviderCapabilities, DriveServiceError> {
        let provider = self
            .get_storage_provider(GetStorageProviderCommand {
                provider_id: command.provider_id,
            })
            .await?;
        Ok(capabilities_for_provider(&provider))
    }

    pub async fn set_storage_provider_status(
        &self,
        command: SetStorageProviderStatusCommand,
    ) -> Result<DriveStorageProvider, DriveServiceError> {
        let provider_id = command.provider_id.trim();
        if provider_id.is_empty() {
            return Err(DriveServiceError::Validation(
                "provider_id is required".to_string(),
            ));
        }
        if command.operator_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "operator_id is required".to_string(),
            ));
        }
        let status = normalize_status(&command.status)?;
        let current = self
            .store
            .find_storage_provider(provider_id)
            .await?
            .ok_or_else(|| DriveServiceError::NotFound("storage provider not found".to_string()))?;
        self.ensure_storage_provider_can_transition_to_deleted(
            provider_id,
            &current.status,
            &status,
        )
        .await?;
        // Disabling is a write-path retirement: new content stops landing here
        // while existing objects stay readable. That makes it the second half of
        // the same promise the delete path guards, so the same "no live objects"
        // rule applies. Re-enabling (`disabled` -> `active`) is always allowed
        // and is the supported recovery path out of a mistaken disable.
        if status == "disabled" && current.status != "disabled" {
            self.ensure_provider_holds_no_live_objects(provider_id, "disable", false)
                .await?;
        }
        self.store
            .update_storage_provider(
                provider_id,
                &UpdateDriveStorageProvider {
                    name: current.name,
                    endpoint_url: current.endpoint_url,
                    region: current.region,
                    bucket: current.bucket,
                    path_style: current.path_style,
                    strict_tls: current.strict_tls,
                    credential_ref: current.credential_ref,
                    provider_account_id: current.provider_account_id,
                    server_side_encryption_mode: current.server_side_encryption_mode,
                    default_storage_class: current.default_storage_class,
                    status,
                    updated_by: command.operator_id,
                },
            )
            .await
    }

    pub async fn rotate_storage_provider_credential(
        &self,
        command: RotateStorageProviderCredentialCommand,
    ) -> Result<DriveStorageProvider, DriveServiceError> {
        let provider_id = command.provider_id.trim();
        if provider_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "provider_id is required".to_string(),
            ));
        }
        if command.operator_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "operator_id is required".to_string(),
            ));
        }
        let credential_ref = command.credential_ref.trim();
        if credential_ref.is_empty() {
            return Err(DriveServiceError::Validation(
                "credential_ref is required".to_string(),
            ));
        }
        if is_masked_credential_ref(credential_ref) {
            return Err(DriveServiceError::Validation(
                "credential_ref is masked; submit the new credential reference to rotate"
                    .to_string(),
            ));
        }
        if !is_supported_credential_ref(credential_ref) {
            return Err(DriveServiceError::Validation(
                "credential_ref must start with secret:, kms:, vault:, or plain:".to_string(),
            ));
        }
        validate_credential_ref(credential_ref)?;
        let current = self
            .store
            .find_storage_provider(provider_id)
            .await?
            .ok_or_else(|| DriveServiceError::NotFound("storage provider not found".to_string()))?;
        Self::ensure_deleted_provider_is_not_modified(&current.status)?;
        if current.provider_account_id.is_some() {
            return Err(DriveServiceError::Conflict(
                "provider reads its credential from a reusable provider account; rotate the credential in the provider account center instead"
                    .to_string(),
            ));
        }
        self.store
            .update_storage_provider(
                provider_id,
                &UpdateDriveStorageProvider {
                    name: current.name,
                    endpoint_url: current.endpoint_url,
                    region: current.region,
                    bucket: current.bucket,
                    path_style: current.path_style,
                    strict_tls: current.strict_tls,
                    credential_ref: Some(credential_ref.to_string()),
                    provider_account_id: current.provider_account_id,
                    server_side_encryption_mode: current.server_side_encryption_mode,
                    default_storage_class: current.default_storage_class,
                    status: current.status,
                    updated_by: command.operator_id,
                },
            )
            .await
    }

    pub async fn test_storage_provider(
        &self,
        command: TestStorageProviderCommand,
    ) -> Result<TestStorageProviderResult, DriveServiceError> {
        let provider_id = command.provider_id.trim();
        if provider_id.is_empty() {
            return Err(DriveServiceError::Validation(
                "provider_id is required".to_string(),
            ));
        }
        let Some(provider) = self.store.find_storage_provider(provider_id).await? else {
            return Err(DriveServiceError::NotFound(
                "storage provider not found".to_string(),
            ));
        };

        Ok(TestStorageProviderResult {
            provider_id: provider.id,
            reachable: provider.status == "active" || provider.status == "disabled",
        })
    }

    pub async fn delete_storage_provider(
        &self,
        command: DeleteStorageProviderCommand,
    ) -> Result<DeleteStorageProviderResult, DriveServiceError> {
        if command.provider_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "provider_id is required".to_string(),
            ));
        }
        if command.operator_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "operator_id is required".to_string(),
            ));
        }
        let current = self
            .store
            .find_storage_provider(command.provider_id.trim())
            .await?
            .ok_or_else(|| DriveServiceError::NotFound("storage provider not found".to_string()))?;
        self.ensure_storage_provider_can_transition_to_deleted(
            command.provider_id.trim(),
            &current.status,
            "deleted",
        )
        .await?;
        let deleted = self
            .store
            .delete_storage_provider(command.provider_id.trim())
            .await?;
        if !deleted {
            return Err(DriveServiceError::NotFound(
                "storage provider not found".to_string(),
            ));
        }
        Ok(DeleteStorageProviderResult { deleted })
    }
}

fn normalize_status(raw: &str) -> Result<String, DriveServiceError> {
    let status = raw.trim().to_ascii_lowercase();
    match status.as_str() {
        "active" | "disabled" | "deleted" => Ok(status),
        _ => Err(DriveServiceError::Validation(
            "status is invalid; allowed: active, disabled, deleted".to_string(),
        )),
    }
}

/// Normalize a provider-kind list filter.
///
/// Deliberately *not* validated against the catalog: the column accepts
/// `custom:<vendor_key>` for any vendor key an operator invents, so a strict
/// catalog check would reject legitimate custom kinds. An unknown value is a
/// filter that selects nothing, which is the honest answer for a list.
///
/// Lower-casing mirrors storage: every kind is persisted lower-case (the create
/// path goes through `DriveStorageProviderKind::try_from_str`, which lower-cases
/// before resolving), so an operator-typed `Tencent_COS` has to mean the same
/// row as the console's `tencent_cos` option.
fn normalize_provider_kind_filter(raw: Option<&str>) -> Option<String> {
    raw.map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_ascii_lowercase)
}

/// Sentinel tenant used by pre-account rows; a create without a tenant falls
/// back to it so legacy callers keep working.
const PLATFORM_SENTINEL_TENANT_ID: &str = "0";

fn normalize_tenant_id(raw: &str) -> Result<String, DriveServiceError> {
    let tenant_id = raw.trim();
    if tenant_id.is_empty() {
        return Ok(PLATFORM_SENTINEL_TENANT_ID.to_string());
    }
    if tenant_id.chars().count() > 64 {
        return Err(DriveServiceError::Validation(
            "tenant_id must be at most 64 characters".to_string(),
        ));
    }
    Ok(tenant_id.to_string())
}

/// Shape-check and normalize a provider account reference. The pattern mirrors
/// ck_dr_drive_storage_provider_provider_account_id so an invalid reference is
/// rejected at the service boundary with a readable message instead of by a
/// database check constraint.
fn normalize_provider_account_id(raw: Option<String>) -> Result<Option<String>, DriveServiceError> {
    let Some(value) = raw else {
        return Ok(None);
    };
    let account_id = value.trim();
    if account_id.is_empty() {
        return Ok(None);
    }
    let first = account_id.as_bytes()[0];
    let shape_ok = first.is_ascii_alphanumeric()
        && (2..=128).contains(&account_id.len())
        && account_id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'.' | b':' | b'-'));
    if !shape_ok {
        return Err(DriveServiceError::Validation(
            "provider_account_id must match ^[A-Za-z0-9][A-Za-z0-9_.:-]{1,127}$".to_string(),
        ));
    }
    Ok(Some(account_id.to_string()))
}

fn local_storage_root() -> String {
    std::env::var("SDKWORK_DRIVE_LOCAL_STORAGE_ROOT")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "/var/lib/sdkwork-drive".to_string())
}

/// Normalize an absolute Unix path lexically (`/a/./b/../c` -> `/a/c`).
fn normalize_absolute_path(raw: &str) -> Result<String, DriveServiceError> {
    if !raw.starts_with('/') {
        return Err(DriveServiceError::Validation(
            "local filesystem endpoint must be an absolute path".to_string(),
        ));
    }
    let mut segments: Vec<&str> = Vec::new();
    for segment in raw.split('/') {
        match segment {
            "" | "." => {}
            ".." => {
                if segments.pop().is_none() {
                    return Err(DriveServiceError::Validation(
                        "local filesystem endpoint escapes its root".to_string(),
                    ));
                }
            }
            value => segments.push(value),
        }
    }
    if segments.is_empty() {
        return Ok("/".to_string());
    }
    Ok(format!("/{}", segments.join("/")))
}

/// The four provider fields that together decide *where* a stored object is
/// read from.
///
/// Extracted as a value so the update path can ask two distinct questions:
/// "did the operator touch the address at all" (drives the error's field name)
/// and "does that edit change what bytes resolve to" (drives whether the edit is
/// safe while objects exist). Keeping both answers on one type stops the
/// rejection rule from drifting per field, which is how a mis-entered region
/// ended up uncorrectable.
#[derive(Debug, Clone, PartialEq, Eq)]
struct StorageAccessAddress {
    /// The S3 host (or the local data directory) the provider addresses.
    endpoint_url: String,
    region: Option<String>,
    path_style: bool,
    strict_tls: bool,
    /// Whether the endpoint is an S3-style URL. A local filesystem endpoint is a
    /// directory path, not a host, and carries no bucket-host convention, so it
    /// has its own comparison rule.
    is_local_path: bool,
}

impl StorageAccessAddress {
    fn of(provider: &DriveStorageProvider) -> Self {
        Self::of_parts(
            &provider.provider_kind,
            &provider.endpoint_url,
            provider.region.as_deref(),
            provider.path_style,
            provider.strict_tls,
        )
    }

    fn of_parts(
        provider_kind: &DriveStorageProviderKind,
        endpoint_url: &str,
        region: Option<&str>,
        path_style: bool,
        strict_tls: bool,
    ) -> Self {
        Self {
            endpoint_url: endpoint_url.trim().to_string(),
            region: region
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(ToString::to_string),
            path_style,
            strict_tls,
            is_local_path: matches!(provider_kind, DriveStorageProviderKind::LocalFilesystem),
        }
    }

    /// The name of the first field that differs, in the order an operator reads
    /// the editor, or `None` when the address is unchanged.
    fn first_difference(&self, next: &Self) -> Option<&'static str> {
        if self.endpoint_url != next.endpoint_url {
            return Some("endpoint_url");
        }
        if self.region != next.region {
            return Some("region");
        }
        if self.path_style != next.path_style {
            return Some("path_style");
        }
        if self.strict_tls != next.strict_tls {
            return Some("strict_tls");
        }
        None
    }

    /// Whether both addresses reach the same object bytes.
    ///
    /// Two deliberate tolerances, both chosen so honest corrections are never
    /// mistaken for moves:
    ///
    /// * Case and a trailing slash on an S3 endpoint are not part of the
    ///   authority, so `https://Bucket.COS.Example.com/` is the same address as
    ///   `https://bucket.cos.example.com`.
    /// * Dropping a region the endpoint already implies keeps the read address.
    ///   Every S3-compatible vendor this catalog carries derives the signing
    ///   region from its regional endpoint, so an extra `region` on a
    ///   custom/vendor host only narrows its bucket inventory.
    ///
    /// `path_style` and `strict_tls` are never tolerated: they change the
    /// request shape (virtual-host vs path addressing) and the TLS verification
    /// of the same bytes.
    fn reads_the_same_as(&self, next: &Self) -> bool {
        if self.path_style != next.path_style || self.strict_tls != next.strict_tls {
            return false;
        }
        // Emptied region: the bytes resolve to the same place, because the
        // endpoint alone already addresses them. Filling a region in (or
        // replacing one with a different code) can change the signing region
        // and is treated as a different address.
        if next.region.is_none() && self.endpoint_url == next.endpoint_url {
            return true;
        }
        if self.region != next.region {
            return false;
        }
        if self.is_local_path {
            // A directory path is case-sensitive on every supported platform;
            // only redundant trailing separators are cosmetic.
            return strip_trailing_slashes(&self.endpoint_url)
                == strip_trailing_slashes(&next.endpoint_url);
        }
        normalize_s3_endpoint_authority(&self.endpoint_url)
            == normalize_s3_endpoint_authority(&next.endpoint_url)
    }
}

fn strip_trailing_slashes(value: &str) -> &str {
    value.trim_end_matches('/')
}

/// Lower-case an S3 endpoint and drop the trailing slash, so a case-only or
/// slash-only edit to the same host compares equal. Scheme and port are kept:
/// switching `http` for `https` or moving the port genuinely repoints the read.
fn normalize_s3_endpoint_authority(endpoint_url: &str) -> String {
    let value = strip_trailing_slashes(endpoint_url.trim());
    match value.split_once("://") {
        Some((scheme, remainder)) => format!(
            "{}://{}",
            scheme.to_ascii_lowercase(),
            remainder.to_ascii_lowercase()
        ),
        None => value.to_ascii_lowercase(),
    }
}

fn validate_endpoint_url(
    provider_kind: &DriveStorageProviderKind,
    raw: &str,
) -> Result<String, DriveServiceError> {
    let endpoint_url = raw.trim();
    if endpoint_url.is_empty() {
        return Err(DriveServiceError::Validation(
            "endpoint_url is required".to_string(),
        ));
    }
    if endpoint_url.chars().any(char::is_whitespace) {
        return Err(DriveServiceError::Validation(
            "endpoint_url must not contain whitespace".to_string(),
        ));
    }
    let lower = endpoint_url.to_ascii_lowercase();
    if matches!(provider_kind, DriveStorageProviderKind::LocalFilesystem) {
        let Some(path) = lower.strip_prefix("file://") else {
            return Err(DriveServiceError::Validation(
                "endpoint_url must use file scheme for local filesystem providers".to_string(),
            ));
        };
        if path.is_empty() {
            return Err(DriveServiceError::Validation(
                "endpoint_url must include a local filesystem path".to_string(),
            ));
        }
        // A tenant admin must not be able to point the local adapter at `/` (or
        // any host directory) and read/write files outside the Drive data root.
        // The allowed root is deployment-owned, not tenant-controlled.
        let raw_path = &endpoint_url[7..];
        if raw_path.contains('\\') || raw_path.contains('\0') {
            return Err(DriveServiceError::Validation(
                "endpoint_url contains an invalid local path".to_string(),
            ));
        }
        let allowed_root = local_storage_root();
        let allowed = normalize_absolute_path(&allowed_root)?;
        if allowed == "/" {
            return Err(DriveServiceError::Validation(
                "SDKWORK_DRIVE_LOCAL_STORAGE_ROOT must be a dedicated data directory, not the filesystem root"
                    .to_string(),
            ));
        }
        let requested = normalize_absolute_path(raw_path)?;
        let inside_root = requested == allowed
            || requested
                .strip_prefix(&allowed)
                .is_some_and(|suffix| suffix.starts_with('/'));
        if !inside_root {
            return Err(DriveServiceError::Validation(format!(
                "endpoint_url must stay inside the deployment local storage root ({allowed_root}); set SDKWORK_DRIVE_LOCAL_STORAGE_ROOT to a dedicated data directory"
            )));
        }
        return Ok(endpoint_url.to_string());
    }
    let Some(after_scheme) = lower
        .strip_prefix("https://")
        .or_else(|| lower.strip_prefix("http://"))
    else {
        return Err(DriveServiceError::Validation(
            "endpoint_url must use http or https scheme".to_string(),
        ));
    };
    let authority = after_scheme
        .split(['/', '?', '#'])
        .next()
        .unwrap_or_default();
    let host = if let Some(rest) = authority.strip_prefix('[') {
        rest.split(']').next().unwrap_or_default()
    } else {
        authority.split(':').next().unwrap_or_default()
    };
    if host.is_empty() || host.starts_with(':') || host.contains('@') {
        return Err(DriveServiceError::Validation(
            "endpoint_url must include a valid host".to_string(),
        ));
    }
    if storage_host_is_forbidden(host) {
        return Err(DriveServiceError::Validation(
            "endpoint_url must not target a cloud metadata or link-local address".to_string(),
        ));
    }
    if lower.starts_with("http://") && !storage_host_is_private(host) {
        return Err(DriveServiceError::Validation(
            "endpoint_url must use https for public hosts; plain http is only allowed for loopback, private, or single-label service hosts"
                .to_string(),
        ));
    }
    Ok(endpoint_url.to_string())
}

fn storage_host_is_private(host: &str) -> bool {
    let normalized = host.trim().trim_matches('.').to_ascii_lowercase();
    if normalized == "localhost" || normalized.ends_with(".local") || !normalized.contains('.') {
        return true;
    }
    match normalized.parse::<std::net::IpAddr>() {
        Ok(std::net::IpAddr::V4(address)) => address.is_loopback() || address.is_private(),
        Ok(std::net::IpAddr::V6(address)) => {
            address.is_loopback()
                || address.is_unique_local()
                || address
                    .to_ipv4_mapped()
                    .is_some_and(|mapped| mapped.is_loopback() || mapped.is_private())
        }
        Err(_) => false,
    }
}

/// Reject the addresses cloud SDKs are most often abused to reach through a
/// tenant-controlled endpoint. Private and loopback hosts remain allowed so
/// self-hosted MinIO/object stores keep working; a SaaS deployment still needs
/// egress policy for DNS rebinding and internal service exposure.
fn storage_host_is_forbidden(host: &str) -> bool {
    let normalized = host.trim().trim_matches('.').to_ascii_lowercase();
    if matches!(
        normalized.as_str(),
        "metadata"
            | "metadata.google.internal"
            | "instance-data"
            | "instance-data.ec2.internal"
            | "100.100.100.200"
            | "169.254.169.254"
            | "fd00:ec2::254"
    ) {
        return true;
    }
    match normalized.parse::<std::net::IpAddr>() {
        Ok(std::net::IpAddr::V4(address)) => {
            address.is_link_local() || address.is_unspecified() || address.is_multicast()
        }
        Ok(std::net::IpAddr::V6(address)) => {
            address.to_ipv4_mapped().is_some_and(|mapped| {
                mapped.is_link_local() || mapped.is_unspecified() || mapped.is_multicast()
            }) || address.is_unicast_link_local()
                || address.is_unspecified()
                || address.is_multicast()
        }
        Err(_) => false,
    }
}

fn validate_strict_tls_endpoint(
    strict_tls: bool,
    endpoint_url: &str,
) -> Result<(), DriveServiceError> {
    if strict_tls
        && endpoint_url
            .trim()
            .to_ascii_lowercase()
            .starts_with("http://")
    {
        return Err(DriveServiceError::Validation(
            "strict_tls=true requires an https endpoint".to_string(),
        ));
    }
    Ok(())
}

fn validate_bucket_name(
    provider_kind: &DriveStorageProviderKind,
    raw: &str,
) -> Result<String, DriveServiceError> {
    let bucket = raw.trim();
    if bucket.is_empty() {
        return Err(DriveServiceError::Validation(
            "bucket is required".to_string(),
        ));
    }
    if matches!(provider_kind, DriveStorageProviderKind::LocalFilesystem) {
        return validate_local_bucket_name(bucket);
    }
    validate_object_store_bucket_name(bucket)
}

fn validate_local_bucket_name(bucket: &str) -> Result<String, DriveServiceError> {
    if bucket.len() > 255 {
        return Err(DriveServiceError::Validation(
            "bucket must be at most 255 characters".to_string(),
        ));
    }
    if bucket.starts_with(['/', '\\']) || bucket.ends_with(['/', '\\']) {
        return Err(DriveServiceError::Validation(
            "bucket must not be a path".to_string(),
        ));
    }
    if !bucket
        .chars()
        .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '.' | '_' | '-'))
    {
        return Err(DriveServiceError::Validation(
            "bucket may only contain ASCII letters, digits, dot, underscore, or hyphen".to_string(),
        ));
    }
    Ok(bucket.to_string())
}

fn validate_object_store_bucket_name(bucket: &str) -> Result<String, DriveServiceError> {
    const RESERVED_PREFIXES: [&str; 2] = ["xn--", "sthree-"];
    const RESERVED_SUFFIXES: [&str; 4] = ["-s3alias", "--ol-s3", ".mrap", "--x-s3"];

    if !(3..=63).contains(&bucket.len()) {
        return Err(DriveServiceError::Validation(
            "bucket must be between 3 and 63 characters for object storage providers".to_string(),
        ));
    }
    if !bucket.bytes().all(|byte| {
        byte.is_ascii_lowercase() || byte.is_ascii_digit() || matches!(byte, b'.' | b'-')
    }) {
        return Err(DriveServiceError::Validation(
            "bucket may only contain lowercase ASCII letters, digits, dot, or hyphen for object storage providers".to_string(),
        ));
    }
    let starts_with_alnum = bucket
        .bytes()
        .next()
        .is_some_and(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit());
    let ends_with_alnum = bucket
        .bytes()
        .last()
        .is_some_and(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit());
    if !starts_with_alnum || !ends_with_alnum {
        return Err(DriveServiceError::Validation(
            "bucket must start and end with a letter or digit for object storage providers"
                .to_string(),
        ));
    }
    if bucket.contains("..") {
        return Err(DriveServiceError::Validation(
            "bucket must not contain adjacent dots for object storage providers".to_string(),
        ));
    }
    if bucket.contains(".-") || bucket.contains("-.") {
        return Err(DriveServiceError::Validation(
            "bucket must not contain dot-hyphen adjacency for object storage providers".to_string(),
        ));
    }
    if is_ipv4_address_like(bucket) {
        return Err(DriveServiceError::Validation(
            "bucket must not be formatted as an IPv4 address for object storage providers"
                .to_string(),
        ));
    }
    if RESERVED_PREFIXES
        .iter()
        .any(|prefix| bucket.starts_with(prefix))
        || RESERVED_SUFFIXES
            .iter()
            .any(|suffix| bucket.ends_with(suffix))
    {
        return Err(DriveServiceError::Validation(
            "bucket uses a reserved S3 bucket name affix".to_string(),
        ));
    }
    Ok(bucket.to_string())
}

fn is_ipv4_address_like(bucket: &str) -> bool {
    let mut parts = bucket.split('.');
    let mut count = 0;
    for part in &mut parts {
        count += 1;
        if part.is_empty() || part.len() > 3 || !part.bytes().all(|byte| byte.is_ascii_digit()) {
            return false;
        }
        if part.parse::<u8>().is_err() {
            return false;
        }
    }
    count == 4
}

fn is_supported_credential_ref(raw: &str) -> bool {
    ["env:", "secret:", "kms:", "vault:", "plain:"]
        .iter()
        .any(|prefix| raw.starts_with(prefix))
}

/// A masked credential reference (for example `env:***`) is the API's
/// redacted projection of a stored credential and is never storable input.
fn is_masked_credential_ref(raw: &str) -> bool {
    raw == "***" || raw.ends_with(":***")
}

fn validate_credential_ref(raw: &str) -> Result<(), DriveServiceError> {
    let trimmed = raw.trim();
    // `env:` is accepted only so the rejection below can name it explicitly. A
    // storage credential that lives in the process environment is not a
    // tenancy-scoped secret: this gateway serves many tenants, the console
    // cannot rotate a container variable, and a blank variable used to degrade
    // into a vendor `AccessDenied` at request time. Providers bind a provider
    // account instead, whose key pair is sealed in the account center.
    if trimmed.starts_with("env:") {
        return Err(DriveServiceError::Validation(
            "credential_ref must not use env:: the process environment is not a tenant-scoped \
             credential store; bind a provider account so the key pair is sealed in the account \
             center and resolved per request"
                .to_string(),
        ));
    }
    if !is_supported_credential_ref(trimmed) {
        return Err(DriveServiceError::Validation(
            "credential_ref must start with secret:, kms:, vault:, or plain:".to_string(),
        ));
    }
    if trimmed.starts_with("plain:") && !allows_plain_credential_refs() {
        return Err(DriveServiceError::Validation(
            "plain credential_ref is not allowed in production runtime; use secret:, kms:, or \
             vault:, or bind a provider account"
                .to_string(),
        ));
    }
    Ok(())
}

fn capabilities_for_provider(provider: &DriveStorageProvider) -> StorageProviderCapabilities {
    // Branch on "is this an S3-compatible store at all" rather than listing
    // every vendor: the capability answer is a property of the protocol, not of
    // the vendor, so a newly catalogued vendor inherits it automatically
    // instead of silently reporting itself incapable.
    if provider.provider_kind.is_s3_compatible() {
        // The *lists*, though, are a vendor property: each store names its own
        // encryption tokens and tiers, so they come from the contract's vendor
        // table. One shared generic list here is what used to put Aliyun's
        // `KMS`/`Standard` out of reach and offer Tencent AWS's `aws:kms`.
        let sse_modes = provider
            .provider_kind
            .supported_sse_modes()
            .iter()
            .map(|mode| (*mode).to_string())
            .collect::<Vec<_>>();
        let storage_classes = provider
            .provider_kind
            .supported_storage_classes()
            .iter()
            .map(|class| (*class).to_string())
            .collect::<Vec<_>>();
        let bucket_cors = provider.provider_kind.bucket_cors_api_support();
        return StorageProviderCapabilities {
            provider_id: provider.id.clone(),
            provider_kind: provider.provider_kind.as_str().to_string(),
            supports_multipart_upload: true,
            supports_presigned_upload_part: true,
            supports_presigned_download: true,
            supports_server_side_encryption: !sse_modes.is_empty(),
            supports_storage_class: !storage_classes.is_empty(),
            supports_credential_rotation: true,
            supports_bucket_cors: bucket_cors.supported,
            bucket_cors_max_rules: bucket_cors.max_rules,
            supported_server_side_encryption_modes: sse_modes,
            supported_storage_classes: storage_classes,
        };
    }
    StorageProviderCapabilities {
        provider_id: provider.id.clone(),
        provider_kind: provider.provider_kind.as_str().to_string(),
        supports_multipart_upload: false,
        supports_presigned_upload_part: false,
        supports_presigned_download: false,
        supports_server_side_encryption: false,
        supports_storage_class: false,
        supports_credential_rotation: false,
        supports_bucket_cors: false,
        bucket_cors_max_rules: 0,
        supported_server_side_encryption_modes: Vec::new(),
        supported_storage_classes: Vec::new(),
    }
}

/// Ensures one space resolves to a storage provider for new object versions.
///
/// The uploader resolves a provider through `dr_drive_storage_provider_binding`
/// (space -> space_type -> tenant), so a sibling module that creates a space and
/// seeds a provider directly must also mount the provider on that space. The
/// binding is idempotent and stays inside the Drive-owned table.
pub async fn ensure_space_storage_provider_binding(
    pool: &PgPool,
    tenant_id: &str,
    space_id: &str,
    provider_id: &str,
    storage_root_prefix: &str,
    operator_id: &str,
) -> Result<(), DriveServiceError> {
    let binding_id = format!("binding-{provider_id}-{space_id}");
    sqlx::query(
        "INSERT INTO dr_drive_storage_provider_binding
         (id, tenant_id, space_id, provider_id, binding_scope, purpose,
          storage_root_prefix, lifecycle_status, version, created_by, updated_by)
         VALUES ($1, $2, $3, $4, 'space', 'primary', $5, 'active', 1, $6, $6)
         ON CONFLICT (id) DO UPDATE
         SET provider_id = EXCLUDED.provider_id,
             storage_root_prefix = EXCLUDED.storage_root_prefix,
             lifecycle_status = 'active',
             version = dr_drive_storage_provider_binding.version + 1,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()",
    )
    .bind(binding_id)
    .bind(tenant_id)
    .bind(space_id)
    .bind(provider_id)
    .bind(storage_root_prefix)
    .bind(operator_id)
    .execute(pool)
    .await
    .map_err(|error| {
        DriveServiceError::Internal(format!("ensure storage provider binding failed: {error}"))
    })?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{
        local_storage_root, normalize_absolute_path, storage_host_is_forbidden,
        validate_endpoint_url,
    };
    use crate::domain::storage_provider::DriveStorageProviderKind;

    #[test]
    fn local_endpoint_must_stay_inside_the_deployment_root() {
        let root = local_storage_root();
        let kind = DriveStorageProviderKind::LocalFilesystem;
        assert!(
            validate_endpoint_url(&kind, &format!("file://{root}/drive")).is_ok(),
            "the deployment data root must be accepted"
        );
        assert!(validate_endpoint_url(&kind, "file:///etc").is_err());
        assert!(validate_endpoint_url(&kind, "file:///var/lib/sdkwork-drive/../../etc").is_err());
    }

    #[test]
    fn cloud_endpoint_rejects_link_local_metadata_hosts() {
        let kind = DriveStorageProviderKind::S3Compatible;
        assert!(validate_endpoint_url(&kind, "https://169.254.169.254").is_err());
        assert!(validate_endpoint_url(&kind, "http://metadata.google.internal").is_err());
        assert!(validate_endpoint_url(&kind, "http://127.0.0.1:9000").is_ok());
        assert!(validate_endpoint_url(&kind, "http://minio:9000").is_ok());
        assert!(validate_endpoint_url(&kind, "http://s3.example.com").is_err());
        assert!(validate_endpoint_url(&kind, "https://s3.example.com").is_ok());
    }

    #[test]
    fn local_path_normalization_stays_within_the_root() {
        assert_eq!(
            normalize_absolute_path("/var/lib/sdkwork-drive/a/./b/../c").expect("normalizes"),
            "/var/lib/sdkwork-drive/a/c"
        );
        assert_eq!(
            normalize_absolute_path("/var/lib/sdkwork-drive/../../etc").expect("normalizes"),
            "/var/etc"
        );
        assert!(normalize_absolute_path("/../etc").is_err());
        assert!(normalize_absolute_path("relative/path").is_err());
    }

    #[test]
    fn storage_endpoint_rejects_cloud_metadata_addresses() {
        assert!(storage_host_is_forbidden("169.254.169.254"));
        assert!(storage_host_is_forbidden("fd00:ec2::254"));
        assert!(storage_host_is_forbidden("metadata.google.internal"));
        assert!(storage_host_is_forbidden("100.100.100.200"));
        assert!(!storage_host_is_forbidden("127.0.0.1"));
        assert!(!storage_host_is_forbidden("10.0.0.5"));
        assert!(!storage_host_is_forbidden("s3.example.com"));
    }
}
