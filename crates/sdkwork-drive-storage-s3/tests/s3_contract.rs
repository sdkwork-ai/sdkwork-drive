use sdkwork_drive_storage_contract::{
    validate_s3_region_token, DriveObjectLocator, DriveObjectStore, DriveStorageProviderKind,
    HeadObjectRequest, ListObjectsRequest, PresignDownloadRequest, PresignUploadPartRequest,
};
use sdkwork_drive_storage_s3::{S3DriveObjectStore, S3ProviderProfile, S3StoreConfig};

#[test]
fn s3_config_validation_rejects_empty_bucket() {
    let config = S3StoreConfig {
        provider_kind: DriveStorageProviderKind::S3Compatible,
        provider_profile: S3ProviderProfile::Minio,
        endpoint: Some("http://127.0.0.1:9000".to_string()),
        region: "us-east-1".to_string(),
        default_bucket: String::new(),
        access_key_id: "minioadmin".to_string(),
        secret_access_key: "minioadmin".to_string(),
        session_token: None,
        force_path_style: true,
        strict_tls: false,
        service_instance_id: None,
        server_side_encryption_mode: None,
        default_storage_class: None,
    };

    let err = config.validate().expect_err("bucket is required");
    assert_eq!(err.code(), "invalid_request");
}

#[test]
fn s3_config_validation_rejects_non_dns_compatible_bucket_names() {
    for bucket in [
        "ab",
        "Drive-Bucket",
        "drive_bucket",
        "drive..bucket",
        "drive-bucket-",
        "-drive-bucket",
        "192.168.5.4",
        "xn--drive-bucket",
        "drive-bucket--x-s3",
        " drive-bucket ",
    ] {
        let config = S3StoreConfig {
            provider_kind: DriveStorageProviderKind::S3Compatible,
            provider_profile: S3ProviderProfile::Minio,
            endpoint: Some("http://127.0.0.1:9000".to_string()),
            region: "us-east-1".to_string(),
            default_bucket: bucket.to_string(),
            access_key_id: "minioadmin".to_string(),
            secret_access_key: "minioadmin".to_string(),
            session_token: None,
            force_path_style: true,
            strict_tls: false,
            service_instance_id: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
        };

        let err = config.validate().expect_err("bucket should be rejected");
        assert_eq!(err.code(), "invalid_request");
        assert!(
            err.message.contains("default_bucket"),
            "error should name default_bucket for {bucket}: {}",
            err.message
        );
    }
}

#[test]
fn s3_config_factory_rejects_non_dns_compatible_default_bucket() {
    let err = S3StoreConfig::from_provider_parts(
        "s3_compatible",
        "http://127.0.0.1:9000",
        Some("us-east-1"),
        "Drive_Bucket",
        true,
        Some("plain:minioadmin:miniosecret"),
        None,
    )
    .expect_err("factory should reject non DNS-compatible bucket names");

    assert_eq!(err.code(), "invalid_request");
    assert!(err.message.contains("default_bucket"));
}

#[test]
fn s3_config_factory_rejects_untrimmed_endpoint_and_default_bucket() {
    let endpoint_err = S3StoreConfig::from_provider_parts(
        "s3_compatible",
        " http://127.0.0.1:9000 ",
        Some("us-east-1"),
        "drive-bucket",
        true,
        Some("plain:minioadmin:miniosecret"),
        None,
    )
    .expect_err("factory should reject untrimmed endpoint_url");
    assert_eq!(endpoint_err.code(), "invalid_request");
    assert!(endpoint_err.message.contains("endpoint_url"));

    let bucket_err = S3StoreConfig::from_provider_parts(
        "s3_compatible",
        "http://127.0.0.1:9000",
        Some("us-east-1"),
        " drive-bucket ",
        true,
        Some("plain:minioadmin:miniosecret"),
        None,
    )
    .expect_err("factory should reject untrimmed default_bucket");
    assert_eq!(bucket_err.code(), "invalid_request");
    assert!(bucket_err.message.contains("default_bucket"));
}

