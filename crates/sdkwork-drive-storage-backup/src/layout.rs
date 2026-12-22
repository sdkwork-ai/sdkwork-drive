use crate::BackupError;

pub(crate) const OBJECTS_DIRECTORY: &str = "objects";
pub(crate) const MANIFEST_FILE_NAME: &str = "backup-manifest.json";
pub(crate) const TEMP_DIRECTORY: &str = ".sdkwork-backup-tmp";

pub(crate) fn local_object_relative_path(bucket: &str, key: &str) -> Result<String, BackupError> {
    if key.is_empty() {
        return Err(BackupError::InvalidObjectKey {
            key: key.to_string(),
            reason: "object key must not be empty".to_string(),
        });
    }
    if key.as_bytes().contains(&0) {
        return Err(BackupError::InvalidObjectKey {
            key: key.to_string(),
            reason: "object key must not contain NUL bytes".to_string(),
        });
    }

    let encoded_segments: Vec<String> = key.split('/').map(encode_segment).collect();
    Ok(format!(
        "{OBJECTS_DIRECTORY}/{bucket}/{}",
        encoded_segments.join("/")
    ))
}

fn encode_segment(segment: &str) -> String {
    if segment.is_empty() {
        return "%00".to_string();
    }
    let reserved = is_windows_reserved_device_name(segment);
    let encode_dots = segment == "." || segment == ".." || segment.ends_with('.');
    let mut encoded = String::with_capacity(segment.len());
    for (index, byte) in segment.bytes().enumerate() {
        let keep = !(index == 0 && reserved)
            && (byte.is_ascii_alphanumeric()
                || matches!(byte, b'-' | b'_')
                || (byte == b'.' && !encode_dots));
        if keep {
            encoded.push(char::from(byte));
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    encoded
}

fn is_windows_reserved_device_name(segment: &str) -> bool {
    let stem = segment
        .split('.')
        .next()
        .unwrap_or(segment)
        .trim_end_matches(' ')
        .to_ascii_uppercase();
    matches!(
        stem.as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeSet;

    #[test]
    fn ordinary_keys_keep_their_readable_nested_path() {
        assert_eq!(
            local_object_relative_path("bucket-123", "folder/readme.txt").unwrap(),
            "objects/bucket-123/folder/readme.txt"
        );
        assert_eq!(
            local_object_relative_path("bucket-123", "folder/file name.txt").unwrap(),
            "objects/bucket-123/folder/file%20name.txt"
        );
    }

    #[test]
    fn traversal_segments_and_windows_device_names_are_encoded() {
        assert_eq!(
            local_object_relative_path("bucket-123", "../escape.txt").unwrap(),
            "objects/bucket-123/%2E%2E/escape.txt"
        );
        assert_eq!(
            local_object_relative_path("bucket-123", "/absolute.txt").unwrap(),
            "objects/bucket-123/%00/absolute.txt"
        );
        assert_eq!(
            local_object_relative_path("bucket-123", "CON.txt").unwrap(),
            "objects/bucket-123/%43ON.txt"
        );
        assert_eq!(
            local_object_relative_path("bucket-123", "trailing.").unwrap(),
            "objects/bucket-123/trailing%2E"
        );
    }

    #[test]
    fn tricky_keys_map_to_unique_safe_relative_paths() {
        let keys = [
            "../escape.txt",
            "/absolute.txt",
            "a//b.txt",
            "a/./b.txt",
            "a/../b.txt",
            "folder/file name.txt",
            "folder/%2e%2e/x",
            "CON",
            "con.txt",
            "trailing.",
            "unicode/文件.txt",
            "trailing/",
            "a/b",
            "a%2Fb",
        ];
        let mut seen = BTreeSet::new();
        for key in keys {
            let path = local_object_relative_path("bucket-123", key).unwrap();
            assert!(
                path.starts_with("objects/bucket-123/"),
                "path escaped bucket root: {path}"
            );
            for segment in path.split('/') {
                assert!(
                    !segment.is_empty() && segment != "." && segment != "..",
                    "unsafe segment {segment:?} in {path}"
                );
                assert!(!segment.contains('\\') && !segment.contains(':'));
            }
            assert!(seen.insert(path), "two object keys mapped to the same path");
        }
        assert_eq!(seen.len(), keys.len());
    }
}
