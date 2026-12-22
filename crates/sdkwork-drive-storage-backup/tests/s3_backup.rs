use axum::body::Body;
use axum::extract::State;
use axum::http::{header, HeaderMap, HeaderValue, Method, StatusCode, Uri};
use axum::response::Response;
use axum::Router;
use sdkwork_drive_storage_backup::{
    ObjectStorageBackup, ObjectStorageBackupConfig, DEFAULT_BACKUP_PROVIDER,
};
use sdkwork_drive_storage_contract::DriveStorageProviderKind;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tempfile::tempdir;

#[derive(Clone)]
struct MockObject {
    key: String,
    body: Vec<u8>,
    content_type: &'static str,
    etag: String,
}

#[derive(Debug, Clone)]
struct CapturedRequest {
    method: String,
    path: String,
    query: String,
    headers: Vec<(String, String)>,
}

#[derive(Clone)]
struct MockState {
    bucket: Arc<String>,
    objects: Arc<Vec<MockObject>>,
    page_size: usize,
    requests: Arc<Mutex<Vec<CapturedRequest>>>,
}

async fn start_mock_s3(
    bucket: &str,
    objects: Vec<MockObject>,
) -> (String, Arc<Mutex<Vec<CapturedRequest>>>) {
    let requests = Arc::new(Mutex::new(Vec::new()));
    let state = MockState {
        bucket: Arc::new(bucket.to_string()),
        objects: Arc::new(objects),
        page_size: 2,
        requests: requests.clone(),
    };
    let router = Router::new().fallback(mock_s3).with_state(state);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("mock s3 listener should bind");
    let address = listener
        .local_addr()
        .expect("mock s3 listener address should be available");
    tokio::spawn(async move {
        axum::serve(listener, router)
            .await
            .expect("mock s3 server should run");
    });
    (format!("http://{address}"), requests)
}

async fn mock_s3(
    State(state): State<MockState>,
    method: Method,
    uri: Uri,
    headers: HeaderMap,
) -> Response {
    let query = uri.query().unwrap_or_default().to_string();
    let captured_headers = headers
        .iter()
        .filter_map(|(name, value)| {
            value
                .to_str()
                .ok()
                .map(|value| (name.as_str().to_ascii_lowercase(), value.to_string()))
        })
        .collect();
    state
        .requests
        .lock()
        .expect("captured request mutex should not be poisoned")
        .push(CapturedRequest {
            method: method.as_str().to_string(),
            path: uri.path().to_string(),
            query: query.clone(),
            headers: captured_headers,
        });

    let bucket_root = format!("/{}", state.bucket);
    if method == Method::GET
        && (uri.path() == bucket_root || uri.path() == format!("{bucket_root}/"))
    {
        return list_objects(&state, &query);
    }

    let Some(encoded_key) = uri
        .path()
        .strip_prefix(&format!("{bucket_root}/"))
        .map(percent_decode)
    else {
        return empty_response(StatusCode::NOT_FOUND);
    };
    let Some(object) = state
        .objects
        .iter()
        .find(|object| object.key == encoded_key)
    else {
        return empty_response(StatusCode::NOT_FOUND);
    };
    match method {
        Method::HEAD => head_object(object),
        Method::GET => get_object(object, &headers),
        _ => empty_response(StatusCode::METHOD_NOT_ALLOWED),
    }
}

fn list_objects(state: &MockState, query: &str) -> Response {
    let params: HashMap<String, String> = url::form_urlencoded::parse(query.as_bytes())
        .into_owned()
        .collect();
    let prefix = params.get("prefix").cloned().unwrap_or_default();
    let mut objects: Vec<&MockObject> = state
        .objects
        .iter()
        .filter(|object| object.key.starts_with(&prefix))
        .collect();
    objects.sort_by(|left, right| left.key.cmp(&right.key));
    let start = params
        .get("continuation-token")
        .and_then(|value| value.parse::<usize>().ok())
        .unwrap_or(0)
        .min(objects.len());
    let end = (start + state.page_size).min(objects.len());
    let is_truncated = end < objects.len();
    let mut xml = String::from(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\
         <ListBucketResult xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\">",
    );
    xml.push_str(&format!("<Name>{}</Name>", xml_escape(&state.bucket)));
    xml.push_str(&format!("<Prefix>{}</Prefix>", xml_escape(&prefix)));
    xml.push_str(&format!("<KeyCount>{}</KeyCount>", end - start));
    xml.push_str("<MaxKeys>1000</MaxKeys>");
    xml.push_str(&format!("<IsTruncated>{is_truncated}</IsTruncated>"));
    if is_truncated {
        xml.push_str(&format!(
            "<NextContinuationToken>{end}</NextContinuationToken>"
        ));
    }
    for object in &objects[start..end] {
        xml.push_str("<Contents>");
        xml.push_str(&format!("<Key>{}</Key>", xml_escape(&object.key)));
        xml.push_str("<LastModified>2026-01-01T00:00:00.000Z</LastModified>");
        xml.push_str(&format!("<ETag>{}</ETag>", xml_escape(&object.etag)));
        xml.push_str(&format!("<Size>{}</Size>", object.body.len()));
        xml.push_str("<StorageClass>STANDARD</StorageClass>");
        xml.push_str("</Contents>");
    }
    xml.push_str("</ListBucketResult>");
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "application/xml")
        .body(Body::from(xml))
        .expect("list response should build")
}