#[test]
fn s3_config_resolve_bucket_rejects_non_dns_compatible_requested_bucket() {
    let config = S3StoreConfig::from_provider_parts(
        "s3_compatible",
        "http://127.0.0.1:9000",
        Some("us-east-1"),
        "drive-bucket",
        true,
        Some("plain:minioadmin:miniosecret"),
        None,
    )
    .expect("valid config should build");

    assert_eq!(
        config
            .resolve_bucket(" ")
            .expect("empty request should fall back to the default bucket"),
        "drive-bucket"
    );
    let err = config
        .resolve_bucket("Drive_Bucket")
        .expect_err("requested bucket should be validated");
    assert_eq!(err.code(), "invalid_request");
    assert!(err.message.contains("bucket"));
}

#[test]
fn s3_config_factory_builds_from_plain_provider_parts() {
    let config = S3StoreConfig::from_provider_parts(
        "s3_compatible",
        "http://127.0.0.1:9000",
        Some("us-west-2"),
        "sdkwork-drive-test",
        true,
        Some("plain:minioadmin:miniosecret:session-token"),
        None,
    )
    .expect("plain credential_ref should build an s3 config");

    assert_eq!(config.provider_profile, S3ProviderProfile::Minio);
    assert_eq!(config.endpoint.as_deref(), Some("http://127.0.0.1:9000"));
    assert_eq!(config.region, "us-west-2");
    assert_eq!(config.default_bucket, "sdkwork-drive-test");
    assert_eq!(config.access_key_id, "minioadmin");
    assert_eq!(config.secret_access_key, "miniosecret");
    assert_eq!(config.session_token.as_deref(), Some("session-token"));
    assert!(config.force_path_style);
    assert!(!config.strict_tls);
}

#[test]
fn s3_config_factory_resolves_secret_style_credential_ref_from_env_projection() {
    with_env_lock(|| {
        std::env::set_var(
            "SDKWORK_DRIVE_STORAGE_CREDENTIAL__prod_main__ACCESS_KEY_ID",
            "secret-access-key",
        );
        std::env::set_var(
            "SDKWORK_DRIVE_STORAGE_CREDENTIAL__prod_main__SECRET_ACCESS_KEY",
            "secret-secret-key",
        );
        std::env::set_var(
            "SDKWORK_DRIVE_STORAGE_CREDENTIAL__prod_main__SESSION_TOKEN",
            "secret-session-token",
        );

        let config = S3StoreConfig::from_provider_parts(
            "s3_compatible",
            "https://s3.amazonaws.com",
            Some("us-east-1"),
            "drive-bucket",
            false,
            Some("secret:prod/main"),
            None,
        )
        .expect("secret credential_ref should resolve through env projection");

        assert_eq!(config.access_key_id, "secret-access-key");
        assert_eq!(config.secret_access_key, "secret-secret-key");
        assert_eq!(
            config.session_token.as_deref(),
            Some("secret-session-token")
        );
    });
}

#[test]
fn s3_config_factory_rejects_unmaterialized_external_secret_refs() {
    with_env_lock(|| {
        std::env::remove_var("SDKWORK_DRIVE_STORAGE_CREDENTIAL__missing_secret__ACCESS_KEY_ID");
        std::env::remove_var("SDKWORK_DRIVE_STORAGE_CREDENTIAL__missing_secret__SECRET_ACCESS_KEY");

        let err = S3StoreConfig::from_provider_parts(
            "s3_compatible",
            "https://s3.amazonaws.com",
            Some("us-east-1"),
            "drive-bucket",
            false,
            Some("vault:missing/secret"),
            None,
        )
        .expect_err("unmaterialized external credential_ref should be rejected");

        assert_eq!(err.code(), "invalid_request");
        assert!(err
            .message
            .contains("SDKWORK_DRIVE_STORAGE_CREDENTIAL__missing_secret"));
    });
}

#[test]
fn s3_config_factory_defaults_to_provider_region_and_https_strict_tls() {
    let config = S3StoreConfig::from_provider_parts(
        "custom:cloudflare_r2",
        "https://account.r2.cloudflarestorage.com",
        None,
        "drive-bucket",
        true,
        Some("plain:r2-access:r2-secret"),
        None,
    )
    .expect("cloudflare r2 provider parts should build an s3 config");

    assert_eq!(config.provider_profile, S3ProviderProfile::CloudflareR2);
    assert_eq!(config.region, "auto");
    assert!(config.strict_tls);
    assert_eq!(config.session_token, None);
}

