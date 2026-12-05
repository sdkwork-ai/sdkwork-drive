use sdkwork_drive_workspace_service::application::storage_provider_service::{
    CreateStorageProviderCommand, DeleteStorageProviderCommand, DriveStorageProviderService,
    GetStorageProviderCommand, ListStorageProvidersCommand, RotateStorageProviderCredentialCommand,
    SetStorageProviderStatusCommand, StorageProviderCapabilitiesCommand,
    TestStorageProviderCommand, UpdateStorageProviderCommand,
};
use sdkwork_drive_workspace_service::domain::storage_provider::DriveStorageProviderKind;
use sdkwork_drive_workspace_service::infrastructure::sql::storage_provider_store::SqlStorageProviderStore;
use sdkwork_drive_workspace_service::ports::storage_provider_store::{
    DriveStorageProviderLookup, DriveStorageProviderStore,
};
use sdkwork_drive_workspace_service::DriveServiceError;

#[tokio::test]
async fn create_and_list_storage_providers_with_status_filter() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));

    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-001".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Provider 001".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: Some("AES256".to_string()),
            default_storage_class: Some("STANDARD".to_string()),
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("active provider should be created");
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-002".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Provider 002".to_string(),
            endpoint_url: "https://s3-alt.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket-alt".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: Some("STANDARD_IA".to_string()),
            status: Some("disabled".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("disabled provider should be created");

    let all_items = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage".to_string(),
            provider_kind: None,
            status: None,
            offset: 0,
            limit: 201,
        })
        .await
        .expect("list all providers should succeed");
    assert_eq!(all_items.len(), 2);

    let active_items = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage".to_string(),
            provider_kind: None,
            status: Some("active".to_string()),
            offset: 0,
            limit: 201,
        })
        .await
        .expect("list active providers should succeed");
    assert_eq!(active_items.len(), 1);
    assert_eq!(active_items[0].id, "provider-001");
}

/// The provider-kind filter is a store predicate, so the window is selected
/// from the filtered set instead of the filter being applied to one window.
///
/// The regression this pins down: the console's "Tencent COS" option returned an
/// empty page because the row was on the next page of an *unfiltered* list.
#[tokio::test]
async fn list_storage_providers_filters_by_kind_inside_the_window() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    for (id, provider_kind, status) in [
        (
            "provider-001",
            DriveStorageProviderKind::S3Compatible,
            "active",
        ),
        (
            "provider-002",
            DriveStorageProviderKind::S3Compatible,
            "disabled",
        ),
        (
            "provider-003",
            DriveStorageProviderKind::TencentCos,
            "active",
        ),
        (
            "provider-004",
            DriveStorageProviderKind::Custom("custom:acme".to_string()),
            "active",
        ),
    ] {
        service
            .create_storage_provider(CreateStorageProviderCommand {
                id: id.to_string(),
                tenant_id: "tenant-storage-kind".to_string(),
                provider_account_id: None,
                provider_kind,
                name: format!("Provider {id}"),
                endpoint_url: "https://s3.example.com".to_string(),
                region: Some("us-east-1".to_string()),
                bucket: format!("bucket-{id}"),
                path_style: Some(true),
                strict_tls: None,
                credential_ref: None,
                server_side_encryption_mode: None,
                default_storage_class: None,
                status: Some(status.to_string()),
                operator_id: "admin-001".to_string(),
            })
            .await
            .expect("provider should be created");
    }

    let cos_items = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage-kind".to_string(),
            provider_kind: Some("tencent_cos".to_string()),
            status: None,
            offset: 0,
            limit: 201,
        })
        .await
        .expect("list by kind should succeed");
    assert_eq!(cos_items.len(), 1);
    assert_eq!(cos_items[0].id, "provider-003");

    // Storage lower-cases every kind, so the filter has to answer the same way
    // for an operator-typed value.
    let mixed_case_items = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage-kind".to_string(),
            provider_kind: Some("Tencent_COS".to_string()),
            status: None,
            offset: 0,
            limit: 201,
        })
        .await
        .expect("list by mixed-case kind should succeed");
    assert_eq!(mixed_case_items.len(), 1);
    assert_eq!(mixed_case_items[0].id, "provider-003");

    // `custom` is the family: it covers every `custom:<vendor>` row.
    let custom_items = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage-kind".to_string(),
            provider_kind: Some("custom".to_string()),
            status: None,
            offset: 0,
            limit: 201,
        })
        .await
        .expect("list by custom family should succeed");
    assert_eq!(custom_items.len(), 1);
    assert_eq!(custom_items[0].id, "provider-004");

    // The window is taken from the filtered set: two S3 rows exist, and each
    // half of the window holds one of them.
    let first_s3 = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage-kind".to_string(),
            provider_kind: Some("s3_compatible".to_string()),
            status: None,
            offset: 0,
            limit: 1,
        })
        .await
        .expect("first filtered window should succeed");
    assert_eq!(first_s3.len(), 1);
    assert_eq!(first_s3[0].id, "provider-001");

    let second_s3 = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage-kind".to_string(),
            provider_kind: Some("s3_compatible".to_string()),
            status: None,
            offset: 1,
            limit: 1,
        })
        .await
        .expect("second filtered window should succeed");
    assert_eq!(second_s3.len(), 1);
    assert_eq!(second_s3[0].id, "provider-002");

    // Kind and status are independent predicates.
    let active_s3 = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage-kind".to_string(),
            provider_kind: Some("s3_compatible".to_string()),
            status: Some("active".to_string()),
            offset: 0,
            limit: 201,
        })
        .await
        .expect("kind and status filter should succeed");
    assert_eq!(active_s3.len(), 1);
    assert_eq!(active_s3[0].id, "provider-001");

    // An unknown kind selects nothing rather than failing.
    let unknown = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage-kind".to_string(),
            provider_kind: Some("not-a-kind".to_string()),
            status: None,
            offset: 0,
            limit: 201,
        })
        .await
        .expect("unknown kind should list nothing");
    assert!(unknown.is_empty());

    // A blank filter is not a filter.
    let blank = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage-kind".to_string(),
            provider_kind: Some("   ".to_string()),
            status: None,
            offset: 0,
            limit: 201,
        })
        .await
        .expect("blank kind filter should list everything");
    assert_eq!(blank.len(), 4);
}

#[tokio::test]
async fn create_storage_provider_rejects_duplicate_id() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    let command = CreateStorageProviderCommand {
        id: "provider-duplicate".to_string(),
        tenant_id: "tenant-storage".to_string(),
        provider_account_id: None,
        provider_kind: DriveStorageProviderKind::S3Compatible,
        name: "Provider Duplicate".to_string(),
        endpoint_url: "https://s3.example.com".to_string(),
        region: Some("us-east-1".to_string()),
        bucket: "drive-bucket".to_string(),
        path_style: Some(true),
        strict_tls: None,
        credential_ref: None,
        server_side_encryption_mode: None,
        default_storage_class: None,
        status: Some("active".to_string()),
        operator_id: "admin-001".to_string(),
    };

    service
        .create_storage_provider(command.clone())
        .await
        .expect("first provider should be created");

    let error = service
        .create_storage_provider(command)
        .await
        .expect_err("duplicate provider id should be rejected");

    assert_eq!(
        error,
        DriveServiceError::Conflict("storage provider already exists".to_string())
    );
}

