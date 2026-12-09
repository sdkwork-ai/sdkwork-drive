use crate::app_context::DriveRequestContext;
use crate::dto::ScanUploadConfigResponse;
use crate::error::ProblemDetail;
use crate::response::success_resource;
use crate::state::AppState;
use axum::extract::State;
use axum::http::StatusCode;
use axum::{Extension, Json};
use sdkwork_utils_rust::{SdkWorkApiResponse, SdkWorkResourceData};

/// Publish the deployment's scan-to-upload entry (landing URL template and
/// limits) so a desktop client never has to know the Drive web origin.
pub(crate) async fn get_scan_upload_config(
    State(state): State<AppState>,
    Extension(ctx): Extension<DriveRequestContext>,
) -> Result<
    Json<SdkWorkApiResponse<SdkWorkResourceData<ScanUploadConfigResponse>>>,
    (StatusCode, Json<ProblemDetail>),
> {
    ctx.resolve_tenant_id()?;
    Ok(success_resource(ScanUploadConfigResponse::from(
        state.scan_upload_config.clone(),
    )))
}
