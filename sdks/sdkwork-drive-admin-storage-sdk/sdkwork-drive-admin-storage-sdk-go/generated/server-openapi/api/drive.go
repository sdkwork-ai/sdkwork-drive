package api

import (
    "encoding/json"
    "fmt"
    "net/url"
    "strings"
    sdktypes "sdkwork-drive-admin-storage-sdk-generated-go/types"
    sdkhttp "sdkwork-drive-admin-storage-sdk-generated-go/http"
)

type DriveApi struct {
    client *sdkhttp.Client
}

func NewDriveApi(client *sdkhttp.Client) *DriveApi {
    return &DriveApi{client: client}
}

func (a *DriveApi) StorageProviderBindingsDefaultRetrieve(spaceId *string, spaceType *string) (sdktypes.StorageProviderBindingsDefaultRetrieveResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "spaceId", Value: func() interface{} { if spaceId == nil { return nil }; return *spaceId }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "spaceType", Value: func() interface{} { if spaceType == nil { return nil }; return *spaceType }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath("/drive/storage/bindings/default"), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProviderBindingsDefaultRetrieveResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProviderBindingsDefaultRetrieveResponse](raw)
}

func (a *DriveApi) StorageProviderBindingsDefaultUpdate(body sdktypes.SetDefaultStorageProviderBindingRequest) (sdktypes.StorageProviderBindingsDefaultUpdateResponse, error) {
    raw, err := a.client.Put(CustomApiPath("/drive/storage/bindings/default"), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProviderBindingsDefaultUpdateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProviderBindingsDefaultUpdateResponse](raw)
}

// Delete a Drive default storage provider binding
func (a *DriveApi) StorageProviderBindingsDefaultDelete(spaceId *string, spaceType *string) (struct{}, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "spaceId", Value: func() interface{} { if spaceId == nil { return nil }; return *spaceId }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "spaceType", Value: func() interface{} { if spaceType == nil { return nil }; return *spaceType }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Delete(AppendQueryString(CustomApiPath("/drive/storage/bindings/default"), query), nil, nil)
    if err != nil {
        var zero struct{}
        return zero, err
    }
    return decodeResult[struct{}](raw)
}

func (a *DriveApi) StorageProvidersList(providerKind *string, status *string, cursor *string, pageSize *int) (sdktypes.StorageProvidersListResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "provider_kind", Value: func() interface{} { if providerKind == nil { return nil }; return *providerKind }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "status", Value: func() interface{} { if status == nil { return nil }; return *status }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "cursor", Value: func() interface{} { if cursor == nil { return nil }; return *cursor }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "page_size", Value: func() interface{} { if pageSize == nil { return nil }; return *pageSize }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath("/drive/storage/providers"), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProvidersListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersListResponse](raw)
}

func (a *DriveApi) StorageProvidersCreate(body sdktypes.CreateStorageProviderRequest) (sdktypes.StorageProvidersCreateResponse201, error) {
    raw, err := a.client.Post(CustomApiPath("/drive/storage/providers"), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersCreateResponse201
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersCreateResponse201](raw)
}

func (a *DriveApi) StorageProvidersUpdate(providerId string, body sdktypes.UpdateStorageProviderRequest) (sdktypes.StorageProvidersUpdateResponse, error) {
    raw, err := a.client.Patch(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersUpdateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersUpdateResponse](raw)
}

func (a *DriveApi) StorageProvidersDelete(providerId string) (struct{}, error) {
    raw, err := a.client.Delete(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), nil, nil)
    if err != nil {
        var zero struct{}
        return zero, err
    }
    return decodeResult[struct{}](raw)
}

func (a *DriveApi) StorageProvidersRetrieve(providerId string) (sdktypes.StorageProvidersRetrieveResponse, error) {
    raw, err := a.client.Get(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProvidersRetrieveResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersRetrieveResponse](raw)
}