#[test]
fn s3_config_factory_rejects_strict_tls_for_http_endpoint() {
    let err = S3StoreConfig::from_provider_parts(
        "custom:minio",
        "http://127.0.0.1:9000",
        Some("us-east-1"),
        "drive-bucket",
        true,
        Some("plain:minioadmin:miniosecret"),
        Some(true),
    )
    .expect_err("strict_tls=true must reject http endpoints");

    assert_eq!(err.code(), "invalid_request");
    assert!(err.message.contains("strict_tls=true requires"));
}

#[test]
fn s3_config_factory_rejects_empty_endpoint_before_credentials() {
    let err = S3StoreConfig::from_provider_parts(
        "s3_compatible",
        " ",
        Some("us-east-1"),
        "drive-bucket",
        true,
        Some("plain:minioadmin:miniosecret"),
        None,
    )
    .expect_err("endpoint_url is required");

    assert_eq!(err.code(), "invalid_request");
    assert!(err.message.contains("endpoint_url"));
}

#[tokio::test]
async fn s3_store_reports_s3_compatible_capabilities() {
    let config = S3StoreConfig {
        provider_kind: DriveStorageProviderKind::S3Compatible,
        provider_profile: S3ProviderProfile::Minio,
        endpoint: Some("http://127.0.0.1:9000".to_string()),
        region: "us-east-1".to_string(),
        default_bucket: "sdkwork-drive-test".to_string(),
        access_key_id: "minioadmin".to_string(),
        secret_access_key: "minioadmin".to_string(),
        session_token: None,
        force_path_style: true,
        strict_tls: false,
        service_instance_id: None,
        server_side_encryption_mode: None,
        default_storage_class: None,
    };

    let store = S3DriveObjectStore::new(config)
        .await
        .expect("s3 store should be created");
    assert_eq!(
        store.provider_kind(),
        DriveStorageProviderKind::S3Compatible
    );

    let capabilities = store.capabilities();
    assert!(capabilities.supports_multipart_upload);
    assert!(capabilities.supports_presigned_upload_part);
    assert!(capabilities.supports_presigned_download);
    assert!(capabilities.supports_range_read);
}

#[tokio::test]
async fn s3_store_preserves_explicit_cloud_provider_kind() {
    for (provider_kind, expected_kind) in [
        ("tencent_cos", DriveStorageProviderKind::TencentCos),
        ("huawei_obs", DriveStorageProviderKind::HuaweiObs),
        ("volcengine_tos", DriveStorageProviderKind::VolcengineTos),
    ] {
        let config = S3StoreConfig::from_provider_parts(
            provider_kind,
            "https://example.com",
            Some("us-east-1"),
            "drive-bucket",
            false,
            Some("plain:access-key:secret-key"),
            None,
        )
        .expect("explicit cloud provider config should build");

        let store = S3DriveObjectStore::new(config)
            .await
            .expect("store should be constructed without connecting");

        assert_eq!(
            store.provider_kind(),
            expected_kind,
            "S3 store should preserve provider_kind for {provider_kind}"
        );
    }
}

#[tokio::test]
async fn s3_store_rejects_invalid_object_keys_before_sdk_request() {
    let store = S3DriveObjectStore::new(test_config())
        .await
        .expect("s3 store should be created");

    // `trailing-slash/` is deliberately absent from this list: a single
    // trailing slash is the directory-placeholder convention (`docs/`) and the
    // route layer (`decode_path_object_key`) accepts exactly that shape, so the
    // store must accept it too. Leading slashes, empty (`//`) and period-only
    // segments stay invalid.
    for object_key in [
        "",
        " object-key ",
        "/leading-slash",
        "objects//double-slash",
        "objects/./content",
        "objects/../content",
        "\0",
    ] {
        let err = store
            .head_object(HeadObjectRequest {
                locator: DriveObjectLocator {
                    bucket: "drive-bucket".to_string(),
                    object_key: object_key.to_string(),
                },
            })
            .await
            .expect_err("invalid object key should fail before S3 request");
        assert_eq!(err.code(), "invalid_request");
        assert!(
            err.message.contains("object_key"),
            "error should name object_key for {object_key:?}: {}",
            err.message
        );
    }

    // A directory-placeholder key passes local validation and reaches the SDK:
    // whatever comes back is a vendor/dispatch answer (MinIO 404 or a connect
    // error on a fixture port), never the local invalid_request rejection.
    let placeholder = store
        .head_object(HeadObjectRequest {
            locator: DriveObjectLocator {
                bucket: "drive-bucket".to_string(),
                object_key: "docs/".to_string(),
            },
        })
        .await
        .expect_err("fixture endpoint cannot answer a real head");
    assert_ne!(
        placeholder.code(),
        "invalid_request",
        "a single trailing slash is a legal placeholder key: {}",
        placeholder.message
    );

    let err = store
        .head_object(HeadObjectRequest {
            locator: DriveObjectLocator {
                bucket: "drive-bucket".to_string(),
                object_key: "a".repeat(1025),
            },
        })
        .await
        .expect_err("too-long object key should fail before S3 request");
    assert_eq!(err.code(), "invalid_request");
}

