export interface StorageProviderCapabilities {
  providerId: string;
  providerKind: string;
  supportsMultipartUpload: boolean;
  supportsPresignedUploadPart: boolean;
  supportsPresignedDownload: boolean;
  supportsServerSideEncryption: boolean;
  supportsStorageClass: boolean;
  supportsCredentialRotation: boolean;
  /** Whether the vendor implements the S3 bucket CORS API. False for local storage and for vendors that only accept CORS through their own admin/JSON API (for example MinIO or Google Cloud Storage); the console hides the action in that case. */
  supportsBucketCors: boolean;
  /** Vendor-documented maximum number of CORS rules per bucket; 0 when unsupported. */
  bucketCorsMaxRules: number;
  supportedServerSideEncryptionModes: string[];
  supportedStorageClasses: string[];
}
