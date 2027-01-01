//! Deployment configuration for the scan-to-upload surface.
//!
//! The desktop side creates a temporary folder plus a writer share link and
//! renders the landing URL as a QR code. The landing URL belongs to this Drive
//! deployment (it points at the Drive web app's `/scan-upload` page), so the
//! deployment owns it here and the app API publishes it to clients; a client
//! never has to know the Drive web origin.
//!
//! Template placeholders substituted by the client: `{token}`, `{spaceId}`,
//! `{nodeId}` and `{purpose}`.

/// Landing surface the QR code should open.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ScanUploadEntryMode {
    /// Plain web page (opened by any scanner, including the WeChat browser).
    H5,
    /// WeChat mini-program entry URL (URL Link / 普通链接二维码 rule).
    MiniProgram,
}

impl ScanUploadEntryMode {
    /// Wire value used by the app API response.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::H5 => "h5",
            Self::MiniProgram => "miniprogram",
        }
    }

    /// Parse `SDKWORK_DRIVE_SCAN_UPLOAD_ENTRY_MODE`; anything else is H5.
    pub fn parse(value: &str) -> Self {
        if value.trim().eq_ignore_ascii_case("miniprogram")
            || value.trim().eq_ignore_ascii_case("mini-program")
            || value.trim().eq_ignore_ascii_case("mini_program")
        {
            Self::MiniProgram
        } else {
            Self::H5
        }
    }
}

/// Default share-link lifetime for one scan session.
pub const DEFAULT_SCAN_UPLOAD_TTL_SECONDS: i64 = 600;

/// Default read ceiling for the image the desktop fetches back.
pub const DEFAULT_SCAN_UPLOAD_MAX_IMAGE_BYTES: i64 = 20 * 1024 * 1024;

/// Scan-to-upload deployment configuration.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ScanUploadConfig {
    /// Which entry the QR code should use.
    pub entry_mode: ScanUploadEntryMode,
    /// H5 landing URL template; `None` disables scan upload on this deployment.
    pub landing_url_template: Option<String>,
    /// WeChat mini-program landing URL template.
    pub mini_program_landing_url_template: Option<String>,
    /// Share-link lifetime for one session, in seconds.
    pub ttl_seconds: i64,
    /// Largest image the desktop may read back, in bytes.
    pub max_image_bytes: i64,
}

impl Default for ScanUploadConfig {
    fn default() -> Self {
        Self {
            entry_mode: ScanUploadEntryMode::H5,
            landing_url_template: None,
            mini_program_landing_url_template: None,
            ttl_seconds: DEFAULT_SCAN_UPLOAD_TTL_SECONDS,
            max_image_bytes: DEFAULT_SCAN_UPLOAD_MAX_IMAGE_BYTES,
        }
    }
}

impl ScanUploadConfig {
    /// Resolve the configuration from the process environment.
    pub fn from_env() -> Self {
        let public_base = std::env::var("SDKWORK_DRIVE_APPLICATION_PUBLIC_HTTP_URL")
            .ok()
            .map(|value| value.trim().trim_end_matches('/').to_string())
            .filter(|value| !value.is_empty());
        Self::from_values(
            std::env::var("SDKWORK_DRIVE_SCAN_UPLOAD_ENTRY_MODE")
                .ok()
                .as_deref(),
            std::env::var("SDKWORK_DRIVE_SCAN_UPLOAD_LANDING_URL_TEMPLATE")
                .ok()
                .as_deref(),
            std::env::var("SDKWORK_DRIVE_SCAN_UPLOAD_MINI_PROGRAM_URL_TEMPLATE")
                .ok()
                .as_deref(),
            std::env::var("SDKWORK_DRIVE_SCAN_UPLOAD_TTL_SECONDS")
                .ok()
                .as_deref(),
            std::env::var("SDKWORK_DRIVE_SCAN_UPLOAD_MAX_IMAGE_BYTES")
                .ok()
                .as_deref(),
            public_base.as_deref(),
        )
    }

