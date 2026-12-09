use crate::app_context::DriveRequestContext;
use crate::dto::{PageQuery, UploadRecordResponse, UploadUsageSummaryResponse};
use crate::error::{problem, map_service_error, ProblemDetail, SdkWorkResultCode};
use crate::response::{success_list_page_simple, success_resource, DriveListHttpResponse};
use crate::state::AppState;
use crate::validators::{next_page_token, parse_page_request};
use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use sdkwork_drive_workspace_service::application::upload_usage_service::{
    DriveUploadUsageService, GetUserUploadUsageCommand, ListUserUploadsCommand,
};
use sdkwork_drive_workspace_service::infrastructure::sql::upload_usage_store::SqlUploadUsageStore;
use sdkwork_utils_rust::{SdkWorkApiResponse, SdkWorkResourceData};

/// Bytes and upload count the signed-in caller currently occupies.
pub(crate) async fn get_user_upload_usage(
    State(state): State<AppState>,
    Extension(ctx): Extension<DriveRequestContext>,
) -> Result<
    Json<SdkWorkApiResponse<SdkWorkResourceData<UploadUsageSummaryResponse>>>,
    (StatusCode, Json<ProblemDetail>),
> {
    let tenant_id = ctx.resolve_tenant_id()?;
    let user_id = require_user_id(&ctx)?;
    let service = DriveUploadUsageService::new(SqlUploadUsageStore::new(state.pool.clone()));
    let summary = service
        .get_user_usage(GetUserUploadUsageCommand { tenant_id, user_id })
        .await
        .map_err(map_service_error)?;
    Ok(success_resource(UploadUsageSummaryResponse {
        used_bytes: summary.used_bytes,
        upload_count: summary.upload_count,
    }))
}

/// Newest uploads of the signed-in caller.
pub(crate) async fn list_user_uploads(
    State(state): State<AppState>,
    Extension(ctx): Extension<DriveRequestContext>,
    Query(query): Query<PageQuery>,
) -> Result<DriveListHttpResponse<UploadRecordResponse>, (StatusCode, Json<ProblemDetail>)> {
    let tenant_id = ctx.resolve_tenant_id()?;
    let user_id = require_user_id(&ctx)?;
    let page = parse_page_request(query.page_size, query.page_token)?;
    let service = DriveUploadUsageService::new(SqlUploadUsageStore::new(state.pool.clone()));
    let records = service
        .list_user_uploads(ListUserUploadsCommand {
            tenant_id,
            user_id,
            limit: page.limit + 1,
            offset: page.offset,
        })
        .await
        .map_err(map_service_error)?;
    let mut items = records
        .into_iter()
        .map(UploadRecordResponse::from)
        .collect::<Vec<_>>();
    let next_page_token = next_page_token(&mut items, page);
    Ok(success_list_page_simple(items, page, next_page_token))
}

fn require_user_id(
    ctx: &DriveRequestContext,
) -> Result<String, (StatusCode, Json<ProblemDetail>)> {
    let user_id = ctx.user_id.trim().to_string();
    if user_id.is_empty() {
        return Err(problem(
            StatusCode::UNAUTHORIZED,
            "unauthorized",
            "upload usage requires a signed-in user",
            SdkWorkResultCode::AuthenticationRequired,
        ));
    }
    Ok(user_id)
}