#[tokio::test]
async fn update_test_and_delete_storage_provider_flow() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-001".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Provider 001".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("provider should be created");

    let updated = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-001".to_string(),
            provider_account_id: None,
            name: Some("Provider 001 Updated".to_string()),
            endpoint_url: Some("https://s3-updated.example.com".to_string()),
            region: Some("us-west-2".to_string()),
            bucket: Some("drive-bucket-updated".to_string()),
            path_style: Some(false),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: Some("aws:kms".to_string()),
            default_storage_class: Some("INTELLIGENT_TIERING".to_string()),
            status: Some("disabled".to_string()),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("provider should be updated");
    assert_eq!(updated.status, "disabled");
    assert_eq!(updated.endpoint_url, "https://s3-updated.example.com");
    assert_eq!(updated.name, "Provider 001 Updated");
    assert_eq!(updated.region.as_deref(), Some("us-west-2"));
    assert!(!updated.path_style);
    assert_eq!(
        updated.server_side_encryption_mode.as_deref(),
        Some("aws:kms")
    );
    assert_eq!(
        updated.default_storage_class.as_deref(),
        Some("INTELLIGENT_TIERING")
    );

    let tested = service
        .test_storage_provider(TestStorageProviderCommand {
            provider_id: "provider-001".to_string(),
        })
        .await
        .expect("provider should be testable");
    assert!(tested.reachable);

    let deleted = service
        .delete_storage_provider(DeleteStorageProviderCommand {
            provider_id: "provider-001".to_string(),
            operator_id: "admin-003".to_string(),
        })
        .await
        .expect("provider should be deleted");
    assert!(deleted.deleted);

    let all_items = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage".to_string(),
            provider_kind: None,
            status: None,
            offset: 0,
            limit: 201,
        })
        .await
        .expect("list should succeed");
    assert_eq!(all_items.len(), 1);
    assert_eq!(all_items[0].status, "deleted");

    let deleted_items = service
        .list_storage_providers(ListStorageProvidersCommand {
            tenant_id: "tenant-storage".to_string(),
            provider_kind: None,
            status: Some("deleted".to_string()),
            offset: 0,
            limit: 201,
        })
        .await
        .expect("deleted list should succeed");
    assert_eq!(deleted_items.len(), 1);
    assert_eq!(deleted_items[0].id, "provider-001");
}

#[tokio::test]
async fn delete_storage_provider_rejects_active_provider_bindings() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool.clone()));
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-bound-active".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Provider Bound Active".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("provider should be created");

    sqlx::query(
        "INSERT INTO dr_drive_storage_provider_binding (
            id, tenant_id, space_id, provider_id, binding_scope, purpose,
            storage_root_prefix, lifecycle_status, version, created_by, updated_by
        ) VALUES (
            'default:tenant:tenant-bound-active',
            'tenant-bound-active', NULL,
            'provider-bound-active', 'tenant', 'primary',
            'sdkwork-drive/v1/tenants/tenant-bound-active',
            'active', 1, 'admin-001', 'admin-001'
        )",
    )
    .execute(&pool)
    .await
    .expect("active provider binding should be seeded");

    let delete_error = service
        .delete_storage_provider(DeleteStorageProviderCommand {
            provider_id: "provider-bound-active".to_string(),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect_err("provider with active bindings must not be deleted");
    assert_eq!(
        delete_error,
        DriveServiceError::Conflict(
            "storage provider has active bindings; remove or disable bindings before deletion"
                .to_string()
        )
    );

    let provider = service
        .get_storage_provider(GetStorageProviderCommand {
            provider_id: "provider-bound-active".to_string(),
        })
        .await
        .expect("provider should still be readable");
    assert_eq!(provider.status, "active");
}

#[tokio::test]
async fn storage_provider_service_rejects_deleted_status_when_active_bindings_exist() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool.clone()));
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-status-bound".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Provider Status Bound".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("provider should be created");

    sqlx::query(
        "INSERT INTO dr_drive_storage_provider_binding (
            id, tenant_id, space_id, provider_id, binding_scope, purpose,
            storage_root_prefix, lifecycle_status, version, created_by, updated_by
        ) VALUES (
            'default:tenant:tenant-status-bound',
            'tenant-status-bound', NULL,
            'provider-status-bound', 'tenant', 'primary',
            'sdkwork-drive/v1/tenants/tenant-status-bound',
            'active', 1, 'admin-001', 'admin-001'
        )",
    )
    .execute(&pool)
    .await
    .expect("active provider binding should be seeded");

    let update_error = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-status-bound".to_string(),
            provider_account_id: None,
            name: None,
            endpoint_url: None,
            region: None,
            bucket: None,
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("deleted".to_string()),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect_err("update to deleted must reject active bindings");
    assert_eq!(
        update_error,
        DriveServiceError::Conflict(
            "storage provider has active bindings; remove or disable bindings before deletion"
                .to_string()
        )
    );

    let status_error = service
        .set_storage_provider_status(SetStorageProviderStatusCommand {
            provider_id: "provider-status-bound".to_string(),
            status: "deleted".to_string(),
            operator_id: "admin-003".to_string(),
        })
        .await
        .expect_err("status change to deleted must reject active bindings");
    assert_eq!(
        status_error,
        DriveServiceError::Conflict(
            "storage provider has active bindings; remove or disable bindings before deletion"
                .to_string()
        )
    );

    let provider = service
        .get_storage_provider(GetStorageProviderCommand {
            provider_id: "provider-status-bound".to_string(),
        })
        .await
        .expect("provider should still be readable");
    assert_eq!(provider.status, "active");
}

#[tokio::test]
async fn storage_provider_service_rejects_reactivating_deleted_provider() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-deleted-terminal".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Provider Deleted Terminal".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("provider should be created");
    service
        .delete_storage_provider(DeleteStorageProviderCommand {
            provider_id: "provider-deleted-terminal".to_string(),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("unbound provider should be deleted");

    let update_error = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-deleted-terminal".to_string(),
            provider_account_id: None,
            name: None,
            endpoint_url: None,
            region: None,
            bucket: None,
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-003".to_string(),
        })
        .await
        .expect_err("update must not reactivate deleted providers");
    assert_eq!(
        update_error,
        DriveServiceError::Conflict(
            "deleted storage provider cannot be reactivated; create a new provider".to_string()
        )
    );

    let status_error = service
        .set_storage_provider_status(SetStorageProviderStatusCommand {
            provider_id: "provider-deleted-terminal".to_string(),
            status: "active".to_string(),
            operator_id: "admin-004".to_string(),
        })
        .await
        .expect_err("status change must not reactivate deleted providers");
    assert_eq!(
        status_error,
        DriveServiceError::Conflict(
            "deleted storage provider cannot be reactivated; create a new provider".to_string()
        )
    );

    let provider = service
        .get_storage_provider(GetStorageProviderCommand {
            provider_id: "provider-deleted-terminal".to_string(),
        })
        .await
        .expect("provider should still be readable");
    assert_eq!(provider.status, "deleted");
}

