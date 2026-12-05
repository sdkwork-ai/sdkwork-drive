export interface UpdateStorageProviderRequest {
  name?: string;
  endpointUrl?: string;
  region?: string;
  bucket?: string;
  pathStyle?: boolean;
  /** Drive storage credential reference. Provision a provider account (providerAccountId) to have the key pair sealed in the account center; that is the supported path and the one the console uses. Otherwise supported forms are plain:<accessKeyId>:<secretAccessKey>[:<sessionToken>], secret:<ref>, kms:<ref>, or vault:<ref>; secret/kms/vault refs are materialized at runtime from SDKWORK_DRIVE_STORAGE_CREDENTIAL__<sanitized_ref>__ACCESS_KEY_ID, __SECRET_ACCESS_KEY, and optional __SESSION_TOKEN environment variables. An env:<accessKeyEnv>:<secretKeyEnv> reference is rejected: the process environment is not a tenant-scoped credential store. */
  credentialRef?: string;
  serverSideEncryptionMode?: string;
  defaultStorageClass?: string;
  status?: string;
  /** Provider-level TLS policy. HTTPS endpoints default to true, private HTTP endpoints default to false, and true requires an HTTPS endpoint. */
  strictTls?: boolean;
  /** Reference to a reusable service-provider account held by the platform account center (iam_provider_account). Mutually exclusive with credentialRef; the credential material is resolved from the account center at runtime, so an account rotation applies to every consumer at once. On update, an empty string explicitly clears the account reference (switching to credentialRef also clears it). */
  providerAccountId?: string;
}