fn head_object(object: &MockObject) -> Response {
    let mut response = empty_response(StatusCode::OK);
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_LENGTH,
        HeaderValue::from_str(&object.body.len().to_string())
            .expect("content-length header should be valid"),
    );
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static(object.content_type),
    );
    headers.insert(
        header::ETAG,
        HeaderValue::from_str(&object.etag).expect("etag header should be valid"),
    );
    response
}

fn get_object(object: &MockObject, headers: &HeaderMap) -> Response {
    let total = object.body.len();
    if let Some(range) = headers
        .get(header::RANGE)
        .and_then(|value| value.to_str().ok())
    {
        let Some((start, end)) = parse_range(range, total) else {
            return empty_response(StatusCode::RANGE_NOT_SATISFIABLE);
        };
        let bytes = object.body[start..=end].to_vec();
        let mut response = Response::builder()
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_TYPE, object.content_type)
            .header(header::ETAG, &object.etag)
            .header(header::ACCEPT_RANGES, "bytes")
            .header(
                header::CONTENT_RANGE,
                format!("bytes {start}-{end}/{total}"),
            )
            .header(header::CONTENT_LENGTH, bytes.len().to_string())
            .body(Body::from(bytes))
            .expect("range response should build");
        response.headers_mut().insert(
            header::CONTENT_TYPE,
            HeaderValue::from_static(object.content_type),
        );
        return response;
    }

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, object.content_type)
        .header(header::ETAG, &object.etag)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, total.to_string())
        .body(Body::from(object.body.clone()))
        .expect("object response should build")
}

fn parse_range(value: &str, total: usize) -> Option<(usize, usize)> {
    let value = value.strip_prefix("bytes=")?;
    let (start, end) = value.split_once('-')?;
    let start = start.parse::<usize>().ok()?;
    let end = end.parse::<usize>().ok()?;
    if total == 0 || start > end || end >= total {
        return None;
    }
    Some((start, end))
}

fn empty_response(status: StatusCode) -> Response {
    Response::builder()
        .status(status)
        .body(Body::empty())
        .expect("empty response should build")
}

fn xml_escape(value: &str) -> String {
    let mut escaped = String::with_capacity(value.len());
    for character in value.chars() {
        match character {
            '&' => escaped.push_str("&amp;"),
            '<' => escaped.push_str("&lt;"),
            '>' => escaped.push_str("&gt;"),
            '"' => escaped.push_str("&quot;"),
            '\'' => escaped.push_str("&apos;"),
            _ => escaped.push(character),
        }
    }
    escaped
}

fn percent_decode(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            if let (Some(high), Some(low)) =
                (hex_value(bytes[index + 1]), hex_value(bytes[index + 2]))
            {
                decoded.push((high << 4) | low);
                index += 3;
                continue;
            }
        }
        decoded.push(bytes[index]);
        index += 1;
    }
    String::from_utf8_lossy(&decoded).into_owned()
}