#[tokio::test]
async fn storage_provider_service_rejects_rotating_credentials_for_deleted_provider() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-deleted-credential".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Provider Deleted Credential".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: Some("plain:access:secret".to_string()),
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("provider should be created");
    service
        .delete_storage_provider(DeleteStorageProviderCommand {
            provider_id: "provider-deleted-credential".to_string(),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("unbound provider should be deleted");

    let error = service
        .rotate_storage_provider_credential(RotateStorageProviderCredentialCommand {
            provider_id: "provider-deleted-credential".to_string(),
            credential_ref: "plain:new-access:new-secret".to_string(),
            operator_id: "admin-003".to_string(),
        })
        .await
        .expect_err("deleted providers must not accept credential rotation");
    assert_eq!(
        error,
        DriveServiceError::Conflict(
            "deleted storage provider cannot be modified; create a new provider".to_string()
        )
    );

    let provider = service
        .get_storage_provider(GetStorageProviderCommand {
            provider_id: "provider-deleted-credential".to_string(),
        })
        .await
        .expect("provider should still be readable");
    assert_eq!(provider.status, "deleted");
    assert_eq!(
        provider.credential_ref.as_deref(),
        Some("plain:access:secret")
    );
}

#[tokio::test]
async fn storage_provider_service_allows_location_corrections_when_active_bindings_exist() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool.clone()));
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-location-bound".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Provider Location Bound".to_string(),
            endpoint_url: "http://127.0.0.1:9000".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: Some(false),
            credential_ref: Some("plain:access:secret".to_string()),
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("provider should be created");

    sqlx::query(
        "INSERT INTO dr_drive_storage_provider_binding (
            id, tenant_id, space_id, provider_id, binding_scope, purpose,
            storage_root_prefix, lifecycle_status, version, created_by, updated_by
        ) VALUES (
            'default:tenant:tenant-location-bound',
            'tenant-location-bound', NULL,
            'provider-location-bound', 'tenant', 'primary',
            'sdkwork-drive/v1/tenants/tenant-location-bound',
            'active', 1, 'admin-001', 'admin-001'
        )",
    )
    .execute(&pool)
    .await
    .expect("active provider binding should be seeded");

    // A binding is a routing rule, not a lock on the configuration: an operator
    // who mistyped the region must be able to correct it while the provider is
    // the tenant's routing target and still holds no bytes. Every access-path
    // field is therefore free to change on a provider with zero stored objects.
    for (field_name, patch) in [
        (
            "endpoint_url",
            UpdateStorageProviderCommand {
                provider_id: "provider-location-bound".to_string(),
                provider_account_id: None,
                name: None,
                endpoint_url: Some("http://127.0.0.1:9001".to_string()),
                region: None,
                bucket: None,
                path_style: None,
                strict_tls: None,
                credential_ref: None,
                server_side_encryption_mode: None,
                default_storage_class: None,
                status: None,
                operator_id: "admin-002".to_string(),
            },
        ),
        (
            "region",
            UpdateStorageProviderCommand {
                provider_id: "provider-location-bound".to_string(),
                provider_account_id: None,
                name: None,
                endpoint_url: None,
                region: Some("us-west-2".to_string()),
                bucket: None,
                path_style: None,
                strict_tls: None,
                credential_ref: None,
                server_side_encryption_mode: None,
                default_storage_class: None,
                status: None,
                operator_id: "admin-002".to_string(),
            },
        ),
        (
            "path_style",
            UpdateStorageProviderCommand {
                provider_id: "provider-location-bound".to_string(),
                provider_account_id: None,
                name: None,
                endpoint_url: None,
                region: None,
                bucket: None,
                path_style: Some(false),
                strict_tls: None,
                credential_ref: None,
                server_side_encryption_mode: None,
                default_storage_class: None,
                status: None,
                operator_id: "admin-002".to_string(),
            },
        ),
        (
            "strict_tls",
            UpdateStorageProviderCommand {
                provider_id: "provider-location-bound".to_string(),
                provider_account_id: None,
                name: None,
                // TLS is only meaningful on a TLS endpoint: the provider was
                // created with `http://127.0.0.1:9000`, and `strict_tls=true`
                // on a plaintext endpoint is correctly rejected as a validation
                // error. Moving the endpoint and the flag together is what an
                // operator actually does.
                endpoint_url: Some("https://storage.example.com".to_string()),
                region: None,
                bucket: None,
                path_style: None,
                strict_tls: Some(true),
                credential_ref: None,
                server_side_encryption_mode: None,
                default_storage_class: None,
                status: None,
                operator_id: "admin-002".to_string(),
            },
        ),
    ] {
        let corrected = service
            .update_storage_provider(patch)
            .await
            .unwrap_or_else(|error| {
                panic!("{field_name} must stay correctable while no objects rely on it: {error:?}")
            });
        assert_eq!(corrected.id, "provider-location-bound");
    }

    // The rejection that remains is about stored bytes, not about bindings:
    // once objects live on the provider, repointing the read address would
    // strand them, so it must fail with a message that names the remedy.
    // The object row carries a node foreign key and the node carries a space
    // foreign key, so both rows have to exist before the object is inserted.
    sqlx::query(
        "INSERT INTO dr_drive_space (
             id, tenant_id, owner_subject_type, owner_subject_id, space_type,
             display_name, lifecycle_status, version, created_by, updated_by
         ) VALUES (
             'space-bound-object', 'tenant-storage', 'user', 'admin-002', 'personal',
             'Bound Object Space', 'active', 1, 'admin-002', 'admin-002'
         )",
    )
    .execute(&pool)
    .await
    .expect("stored space should be seeded");
    sqlx::query(
        "INSERT INTO dr_drive_node (
             id, tenant_id, space_id, space_type, node_type, node_name,
             content_state, head_content_type, head_content_type_group,
             head_content_length, head_version_no, head_checksum_sha256_hex,
             lifecycle_status, version, created_by, updated_by
         ) VALUES (
             'node-bound-object', 'tenant-storage', 'space-bound-object', 'personal',
             'file', 'one.bin', 'ready', 'application/octet-stream', 'binary',
             16, 1,
             'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
             'active', 1, 'admin-002', 'admin-002'
         )",
    )
    .execute(&pool)
    .await
    .expect("stored file node should be seeded");
    sqlx::query(
        "INSERT INTO dr_drive_storage_object (
             id, tenant_id, node_id, version_no, storage_provider_id, bucket, object_key,
             content_type, content_length, checksum_sha256_hex,
             lifecycle_status, created_by, updated_by
         ) VALUES (
             'provider-location-bound-object', 'tenant-storage', 'node-bound-object', 1,
             'provider-location-bound', 'drive-bucket-new', 'objects/one.bin',
             'application/octet-stream', 16,
             'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
             'active', 'admin-002', 'admin-002'
         )",
    )
    .execute(&pool)
    .await
    .expect("stored object should be seeded");

    let repoint_error = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-location-bound".to_string(),
            provider_account_id: None,
            name: None,
            endpoint_url: None,
            region: Some("eu-central-1".to_string()),
            bucket: None,
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: None,
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect_err(
            "repointing the read address must be refused while objects still resolve through it",
        );
    // The message names the field the bytes actually follow. By this point the
    // earlier corrections in this test already moved the endpoint, so the only
    // remaining difference here is the region — and the region is exactly what
    // the S3 adapter signs with and derives the bucket endpoint from.
    assert!(
        matches!(&repoint_error, DriveServiceError::Conflict(message)
            if message.contains("cannot be changed")
                && message.contains("1 object(s)")
                && message.contains("migrate")),
        "unexpected error: {repoint_error:?}"
    );

    let bucket_switched = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-location-bound".to_string(),
            provider_account_id: None,
            name: None,
            endpoint_url: None,
            region: None,
            bucket: Some("drive-bucket-new".to_string()),
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: None,
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("the configured bucket must stay switchable while bindings are active");
    assert_eq!(bucket_switched.bucket, "drive-bucket-new");

    let updated = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-location-bound".to_string(),
            provider_account_id: None,
            name: Some("Provider Location Bound Renamed".to_string()),
            endpoint_url: None,
            region: None,
            bucket: None,
            path_style: None,
            strict_tls: None,
            credential_ref: Some("plain:new-access:new-secret".to_string()),
            server_side_encryption_mode: Some("AES256".to_string()),
            default_storage_class: Some("STANDARD".to_string()),
            status: None,
            operator_id: "admin-003".to_string(),
        })
        .await
        .expect("non-location provider fields should remain updateable");
    assert_eq!(updated.name, "Provider Location Bound Renamed");
    assert_eq!(
        updated.credential_ref.as_deref(),
        Some("plain:new-access:new-secret")
    );
    // The correction loop above legitimately moved the endpoint to its https
    // form; this assertion guards that the later edits did not disturb it.
    assert_eq!(updated.endpoint_url, "https://storage.example.com");
    assert_eq!(updated.bucket, "drive-bucket-new");
    // Path style was flipped to virtual-host by the correction loop; the later
    // edits must not have reverted it.
    assert!(!updated.path_style);
    // `strict_tls` was raised with the https endpoint and must stay raised.
    assert!(updated.strict_tls);
}

