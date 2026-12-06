import { customApiPath } from './paths';
import type { ApiRequestOptions, HttpClient } from '../http/client';

import type { AbortProviderObjectMultipartUploadRequest, CompleteProviderObjectMultipartUploadRequest, CopyProviderObjectRequest, CreateProviderObjectMultipartUploadRequest, CreateStorageMigrationRequest, CreateStorageProviderAccountRequest, CreateStorageProviderRequest, InitializeStorageProviderRequest, PresignProviderObjectDownloadRequest, PresignProviderObjectUploadPartsRequest, PutBucketCorsRequest, RotateStorageProviderCredentialRequest, RunStorageMigrationRequest, SetDefaultStorageProviderBindingRequest, SetStorageProviderKindEnabledRequest, StorageBusinessBindingsListResponse, StorageBusinessBindingsUpdateResponse, StorageLogicalBucketsListResponse, StorageLogicalBucketsUpdateResponse, StorageMigrationsCancelResponse, StorageMigrationsCreateResponse, StorageMigrationsItemsListResponse, StorageMigrationsListResponse, StorageMigrationsRetrieveResponse, StorageMigrationsRunResponse, StorageOverviewRetrieveResponse, StorageProviderAccountDefaultsCreateResponse201, StorageProviderAccountsCreateResponse201, StorageProviderAccountsListResponse, StorageProviderBindingsDefaultRetrieveResponse, StorageProviderBindingsDefaultUpdateResponse, StorageProviderBindingsListResponse, StorageProviderKindsCreateResponse201, StorageProviderKindsListResponse, StorageProviderKindsUpdateResponse, StorageProvidersActivateResponse, StorageProvidersBucketCorsRetrieveResponse, StorageProvidersBucketCorsUpdateResponse, StorageProvidersBucketRetrieveResponse, StorageProvidersBucketsListResponse, StorageProvidersBucketUpdateResponse, StorageProvidersCapabilitiesListResponse, StorageProvidersCreateResponse201, StorageProvidersCredentialsRotateResponse, StorageProvidersDeactivateResponse, StorageProvidersInitializeResponse, StorageProvidersListResponse, StorageProvidersObjectsContentRetrieveResponse, StorageProvidersObjectsContentUpdateResponse, StorageProvidersObjectsCopyResponse, StorageProvidersObjectsListResponse, StorageProvidersObjectsMultipartUploadAbortResponse, StorageProvidersObjectsMultipartUploadCompleteResponse, StorageProvidersObjectsMultipartUploadCreateResponse, StorageProvidersObjectsMultipartUploadPartsPresignResponse, StorageProvidersObjectsPresignedDownloadCreateResponse201, StorageProvidersObjectsRetrieveResponse, StorageProvidersRetrieveResponse, StorageProvidersTestResponse, StorageProvidersUpdateResponse, UpdateBusinessStorageBindingRequest, UpdateProviderObjectContent, UpdateStorageLogicalBucketRequest, UpdateStorageProviderRequest } from '../types';


export interface DriveStorageBusinessBindingsListParams {
  scopeType?: 'tenant' | 'space_type' | 'logical_scope';
  pageSize?: number;
  cursor?: string;
}

export class DriveStorageBusinessBindingsApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