    /// Build the configuration from already-read values (kept pure for tests).
    #[allow(clippy::too_many_arguments)]
    pub fn from_values(
        entry_mode: Option<&str>,
        landing_url_template: Option<&str>,
        mini_program_landing_url_template: Option<&str>,
        ttl_seconds: Option<&str>,
        max_image_bytes: Option<&str>,
        application_public_http_url: Option<&str>,
    ) -> Self {
        let template = non_empty(landing_url_template)
            .or_else(|| default_landing_template(application_public_http_url));
        Self {
            entry_mode: non_empty(entry_mode)
                .map(|value| ScanUploadEntryMode::parse(&value))
                .unwrap_or(ScanUploadEntryMode::H5),
            landing_url_template: template,
            mini_program_landing_url_template: non_empty(mini_program_landing_url_template),
            ttl_seconds: positive_i64(ttl_seconds).unwrap_or(DEFAULT_SCAN_UPLOAD_TTL_SECONDS),
            max_image_bytes: positive_i64(max_image_bytes)
                .unwrap_or(DEFAULT_SCAN_UPLOAD_MAX_IMAGE_BYTES),
        }
    }

    /// Whether any scan-upload entry is configured at all.
    pub fn is_enabled(&self) -> bool {
        self.landing_url_template.is_some() || self.mini_program_landing_url_template.is_some()
    }
}

fn default_landing_template(application_public_http_url: Option<&str>) -> Option<String> {
    let base = non_empty(application_public_http_url)?;
    Some(format!(
        "{}/scan-upload#s={{spaceId}}&f={{nodeId}}&t={{token}}&p={{purpose}}",
        base.trim_end_matches('/'),
    ))
}

fn non_empty(value: Option<&str>) -> Option<String> {
    value
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn positive_i64(value: Option<&str>) -> Option<i64> {
    non_empty(value)?
        .parse::<i64>()
        .ok()
        .filter(|value| *value > 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn derives_the_landing_template_from_the_application_public_url() {
        let config = ScanUploadConfig::from_values(
            None,
            None,
            None,
            None,
            None,
            Some("https://drive.example.com/"),
        );
        assert_eq!(
            config.landing_url_template.as_deref(),
            Some("https://drive.example.com/scan-upload#s={spaceId}&f={nodeId}&t={token}&p={purpose}"),
        );
        assert_eq!(config.entry_mode, ScanUploadEntryMode::H5);
        assert_eq!(config.ttl_seconds, DEFAULT_SCAN_UPLOAD_TTL_SECONDS);
        assert_eq!(config.max_image_bytes, DEFAULT_SCAN_UPLOAD_MAX_IMAGE_BYTES);
        assert!(config.is_enabled());
    }

    #[test]
    fn explicit_values_win_and_blank_values_are_ignored() {
        let config = ScanUploadConfig::from_values(
            Some("miniprogram"),
            Some("  https://mp.example.com/open?t={token}  "),
            Some("https://mp.example.com/fallback"),
            Some("900"),
            Some("1048576"),
            Some("https://drive.example.com"),
        );
        assert_eq!(config.entry_mode, ScanUploadEntryMode::MiniProgram);
        assert_eq!(
            config.landing_url_template.as_deref(),
            Some("https://mp.example.com/open?t={token}")
        );
        assert_eq!(
            config.mini_program_landing_url_template.as_deref(),
            Some("https://mp.example.com/fallback"),
        );
        assert_eq!(config.ttl_seconds, 900);
        assert_eq!(config.max_image_bytes, 1_048_576);
    }

    #[test]
    fn an_unconfigured_deployment_reports_disabled() {
        let config = ScanUploadConfig::from_values(None, None, None, None, None, None);
        assert_eq!(config, ScanUploadConfig::default());
        assert!(!config.is_enabled());
    }

    #[test]
    fn invalid_numbers_fall_back_to_defaults() {
        let config = ScanUploadConfig::from_values(None, None, None, Some("0"), Some("abc"), None);
        assert_eq!(config.ttl_seconds, DEFAULT_SCAN_UPLOAD_TTL_SECONDS);
        assert_eq!(config.max_image_bytes, DEFAULT_SCAN_UPLOAD_MAX_IMAGE_BYTES);
        assert_eq!(ScanUploadEntryMode::parse(" H5 "), ScanUploadEntryMode::H5);
        assert_eq!(
            ScanUploadEntryMode::parse("mini-program"),
            ScanUploadEntryMode::MiniProgram
        );
    }
}