/// A provider that still holds bytes must refuse every address change, and each
/// refusal has to name the field so the operator knows what to migrate away
/// from. This is the guard that replaces the old "any active binding freezes the
/// configuration" rule, so it is asserted field by field on a clean provider.
#[tokio::test]
async fn storage_provider_service_rejects_address_changes_while_objects_remain() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool.clone()));
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-address-occupied".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Provider Address Occupied".to_string(),
            endpoint_url: "https://storage.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: Some(true),
            credential_ref: Some("plain:access:secret".to_string()),
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("provider should be created");

    sqlx::query(
        "INSERT INTO dr_drive_space (
             id, tenant_id, owner_subject_type, owner_subject_id, space_type,
             display_name, lifecycle_status, version, created_by, updated_by
         ) VALUES (
             'space-address-occupied', 'tenant-storage', 'user', 'admin-002', 'personal',
             'Address Occupied Space', 'active', 1, 'admin-002', 'admin-002'
         )",
    )
    .execute(&pool)
    .await
    .expect("stored space should be seeded");
    sqlx::query(
        "INSERT INTO dr_drive_node (
             id, tenant_id, space_id, space_type, node_type, node_name,
             content_state, head_content_type, head_content_type_group,
             head_content_length, head_version_no, head_checksum_sha256_hex,
             lifecycle_status, version, created_by, updated_by
         ) VALUES (
             'node-address-occupied', 'tenant-storage', 'space-address-occupied', 'personal',
             'file', 'two.bin', 'ready', 'application/octet-stream', 'binary',
             32, 1,
             'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
             'active', 1, 'admin-002', 'admin-002'
         )",
    )
    .execute(&pool)
    .await
    .expect("stored file node should be seeded");
    sqlx::query(
        "INSERT INTO dr_drive_storage_object (
             id, tenant_id, node_id, version_no, storage_provider_id, bucket, object_key,
             content_type, content_length, checksum_sha256_hex,
             lifecycle_status, created_by, updated_by
         ) VALUES (
             'provider-address-occupied-object', 'tenant-storage', 'node-address-occupied', 1,
             'provider-address-occupied', 'drive-bucket', 'objects/two.bin',
             'application/octet-stream', 32,
             'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
             'active', 'admin-002', 'admin-002'
         )",
    )
    .execute(&pool)
    .await
    .expect("stored object should be seeded");

    // Fields whose change re-points where the bytes are read from.
    for (field_name, endpoint_url, region) in [
        ("endpoint_url", Some("https://other.example.com"), None),
        ("region", None, Some("eu-west-1")),
    ] {
        let error = service
            .update_storage_provider(UpdateStorageProviderCommand {
                provider_id: "provider-address-occupied".to_string(),
                provider_account_id: None,
                name: None,
                endpoint_url: endpoint_url.map(ToString::to_string),
                region: region.map(ToString::to_string),
                bucket: None,
                path_style: None,
                strict_tls: None,
                credential_ref: None,
                server_side_encryption_mode: None,
                default_storage_class: None,
                status: None,
                operator_id: "admin-002".to_string(),
            })
            .await
            .expect_err("an address change must be refused while objects remain");
        assert!(
            matches!(&error, DriveServiceError::Conflict(message)
                if message.contains(field_name)
                    && message.contains("1 object(s)")
                    && message.contains("migrate")),
            "expected the {field_name} refusal to name itself and the remedy, got {error:?}"
        );
    }

    // Cosmetic edits to the same read address stay allowed even with objects:
    // here the region is voided while the endpoint keeps addressing the bytes.
    let corrected = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-address-occupied".to_string(),
            provider_account_id: None,
            name: Some("Provider Address Occupied Renamed".to_string()),
            endpoint_url: None,
            region: Some(String::new()),
            bucket: None,
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: None,
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("clearing an unreachable region must stay correctable");
    assert_eq!(corrected.region, None);
    assert_eq!(corrected.endpoint_url, "https://storage.example.com");
}