#[tokio::test]
async fn s3_store_rejects_zero_max_keys_before_sdk_request() {
    let store = S3DriveObjectStore::new(test_config())
        .await
        .expect("s3 store should be created");

    let err = store
        .list_objects(ListObjectsRequest {
            bucket: "drive-bucket".to_string(),
            prefix: None,
            delimiter: None,
            continuation_token: None,
            max_keys: 0,
        })
        .await
        .expect_err("max_keys=0 should be rejected before S3 request");

    assert_eq!(err.code(), "invalid_request");
    assert!(err.message.contains("max_keys"));
}

#[tokio::test]
async fn s3_store_rejects_invalid_list_prefix_and_delimiter_before_sdk_request() {
    let store = S3DriveObjectStore::new(test_config())
        .await
        .expect("s3 store should be created");

    for (prefix, delimiter, field_name) in [
        (Some(" objects/".to_string()), None, "prefix"),
        (Some("/objects".to_string()), None, "prefix"),
        (Some("objects//".to_string()), None, "prefix"),
        (Some("objects/../secret".to_string()), None, "prefix"),
        (None, Some("::".to_string()), "delimiter"),
    ] {
        let err = store
            .list_objects(ListObjectsRequest {
                bucket: "drive-bucket".to_string(),
                prefix,
                delimiter,
                continuation_token: None,
                max_keys: 100,
            })
            .await
            .expect_err("invalid list options should fail before S3 request");
        assert_eq!(err.code(), "invalid_request");
        assert!(
            err.message.contains(field_name),
            "error should name {field_name}: {}",
            err.message
        );
    }
}

#[tokio::test]
async fn s3_store_rejects_zero_presign_expiry_before_sdk_request() {
    let store = S3DriveObjectStore::new(test_config())
        .await
        .expect("s3 store should be created");
    let locator = DriveObjectLocator {
        bucket: "drive-bucket".to_string(),
        object_key: "objects/zero-expiry.bin".to_string(),
    };

    let upload_err = store
        .presign_upload_part(PresignUploadPartRequest {
            locator: locator.clone(),
            upload_id: "upload-zero-expiry".to_string(),
            part_number: 1,
            expires_in_seconds: 0,
        })
        .await
        .expect_err("zero upload presign expiry should be rejected before S3 request");
    assert_eq!(upload_err.code(), "invalid_request");
    assert!(upload_err.message.contains("expires_in_seconds"));

    let download_err = store
        .presign_download(PresignDownloadRequest {
            locator,
            expires_in_seconds: 0,
        })
        .await
        .expect_err("zero download presign expiry should be rejected before S3 request");
    assert_eq!(download_err.code(), "invalid_request");
    assert!(download_err.message.contains("expires_in_seconds"));
}

#[tokio::test]
#[ignore = "requires MinIO or S3-compatible endpoint"]
async fn s3_store_supports_multipart_and_presign() {
    // Integration flow is enabled in later iteration with deployments/docker-compose.minio-test.yml.
}

#[test]
fn provider_profile_infers_from_custom_vendor_key() {
    assert_eq!(
        S3ProviderProfile::from_provider_kind("custom:cloudflare_r2", None),
        S3ProviderProfile::CloudflareR2
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind("custom:tencent_cos", None),
        S3ProviderProfile::TencentCos
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind("custom:huawei_obs", None),
        S3ProviderProfile::HuaweiObs
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind("custom:volcengine_tos", None),
        S3ProviderProfile::VolcengineTos
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind("custom:tos", None),
        S3ProviderProfile::VolcengineTos
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind("custom:aws_s3", None),
        S3ProviderProfile::AwsS3
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind("custom:minio", None),
        S3ProviderProfile::Minio
    );
}

