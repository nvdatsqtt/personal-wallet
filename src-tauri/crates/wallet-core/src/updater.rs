use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::path::Path;
use std::time::Duration;
use thiserror::Error;
use url::Url;

const USER_AGENT: &str = "personal-wallet-updater/1.0";

/// Thông tin phiên bản phát hành mới nhất từ GitHub Releases.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseUpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_url: String,
    pub apk_download_url: Option<String>,
    pub apk_size_bytes: Option<u64>,
    pub release_notes: String,
}

#[derive(Debug, Error)]
pub enum UpdaterError {
    #[error("{0}")]
    Validation(String),
    #[error("Không thể kết nối GitHub Releases: {0}")]
    Network(#[from] reqwest::Error),
    #[error("Không thể lưu tệp cập nhật APK: {0}")]
    Io(#[from] std::io::Error),
}

#[derive(Debug, Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
    size: u64,
}

#[derive(Debug, Deserialize)]
struct GithubReleaseResponse {
    tag_name: String,
    html_url: String,
    body: Option<String>,
    assets: Vec<GithubAsset>,
}

fn parse_semver_tuple(raw: &str) -> (u64, u64, u64) {
    let clean = raw.trim().trim_start_matches(['v', 'V']);
    let core = clean.split(['-', '+']).next().unwrap_or("");
    let mut parts = core.split('.');
    let major = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    let minor = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    let patch = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    (major, minor, patch)
}

/// So sánh 2 chuỗi phiên bản SemVer (`current` vs `latest`).
pub fn compare_semver(current: &str, latest: &str) -> Ordering {
    parse_semver_tuple(current).cmp(&parse_semver_tuple(latest))
}

/// Kiểm tra URL tải APK chỉ cho phép HTTPS từ GitHub để chống tải tệp từ nguồn không tin cậy.
pub fn validate_apk_download_url(raw_url: &str) -> Result<String, UpdaterError> {
    let clean = raw_url.trim();
    let parsed = Url::parse(clean)
        .map_err(|_| UpdaterError::Validation("URL tải APK không hợp lệ.".to_string()))?;

    if parsed.scheme() != "https" {
        return Err(UpdaterError::Validation(
            "URL tải APK bắt buộc phải dùng giao thức HTTPS.".to_string(),
        ));
    }

    let host = parsed.host_str().unwrap_or("").to_ascii_lowercase();
    let is_github_host = host == "github.com"
        || host.ends_with(".github.com")
        || host == "githubusercontent.com"
        || host.ends_with(".githubusercontent.com");

    if !is_github_host {
        return Err(UpdaterError::Validation(
            "Chỉ cho phép tải APK cập nhật trực tiếp từ GitHub Releases.".to_string(),
        ));
    }

    Ok(clean.to_string())
}

/// Kiểm tra bản phát hành mới nhất trên GitHub Releases (`GET /repos/{repo}/releases/latest`).
pub async fn check_github_release(
    repo: &str,
    current_version: &str,
) -> Result<ReleaseUpdateInfo, UpdaterError> {
    let client = Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent(USER_AGENT)
        .build()?;

    let api_url = format!("https://api.github.com/repos/{repo}/releases/latest");
    let response = client
        .get(&api_url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await?;

    if !response.status().is_success() {
        return Err(UpdaterError::Validation(format!(
            "GitHub API trả về mã lỗi HTTP {} khi kiểm tra cập nhật.",
            response.status().as_u16()
        )));
    }

    let release: GithubReleaseResponse = response.json().await?;
    let latest_version = release.tag_name.trim().trim_start_matches(['v', 'V']).to_string();
    let has_update = compare_semver(current_version, &latest_version) == Ordering::Less;

    let apk_asset = release
        .assets
        .into_iter()
        .find(|a| a.name.to_ascii_lowercase().ends_with(".apk"));

    Ok(ReleaseUpdateInfo {
        current_version: current_version.trim().trim_start_matches(['v', 'V']).to_string(),
        latest_version,
        has_update,
        release_url: release.html_url,
        apk_download_url: apk_asset.as_ref().map(|a| a.browser_download_url.clone()),
        apk_size_bytes: apk_asset.as_ref().map(|a| a.size),
        release_notes: release.body.unwrap_or_default(),
    })
}

/// Tải tệp `.apk` từ GitHub Releases về đường dẫn cục bộ trên thiết bị.
pub async fn download_apk_to_file<P: AsRef<Path>>(
    download_url: &str,
    dest_path: P,
) -> Result<u64, UpdaterError> {
    let valid_url = validate_apk_download_url(download_url)?;
    let dest = dest_path.as_ref();
    if let Some(parent) = dest.parent() {
        if !parent.as_os_str().is_empty() {
            tokio::fs::create_dir_all(parent).await?;
        }
    }

    let client = Client::builder()
        .timeout(Duration::from_secs(120))
        .user_agent(USER_AGENT)
        .build()?;

    let response = client.get(&valid_url).send().await?;
    if !response.status().is_success() {
        return Err(UpdaterError::Validation(format!(
            "Không tải được tệp APK (HTTP {}).",
            response.status().as_u16()
        )));
    }

    let bytes = response.bytes().await?;
    let len = bytes.len() as u64;
    tokio::fs::write(dest, &bytes).await?;
    Ok(len)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kiem_tra_compare_semver() {
        assert_eq!(compare_semver("0.1.0", "v0.1.1"), Ordering::Less);
        assert_eq!(compare_semver("0.1.1", "0.1.1"), Ordering::Equal);
        assert_eq!(compare_semver("0.2.0", "0.1.9"), Ordering::Greater);
        assert_eq!(compare_semver("v1.0.0", "1.0.1-beta"), Ordering::Less);
    }

    #[test]
    fn kiem_tra_validate_apk_download_url() {
        assert!(validate_apk_download_url(
            "https://github.com/nvdatsqtt/personal-wallet/releases/download/v0.1.0/app.apk"
        )
        .is_ok());
        assert!(validate_apk_download_url(
            "https://objects.githubusercontent.com/github-production-release-asset/123/app.apk"
        )
        .is_ok());
        assert!(validate_apk_download_url("http://github.com/test.apk").is_err());
        assert!(validate_apk_download_url("https://evil.example.com/app.apk").is_err());
    }
}