#[tokio::test]
async fn create_storage_provider_supports_custom_provider_kind_prefix() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    let created = service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-custom-001".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::Custom("custom:vendor_x".to_string()),
            name: "Vendor X".to_string(),
            endpoint_url: "https://custom.example.com".to_string(),
            region: Some("cn-hangzhou".to_string()),
            bucket: "custom-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: Some("STANDARD".to_string()),
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("custom provider kind should be accepted");

    assert_eq!(created.provider_kind.as_str(), "custom:vendor_x");
    assert_eq!(created.name, "Vendor X");
    assert_eq!(created.region.as_deref(), Some("cn-hangzhou"));
    assert!(created.path_style);
}

#[tokio::test]
async fn create_storage_provider_applies_provider_default_path_style_when_not_provided() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    let created_oss = service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-oss-001".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::AliyunOss,
            name: "Aliyun OSS".to_string(),
            endpoint_url: "https://oss-cn-hangzhou.aliyuncs.com".to_string(),
            region: Some("cn-hangzhou".to_string()),
            bucket: "oss-bucket".to_string(),
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("oss provider should be created");
    assert!(!created_oss.path_style);

    let created_minio = service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-minio-001".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "MinIO".to_string(),
            endpoint_url: "http://127.0.0.1:9000".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "minio-bucket".to_string(),
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("s3 compatible provider should be created");
    assert!(created_minio.path_style);
}

#[tokio::test]
async fn storage_provider_service_persists_strict_tls_and_defaults_by_endpoint_scheme() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    let https_provider = service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-https-strict-default".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "HTTPS Strict Default".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("https provider should default strict_tls to true");
    assert!(https_provider.strict_tls);

    let http_provider = service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-http-strict-default".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "HTTP Strict Default".to_string(),
            endpoint_url: "http://127.0.0.1:9000".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "minio-bucket".to_string(),
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("http provider should default strict_tls to false");
    assert!(!http_provider.strict_tls);

    let updated = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-http-strict-default".to_string(),
            provider_account_id: None,
            name: None,
            endpoint_url: Some("https://minio.example.com".to_string()),
            region: None,
            bucket: None,
            path_style: None,
            strict_tls: Some(true),
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: None,
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("provider strict_tls should be updateable");
    assert!(updated.strict_tls);
    assert_eq!(updated.endpoint_url, "https://minio.example.com");
}

#[tokio::test]
async fn storage_provider_service_rejects_strict_tls_true_for_http_endpoint() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    let create_error = service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-http-strict-invalid".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "HTTP Strict Invalid".to_string(),
            endpoint_url: "http://127.0.0.1:9000".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "minio-bucket".to_string(),
            path_style: None,
            strict_tls: Some(true),
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect_err("strict_tls=true must reject http endpoints");
    assert_eq!(
        create_error,
        DriveServiceError::Validation("strict_tls=true requires an https endpoint".to_string())
    );

    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-http-strict-update".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "HTTP Strict Update".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: None,
            strict_tls: Some(true),
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("https strict provider should be created");

    let update_error = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-http-strict-update".to_string(),
            provider_account_id: None,
            name: None,
            endpoint_url: Some("http://127.0.0.1:9000".to_string()),
            region: None,
            bucket: None,
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: None,
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect_err("existing strict_tls=true must reject update to http endpoint");
    assert_eq!(
        update_error,
        DriveServiceError::Validation("strict_tls=true requires an https endpoint".to_string())
    );
}

#[tokio::test]
async fn create_storage_provider_supports_explicit_s3_cloud_provider_kinds() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    for (id, provider_kind, endpoint_url, region) in [
        (
            "provider-tencent-cos",
            DriveStorageProviderKind::TencentCos,
            "https://cos.ap-guangzhou.myqcloud.com",
            "ap-guangzhou",
        ),
        (
            "provider-huawei-obs",
            DriveStorageProviderKind::HuaweiObs,
            "https://obs.cn-north-4.myhuaweicloud.com",
            "cn-north-4",
        ),
        (
            "provider-volcengine-tos",
            DriveStorageProviderKind::VolcengineTos,
            "https://tos-cn-beijing.volces.com",
            "cn-beijing",
        ),
    ] {
        let created = service
            .create_storage_provider(CreateStorageProviderCommand {
                id: id.to_string(),
                tenant_id: "tenant-storage".to_string(),
                provider_account_id: None,
                provider_kind: provider_kind.clone(),
                name: format!("Provider {id}"),
                endpoint_url: endpoint_url.to_string(),
                region: Some(region.to_string()),
                bucket: format!("{id}-bucket"),
                path_style: None,
                strict_tls: None,
                credential_ref: Some("plain:access-key:secret-key".to_string()),
                server_side_encryption_mode: Some("AES256".to_string()),
                default_storage_class: Some("STANDARD".to_string()),
                status: Some("active".to_string()),
                operator_id: "admin-001".to_string(),
            })
            .await
            .expect("explicit S3 cloud provider kind should be created");

        assert_eq!(created.provider_kind, provider_kind);
        assert!(
            !created.path_style,
            "public cloud object stores should default to virtual-host style addressing"
        );

        let capabilities = service
            .get_storage_provider_capabilities(StorageProviderCapabilitiesCommand {
                provider_id: id.to_string(),
            })
            .await
            .expect("explicit cloud provider capabilities should be returned");
        assert!(capabilities.supports_multipart_upload);
        assert!(capabilities.supports_presigned_upload_part);
        assert!(capabilities.supports_presigned_download);
        assert!(capabilities.supports_storage_class);
        assert!(capabilities.supports_credential_rotation);
    }
}

#[tokio::test]
async fn storage_provider_service_rejects_invalid_endpoint_and_bucket_before_database_write() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool.clone()));
    let invalid_endpoint = service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-invalid-endpoint".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Invalid Endpoint".to_string(),
            endpoint_url: "ftp://storage.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect_err("non-http storage endpoint should be rejected");
    assert!(
        matches!(
            invalid_endpoint,
            DriveServiceError::Validation(message) if message.contains("endpoint_url")
        ),
        "invalid endpoint should return validation error"
    );

    let invalid_bucket = service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-invalid-bucket".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Invalid Bucket".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect_err("bucket names with spaces should be rejected");
    assert!(
        matches!(
            invalid_bucket,
            DriveServiceError::Validation(message) if message.contains("bucket")
        ),
        "invalid bucket should return validation error"
    );

    let stored_count: i64 = sqlx::query_scalar("SELECT COUNT(1) FROM dr_drive_storage_provider")
        .fetch_one(&pool)
        .await
        .expect("storage provider count should be readable");
    assert_eq!(stored_count, 0);
}