#[test]
fn provider_profile_infers_from_endpoint_when_provider_kind_is_s3_compatible() {
    assert_eq!(
        S3ProviderProfile::from_provider_kind(
            "s3_compatible",
            Some("https://abc123.r2.cloudflarestorage.com"),
        ),
        S3ProviderProfile::CloudflareR2
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind(
            "s3_compatible",
            Some("https://oss-cn-hangzhou.aliyuncs.com")
        ),
        S3ProviderProfile::AliyunOss
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind(
            "s3_compatible",
            Some("https://cos.ap-guangzhou.myqcloud.com"),
        ),
        S3ProviderProfile::TencentCos
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind(
            "s3_compatible",
            Some("https://obs.cn-north-4.myhuaweicloud.com"),
        ),
        S3ProviderProfile::HuaweiObs
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind(
            "s3_compatible",
            Some("https://tos-cn-beijing.volces.com"),
        ),
        S3ProviderProfile::VolcengineTos
    );
    assert_eq!(
        S3ProviderProfile::from_provider_kind(
            "volcengine_tos",
            Some("https://tos-cn-shanghai.volces.com"),
        ),
        S3ProviderProfile::VolcengineTos
    );
}

#[test]
fn provider_profile_defaults_match_s3_provider_expectations() {
    assert_eq!(S3ProviderProfile::CloudflareR2.default_region(), "auto");
    assert_eq!(S3ProviderProfile::AwsS3.default_region(), "us-east-1");
    assert!(S3ProviderProfile::Minio.default_force_path_style());
    assert!(!S3ProviderProfile::AwsS3.default_force_path_style());
    assert!(!S3ProviderProfile::AliyunOss.default_force_path_style());
    assert!(!S3ProviderProfile::TencentCos.default_force_path_style());
    assert!(!S3ProviderProfile::HuaweiObs.default_force_path_style());
    assert!(!S3ProviderProfile::VolcengineTos.default_force_path_style());
}

/// The bucket inventory is the one account-level operation in the set, and the
/// vendors that publish it on a separate host must be read there: asking the
/// regional object endpoint scopes the answer to that region, which is how a
/// COS account with buckets in several regions read as a one-bucket account.
#[test]
fn provider_profile_service_endpoint_covers_only_the_vendors_that_publish_one() {
    assert_eq!(
        S3ProviderProfile::TencentCos.service_endpoint(),
        Some("https://service.cos.myqcloud.com")
    );
    assert_eq!(
        S3ProviderProfile::TencentCosInternational.service_endpoint(),
        Some("https://service.cos.myqcloud.com")
    );
    for profile in [
        S3ProviderProfile::AwsS3,
        S3ProviderProfile::Minio,
        S3ProviderProfile::AliyunOss,
        S3ProviderProfile::HuaweiObs,
        S3ProviderProfile::GenericCompatible,
    ] {
        assert_eq!(
            profile.service_endpoint(),
            None,
            "{} answers the inventory on its regional endpoint",
            profile.as_str()
        );
    }
}