func (a *DriveApi) StorageProvidersActivate(providerId string) (sdktypes.StorageProvidersActivateResponse, error) {
    raw, err := a.client.Post(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/activate", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), nil, nil, nil, "")
    if err != nil {
        var zero sdktypes.StorageProvidersActivateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersActivateResponse](raw)
}

func (a *DriveApi) StorageProvidersCapabilitiesList(providerId string) (sdktypes.StorageProvidersCapabilitiesListResponse, error) {
    raw, err := a.client.Get(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/capabilities", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProvidersCapabilitiesListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersCapabilitiesListResponse](raw)
}

func (a *DriveApi) StorageProvidersCredentialsRotate(providerId string, body sdktypes.RotateStorageProviderCredentialRequest) (sdktypes.StorageProvidersCredentialsRotateResponse, error) {
    raw, err := a.client.Post(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/credentials/rotate", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersCredentialsRotateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersCredentialsRotateResponse](raw)
}

func (a *DriveApi) StorageProvidersDeactivate(providerId string) (sdktypes.StorageProvidersDeactivateResponse, error) {
    raw, err := a.client.Post(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/deactivate", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), nil, nil, nil, "")
    if err != nil {
        var zero sdktypes.StorageProvidersDeactivateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersDeactivateResponse](raw)
}

func (a *DriveApi) StorageProvidersTest(providerId string) (sdktypes.StorageProvidersTestResponse, error) {
    raw, err := a.client.Post(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/test", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), nil, nil, nil, "")
    if err != nil {
        var zero sdktypes.StorageProvidersTestResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersTestResponse](raw)
}

func (a *DriveApi) StorageProvidersBucketRetrieve(providerId string) (sdktypes.StorageProvidersBucketRetrieveResponse, error) {
    raw, err := a.client.Get(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/bucket", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProvidersBucketRetrieveResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersBucketRetrieveResponse](raw)
}

// Initialize storage bucket
func (a *DriveApi) StorageProvidersBucketUpdate(providerId string) (sdktypes.StorageProvidersBucketUpdateResponse, error) {
    raw, err := a.client.Put(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/bucket", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), nil, nil, nil, "")
    if err != nil {
        var zero sdktypes.StorageProvidersBucketUpdateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersBucketUpdateResponse](raw)
}

func (a *DriveApi) StorageProvidersBucketDelete(providerId string) (struct{}, error) {
    raw, err := a.client.Delete(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/bucket", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), nil, nil)
    if err != nil {
        var zero struct{}
        return zero, err
    }
    return decodeResult[struct{}](raw)
}

func (a *DriveApi) StorageProvidersObjectsList(providerId string, prefix *string, delimiter *string, cursor *string, pageSize *int, bucket *string, region *string) (sdktypes.StorageProvidersObjectsListResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "prefix", Value: func() interface{} { if prefix == nil { return nil }; return *prefix }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "delimiter", Value: func() interface{} { if delimiter == nil { return nil }; return *delimiter }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "cursor", Value: func() interface{} { if cursor == nil { return nil }; return *cursor }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "page_size", Value: func() interface{} { if pageSize == nil { return nil }; return *pageSize }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/objects", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProvidersObjectsListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersObjectsListResponse](raw)
}

func (a *DriveApi) StorageProvidersObjectsRetrieve(providerId string, objectKey string, bucket *string, region *string) (sdktypes.StorageProvidersObjectsRetrieveResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/objects/%s", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}), SerializePathParameter(objectKey, PathParameterSpec{Name: "objectKey", Style: "simple", Explode: false}))), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProvidersObjectsRetrieveResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersObjectsRetrieveResponse](raw)
}

func (a *DriveApi) StorageProvidersObjectsDelete(providerId string, objectKey string, bucket *string, region *string) (struct{}, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Delete(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/objects/%s", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}), SerializePathParameter(objectKey, PathParameterSpec{Name: "objectKey", Style: "simple", Explode: false}))), query), nil, nil)
    if err != nil {
        var zero struct{}
        return zero, err
    }
    return decodeResult[struct{}](raw)
}

func (a *DriveApi) StorageProvidersObjectsCopy(providerId string, body sdktypes.CopyProviderObjectRequest) (sdktypes.StorageProvidersObjectsCopyResponse, error) {
    raw, err := a.client.Post(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/objects/copy", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersObjectsCopyResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersObjectsCopyResponse](raw)
}

// Start a provider object multipart upload
func (a *DriveApi) StorageProvidersObjectsMultipartUploadCreate(providerId string, body sdktypes.CreateProviderObjectMultipartUploadRequest, bucket *string, region *string) (sdktypes.StorageProvidersObjectsMultipartUploadCreateResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Post(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/objects/multipart-uploads", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), query), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersObjectsMultipartUploadCreateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersObjectsMultipartUploadCreateResponse](raw)
}

// Presign provider object upload parts
func (a *DriveApi) StorageProvidersObjectsMultipartUploadPartsPresign(providerId string, body sdktypes.PresignProviderObjectUploadPartsRequest, bucket *string, region *string) (sdktypes.StorageProvidersObjectsMultipartUploadPartsPresignResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Post(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/objects/multipart-uploads/parts", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), query), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersObjectsMultipartUploadPartsPresignResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersObjectsMultipartUploadPartsPresignResponse](raw)
}

// Complete a provider object multipart upload
func (a *DriveApi) StorageProvidersObjectsMultipartUploadComplete(providerId string, body sdktypes.CompleteProviderObjectMultipartUploadRequest, bucket *string, region *string) (sdktypes.StorageProvidersObjectsMultipartUploadCompleteResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Post(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/objects/multipart-uploads/complete", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), query), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersObjectsMultipartUploadCompleteResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersObjectsMultipartUploadCompleteResponse](raw)
}

// Abort a provider object multipart upload
func (a *DriveApi) StorageProvidersObjectsMultipartUploadAbort(providerId string, body sdktypes.AbortProviderObjectMultipartUploadRequest, bucket *string, region *string) (sdktypes.StorageProvidersObjectsMultipartUploadAbortResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Post(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/objects/multipart-uploads/abort", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), query), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersObjectsMultipartUploadAbortResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersObjectsMultipartUploadAbortResponse](raw)
}

// Read a bucket CORS configuration
func (a *DriveApi) StorageProvidersBucketCorsRetrieve(providerId string, bucket *string, region *string) (sdktypes.StorageProvidersBucketCorsRetrieveResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/bucket/cors", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProvidersBucketCorsRetrieveResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersBucketCorsRetrieveResponse](raw)
}

// Replace a bucket CORS configuration
func (a *DriveApi) StorageProvidersBucketCorsUpdate(providerId string, body sdktypes.PutBucketCorsRequest, bucket *string, region *string) (sdktypes.StorageProvidersBucketCorsUpdateResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Put(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/bucket/cors", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), query), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersBucketCorsUpdateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersBucketCorsUpdateResponse](raw)
}

// List buckets visible to a Drive storage provider account
func (a *DriveApi) StorageProvidersBucketsList(providerId string, cursor *string, pageSize *int) (sdktypes.StorageProvidersBucketsListResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "cursor", Value: func() interface{} { if cursor == nil { return nil }; return *cursor }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "page_size", Value: func() interface{} { if pageSize == nil { return nil }; return *pageSize }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/buckets", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProvidersBucketsListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersBucketsListResponse](raw)
}

// List Drive storage provider bindings
func (a *DriveApi) StorageProviderBindingsList(bindingScope *string, spaceId *string, providerId *string, lifecycleStatus *string, cursor *string, pageSize *int) (sdktypes.StorageProviderBindingsListResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "binding_scope", Value: func() interface{} { if bindingScope == nil { return nil }; return *bindingScope }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "spaceId", Value: func() interface{} { if spaceId == nil { return nil }; return *spaceId }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "providerId", Value: func() interface{} { if providerId == nil { return nil }; return *providerId }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "lifecycleStatus", Value: func() interface{} { if lifecycleStatus == nil { return nil }; return *lifecycleStatus }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "cursor", Value: func() interface{} { if cursor == nil { return nil }; return *cursor }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "page_size", Value: func() interface{} { if pageSize == nil { return nil }; return *pageSize }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath("/drive/storage/bindings"), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProviderBindingsListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProviderBindingsListResponse](raw)
}

func (a *DriveApi) StorageProviderKindsList() (sdktypes.StorageProviderKindsListResponse, error) {
    raw, err := a.client.Get(CustomApiPath("/drive/storage/provider-kinds"), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProviderKindsListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProviderKindsListResponse](raw)
}

func (a *DriveApi) StorageProviderKindsCreate() (sdktypes.StorageProviderKindsCreateResponse201, error) {
    raw, err := a.client.Post(CustomApiPath("/drive/storage/provider-kinds"), nil, nil, nil, "")
    if err != nil {
        var zero sdktypes.StorageProviderKindsCreateResponse201
        return zero, err
    }
    return decodeResult[sdktypes.StorageProviderKindsCreateResponse201](raw)
}

func (a *DriveApi) StorageProviderKindsUpdate(providerKind string, body sdktypes.SetStorageProviderKindEnabledRequest) (sdktypes.StorageProviderKindsUpdateResponse, error) {
    raw, err := a.client.Patch(CustomApiPath(fmt.Sprintf("/drive/storage/provider-kinds/%s", SerializePathParameter(providerKind, PathParameterSpec{Name: "providerKind", Style: "simple", Explode: false}))), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProviderKindsUpdateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProviderKindsUpdateResponse](raw)
}

// Retrieve provider object content
func (a *DriveApi) StorageProvidersObjectsContentRetrieve(providerId string, objectKey string, bucket *string, region *string) (sdktypes.StorageProvidersObjectsContentRetrieveResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/object-contents/%s", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}), SerializePathParameter(objectKey, PathParameterSpec{Name: "objectKey", Style: "simple", Explode: false}))), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProvidersObjectsContentRetrieveResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersObjectsContentRetrieveResponse](raw)
}

// Write provider object content
func (a *DriveApi) StorageProvidersObjectsContentUpdate(providerId string, objectKey string, body sdktypes.UpdateProviderObjectContent, bucket *string, region *string) (sdktypes.StorageProvidersObjectsContentUpdateResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Put(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/object-contents/%s", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}), SerializePathParameter(objectKey, PathParameterSpec{Name: "objectKey", Style: "simple", Explode: false}))), query), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersObjectsContentUpdateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersObjectsContentUpdateResponse](raw)
}

func (a *DriveApi) StorageProviderAccountsList(vendorCode *string, status *string, search *string, scopeType *string, ownerUserId *string, mine *bool, includePlatform *bool, capabilityCode *string, cursor *string, pageSize *int) (sdktypes.StorageProviderAccountsListResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "vendorCode", Value: func() interface{} { if vendorCode == nil { return nil }; return *vendorCode }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "status", Value: func() interface{} { if status == nil { return nil }; return *status }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "search", Value: func() interface{} { if search == nil { return nil }; return *search }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "scopeType", Value: func() interface{} { if scopeType == nil { return nil }; return *scopeType }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "ownerUserId", Value: func() interface{} { if ownerUserId == nil { return nil }; return *ownerUserId }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "mine", Value: func() interface{} { if mine == nil { return nil }; return *mine }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "includePlatform", Value: func() interface{} { if includePlatform == nil { return nil }; return *includePlatform }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "capabilityCode", Value: func() interface{} { if capabilityCode == nil { return nil }; return *capabilityCode }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "cursor", Value: func() interface{} { if cursor == nil { return nil }; return *cursor }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "page_size", Value: func() interface{} { if pageSize == nil { return nil }; return *pageSize }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath("/drive/storage/provider-accounts"), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageProviderAccountsListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProviderAccountsListResponse](raw)
}

func (a *DriveApi) StorageProviderAccountsCreate(body sdktypes.CreateStorageProviderAccountRequest) (sdktypes.StorageProviderAccountsCreateResponse201, error) {
    raw, err := a.client.Post(CustomApiPath("/drive/storage/provider-accounts"), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProviderAccountsCreateResponse201
        return zero, err
    }
    return decodeResult[sdktypes.StorageProviderAccountsCreateResponse201](raw)
}

func (a *DriveApi) StorageProviderAccountDefaultsCreate() (sdktypes.StorageProviderAccountDefaultsCreateResponse201, error) {
    raw, err := a.client.Post(CustomApiPath("/drive/storage/provider-account-defaults"), nil, nil, nil, "")
    if err != nil {
        var zero sdktypes.StorageProviderAccountDefaultsCreateResponse201
        return zero, err
    }
    return decodeResult[sdktypes.StorageProviderAccountDefaultsCreateResponse201](raw)
}

// Retrieve the Drive storage overview
func (a *DriveApi) StorageOverviewRetrieve(trendMonths *string) (sdktypes.StorageOverviewRetrieveResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "trendMonths", Value: func() interface{} { if trendMonths == nil { return nil }; return *trendMonths }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath("/drive/storage/overview"), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageOverviewRetrieveResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageOverviewRetrieveResponse](raw)
}

func (a *DriveApi) StorageMigrationsList(status *string, pageSize *int, cursor *string) (sdktypes.StorageMigrationsListResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "status", Value: func() interface{} { if status == nil { return nil }; return *status }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "page_size", Value: func() interface{} { if pageSize == nil { return nil }; return *pageSize }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "cursor", Value: func() interface{} { if cursor == nil { return nil }; return *cursor }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath("/drive/storage/migrations"), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageMigrationsListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageMigrationsListResponse](raw)
}

func (a *DriveApi) StorageMigrationsCreate(body sdktypes.CreateStorageMigrationRequest) (sdktypes.StorageMigrationsCreateResponse, error) {
    raw, err := a.client.Post(CustomApiPath("/drive/storage/migrations"), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageMigrationsCreateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageMigrationsCreateResponse](raw)
}

func (a *DriveApi) StorageMigrationsRetrieve(migrationId string) (sdktypes.StorageMigrationsRetrieveResponse, error) {
    raw, err := a.client.Get(CustomApiPath(fmt.Sprintf("/drive/storage/migrations/%s", SerializePathParameter(migrationId, PathParameterSpec{Name: "migrationId", Style: "simple", Explode: false}))), nil, nil)
    if err != nil {
        var zero sdktypes.StorageMigrationsRetrieveResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageMigrationsRetrieveResponse](raw)
}

func (a *DriveApi) StorageMigrationsRun(migrationId string, body *sdktypes.RunStorageMigrationRequest) (sdktypes.StorageMigrationsRunResponse, error) {
    raw, err := a.client.Post(CustomApiPath(fmt.Sprintf("/drive/storage/migrations/%s/run", SerializePathParameter(migrationId, PathParameterSpec{Name: "migrationId", Style: "simple", Explode: false}))), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageMigrationsRunResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageMigrationsRunResponse](raw)
}

func (a *DriveApi) StorageMigrationsItemsList(migrationId string, status *string, pageSize *int, cursor *string) (sdktypes.StorageMigrationsItemsListResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "status", Value: func() interface{} { if status == nil { return nil }; return *status }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "page_size", Value: func() interface{} { if pageSize == nil { return nil }; return *pageSize }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "cursor", Value: func() interface{} { if cursor == nil { return nil }; return *cursor }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/migrations/%s/items", SerializePathParameter(migrationId, PathParameterSpec{Name: "migrationId", Style: "simple", Explode: false}))), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageMigrationsItemsListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageMigrationsItemsListResponse](raw)
}

func (a *DriveApi) StorageMigrationsCancel(migrationId string) (sdktypes.StorageMigrationsCancelResponse, error) {
    raw, err := a.client.Post(CustomApiPath(fmt.Sprintf("/drive/storage/migrations/%s/cancel", SerializePathParameter(migrationId, PathParameterSpec{Name: "migrationId", Style: "simple", Explode: false}))), nil, nil, nil, "")
    if err != nil {
        var zero sdktypes.StorageMigrationsCancelResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageMigrationsCancelResponse](raw)
}

// List tenant logical storage buckets
func (a *DriveApi) StorageLogicalBucketsList(pageSize *int, cursor *string) (sdktypes.StorageLogicalBucketsListResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "page_size", Value: func() interface{} { if pageSize == nil { return nil }; return *pageSize }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "cursor", Value: func() interface{} { if cursor == nil { return nil }; return *cursor }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath("/drive/storage/logical-buckets"), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageLogicalBucketsListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageLogicalBucketsListResponse](raw)
}

// Update a logical storage bucket
func (a *DriveApi) StorageLogicalBucketsUpdate(logicalBucketId string, body sdktypes.UpdateStorageLogicalBucketRequest) (sdktypes.StorageLogicalBucketsUpdateResponse, error) {
    raw, err := a.client.Put(CustomApiPath(fmt.Sprintf("/drive/storage/logical-buckets/%s", SerializePathParameter(logicalBucketId, PathParameterSpec{Name: "logicalBucketId", Style: "simple", Explode: false}))), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageLogicalBucketsUpdateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageLogicalBucketsUpdateResponse](raw)
}

// List business storage bindings
func (a *DriveApi) StorageBusinessBindingsList(scopeType *string, pageSize *int, cursor *string) (sdktypes.StorageBusinessBindingsListResponse, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "scope_type", Value: func() interface{} { if scopeType == nil { return nil }; return *scopeType }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "page_size", Value: func() interface{} { if pageSize == nil { return nil }; return *pageSize }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "cursor", Value: func() interface{} { if cursor == nil { return nil }; return *cursor }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Get(AppendQueryString(CustomApiPath("/drive/storage/business-bindings"), query), nil, nil)
    if err != nil {
        var zero sdktypes.StorageBusinessBindingsListResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageBusinessBindingsListResponse](raw)
}

// Assign a business scope to a logical storage bucket
func (a *DriveApi) StorageBusinessBindingsUpdate(scopeType string, scopeId string, body sdktypes.UpdateBusinessStorageBindingRequest) (sdktypes.StorageBusinessBindingsUpdateResponse, error) {
    raw, err := a.client.Put(CustomApiPath(fmt.Sprintf("/drive/storage/business-bindings/%s/%s", SerializePathParameter(scopeType, PathParameterSpec{Name: "scopeType", Style: "simple", Explode: false}), SerializePathParameter(scopeId, PathParameterSpec{Name: "scopeId", Style: "simple", Explode: false}))), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageBusinessBindingsUpdateResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageBusinessBindingsUpdateResponse](raw)
}

// Clear a business storage binding
func (a *DriveApi) StorageBusinessBindingsDelete(scopeType string, scopeId string) (struct{}, error) {
    raw, err := a.client.Delete(CustomApiPath(fmt.Sprintf("/drive/storage/business-bindings/%s/%s", SerializePathParameter(scopeType, PathParameterSpec{Name: "scopeType", Style: "simple", Explode: false}), SerializePathParameter(scopeId, PathParameterSpec{Name: "scopeId", Style: "simple", Explode: false}))), nil, nil)
    if err != nil {
        var zero struct{}
        return zero, err
    }
    return decodeResult[struct{}](raw)
}

// One-click initialize a storage provider
func (a *DriveApi) StorageProvidersInitialize(providerId string, body *sdktypes.InitializeStorageProviderRequest) (sdktypes.StorageProvidersInitializeResponse, error) {
    raw, err := a.client.Post(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/initialize", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersInitializeResponse
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersInitializeResponse](raw)
}

// Create a presigned download grant for a provider object
func (a *DriveApi) StorageProvidersObjectsPresignedDownloadCreate(providerId string, body sdktypes.PresignProviderObjectDownloadRequest, bucket *string, region *string) (sdktypes.StorageProvidersObjectsPresignedDownloadCreateResponse201, error) {
    query := BuildQueryString([]QueryParameterSpec{
        {Name: "bucket", Value: func() interface{} { if bucket == nil { return nil }; return *bucket }(), Style: "form", Explode: true, AllowReserved: false},
        {Name: "region", Value: func() interface{} { if region == nil { return nil }; return *region }(), Style: "form", Explode: true, AllowReserved: false},
    })
    raw, err := a.client.Post(AppendQueryString(CustomApiPath(fmt.Sprintf("/drive/storage/providers/%s/objects/download-grants", SerializePathParameter(providerId, PathParameterSpec{Name: "providerId", Style: "simple", Explode: false}))), query), body, nil, nil, "application/json")
    if err != nil {
        var zero sdktypes.StorageProvidersObjectsPresignedDownloadCreateResponse201
        return zero, err
    }
    return decodeResult[sdktypes.StorageProvidersObjectsPresignedDownloadCreateResponse201](raw)
}

type PathParameterSpec struct {
    Name    string
    Style   string
    Explode bool
}

func SerializePathParameter(value interface{}, spec PathParameterSpec) string {
    if value == nil {
        return ""
    }
    style := spec.Style
    if style == "" {
        style = "simple"
    }

    switch typed := value.(type) {
    case []string:
        return SerializePathArray(spec.Name, stringSliceToInterface(typed), style, spec.Explode)
    case []int:
        return SerializePathArray(spec.Name, intSliceToInterface(typed), style, spec.Explode)
    case []interface{}:
        return SerializePathArray(spec.Name, typed, style, spec.Explode)
    case map[string]string:
        return SerializePathObject(spec.Name, stringMapToInterface(typed), style, spec.Explode)
    case map[string]int:
        return SerializePathObject(spec.Name, intMapToInterface(typed), style, spec.Explode)
    case map[string]interface{}:
        return SerializePathObject(spec.Name, typed, style, spec.Explode)
    default:
        return PathPrefix(spec.Name, style) + url.PathEscape(fmt.Sprint(value))
    }
}

func SerializePathArray(name string, values []interface{}, style string, explode bool) string {
    serialized := make([]string, 0, len(values))
    for _, item := range values {
        if item != nil {
            serialized = append(serialized, url.PathEscape(fmt.Sprint(item)))
        }
    }
    if len(serialized) == 0 {
        return PathPrefix(name, style)
    }
    if style == "matrix" {
        if explode {
            parts := make([]string, 0, len(serialized))
            for _, item := range serialized {
                parts = append(parts, ";"+name+"="+item)
            }
            return strings.Join(parts, "")
        }
        return ";" + name + "=" + strings.Join(serialized, ",")
    }
    separator := ","
    if explode {
        separator = "."
    }
    return PathPrefix(name, style) + strings.Join(serialized, separator)
}

func SerializePathObject(name string, values map[string]interface{}, style string, explode bool) string {
    entries := make([]string, 0, len(values)*2)
    exploded := make([]string, 0, len(values))
    for key, value := range values {
        if value == nil {
            continue
        }
        escapedKey := url.PathEscape(key)
        escapedValue := url.PathEscape(fmt.Sprint(value))
        if explode {
            if style == "matrix" {
                exploded = append(exploded, ";"+escapedKey+"="+escapedValue)
            } else {
                exploded = append(exploded, escapedKey+"="+escapedValue)
            }
        } else {
            entries = append(entries, escapedKey, escapedValue)
        }
    }
    if style == "matrix" {
        if explode {
            return strings.Join(exploded, "")
        }
        return ";" + name + "=" + strings.Join(entries, ",")
    }
    if explode {
        separator := ","
        if style == "label" {
            separator = "."
        }
        return PathPrefix(name, style) + strings.Join(exploded, separator)
    }
    return PathPrefix(name, style) + strings.Join(entries, ",")
}

func PathPrefix(name string, style string) string {
    if style == "label" {
        return "."
    }
    if style == "matrix" {
        return ";" + name
    }
    return ""
}
type QueryParameterSpec struct {
    Name          string
    Value         interface{}
    Style         string
    Explode       bool
    AllowReserved bool
    ContentType   string
}

func BuildQueryString(parameters []QueryParameterSpec) string {
    pairs := make([]string, 0)
    for _, parameter := range parameters {
        AppendSerializedParameter(&pairs, parameter)
    }
    return strings.Join(pairs, "&")
}

func AppendSerializedParameter(pairs *[]string, parameter QueryParameterSpec) {
    if parameter.Value == nil {
        return
    }

    if parameter.ContentType != "" {
        encoded, _ := json.Marshal(parameter.Value)
        *pairs = append(*pairs, url.QueryEscape(parameter.Name)+"="+EncodeQueryValue(string(encoded), parameter.AllowReserved))
        return
    }

    style := parameter.Style
    if style == "" {
        style = "form"
    }

    switch value := parameter.Value.(type) {
    case []string:
        AppendArrayParameter(pairs, parameter.Name, stringSliceToInterface(value), style, parameter.Explode, parameter.AllowReserved)
    case []int:
        AppendArrayParameter(pairs, parameter.Name, intSliceToInterface(value), style, parameter.Explode, parameter.AllowReserved)
    case []interface{}:
        AppendArrayParameter(pairs, parameter.Name, value, style, parameter.Explode, parameter.AllowReserved)
    case map[string]int:
        AppendObjectParameter(pairs, parameter.Name, intMapToInterface(value), style, parameter.Explode, parameter.AllowReserved)
    case map[string]string:
        AppendObjectParameter(pairs, parameter.Name, stringMapToInterface(value), style, parameter.Explode, parameter.AllowReserved)
    case map[string]interface{}:
        if style == "deepObject" {
            AppendDeepObjectParameter(pairs, parameter.Name, value, parameter.AllowReserved)
        } else {
            AppendObjectParameter(pairs, parameter.Name, value, style, parameter.Explode, parameter.AllowReserved)
        }
    default:
        *pairs = append(*pairs, url.QueryEscape(parameter.Name)+"="+EncodeQueryValue(fmt.Sprint(value), parameter.AllowReserved))
    }
}

func AppendArrayParameter(pairs *[]string, name string, value []interface{}, style string, explode bool, allowReserved bool) {
    values := make([]string, 0, len(value))
    for _, item := range value {
        if item != nil {
            values = append(values, fmt.Sprint(item))
        }
    }
    if len(values) == 0 {
        return
    }
    if style == "form" && explode {
        for _, item := range values {
            *pairs = append(*pairs, url.QueryEscape(name)+"="+EncodeQueryValue(item, allowReserved))
        }
        return
    }
    *pairs = append(*pairs, url.QueryEscape(name)+"="+EncodeQueryValue(strings.Join(values, ","), allowReserved))
}

func AppendObjectParameter(pairs *[]string, name string, value map[string]interface{}, style string, explode bool, allowReserved bool) {
    entries := make([]string, 0, len(value)*2)
    for key, item := range value {
        if item == nil {
            continue
        }
        if style == "form" && explode {
            *pairs = append(*pairs, url.QueryEscape(key)+"="+EncodeQueryValue(fmt.Sprint(item), allowReserved))
            continue
        }
        entries = append(entries, key, fmt.Sprint(item))
    }
    if len(entries) == 0 {
        return
    }
    if !(style == "form" && explode) {
        *pairs = append(*pairs, url.QueryEscape(name)+"="+EncodeQueryValue(strings.Join(entries, ","), allowReserved))
    }
}

func AppendDeepObjectParameter(pairs *[]string, name string, value map[string]interface{}, allowReserved bool) {
    for key, item := range value {
        if item == nil {
            continue
        }
        *pairs = append(*pairs, url.QueryEscape(fmt.Sprintf("%s[%s]", name, key))+"="+EncodeQueryValue(fmt.Sprint(item), allowReserved))
    }
}

func EncodeQueryValue(value string, allowReserved bool) string {
    encoded := url.QueryEscape(value)
    if !allowReserved {
        return encoded
    }
    replacements := map[string]string{
        "%3A": ":", "%2F": "/", "%3F": "?", "%23": "#",
        "%5B": "[", "%5D": "]", "%40": "@", "%21": "!",
        "%24": "$", "%26": "&", "%27": "'", "%28": "(",
        "%29": ")", "%2A": "*", "%2B": "+", "%2C": ",",
        "%3B": ";", "%3D": "=",
    }
    for escaped, reserved := range replacements {
        encoded = strings.ReplaceAll(encoded, escaped, reserved)
    }
    return encoded
}



func stringSliceToInterface(values []string) []interface{} {
    result := make([]interface{}, 0, len(values))
    for _, value := range values {
        result = append(result, value)
    }
    return result
}

func intSliceToInterface(values []int) []interface{} {
    result := make([]interface{}, 0, len(values))
    for _, value := range values {
        result = append(result, value)
    }
    return result
}

func stringMapToInterface(values map[string]string) map[string]interface{} {
    result := make(map[string]interface{}, len(values))
    for key, value := range values {
        result[key] = value
    }
    return result
}

func intMapToInterface(values map[string]int) map[string]interface{} {
    result := make(map[string]interface{}, len(values))
    for key, value := range values {
        result[key] = value
    }
    return result
}