/** List business storage bindings */
  async list(params?: DriveStorageBusinessBindingsListParams, requestOptions?: ApiRequestOptions): Promise<StorageBusinessBindingsListResponse> {
    const query = buildQueryString([
      { name: 'scope_type', value: params?.scopeType, style: 'form', explode: true, allowReserved: false },
      { name: 'page_size', value: params?.pageSize, style: 'form', explode: true, allowReserved: false },
      { name: 'cursor', value: params?.cursor, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageBusinessBindingsListResponse>(appendQueryString(customApiPath(`/drive/storage/business-bindings`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

/** Assign a business scope to a logical storage bucket */
  async update(scopeType: 'tenant' | 'space_type' | 'logical_scope', scopeId: string, body: UpdateBusinessStorageBindingRequest, requestOptions?: ApiRequestOptions): Promise<StorageBusinessBindingsUpdateResponse> {
    return this.client.request<StorageBusinessBindingsUpdateResponse>(customApiPath(`/drive/storage/business-bindings/${serializePathParameter(scopeType, { name: 'scopeType', style: 'simple', explode: false })}/${serializePathParameter(scopeId, { name: 'scopeId', style: 'simple', explode: false })}`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'PUT' as any, body, contentType: 'application/json' });
  }

/** Clear a business storage binding */
  async delete(scopeType: 'tenant' | 'space_type' | 'logical_scope', scopeId: string, requestOptions?: ApiRequestOptions): Promise<void> {
    return this.client.request<void>(customApiPath(`/drive/storage/business-bindings/${serializePathParameter(scopeType, { name: 'scopeType', style: 'simple', explode: false })}/${serializePathParameter(scopeId, { name: 'scopeId', style: 'simple', explode: false })}`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'DELETE' as any });
  }
}

export interface DriveStorageLogicalBucketsListParams {
  pageSize?: number;
  cursor?: string;
}

export class DriveStorageLogicalBucketsApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


/** List tenant logical storage buckets */
  async list(params?: DriveStorageLogicalBucketsListParams, requestOptions?: ApiRequestOptions): Promise<StorageLogicalBucketsListResponse> {
    const query = buildQueryString([
      { name: 'page_size', value: params?.pageSize, style: 'form', explode: true, allowReserved: false },
      { name: 'cursor', value: params?.cursor, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageLogicalBucketsListResponse>(appendQueryString(customApiPath(`/drive/storage/logical-buckets`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

/** Update a logical storage bucket */
  async update(logicalBucketId: string, body: UpdateStorageLogicalBucketRequest, requestOptions?: ApiRequestOptions): Promise<StorageLogicalBucketsUpdateResponse> {
    return this.client.request<StorageLogicalBucketsUpdateResponse>(customApiPath(`/drive/storage/logical-buckets/${serializePathParameter(logicalBucketId, { name: 'logicalBucketId', style: 'simple', explode: false })}`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'PUT' as any, body, contentType: 'application/json' });
  }
}

export interface DriveStorageMigrationsItemsListParams {
  status?: string;
  pageSize?: number;
  cursor?: string;
}

export class DriveStorageMigrationsItemsApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


async list(migrationId: string, params?: DriveStorageMigrationsItemsListParams, requestOptions?: ApiRequestOptions): Promise<StorageMigrationsItemsListResponse> {
    const query = buildQueryString([
      { name: 'status', value: params?.status, style: 'form', explode: true, allowReserved: false },
      { name: 'page_size', value: params?.pageSize, style: 'form', explode: true, allowReserved: false },
      { name: 'cursor', value: params?.cursor, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageMigrationsItemsListResponse>(appendQueryString(customApiPath(`/drive/storage/migrations/${serializePathParameter(migrationId, { name: 'migrationId', style: 'simple', explode: false })}/items`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }
}

export interface DriveStorageMigrationsListParams {
  status?: string;
  pageSize?: number;
  cursor?: string;
}

export class DriveStorageMigrationsApi {
  private client: HttpClient;
  public readonly items: DriveStorageMigrationsItemsApi;

  constructor(client: HttpClient) {
    this.client = client;
    this.items = new DriveStorageMigrationsItemsApi(client);
  }


async list(params?: DriveStorageMigrationsListParams, requestOptions?: ApiRequestOptions): Promise<StorageMigrationsListResponse> {
    const query = buildQueryString([
      { name: 'status', value: params?.status, style: 'form', explode: true, allowReserved: false },
      { name: 'page_size', value: params?.pageSize, style: 'form', explode: true, allowReserved: false },
      { name: 'cursor', value: params?.cursor, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageMigrationsListResponse>(appendQueryString(customApiPath(`/drive/storage/migrations`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

async create(body: CreateStorageMigrationRequest, requestOptions?: ApiRequestOptions): Promise<StorageMigrationsCreateResponse> {
    return this.client.request<StorageMigrationsCreateResponse>(customApiPath(`/drive/storage/migrations`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, body, contentType: 'application/json' });
  }

async retrieve(migrationId: string, requestOptions?: ApiRequestOptions): Promise<StorageMigrationsRetrieveResponse> {
    return this.client.request<StorageMigrationsRetrieveResponse>(customApiPath(`/drive/storage/migrations/${serializePathParameter(migrationId, { name: 'migrationId', style: 'simple', explode: false })}`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

async run(migrationId: string, body?: RunStorageMigrationRequest, requestOptions?: ApiRequestOptions): Promise<StorageMigrationsRunResponse> {
    return this.client.request<StorageMigrationsRunResponse>(customApiPath(`/drive/storage/migrations/${serializePathParameter(migrationId, { name: 'migrationId', style: 'simple', explode: false })}/run`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, ...(body !== undefined ? { body, contentType: 'application/json' } : {}) });
  }

async cancel(migrationId: string, requestOptions?: ApiRequestOptions): Promise<StorageMigrationsCancelResponse> {
    return this.client.request<StorageMigrationsCancelResponse>(customApiPath(`/drive/storage/migrations/${serializePathParameter(migrationId, { name: 'migrationId', style: 'simple', explode: false })}/cancel`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any });
  }
}

export interface DriveStorageOverviewRetrieveParams {
  trendMonths?: string;
}

export class DriveStorageOverviewApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


/** Retrieve the Drive storage overview */
  async retrieve(params?: DriveStorageOverviewRetrieveParams, requestOptions?: ApiRequestOptions): Promise<StorageOverviewRetrieveResponse> {
    const query = buildQueryString([
      { name: 'trendMonths', value: params?.trendMonths, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageOverviewRetrieveResponse>(appendQueryString(customApiPath(`/drive/storage/overview`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }
}

export class DriveStorageProviderAccountDefaultsApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


async create(requestOptions?: ApiRequestOptions): Promise<StorageProviderAccountDefaultsCreateResponse201> {
    return this.client.request<StorageProviderAccountDefaultsCreateResponse201>(customApiPath(`/drive/storage/provider-account-defaults`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any });
  }
}

export interface DriveStorageProviderAccountsListParams {
  vendorCode?: string;
  status?: string;
  search?: string;
  scopeType?: 'platform' | 'tenant' | 'user';
  ownerUserId?: string;
  mine?: boolean;
  includePlatform?: boolean;
  capabilityCode?: string;
  cursor?: string;
  pageSize?: number;
}

export class DriveStorageProviderAccountsApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


async list(params?: DriveStorageProviderAccountsListParams, requestOptions?: ApiRequestOptions): Promise<StorageProviderAccountsListResponse> {
    const query = buildQueryString([
      { name: 'vendorCode', value: params?.vendorCode, style: 'form', explode: true, allowReserved: false },
      { name: 'status', value: params?.status, style: 'form', explode: true, allowReserved: false },
      { name: 'search', value: params?.search, style: 'form', explode: true, allowReserved: false },
      { name: 'scopeType', value: params?.scopeType, style: 'form', explode: true, allowReserved: false },
      { name: 'ownerUserId', value: params?.ownerUserId, style: 'form', explode: true, allowReserved: false },
      { name: 'mine', value: params?.mine, style: 'form', explode: true, allowReserved: false },
      { name: 'includePlatform', value: params?.includePlatform, style: 'form', explode: true, allowReserved: false },
      { name: 'capabilityCode', value: params?.capabilityCode, style: 'form', explode: true, allowReserved: false },
      { name: 'cursor', value: params?.cursor, style: 'form', explode: true, allowReserved: false },
      { name: 'page_size', value: params?.pageSize, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProviderAccountsListResponse>(appendQueryString(customApiPath(`/drive/storage/provider-accounts`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

async create(body: CreateStorageProviderAccountRequest, requestOptions?: ApiRequestOptions): Promise<StorageProviderAccountsCreateResponse201> {
    return this.client.request<StorageProviderAccountsCreateResponse201>(customApiPath(`/drive/storage/provider-accounts`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, body, contentType: 'application/json' });
  }
}

export class DriveStorageProviderKindsApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


async list(requestOptions?: ApiRequestOptions): Promise<StorageProviderKindsListResponse> {
    return this.client.request<StorageProviderKindsListResponse>(customApiPath(`/drive/storage/provider-kinds`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

async create(requestOptions?: ApiRequestOptions): Promise<StorageProviderKindsCreateResponse201> {
    return this.client.request<StorageProviderKindsCreateResponse201>(customApiPath(`/drive/storage/provider-kinds`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any });
  }

async update(providerKind: string, body: SetStorageProviderKindEnabledRequest, requestOptions?: ApiRequestOptions): Promise<StorageProviderKindsUpdateResponse> {
    return this.client.request<StorageProviderKindsUpdateResponse>(customApiPath(`/drive/storage/provider-kinds/${serializePathParameter(providerKind, { name: 'providerKind', style: 'simple', explode: false })}`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'PATCH' as any, body, contentType: 'application/json' });
  }
}

export interface DriveStorageProvidersObjectsPresignedDownloadCreateParams {
  bucket?: string;
  region?: string;
}

export class DriveStorageProvidersObjectsPresignedDownloadApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


/** Create a presigned download grant for a provider object */
  async create(providerId: string, body: PresignProviderObjectDownloadRequest, params?: DriveStorageProvidersObjectsPresignedDownloadCreateParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersObjectsPresignedDownloadCreateResponse201> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersObjectsPresignedDownloadCreateResponse201>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/objects/download-grants`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, body, contentType: 'application/json' });
  }
}

export interface DriveStorageProvidersObjectsContentRetrieveParams {
  bucket?: string;
  region?: string;
}

export interface DriveStorageProvidersObjectsContentUpdateParams {
  bucket?: string;
  region?: string;
}

export class DriveStorageProvidersObjectsContentApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


/** Retrieve provider object content */
  async retrieve(providerId: string, objectKey: string, params?: DriveStorageProvidersObjectsContentRetrieveParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersObjectsContentRetrieveResponse> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersObjectsContentRetrieveResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/object-contents/${serializePathParameter(objectKey, { name: 'objectKey', style: 'simple', explode: false })}`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

/** Write provider object content */
  async update(providerId: string, objectKey: string, body: UpdateProviderObjectContent, params?: DriveStorageProvidersObjectsContentUpdateParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersObjectsContentUpdateResponse> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersObjectsContentUpdateResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/object-contents/${serializePathParameter(objectKey, { name: 'objectKey', style: 'simple', explode: false })}`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'PUT' as any, body, contentType: 'application/json' });
  }
}

export interface DriveStorageProvidersObjectsMultipartUploadPartsPresignParams {
  bucket?: string;
  region?: string;
}

export class DriveStorageProvidersObjectsMultipartUploadPartsApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


/** Presign provider object upload parts */
  async presign(providerId: string, body: PresignProviderObjectUploadPartsRequest, params?: DriveStorageProvidersObjectsMultipartUploadPartsPresignParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersObjectsMultipartUploadPartsPresignResponse> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersObjectsMultipartUploadPartsPresignResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/objects/multipart-uploads/parts`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, body, contentType: 'application/json' });
  }
}

export interface DriveStorageProvidersObjectsMultipartUploadCreateParams {
  bucket?: string;
  region?: string;
}

export interface DriveStorageProvidersObjectsMultipartUploadCompleteParams {
  bucket?: string;
  region?: string;
}

export interface DriveStorageProvidersObjectsMultipartUploadAbortParams {
  bucket?: string;
  region?: string;
}

export class DriveStorageProvidersObjectsMultipartUploadApi {
  private client: HttpClient;
  public readonly parts: DriveStorageProvidersObjectsMultipartUploadPartsApi;

  constructor(client: HttpClient) {
    this.client = client;
    this.parts = new DriveStorageProvidersObjectsMultipartUploadPartsApi(client);
  }


/** Start a provider object multipart upload */
  async create(providerId: string, body: CreateProviderObjectMultipartUploadRequest, params?: DriveStorageProvidersObjectsMultipartUploadCreateParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersObjectsMultipartUploadCreateResponse> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersObjectsMultipartUploadCreateResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/objects/multipart-uploads`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, body, contentType: 'application/json' });
  }

/** Complete a provider object multipart upload */
  async complete(providerId: string, body: CompleteProviderObjectMultipartUploadRequest, params?: DriveStorageProvidersObjectsMultipartUploadCompleteParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersObjectsMultipartUploadCompleteResponse> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersObjectsMultipartUploadCompleteResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/objects/multipart-uploads/complete`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, body, contentType: 'application/json' });
  }

/** Abort a provider object multipart upload */
  async abort(providerId: string, body: AbortProviderObjectMultipartUploadRequest, params?: DriveStorageProvidersObjectsMultipartUploadAbortParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersObjectsMultipartUploadAbortResponse> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersObjectsMultipartUploadAbortResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/objects/multipart-uploads/abort`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, body, contentType: 'application/json' });
  }
}

export interface DriveStorageProvidersObjectsListParams {
  prefix?: string;
  delimiter?: string;
  cursor?: string;
  pageSize?: number;
  bucket?: string;
  region?: string;
}

export interface DriveStorageProvidersObjectsRetrieveParams {
  bucket?: string;
  region?: string;
}

export interface DriveStorageProvidersObjectsDeleteParams {
  bucket?: string;
  region?: string;
}

export class DriveStorageProvidersObjectsApi {
  private client: HttpClient;
  public readonly multipartUpload: DriveStorageProvidersObjectsMultipartUploadApi;
  public readonly content: DriveStorageProvidersObjectsContentApi;
  public readonly presignedDownload: DriveStorageProvidersObjectsPresignedDownloadApi;

  constructor(client: HttpClient) {
    this.client = client;
    this.multipartUpload = new DriveStorageProvidersObjectsMultipartUploadApi(client);
    this.content = new DriveStorageProvidersObjectsContentApi(client);
    this.presignedDownload = new DriveStorageProvidersObjectsPresignedDownloadApi(client);
  }


async list(providerId: string, params?: DriveStorageProvidersObjectsListParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersObjectsListResponse> {
    const query = buildQueryString([
      { name: 'prefix', value: params?.prefix, style: 'form', explode: true, allowReserved: false },
      { name: 'delimiter', value: params?.delimiter, style: 'form', explode: true, allowReserved: false },
      { name: 'cursor', value: params?.cursor, style: 'form', explode: true, allowReserved: false },
      { name: 'page_size', value: params?.pageSize, style: 'form', explode: true, allowReserved: false },
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersObjectsListResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/objects`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

async retrieve(providerId: string, objectKey: string, params?: DriveStorageProvidersObjectsRetrieveParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersObjectsRetrieveResponse> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersObjectsRetrieveResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/objects/${serializePathParameter(objectKey, { name: 'objectKey', style: 'simple', explode: false })}`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

async delete(providerId: string, objectKey: string, params?: DriveStorageProvidersObjectsDeleteParams, requestOptions?: ApiRequestOptions): Promise<void> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<void>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/objects/${serializePathParameter(objectKey, { name: 'objectKey', style: 'simple', explode: false })}`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'DELETE' as any });
  }

async copy(providerId: string, body: CopyProviderObjectRequest, requestOptions?: ApiRequestOptions): Promise<StorageProvidersObjectsCopyResponse> {
    return this.client.request<StorageProvidersObjectsCopyResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/objects/copy`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, body, contentType: 'application/json' });
  }
}

export interface DriveStorageProvidersBucketCorsRetrieveParams {
  bucket?: string;
  region?: string;
}

export interface DriveStorageProvidersBucketCorsUpdateParams {
  bucket?: string;
  region?: string;
}

export class DriveStorageProvidersBucketCorsApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


/** Read a bucket CORS configuration */
  async retrieve(providerId: string, params?: DriveStorageProvidersBucketCorsRetrieveParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersBucketCorsRetrieveResponse> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersBucketCorsRetrieveResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/bucket/cors`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

/** Replace a bucket CORS configuration */
  async update(providerId: string, body: PutBucketCorsRequest, params?: DriveStorageProvidersBucketCorsUpdateParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersBucketCorsUpdateResponse> {
    const query = buildQueryString([
      { name: 'bucket', value: params?.bucket, style: 'form', explode: true, allowReserved: false },
      { name: 'region', value: params?.region, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersBucketCorsUpdateResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/bucket/cors`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'PUT' as any, body, contentType: 'application/json' });
  }
}

export interface DriveStorageProvidersBucketListParams {
  cursor?: string;
  pageSize?: number;
}

export class DriveStorageProvidersBucketApi {
  private client: HttpClient;
  public readonly cors: DriveStorageProvidersBucketCorsApi;

  constructor(client: HttpClient) {
    this.client = client;
    this.cors = new DriveStorageProvidersBucketCorsApi(client);
  }


async retrieve(providerId: string, requestOptions?: ApiRequestOptions): Promise<StorageProvidersBucketRetrieveResponse> {
    return this.client.request<StorageProvidersBucketRetrieveResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/bucket`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

/** Initialize storage bucket */
  async update(providerId: string, requestOptions?: ApiRequestOptions): Promise<StorageProvidersBucketUpdateResponse> {
    return this.client.request<StorageProvidersBucketUpdateResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/bucket`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'PUT' as any });
  }

async delete(providerId: string, requestOptions?: ApiRequestOptions): Promise<void> {
    return this.client.request<void>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/bucket`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'DELETE' as any });
  }

/** List buckets visible to a Drive storage provider account */
  async list(providerId: string, params?: DriveStorageProvidersBucketListParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersBucketsListResponse> {
    const query = buildQueryString([
      { name: 'cursor', value: params?.cursor, style: 'form', explode: true, allowReserved: false },
      { name: 'page_size', value: params?.pageSize, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersBucketsListResponse>(appendQueryString(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/buckets`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }
}

export class DriveStorageProvidersCredentialsApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


async rotate(providerId: string, body: RotateStorageProviderCredentialRequest, requestOptions?: ApiRequestOptions): Promise<StorageProvidersCredentialsRotateResponse> {
    return this.client.request<StorageProvidersCredentialsRotateResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/credentials/rotate`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, body, contentType: 'application/json' });
  }
}

export class DriveStorageProvidersCapabilitiesApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


async list(providerId: string, requestOptions?: ApiRequestOptions): Promise<StorageProvidersCapabilitiesListResponse> {
    return this.client.request<StorageProvidersCapabilitiesListResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/capabilities`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }
}

export interface DriveStorageProvidersListParams {
  providerKind?: string;
  status?: string;
  cursor?: string;
  pageSize?: number;
}

export class DriveStorageProvidersApi {
  private client: HttpClient;
  public readonly capabilities: DriveStorageProvidersCapabilitiesApi;
  public readonly credentials: DriveStorageProvidersCredentialsApi;
  public readonly bucket: DriveStorageProvidersBucketApi;
  public readonly objects: DriveStorageProvidersObjectsApi;

  constructor(client: HttpClient) {
    this.client = client;
    this.capabilities = new DriveStorageProvidersCapabilitiesApi(client);
    this.credentials = new DriveStorageProvidersCredentialsApi(client);
    this.bucket = new DriveStorageProvidersBucketApi(client);
    this.objects = new DriveStorageProvidersObjectsApi(client);
  }


async list(params?: DriveStorageProvidersListParams, requestOptions?: ApiRequestOptions): Promise<StorageProvidersListResponse> {
    const query = buildQueryString([
      { name: 'provider_kind', value: params?.providerKind, style: 'form', explode: true, allowReserved: false },
      { name: 'status', value: params?.status, style: 'form', explode: true, allowReserved: false },
      { name: 'cursor', value: params?.cursor, style: 'form', explode: true, allowReserved: false },
      { name: 'page_size', value: params?.pageSize, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProvidersListResponse>(appendQueryString(customApiPath(`/drive/storage/providers`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

async create(body: CreateStorageProviderRequest, requestOptions?: ApiRequestOptions): Promise<StorageProvidersCreateResponse201> {
    return this.client.request<StorageProvidersCreateResponse201>(customApiPath(`/drive/storage/providers`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, body, contentType: 'application/json' });
  }

async update(providerId: string, body: UpdateStorageProviderRequest, requestOptions?: ApiRequestOptions): Promise<StorageProvidersUpdateResponse> {
    return this.client.request<StorageProvidersUpdateResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'PATCH' as any, body, contentType: 'application/json' });
  }

async delete(providerId: string, requestOptions?: ApiRequestOptions): Promise<void> {
    return this.client.request<void>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'DELETE' as any });
  }

async retrieve(providerId: string, requestOptions?: ApiRequestOptions): Promise<StorageProvidersRetrieveResponse> {
    return this.client.request<StorageProvidersRetrieveResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

async activate(providerId: string, requestOptions?: ApiRequestOptions): Promise<StorageProvidersActivateResponse> {
    return this.client.request<StorageProvidersActivateResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/activate`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any });
  }

async deactivate(providerId: string, requestOptions?: ApiRequestOptions): Promise<StorageProvidersDeactivateResponse> {
    return this.client.request<StorageProvidersDeactivateResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/deactivate`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any });
  }

async test(providerId: string, requestOptions?: ApiRequestOptions): Promise<StorageProvidersTestResponse> {
    return this.client.request<StorageProvidersTestResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/test`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any });
  }

/** One-click initialize a storage provider */
  async initialize(providerId: string, body?: InitializeStorageProviderRequest, requestOptions?: ApiRequestOptions): Promise<StorageProvidersInitializeResponse> {
    return this.client.request<StorageProvidersInitializeResponse>(customApiPath(`/drive/storage/providers/${serializePathParameter(providerId, { name: 'providerId', style: 'simple', explode: false })}/initialize`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'POST' as any, ...(body !== undefined ? { body, contentType: 'application/json' } : {}) });
  }
}

export interface DriveStorageProviderBindingsDefaultRetrieveParams {
  spaceId?: string;
  spaceType?: 'personal' | 'team' | 'knowledge_base' | 'ai_generated' | 'git_repository' | 'deployment' | 'app_upload' | 'im' | 'rtc' | 'notary' | 'website' | 'documents' | 'certificate';
}

export interface DriveStorageProviderBindingsDefaultDeleteParams {
  spaceId?: string;
  spaceType?: 'personal' | 'team' | 'knowledge_base' | 'ai_generated' | 'git_repository' | 'deployment' | 'app_upload' | 'im' | 'rtc' | 'notary' | 'website' | 'documents' | 'certificate';
}

export class DriveStorageProviderBindingsDefaultApi {
  private client: HttpClient;

  constructor(client: HttpClient) {
    this.client = client;
  }


async retrieve(params?: DriveStorageProviderBindingsDefaultRetrieveParams, requestOptions?: ApiRequestOptions): Promise<StorageProviderBindingsDefaultRetrieveResponse> {
    const query = buildQueryString([
      { name: 'spaceId', value: params?.spaceId, style: 'form', explode: true, allowReserved: false },
      { name: 'spaceType', value: params?.spaceType, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProviderBindingsDefaultRetrieveResponse>(appendQueryString(customApiPath(`/drive/storage/bindings/default`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }

async update(body: SetDefaultStorageProviderBindingRequest, requestOptions?: ApiRequestOptions): Promise<StorageProviderBindingsDefaultUpdateResponse> {
    return this.client.request<StorageProviderBindingsDefaultUpdateResponse>(customApiPath(`/drive/storage/bindings/default`), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'PUT' as any, body, contentType: 'application/json' });
  }

/** Delete a Drive default storage provider binding */
  async delete(params?: DriveStorageProviderBindingsDefaultDeleteParams, requestOptions?: ApiRequestOptions): Promise<void> {
    const query = buildQueryString([
      { name: 'spaceId', value: params?.spaceId, style: 'form', explode: true, allowReserved: false },
      { name: 'spaceType', value: params?.spaceType, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<void>(appendQueryString(customApiPath(`/drive/storage/bindings/default`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'DELETE' as any });
  }
}

export interface DriveStorageProviderBindingsListParams {
  bindingScope?: 'tenant' | 'space' | 'space_type';
  spaceId?: string;
  providerId?: string;
  lifecycleStatus?: 'active' | 'disabled' | 'deleted';
  cursor?: string;
  pageSize?: number;
}

export class DriveStorageProviderBindingsApi {
  private client: HttpClient;
  public readonly default: DriveStorageProviderBindingsDefaultApi;

  constructor(client: HttpClient) {
    this.client = client;
    this.default = new DriveStorageProviderBindingsDefaultApi(client);
  }


/** List Drive storage provider bindings */
  async list(params?: DriveStorageProviderBindingsListParams, requestOptions?: ApiRequestOptions): Promise<StorageProviderBindingsListResponse> {
    const query = buildQueryString([
      { name: 'binding_scope', value: params?.bindingScope, style: 'form', explode: true, allowReserved: false },
      { name: 'spaceId', value: params?.spaceId, style: 'form', explode: true, allowReserved: false },
      { name: 'providerId', value: params?.providerId, style: 'form', explode: true, allowReserved: false },
      { name: 'lifecycleStatus', value: params?.lifecycleStatus, style: 'form', explode: true, allowReserved: false },
      { name: 'cursor', value: params?.cursor, style: 'form', explode: true, allowReserved: false },
      { name: 'page_size', value: params?.pageSize, style: 'form', explode: true, allowReserved: false },
    ]);
    return this.client.request<StorageProviderBindingsListResponse>(appendQueryString(customApiPath(`/drive/storage/bindings`), query), { ...(requestOptions?.signal !== undefined ? { signal: requestOptions.signal } : {}), ...(requestOptions?.timeout !== undefined ? { timeout: requestOptions.timeout } : {}), method: 'GET' as any });
  }
}

export class DriveApi {
  public readonly storageProviderBindings: DriveStorageProviderBindingsApi;
  public readonly storageProviders: DriveStorageProvidersApi;
  public readonly storageProviderKinds: DriveStorageProviderKindsApi;
  public readonly storageProviderAccounts: DriveStorageProviderAccountsApi;
  public readonly storageProviderAccountDefaults: DriveStorageProviderAccountDefaultsApi;
  public readonly storageOverview: DriveStorageOverviewApi;
  public readonly storageMigrations: DriveStorageMigrationsApi;
  public readonly storageLogicalBuckets: DriveStorageLogicalBucketsApi;
  public readonly storageBusinessBindings: DriveStorageBusinessBindingsApi;

  constructor(client: HttpClient) {
    this.storageProviderBindings = new DriveStorageProviderBindingsApi(client);
    this.storageProviders = new DriveStorageProvidersApi(client);
    this.storageProviderKinds = new DriveStorageProviderKindsApi(client);
    this.storageProviderAccounts = new DriveStorageProviderAccountsApi(client);
    this.storageProviderAccountDefaults = new DriveStorageProviderAccountDefaultsApi(client);
    this.storageOverview = new DriveStorageOverviewApi(client);
    this.storageMigrations = new DriveStorageMigrationsApi(client);
    this.storageLogicalBuckets = new DriveStorageLogicalBucketsApi(client);
    this.storageBusinessBindings = new DriveStorageBusinessBindingsApi(client);
  }

}

export function createDriveApi(client: HttpClient): DriveApi {
  return new DriveApi(client);
}

function appendQueryString(path: string, rawQueryString: string): string {
  const query = rawQueryString.replace(/^\?+/, '');
  if (!query) {
    return path;
  }
  return path.includes('?') ? `${path}&${query}` : `${path}?${query}`;
}

interface PathParameterSpec {
  name: string;
  style: string;
  explode: boolean;
}

function serializePathParameter(value: unknown, spec: PathParameterSpec): string {
  if (value === undefined || value === null) {
    return '';
  }

  const style = spec.style || 'simple';
  if (Array.isArray(value)) {
    return serializePathArray(spec.name, value, style, spec.explode);
  }
  if (typeof value === 'object') {
    return serializePathObject(spec.name, value as Record<string, unknown>, style, spec.explode);
  }
  return pathPrefix(spec.name, style, false) + encodePathValue(serializePathPrimitive(value));
}

function serializePathArray(name: string, values: unknown[], style: string, explode: boolean): string {
  const serialized = values
    .filter((item) => item !== undefined && item !== null)
    .map((item) => encodePathValue(serializePathPrimitive(item)));
  if (serialized.length === 0) {
    return pathPrefix(name, style, false);
  }
  if (style === 'matrix') {
    return explode
      ? serialized.map((item) => `;${name}=${item}`).join('')
      : `;${name}=${serialized.join(',')}`;
  }
  return pathPrefix(name, style, false) + serialized.join(explode ? '.' : ',');
}

function serializePathObject(name: string, value: Record<string, unknown>, style: string, explode: boolean): string {
  const entries = Object.entries(value).filter(([, entryValue]) => entryValue !== undefined && entryValue !== null);
  if (entries.length === 0) {
    return pathPrefix(name, style, true);
  }
  if (style === 'matrix') {
    return explode
      ? entries.map(([key, entryValue]) => `;${encodePathValue(key)}=${encodePathValue(serializePathPrimitive(entryValue))}`).join('')
      : `;${name}=${entries.flatMap(([key, entryValue]) => [encodePathValue(key), encodePathValue(serializePathPrimitive(entryValue))]).join(',')}`;
  }
  const serialized = explode
    ? entries.map(([key, entryValue]) => `${encodePathValue(key)}=${encodePathValue(serializePathPrimitive(entryValue))}`).join(style === 'label' ? '.' : ',')
    : entries.flatMap(([key, entryValue]) => [encodePathValue(key), encodePathValue(serializePathPrimitive(entryValue))]).join(',');
  return pathPrefix(name, style, true) + serialized;
}

function pathPrefix(name: string, style: string, _objectValue: boolean): string {
  if (style === 'label') return '.';
  if (style === 'matrix') return `;${name}`;
  return '';
}

function encodePathValue(value: string): string {
  return encodeURIComponent(value);
}

function serializePathPrimitive(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}
interface QueryParameterSpec {
  name: string;
  value: unknown;
  style: string;
  explode: boolean;
  allowReserved: boolean;
  contentType?: string;
}

function buildQueryString(parameters: QueryParameterSpec[]): string {
  const pairs: string[] = [];
  for (const parameter of parameters) {
    appendSerializedParameter(pairs, parameter);
  }
  return pairs.join('&');
}

function appendSerializedParameter(pairs: string[], parameter: QueryParameterSpec): void {
  if (parameter.value === undefined || parameter.value === null) {
    return;
  }

  if (parameter.contentType) {
    pairs.push(`${encodeQueryComponent(parameter.name)}=${encodeQueryValue(JSON.stringify(parameter.value), parameter.allowReserved)}`);
    return;
  }

  const style = parameter.style || 'form';
  if (style === 'deepObject') {
    appendDeepObjectParameter(pairs, parameter.name, parameter.value, parameter.allowReserved);
    return;
  }

  if (Array.isArray(parameter.value)) {
    appendArrayParameter(pairs, parameter.name, parameter.value, style, parameter.explode, parameter.allowReserved);
    return;
  }

  if (typeof parameter.value === 'object') {
    appendObjectParameter(pairs, parameter.name, parameter.value as Record<string, unknown>, style, parameter.explode, parameter.allowReserved);
    return;
  }

  pairs.push(`${encodeQueryComponent(parameter.name)}=${encodeQueryValue(serializePrimitive(parameter.value), parameter.allowReserved)}`);
}

function appendArrayParameter(
  pairs: string[],
  name: string,
  value: unknown[],
  style: string,
  explode: boolean,
  allowReserved: boolean,
): void {
  const values = value
    .filter((item) => item !== undefined && item !== null)
    .map((item) => serializePrimitive(item));
  if (values.length === 0) {
    return;
  }

  if (style === 'form' && explode) {
    for (const item of values) {
      pairs.push(`${encodeQueryComponent(name)}=${encodeQueryValue(item, allowReserved)}`);
    }
    return;
  }

  pairs.push(`${encodeQueryComponent(name)}=${encodeQueryValue(values.join(','), allowReserved)}`);
}

function appendObjectParameter(
  pairs: string[],
  name: string,
  value: Record<string, unknown>,
  style: string,
  explode: boolean,
  allowReserved: boolean,
): void {
  const entries = Object.entries(value).filter(([, entryValue]) => entryValue !== undefined && entryValue !== null);
  if (entries.length === 0) {
    return;
  }

  if (style === 'form' && explode) {
    for (const [key, entryValue] of entries) {
      pairs.push(`${encodeQueryComponent(key)}=${encodeQueryValue(serializePrimitive(entryValue), allowReserved)}`);
    }
    return;
  }

  const serialized = entries.flatMap(([key, entryValue]) => [key, serializePrimitive(entryValue)]).join(',');
  pairs.push(`${encodeQueryComponent(name)}=${encodeQueryValue(serialized, allowReserved)}`);
}

function appendDeepObjectParameter(
  pairs: string[],
  name: string,
  value: unknown,
  allowReserved: boolean,
): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    pairs.push(`${encodeQueryComponent(name)}=${encodeQueryValue(serializePrimitive(value), allowReserved)}`);
    return;
  }

  for (const [key, entryValue] of Object.entries(value as Record<string, unknown>)) {
    if (entryValue === undefined || entryValue === null) {
      continue;
    }
    pairs.push(`${encodeQueryComponent(`${name}[${key}]`)}=${encodeQueryValue(serializePrimitive(entryValue), allowReserved)}`);
  }
}

function serializePrimitive(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

function encodeQueryComponent(value: string): string {
  return encodeURIComponent(value);
}

function encodeQueryValue(value: string, allowReserved: boolean): string {
  const encoded = encodeURIComponent(value);
  if (!allowReserved) {
    return encoded;
  }
  return encoded.replace(/%3A/gi, ':')
    .replace(/%2F/gi, '/')
    .replace(/%3F/gi, '?')
    .replace(/%23/gi, '#')
    .replace(/%5B/gi, '[')
    .replace(/%5D/gi, ']')
    .replace(/%40/gi, '@')
    .replace(/%21/gi, '!')
    .replace(/%24/gi, '$')
    .replace(/%26/gi, '&')
    .replace(/%27/gi, "'")
    .replace(/%28/gi, '(')
    .replace(/%29/gi, ')')
    .replace(/%2A/gi, '*')
    .replace(/%2B/gi, '+')
    .replace(/%2C/gi, ',')
    .replace(/%3B/gi, ';')
    .replace(/%3D/gi, '=');
}