#[tokio::test]
async fn storage_provider_service_rejects_non_dns_object_store_bucket_names() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool.clone()));

    for (index, bucket) in [
        "ab",
        "Drive-Bucket",
        "drive_bucket",
        "drive..bucket",
        "drive-bucket-",
        "-drive-bucket",
        "192.168.5.4",
    ]
    .into_iter()
    .enumerate()
    {
        let err = service
            .create_storage_provider(CreateStorageProviderCommand {
                id: format!("provider-invalid-dns-bucket-{index}"),
                tenant_id: "tenant-storage".to_string(),
                provider_account_id: None,
                provider_kind: DriveStorageProviderKind::S3Compatible,
                name: format!("Invalid DNS Bucket {index}"),
                endpoint_url: "https://s3.example.com".to_string(),
                region: Some("us-east-1".to_string()),
                bucket: bucket.to_string(),
                path_style: Some(true),
                strict_tls: None,
                credential_ref: None,
                server_side_encryption_mode: None,
                default_storage_class: None,
                status: Some("active".to_string()),
                operator_id: "admin-001".to_string(),
            })
            .await
            .expect_err("non DNS-compatible object-store bucket should be rejected");
        assert!(
            matches!(
                err,
                DriveServiceError::Validation(message) if message.contains("bucket")
            ),
            "invalid bucket should return validation error for {bucket}"
        );
    }

    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-local-path-bucket".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::LocalFilesystem,
            name: "Local Path Bucket".to_string(),
            endpoint_url: "file:///tmp/sdkwork-drive".to_string(),
            region: None,
            bucket: "Drive_Bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("local filesystem bucket should keep relative directory naming");

    let stored_count: i64 = sqlx::query_scalar("SELECT COUNT(1) FROM dr_drive_storage_provider")
        .fetch_one(&pool)
        .await
        .expect("storage provider count should be readable");
    assert_eq!(stored_count, 1);
}

#[tokio::test]
async fn storage_provider_service_returns_detail_capabilities_status_and_rotates_credentials() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-s3-ops".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Provider S3 Ops".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: Some("plain:access:secret".to_string()),
            server_side_encryption_mode: Some("AES256".to_string()),
            default_storage_class: Some("STANDARD".to_string()),
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("provider should be created");

    let found = service
        .get_storage_provider(GetStorageProviderCommand {
            provider_id: "provider-s3-ops".to_string(),
        })
        .await
        .expect("provider should be returned");
    assert_eq!(found.id, "provider-s3-ops");

    let capabilities = service
        .get_storage_provider_capabilities(StorageProviderCapabilitiesCommand {
            provider_id: "provider-s3-ops".to_string(),
        })
        .await
        .expect("provider capabilities should be returned");
    assert!(capabilities.supports_multipart_upload);
    assert!(capabilities.supports_presigned_upload_part);
    assert!(capabilities.supports_presigned_download);
    assert!(capabilities.supports_credential_rotation);
    assert!(capabilities
        .supported_server_side_encryption_modes
        .contains(&"aws:kms".to_string()));
    assert!(capabilities
        .supported_storage_classes
        .contains(&"INTELLIGENT_TIERING".to_string()));

    let disabled = service
        .set_storage_provider_status(SetStorageProviderStatusCommand {
            provider_id: "provider-s3-ops".to_string(),
            status: "disabled".to_string(),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("provider should be disabled");
    assert_eq!(disabled.status, "disabled");

    let active = service
        .set_storage_provider_status(SetStorageProviderStatusCommand {
            provider_id: "provider-s3-ops".to_string(),
            status: "active".to_string(),
            operator_id: "admin-003".to_string(),
        })
        .await
        .expect("provider should be activated");
    assert_eq!(active.status, "active");

    let rotated = service
        .rotate_storage_provider_credential(RotateStorageProviderCredentialCommand {
            provider_id: "provider-s3-ops".to_string(),
            // `env:` is rejected on purpose (the process environment is not a
            // tenant-scoped credential store); `secret:` is the supported
            // materialized-ref scheme for a local rotation.
            credential_ref: "secret:drive/primary".to_string(),
            operator_id: "admin-004".to_string(),
        })
        .await
        .expect("provider credentials should be rotated");
    assert_eq!(
        rotated.credential_ref.as_deref(),
        Some("secret:drive/primary")
    );
}

#[tokio::test]
async fn storage_provider_service_rejects_invalid_status_before_database_constraints() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    let create_error = service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-invalid-status".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Invalid Status".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("paused".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect_err("invalid provider status should be rejected before insert");
    assert_eq!(
        create_error,
        DriveServiceError::Validation(
            "status is invalid; allowed: active, disabled, deleted".to_string()
        )
    );

    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-valid-status".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Valid Status".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: Some("us-east-1".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: Some(true),
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("active".to_string()),
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("valid provider should be created");

    let update_error = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-valid-status".to_string(),
            provider_account_id: None,
            name: None,
            endpoint_url: None,
            region: None,
            bucket: None,
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: Some("paused".to_string()),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect_err("invalid provider status should be rejected before update");
    assert_eq!(
        update_error,
        DriveServiceError::Validation(
            "status is invalid; allowed: active, disabled, deleted".to_string()
        )
    );
}

#[tokio::test]
async fn storage_provider_rejects_conflicting_credential_sources_on_create() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    let error = service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-account-conflict".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: Some("iampacct-018f-example".to_string()),
            provider_kind: DriveStorageProviderKind::S3Compatible,
            name: "Conflicting Credential Sources".to_string(),
            endpoint_url: "https://s3.example.com".to_string(),
            region: None,
            bucket: "drive-bucket".to_string(),
            path_style: None,
            strict_tls: None,
            credential_ref: Some("secret:drive/primary".to_string()),
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: None,
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect_err("a provider must not carry two credential sources");
    assert!(matches!(error, DriveServiceError::Validation(message)
            if message.contains("mutually exclusive")));
}

#[tokio::test]
async fn storage_provider_update_switches_credential_source_in_one_request() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-account-switch".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: None,
            provider_kind: DriveStorageProviderKind::AliyunOss,
            name: "Account Switch".to_string(),
            endpoint_url: "https://oss-cn-hangzhou.aliyuncs.com".to_string(),
            region: Some("cn-hangzhou".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: None,
            strict_tls: None,
            credential_ref: Some("secret:drive/primary".to_string()),
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: None,
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("provider should be created");

    // Switch to the reusable account center: the local ref is cleared in the
    // same request even though the caller did not repeat credential_ref.
    let account_backed = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-account-switch".to_string(),
            name: None,
            endpoint_url: None,
            region: None,
            bucket: None,
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            provider_account_id: Some("iampacct-018f-switch".to_string()),
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: None,
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("switch to provider account should succeed");
    assert_eq!(
        account_backed.provider_account_id.as_deref(),
        Some("iampacct-018f-switch")
    );
    assert_eq!(account_backed.credential_ref, None);

    // Switch back to a local ref: the account reference is cleared in the
    // same request.
    let local_ref = service
        .update_storage_provider(UpdateStorageProviderCommand {
            provider_id: "provider-account-switch".to_string(),
            name: None,
            endpoint_url: None,
            region: None,
            bucket: None,
            path_style: None,
            strict_tls: None,
            credential_ref: Some("secret:prod/oss-main".to_string()),
            provider_account_id: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: None,
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("switch to local credential ref should succeed");
    assert_eq!(local_ref.provider_account_id, None);
    assert_eq!(
        local_ref.credential_ref.as_deref(),
        Some("secret:prod/oss-main")
    );
}

#[tokio::test]
async fn storage_provider_rotation_is_rejected_for_account_backed_providers() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool));
    service
        .create_storage_provider(CreateStorageProviderCommand {
            id: "provider-account-rotation".to_string(),
            tenant_id: "tenant-storage".to_string(),
            provider_account_id: Some("iampacct-018f-rotate".to_string()),
            provider_kind: DriveStorageProviderKind::AliyunOss,
            name: "Account Rotation".to_string(),
            endpoint_url: "https://oss-cn-hangzhou.aliyuncs.com".to_string(),
            region: Some("cn-hangzhou".to_string()),
            bucket: "drive-bucket".to_string(),
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: None,
            operator_id: "admin-001".to_string(),
        })
        .await
        .expect("account-backed provider should be created");

    let error = service
        .rotate_storage_provider_credential(RotateStorageProviderCredentialCommand {
            provider_id: "provider-account-rotation".to_string(),
            credential_ref: "secret:drive/rotated".to_string(),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect_err("rotation belongs to the account center for account-backed providers");
    assert!(matches!(error, DriveServiceError::Conflict(message)
            if message.contains("provider account center")));
}

/// Minimal valid create command, so retirement-guard tests focus on the guard
/// rather than repeating twenty provider fields at every call site.
fn create_command(id: &str, name: &str) -> CreateStorageProviderCommand {
    CreateStorageProviderCommand {
        id: id.to_string(),
        tenant_id: "tenant-retire".to_string(),
        provider_account_id: None,
        provider_kind: DriveStorageProviderKind::S3Compatible,
        name: name.to_string(),
        endpoint_url: "https://s3.example.com".to_string(),
        region: Some("us-east-1".to_string()),
        bucket: "drive-bucket".to_string(),
        path_style: Some(true),
        strict_tls: None,
        credential_ref: None,
        server_side_encryption_mode: None,
        default_storage_class: None,
        status: Some("active".to_string()),
        operator_id: "admin-001".to_string(),
    }
}

/// Seat one live object on a provider so the retirement guards have something
/// to trip on.
///
/// The FK on `node_id` is enforced, so a real node is seeded first: the guard
/// counts `dr_drive_storage_object` rows, and those rows only exist for nodes
/// that actually hold bytes.
async fn seed_active_storage_object(pool: &sqlx::PgPool, provider_id: &str, object_id: &str) {
    let node_id = format!("{object_id}-node");
    sqlx::query(
        "INSERT INTO dr_drive_space (
            id, tenant_id, owner_subject_type, owner_subject_id, space_type,
            display_name, lifecycle_status, version, created_by, updated_by
         ) VALUES ('space-retire', 'tenant-retire', 'user', 'owner-retire', 'personal',
                   'Retire', 'active', 1, 'test', 'test')
         ON CONFLICT (id) DO NOTHING",
    )
    .execute(pool)
    .await
    .expect("retirement Space should be seeded");
    sqlx::query(
        "INSERT INTO dr_drive_node (
            id, tenant_id, space_id, space_type, parent_node_id, node_type, node_name,
            content_state, head_content_type, head_content_type_group, head_content_length,
            head_version_no, head_checksum_sha256_hex, lifecycle_status, version,
            created_by, updated_by
         ) VALUES ($1, 'tenant-retire', 'space-retire', 'personal', NULL, 'file', $2,
                   'ready', 'text/plain', 'document', 4,
                   1, $3, 'active', 1, 'test', 'test')",
    )
    .bind(&node_id)
    .bind(format!("{object_id}.txt"))
    .bind(format!("sha256:{}", "c".repeat(64)))
    .execute(pool)
    .await
    .expect("retirement node should be seeded");

    sqlx::query(
        "INSERT INTO dr_drive_storage_object (
            id, tenant_id, node_id, version_no, storage_provider_id, bucket, object_key,
            content_type, content_length, checksum_sha256_hex, lifecycle_status,
            created_by, updated_by
         ) VALUES ($1, 'tenant-retire', $2, 1, $3, 'drive-bucket', $4,
                   'text/plain', 4, $5, 'active', 'test', 'test')",
    )
    .bind(object_id)
    .bind(&node_id)
    .bind(provider_id)
    .bind(format!("tenant-retire/{object_id}.txt"))
    .bind(format!("sha256:{}", "c".repeat(64)))
    .execute(pool)
    .await
    .expect("active storage object should be seeded");
}

