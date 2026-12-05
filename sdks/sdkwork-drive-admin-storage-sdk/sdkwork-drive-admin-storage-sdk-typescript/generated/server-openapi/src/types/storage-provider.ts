export interface StorageProvider {
  id: string;
  providerKind: 'local_filesystem' | 's3_compatible' | 'google_cloud_storage' | 'aliyun_oss' | 'tencent_cos' | 'huawei_obs' | 'volcengine_tos' | 'baidu_bos' | 'kingsoft_ks3' | 'qiniu_kodo' | 'china_mobile_ecloud' | 'china_telecom_eos' | 'china_unicom_wo' | 'minio' | 'cloudflare_r2' | 'backblaze_b2' | 'wasabi' | 'digitalocean_spaces' | 'linode_object_storage' | 'vultr_object_storage' | 'scaleway_object_storage' | 'oracle_cloud_storage' | 'ibm_cos' | 'alibaba_cloud_international' | 'tencent_cloud_international';
  name: string;
  endpointUrl: string;
  region?: string;
  bucket: string;
  pathStyle: boolean;
  /** Drive storage credential reference. Provision a provider account (providerAccountId) to have the key pair sealed in the account center; that is the supported path and the one the console uses. Otherwise supported forms are plain:<accessKeyId>:<secretAccessKey>[:<sessionToken>], secret:<ref>, kms:<ref>, or vault:<ref>; secret/kms/vault refs are materialized at runtime from SDKWORK_DRIVE_STORAGE_CREDENTIAL__<sanitized_ref>__ACCESS_KEY_ID, __SECRET_ACCESS_KEY, and optional __SESSION_TOKEN environment variables. An env:<accessKeyEnv>:<secretKeyEnv> reference is rejected: the process environment is not a tenant-scoped credential store. */
  credentialRef?: string;
  serverSideEncryptionMode?: string;
  defaultStorageClass?: string;
  status: string;
  version: string;
  credentialConfigured: boolean;
  /** Provider-level TLS policy. HTTPS endpoints default to true, private HTTP endpoints default to false, and true requires an HTTPS endpoint. */
  strictTls: boolean;
  /** Reference to a reusable service-provider account held by the platform account center (iam_provider_account). Mutually exclusive with credentialRef; the credential material is resolved from the account center at runtime, so an account rotation applies to every consumer at once. */
  providerAccountId?: string;
}