#[test]
fn bucket_inventory_endpoint_applies_the_service_host_only_to_the_vendors_own_domain() {
    let cos = S3StoreConfig::from_provider_parts(
        "tencent_cos",
        "https://cos.ap-guangzhou.myqcloud.com",
        Some("ap-guangzhou"),
        "drive-bucket",
        false,
        Some("plain:secret-id:secret-key"),
        None,
    )
    .expect("COS provider config should build");
    assert_eq!(
        cos.bucket_inventory_endpoint(),
        Some("https://service.cos.myqcloud.com"),
        "a COS account is read through the service host"
    );

    // The vendor is also reachable as a generic S3 provider: the profile is
    // inferred from the endpoint there, and the inventory host with it.
    let generic_kind = S3StoreConfig::from_provider_parts(
        "s3_compatible",
        "https://cos.ap-guangzhou.myqcloud.com",
        Some("ap-guangzhou"),
        "drive-bucket",
        false,
        Some("plain:secret-id:secret-key"),
        None,
    )
    .expect("generic S3 config pointed at COS should build");
    assert_eq!(
        generic_kind.bucket_inventory_endpoint(),
        Some("https://service.cos.myqcloud.com")
    );

    // A proxy or private gateway configured as a COS provider answers the
    // inventory itself; redirecting that call to the public service host would
    // break a deployment that deliberately fronts the vendor.
    let proxied = S3StoreConfig::from_provider_parts(
        "tencent_cos",
        "https://cos-gateway.internal.example.com",
        Some("ap-guangzhou"),
        "drive-bucket",
        false,
        Some("plain:secret-id:secret-key"),
        None,
    )
    .expect("proxied provider config should build");
    assert_eq!(
        proxied.bucket_inventory_endpoint(),
        Some("https://cos-gateway.internal.example.com")
    );

    let aws = S3StoreConfig::from_provider_parts(
        "s3_compatible",
        "https://s3.us-east-1.amazonaws.com",
        Some("us-east-1"),
        "drive-bucket",
        false,
        Some("plain:access-key:secret-key"),
        None,
    )
    .expect("S3 provider config should build");
    assert_eq!(
        aws.bucket_inventory_endpoint(),
        Some("https://s3.us-east-1.amazonaws.com")
    );
}

#[tokio::test]
async fn s3_store_reads_the_inventory_from_the_vendor_service_host() {
    let cos = S3StoreConfig::from_provider_parts(
        "tencent_cos",
        "https://cos.ap-guangzhou.myqcloud.com",
        Some("ap-guangzhou"),
        "drive-bucket",
        false,
        Some("plain:secret-id:secret-key"),
        None,
    )
    .expect("COS provider config should build");
    let store = S3DriveObjectStore::new(cos)
        .await
        .expect("store should be constructed without connecting");
    assert_eq!(
        store.bucket_inventory_endpoint(),
        Some("https://service.cos.myqcloud.com")
    );

    // Every other vendor keeps listing through the configured endpoint.
    let store = S3DriveObjectStore::new(test_config())
        .await
        .expect("store should be constructed without connecting");
    assert_eq!(
        store.bucket_inventory_endpoint(),
        Some("http://127.0.0.1:9000")
    );
}

/// 账号级桶清单跨地域，所以点开的桶要按**它自己**的地域寻址：厂商把地域写进端点主机，
/// 于是"这个桶的端点"就是配置端点上的一次主机替换。推不出来时必须保持配置原样，否则
/// 代理、私有网关、单端点厂商都会被改道到不存在的地址。
#[test]
fn endpoint_for_region_derives_the_bucket_own_endpoint_per_vendor_convention() {
    let cases = [
        (
            "tencent_cos",
            "https://cos.ap-guangzhou.myqcloud.com",
            "ap-guangzhou",
            "ap-beijing",
            Some("https://cos.ap-beijing.myqcloud.com"),
        ),
        (
            "aliyun_oss",
            "https://oss-cn-hangzhou.aliyuncs.com",
            "cn-hangzhou",
            "cn-beijing",
            Some("https://oss-cn-beijing.aliyuncs.com"),
        ),
        (
            "s3_compatible",
            "https://s3.us-east-1.amazonaws.com",
            "us-east-1",
            "eu-west-1",
            Some("https://s3.eu-west-1.amazonaws.com"),
        ),
        // 大写地域码（KS3 存 `BEIJING`，host 却是小写）也必须能推导：
        // 大小写敏感匹配曾让整个跨地域寻址对 KS3 静默失效。
        (
            "kingsoft_ks3",
            "https://ks3-cn-beijing.ksyuncs.com",
            "BEIJING",
            "SHANGHAI",
            Some("https://ks3-cn-shanghai.ksyuncs.com"),
        ),
        // 天翼云端点是 `ooscn-<region>.ctyunapi.cn`：识别集合必须覆盖这种
        // 连字符形式，否则跨地域桶永远走配置地域的宿主。
        (
            "china_telecom_eos",
            "https://ooscn-shanghai.ctyunapi.cn",
            "shanghai",
            "beijing",
            Some("https://ooscn-beijing.ctyunapi.cn"),
        ),
        // 单端点厂商：地域不在主机里，保持配置端点。
        (
            "cloudflare_r2",
            "https://account.r2.cloudflarestorage.com",
            "auto",
            "auto-2",
            None,
        ),
        // 代理 / 私有网关：端点不是厂商自己的域名，不猜别的地域主机。
        (
            "tencent_cos",
            "https://cos-gateway.internal.example.com",
            "ap-guangzhou",
            "ap-beijing",
            None,
        ),
        (
            "minio",
            "https://minio.internal.example.com",
            "us-east-1",
            "eu-west-1",
            None,
        ),
        // 就是配置里的地域：没有可推的东西。
        (
            "tencent_cos",
            "https://cos.ap-guangzhou.myqcloud.com",
            "ap-guangzhou",
            "ap-guangzhou",
            None,
        ),
        // 非法地域码：绝不拼进主机。
        (
            "tencent_cos",
            "https://cos.ap-guangzhou.myqcloud.com",
            "ap-guangzhou",
            "ap-beijing.example.com/",
            None,
        ),
    ];

    for (kind, endpoint, configured_region, bucket_region, expected) in cases {
        let config = S3StoreConfig::from_provider_parts(
            kind,
            endpoint,
            Some(configured_region),
            "drive-bucket",
            false,
            Some("plain:access-key:secret-key"),
            None,
        )
        .expect("provider config should build");
        assert_eq!(
            config.endpoint_for_region(bucket_region).as_deref(),
            expected,
            "{kind} at {endpoint} ({configured_region}) for bucket region {bucket_region}"
        );
    }
}