fn hex_value(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

#[tokio::test]
async fn configured_tencent_cos_backup_uses_the_s3_adapter_and_writes_local_files() {
    let objects = vec![
        MockObject {
            key: "folder/a.txt".to_string(),
            body: b"alpha".to_vec(),
            content_type: "text/plain",
            etag: "\"etag-a\"".to_string(),
        },
        MockObject {
            key: "folder/b.bin".to_string(),
            body: b"0123456789".to_vec(),
            content_type: "application/octet-stream",
            etag: "\"etag-b\"".to_string(),
        },
        MockObject {
            key: "folder/sub/empty.txt".to_string(),
            body: Vec::new(),
            content_type: "text/plain",
            etag: "\"etag-empty\"".to_string(),
        },
        MockObject {
            key: "outside.txt".to_string(),
            body: b"outside".to_vec(),
            content_type: "text/plain",
            etag: "\"etag-outside\"".to_string(),
        },
    ];
    let (endpoint, captured_requests) = start_mock_s3("backup-bucket", objects).await;
    let config = ObjectStorageBackupConfig::new(DEFAULT_BACKUP_PROVIDER.clone(), "backup-bucket")
        .with_endpoint(endpoint)
        .with_region("ap-guangzhou")
        .with_prefix("folder/")
        .with_credentials("test-access-key", "test-secret-key")
        .with_force_path_style(true)
        .with_strict_tls(false);
    let backup = ObjectStorageBackup::new(config).expect("backup service should build");
    let temp = tempdir().expect("temp directory should exist");
    let destination = temp.path().join("backup");
    let request = backup
        .config()
        .backup_request(&destination)
        .with_chunk_size_bytes(4);
    let result = backup
        .backup_with_request(&request)
        .await
        .expect("S3 backup should complete");

    assert_eq!(result.manifest.provider, "tencent_cos");
    assert_eq!(result.manifest.bucket, "backup-bucket");
    assert_eq!(result.manifest.prefix.as_deref(), Some("folder/"));
    assert_eq!(result.manifest.object_count, 3);
    assert_eq!(result.manifest.total_bytes, 15);
    assert_eq!(
        std::fs::read(destination.join("objects/backup-bucket/folder/a.txt"))
            .expect("a.txt should exist"),
        b"alpha"
    );
    assert_eq!(
        std::fs::read(destination.join("objects/backup-bucket/folder/b.bin"))
            .expect("b.bin should exist"),
        b"0123456789"
    );
    assert_eq!(
        std::fs::read(destination.join("objects/backup-bucket/folder/sub/empty.txt"))
            .expect("empty.txt should exist"),
        b""
    );
    assert!(!destination
        .join("objects/backup-bucket/outside.txt")
        .exists());
    assert!(result.manifest_path.is_file());

    let requests = captured_requests
        .lock()
        .expect("captured request mutex should not be poisoned")
        .clone();
    let list_requests: Vec<&CapturedRequest> = requests
        .iter()
        .filter(|request| {
            request.method == "GET" && request.path.trim_end_matches('/') == "/backup-bucket"
        })
        .collect();
    assert!(
        list_requests.len() >= 2,
        "the mock page size must force pagination: {list_requests:?}"
    );
    assert!(list_requests
        .iter()
        .any(|request| request.query.contains("continuation-token=2")));
    assert!(requests
        .iter()
        .all(|request| request.path.starts_with("/backup-bucket")));
    assert!(requests.iter().any(|request| request
        .headers
        .iter()
        .any(|(name, value)| name == "authorization"
            && value.contains("Credential=test-access-key/"))));
    assert!(requests.iter().any(|request| {
        request.method == "HEAD" && request.path == "/backup-bucket/folder/b.bin"
    }));
    for expected_range in ["bytes=0-3", "bytes=4-7", "bytes=8-9"] {
        assert!(
            requests.iter().any(|request| {
                request.method == "GET"
                    && request.path == "/backup-bucket/folder/b.bin"
                    && request
                        .headers
                        .iter()
                        .any(|(name, value)| name == "range" && value == expected_range)
            }),
            "missing range request {expected_range}: {requests:?}"
        );
    }
}

#[tokio::test]
async fn another_configured_provider_uses_the_same_local_backup_pipeline() {
    let objects = vec![MockObject {
        key: "tenant/note.txt".to_string(),
        body: b"aliyun body".to_vec(),
        content_type: "text/plain",
        etag: "\"etag-note\"".to_string(),
    }];
    let (endpoint, _captured_requests) = start_mock_s3("aliyun-backup-bucket", objects).await;
    let config =
        ObjectStorageBackupConfig::new(DriveStorageProviderKind::AliyunOss, "aliyun-backup-bucket")
            .with_endpoint(endpoint)
            .with_region("cn-hangzhou")
            .with_credentials("aliyun-access-key", "aliyun-secret-key")
            .with_force_path_style(true)
            .with_strict_tls(false);
    let backup = ObjectStorageBackup::new(config).expect("Aliyun OSS backup service should build");
    let temp = tempdir().expect("temp directory should exist");
    let destination = temp.path().join("backup");
    let result = backup
        .backup(&destination)
        .await
        .expect("Aliyun OSS backup should complete");

    assert_eq!(result.manifest.provider, "aliyun_oss");
    assert_eq!(result.manifest.bucket, "aliyun-backup-bucket");
    assert_eq!(result.manifest.object_count, 1);
    assert_eq!(
        std::fs::read(destination.join("objects/aliyun-backup-bucket/tenant/note.txt"))
            .expect("note.txt should exist"),
        b"aliyun body"
    );
}