#[tokio::test]
async fn disabling_storage_provider_is_rejected_while_live_objects_remain() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool.clone()));
    service
        .create_storage_provider(create_command(
            "provider-with-objects",
            "Provider With Objects",
        ))
        .await
        .expect("provider should be created");
    seed_active_storage_object(&pool, "provider-with-objects", "object-live-1").await;

    let disable_error = service
        .set_storage_provider_status(SetStorageProviderStatusCommand {
            provider_id: "provider-with-objects".to_string(),
            status: "disabled".to_string(),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect_err("a provider that still holds live objects must not be disabled");
    assert!(
        matches!(&disable_error, DriveServiceError::Conflict(message)
            if message.contains("1 active object") && message.contains("migrate or delete")),
        "unexpected error: {disable_error:?}"
    );

    let provider = service
        .get_storage_provider(GetStorageProviderCommand {
            provider_id: "provider-with-objects".to_string(),
        })
        .await
        .expect("provider should still be readable");
    assert_eq!(provider.status, "active");

    // Retiring the last object must clear the guard, so the check tracks live
    // references rather than latching on the first conflict.
    sqlx::query(
        "UPDATE dr_drive_storage_object
         SET lifecycle_status='deleted'
         WHERE id='object-live-1'",
    )
    .execute(&pool)
    .await
    .expect("object should be retired");

    let disabled = service
        .set_storage_provider_status(SetStorageProviderStatusCommand {
            provider_id: "provider-with-objects".to_string(),
            status: "disabled".to_string(),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("an empty provider may be disabled");
    assert_eq!(disabled.status, "disabled");
}

#[tokio::test]
async fn deleting_storage_provider_is_rejected_while_live_objects_remain() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool.clone()));
    service
        .create_storage_provider(create_command("provider-delete-guard", "Delete Guard"))
        .await
        .expect("provider should be created");
    seed_active_storage_object(&pool, "provider-delete-guard", "object-live-2").await;

    let delete_error = service
        .delete_storage_provider(DeleteStorageProviderCommand {
            provider_id: "provider-delete-guard".to_string(),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect_err("a provider that still holds live objects must not be deleted");
    assert!(
        matches!(&delete_error, DriveServiceError::Conflict(message)
            if message.contains("1 object(s)")),
        "unexpected error: {delete_error:?}"
    );
    assert_eq!(
        service
            .get_storage_provider(GetStorageProviderCommand {
                provider_id: "provider-delete-guard".to_string(),
            })
            .await
            .expect("provider should still be readable")
            .status,
        "active"
    );

    sqlx::query("DELETE FROM dr_drive_storage_object WHERE id='object-live-2'")
        .execute(&pool)
        .await
        .expect("object should be removed");

    assert_eq!(
        service
            .delete_storage_provider(DeleteStorageProviderCommand {
                provider_id: "provider-delete-guard".to_string(),
                operator_id: "admin-002".to_string(),
            })
            .await
            .expect("an empty provider may be deleted")
            .deleted,
        true
    );
}

#[tokio::test]
async fn reactivating_storage_provider_is_allowed_with_live_objects() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let service = DriveStorageProviderService::new(SqlStorageProviderStore::new(pool.clone()));
    service
        .create_storage_provider(create_command("provider-reactivate", "Reactivate"))
        .await
        .expect("provider should be created");

    // Re-enabling is the recovery path out of a mistaken disable, so a live
    // object must never block it, even though the same object blocks disabling.
    seed_active_storage_object(&pool, "provider-reactivate", "object-live-3").await;

    let reactivated = service
        .set_storage_provider_status(SetStorageProviderStatusCommand {
            provider_id: "provider-reactivate".to_string(),
            status: "active".to_string(),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("re-activation must not be blocked by live objects");
    assert_eq!(reactivated.status, "active");
}

fn bucket_lookup_command(id: &str, tenant_id: &str, bucket: &str) -> CreateStorageProviderCommand {
    CreateStorageProviderCommand {
        id: id.to_string(),
        tenant_id: tenant_id.to_string(),
        provider_account_id: None,
        provider_kind: DriveStorageProviderKind::S3Compatible,
        name: format!("Provider {id}"),
        endpoint_url: "https://s3.example.com".to_string(),
        region: Some("us-east-1".to_string()),
        bucket: bucket.to_string(),
        path_style: Some(true),
        strict_tls: None,
        credential_ref: Some("plain:access:secret".to_string()),
        server_side_encryption_mode: None,
        default_storage_class: None,
        status: Some("active".to_string()),
        operator_id: "admin-001".to_string(),
    }
}

/// Two tenants may legitimately use the same bucket name on their own object
/// store accounts, so a bucket lookup has to stay inside the asking tenant.
/// The old query filtered on `bucket` alone, which meant one tenant could be
/// routed to another tenant's endpoint and credentials.
#[tokio::test]
async fn bucket_lookup_is_scoped_to_the_asking_tenant() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let store = SqlStorageProviderStore::new(pool);
    let service = DriveStorageProviderService::new(store.clone());
    service
        .create_storage_provider(bucket_lookup_command(
            "provider-tenant-a",
            "tenant-a",
            "shared-bucket",
        ))
        .await
        .expect("tenant A provider should be created");
    service
        .create_storage_provider(bucket_lookup_command(
            "provider-tenant-b",
            "tenant-b",
            "shared-bucket",
        ))
        .await
        .expect("tenant B provider should be created");

    let lookup = store
        .find_active_storage_provider_by_bucket("tenant-a", "shared-bucket")
        .await
        .expect("tenant-scoped lookup should succeed");
    match lookup {
        DriveStorageProviderLookup::Found(provider) => {
            assert_eq!(provider.id, "provider-tenant-a");
            assert_eq!(provider.tenant_id, "tenant-a");
        }
        other => panic!("expected exactly one tenant-A provider, got {other:?}"),
    }

    // A tenant with no provider on that bucket must not inherit a neighbour's.
    let missing = store
        .find_active_storage_provider_by_bucket("tenant-c", "shared-bucket")
        .await
        .expect("tenant-scoped lookup should succeed");
    assert!(
        matches!(missing, DriveStorageProviderLookup::Missing),
        "a tenant without a provider on the bucket must resolve to Missing"
    );
}

/// Within one tenant, one bucket must map to one provider. Two active
/// providers on the same bucket used to be resolved by `updated_at DESC`, so a
/// rename could silently move subsequent writes to the other provider.
#[tokio::test]
async fn bucket_lookup_reports_ambiguity_instead_of_picking_a_winner() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let store = SqlStorageProviderStore::new(pool);
    let service = DriveStorageProviderService::new(store.clone());
    service
        .create_storage_provider(bucket_lookup_command(
            "provider-ambig-1",
            "tenant-ambig",
            "ambig-bucket",
        ))
        .await
        .expect("first ambiguous provider should be created");
    service
        .create_storage_provider(bucket_lookup_command(
            "provider-ambig-2",
            "tenant-ambig",
            "ambig-bucket",
        ))
        .await
        .expect("second ambiguous provider should be created");

    let lookup = store
        .find_active_storage_provider_by_bucket("tenant-ambig", "ambig-bucket")
        .await
        .expect("lookup should return a verdict rather than an error");
    match lookup {
        DriveStorageProviderLookup::Ambiguous(mut provider_ids) => {
            provider_ids.sort();
            assert_eq!(
                provider_ids,
                vec![
                    "provider-ambig-1".to_string(),
                    "provider-ambig-2".to_string()
                ]
            );
        }
        other => panic!("expected an ambiguous verdict, got {other:?}"),
    }

    // Disabling one of them has to make the resolution defined again.
    service
        .set_storage_provider_status(SetStorageProviderStatusCommand {
            provider_id: "provider-ambig-2".to_string(),
            status: "disabled".to_string(),
            operator_id: "admin-002".to_string(),
        })
        .await
        .expect("an empty provider may be disabled");

    let resolved = store
        .find_active_storage_provider_by_bucket("tenant-ambig", "ambig-bucket")
        .await
        .expect("lookup should succeed once the conflict is cleared");
    match resolved {
        DriveStorageProviderLookup::Found(provider) => {
            assert_eq!(provider.id, "provider-ambig-1");
        }
        other => panic!("expected the surviving provider, got {other:?}"),
    }
}

/// A disabled provider is not a write target, so it must not be returned as the
/// answer to "which provider owns this bucket".
#[tokio::test]
async fn bucket_lookup_ignores_non_active_providers() {
    let Some((pool, _database_guard)) = sdkwork_drive_test_support::postgres_test_database().await
    else {
        return;
    };

    let store = SqlStorageProviderStore::new(pool);
    let service = DriveStorageProviderService::new(store.clone());
    let mut command = bucket_lookup_command("provider-inactive", "tenant-inactive", "idle-bucket");
    command.status = Some("disabled".to_string());
    service
        .create_storage_provider(command)
        .await
        .expect("disabled provider should be created");

    let lookup = store
        .find_active_storage_provider_by_bucket("tenant-inactive", "idle-bucket")
        .await
        .expect("lookup should succeed");
    assert!(
        matches!(lookup, DriveStorageProviderLookup::Missing),
        "a disabled provider must not answer a bucket lookup"
    );
}