#[test]
fn region_token_validation_rejects_anything_that_could_steer_a_host() {
    for invalid in [
        "",
        " ",
        "ap guangzhou",
        "ap_guangzhou",
        "-leading",
        "trailing-",
        "..",
        "a/../b",
    ] {
        assert!(
            validate_s3_region_token(invalid, "region").is_err(),
            "{invalid:?} must be rejected"
        );
    }
    for valid in [
        "ap-guangzhou",
        "cn-hangzhou",
        "us-east-1",
        "auto",
        "BEIJING",
    ] {
        assert!(
            validate_s3_region_token(valid, "region").is_ok(),
            "{valid:?} must be accepted"
        );
    }
}

fn test_config() -> S3StoreConfig {
    S3StoreConfig {
        provider_kind: DriveStorageProviderKind::S3Compatible,
        provider_profile: S3ProviderProfile::Minio,
        endpoint: Some("http://127.0.0.1:9000".to_string()),
        region: "us-east-1".to_string(),
        default_bucket: "drive-bucket".to_string(),
        access_key_id: "minioadmin".to_string(),
        secret_access_key: "minioadmin".to_string(),
        session_token: None,
        force_path_style: true,
        strict_tls: false,
        service_instance_id: None,
        server_side_encryption_mode: None,
        default_storage_class: None,
    }
}

/// The console persists an SSE mode and a storage class per provider, and the
/// capability API advertises them. They must reach the adapter's write calls;
/// this pins the config side of that contract, including the "empty means not
/// configured" normalization.
#[test]
fn object_write_defaults_are_normalized_and_kept_on_the_store_config() {
    let config = test_config().with_object_defaults(Some(" KMS "), Some(""));
    assert_eq!(config.server_side_encryption_mode.as_deref(), Some("KMS"));
    assert_eq!(config.default_storage_class, None);

    let config = test_config().with_object_defaults(Some("AES256"), Some("STANDARD_IA"));
    assert_eq!(
        config.server_side_encryption_mode.as_deref(),
        Some("AES256")
    );
    assert_eq!(config.default_storage_class.as_deref(), Some("STANDARD_IA"));
}

/// COS's S3-compatible API follows the AWS wire contract: SSE-KMS is
/// `aws:kms`, not the console's vendor-neutral `KMS`. Other vendors keep their
/// own token.
#[test]
fn tencent_cos_kms_is_translated_to_the_s3_wire_value() {
    let mut config = test_config();
    config.provider_profile = S3ProviderProfile::TencentCos;
    config.server_side_encryption_mode = Some("KMS".to_string());
    assert_eq!(config.wire_server_side_encryption(), Some("aws:kms"));

    config.provider_profile = S3ProviderProfile::TencentCosInternational;
    assert_eq!(config.wire_server_side_encryption(), Some("aws:kms"));

    config.provider_profile = S3ProviderProfile::AliyunOss;
    assert_eq!(
        config.wire_server_side_encryption(),
        Some("KMS"),
        "Aliyun OSS uses the KMS token on its S3-compatible API"
    );

    config.provider_profile = S3ProviderProfile::AwsS3;
    config.server_side_encryption_mode = Some("KMS".to_string());
    assert_eq!(
        config.wire_server_side_encryption(),
        Some("aws:kms"),
        "AWS never accepts the bare KMS token"
    );
    config.server_side_encryption_mode = Some("aws:kms".to_string());
    assert_eq!(config.wire_server_side_encryption(), Some("aws:kms"));

    config.provider_profile = S3ProviderProfile::GoogleCloudStorage;
    config.server_side_encryption_mode = Some("GOOGLE_DEFAULT_ENCRYPTION".to_string());
    assert_eq!(
        config.wire_server_side_encryption(),
        Some("AES256"),
        "GCS S3 interoperability uses the AWS vocabulary"
    );
}

#[test]
fn aws_create_bucket_sets_a_location_constraint_outside_us_east_1() {
    let mut config = test_config();
    config.provider_profile = S3ProviderProfile::AwsS3;
    config.region = "eu-west-1".to_string();
    assert_eq!(
        config.create_bucket_location_constraint(),
        Some("eu-west-1")
    );

    config.region = "us-east-1".to_string();
    assert_eq!(config.create_bucket_location_constraint(), None);

    config.provider_profile = S3ProviderProfile::AliyunOss;
    config.region = "cn-hangzhou".to_string();
    assert_eq!(
        config.create_bucket_location_constraint(),
        None,
        "Aliyun's S3-compatible create-bucket does not take an AWS location constraint"
    );
}

#[test]
fn endpoint_must_be_an_http_url() {
    let mut config = test_config();
    config.endpoint = Some("ftp://files.example.com".to_string());
    let error = config
        .validate()
        .expect_err("non-http endpoint must be rejected");
    assert_eq!(error.code(), "invalid_request");

    config.endpoint = Some("https://s3.example.com".to_string());
    config.strict_tls = true;
    config.validate().expect("https endpoint is valid");
}

#[test]
fn oracle_and_ibm_use_path_style_addressing() {
    assert!(S3ProviderProfile::OracleCloudStorage.default_force_path_style());
    assert!(S3ProviderProfile::IbmCos.default_force_path_style());
    assert!(!S3ProviderProfile::AwsS3.default_force_path_style());
}

#[test]
fn ibm_service_instance_id_is_attached_only_to_ibm() {
    let mut config = test_config().with_service_instance_id(Some(" instance-crn "));
    assert_eq!(config.wire_service_instance_id(), None);

    config.provider_profile = S3ProviderProfile::IbmCos;
    config = config.with_service_instance_id(Some(" instance-crn "));
    assert_eq!(config.wire_service_instance_id(), Some("instance-crn"));

    config.provider_profile = S3ProviderProfile::AwsS3;
    assert_eq!(config.wire_service_instance_id(), None);
}

#[test]
fn cos_bucket_names_reject_dots() {
    let mut config = test_config();
    config.provider_profile = S3ProviderProfile::TencentCos;
    config.endpoint = Some("https://cos.ap-guangzhou.myqcloud.com".to_string());
    config.strict_tls = true;
    config.default_bucket = "my.bucket-1250000000".to_string();
    let error = config
        .validate()
        .expect_err("COS rejects dotted bucket names");
    assert_eq!(error.code(), "invalid_request");

    config.default_bucket = "my-bucket-1250000000".to_string();
    config.validate().expect("a hyphenated COS bucket is valid");

    config.provider_profile = S3ProviderProfile::AliyunOss;
    config.endpoint = Some("https://oss-cn-hangzhou.aliyuncs.com".to_string());
    config.default_bucket = "my.bucket".to_string();
    assert!(
        config.validate().is_err(),
        "Aliyun OSS also rejects dotted bucket names"
    );

    config.provider_profile = S3ProviderProfile::AwsS3;
    config.endpoint = Some("https://s3.us-east-1.amazonaws.com".to_string());
    config.default_bucket = "my.bucket".to_string();
    config
        .validate()
        .expect("AWS S3 allows dotted bucket names");
}

fn with_env_lock(action: impl FnOnce()) {
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _guard = LOCK.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    action();
}
