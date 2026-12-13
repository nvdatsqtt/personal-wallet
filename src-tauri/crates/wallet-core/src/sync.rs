use reqwest::Client;
use serde_json::{json, Value};
use std::time::Duration;
use thiserror::Error;
use url::Url;

const DEFAULT_TIMEOUT_SECS: u64 = 15;

/// Lỗi phát sinh khi kiểm tra cấu hình hoặc gọi API đồng bộ đám mây.
#[derive(Debug, Error)]
pub enum SyncError {
    #[error("{0}")]
    Validation(String),
    #[error("Không thể kết nối máy chủ đồng bộ: {0}")]
    Network(#[from] reqwest::Error),
}

/// Kiểm tra và chuẩn hóa URL máy chủ đồng bộ (chỉ cho phép HTTPS hoặc localhost phục vụ kiểm thử).
pub fn validate_cloud_api_url(raw_url: &str) -> Result<String, SyncError> {
    let clean = raw_url.trim().trim_end_matches('/');
    if clean.is_empty() {
        return Err(SyncError::Validation(
            "Chưa cấu hình URL máy chủ Vercel để đồng bộ Cloud DB.".to_string(),
        ));
    }

    let parsed = Url::parse(clean)
        .map_err(|_| SyncError::Validation("URL máy chủ đồng bộ không đúng định dạng.".to_string()))?;

    let is_local = matches!(parsed.host_str(), Some("localhost") | Some("127.0.0.1"));
    if parsed.scheme() != "https" && !(parsed.scheme() == "http" && is_local) {
        return Err(SyncError::Validation(
            "URL đồng bộ bắt buộc sử dụng HTTPS (chỉ cho phép HTTP trên localhost).".to_string(),
        ));
    }

    Ok(clean.to_string())
}

/// Chuẩn hóa mã hồ sơ đồng bộ gửi lên header `X-Zalo-User-Id` để khớp với DB dùng chung.
pub fn normalize_sync_user_id(raw_user_id: &str) -> String {
    let clean = raw_user_id.trim();
    if clean.is_empty() {
        "owner_default".to_string()
    } else {
        clean.to_string()
    }
}

/// Gọi `POST /api/sync` trên Vercel để hợp nhất hai chiều với cơ sở dữ liệu Supabase hiện tại.
pub async fn sync_bidirectional(
    base_url: &str,
    sync_passkey: &str,
    user_id: &str,
    payload: Value,
) -> Result<Value, SyncError> {
    let valid_url = validate_cloud_api_url(base_url)?;
    let clean_passkey = sync_passkey.trim();
    if clean_passkey.is_empty() {
        return Ok(json!({
            "ok": false,
            "message": "Vui lòng nhập Mã khóa đồng bộ (Sync Passkey) ở mục Cài đặt trước khi đồng bộ."
        }));
    }

    let effective_user_id = normalize_sync_user_id(user_id);
    let client = Client::builder()
        .timeout(Duration::from_secs(DEFAULT_TIMEOUT_SECS))
        .build()?;

    let response = client
        .post(format!("{valid_url}/api/sync"))
        .header("Content-Type", "application/json")
        .header("X-Sync-Passkey", clean_passkey)
        .header("X-Zalo-User-Id", &effective_user_id)
        .json(&payload)
        .send()
        .await?;

    let status = response.status().as_u16();
    let mut data: Value = response.json().await.unwrap_or_else(|_| json!({}));

    if let Some(obj) = data.as_object_mut() {
        obj.insert("statusCode".to_string(), json!(status));
        if status >= 400 && !obj.contains_key("ok") {
            obj.insert("ok".to_string(), json!(false));
        }
        if !obj.contains_key("message") {
            obj.insert(
                "message".to_string(),
                json!(format!("Phản hồi từ máy chủ (HTTP {status}).")),
            );
        }
    }

    Ok(data)
}

/// Gọi `GET /api/ingest-notification` để lấy 10 nhật ký biến động số dư gần nhất từ Cloud.
pub async fn fetch_ingest_logs(
    base_url: &str,
    sync_passkey: &str,
    user_id: &str,
    limit: u32,
) -> Result<Value, SyncError> {
    let valid_url = validate_cloud_api_url(base_url)?;
    let clean_passkey = sync_passkey.trim();
    if clean_passkey.is_empty() {
        return Ok(json!({
            "ok": false,
            "logs": [],
            "message": "Vui lòng nhập Mã khóa đồng bộ (Sync Passkey) trước khi xem nhật ký."
        }));
    }

    let effective_user_id = normalize_sync_user_id(user_id);
    let client = Client::builder()
        .timeout(Duration::from_secs(DEFAULT_TIMEOUT_SECS))
        .build()?;

    let response = client
        .get(format!("{valid_url}/api/ingest-notification?limit={limit}"))
        .header("X-Sync-Passkey", clean_passkey)
        .header("X-Zalo-User-Id", &effective_user_id)
        .send()
        .await?;

    let status = response.status().as_u16();
    let mut data: Value = response.json().await.unwrap_or_else(|_| json!({}));
    if let Some(obj) = data.as_object_mut() {
        if status >= 400 && !obj.contains_key("ok") {
            obj.insert("ok".to_string(), json!(false));
        }
        if !obj.contains_key("logs") {
            obj.insert("logs".to_string(), json!([]));
        }
        if !obj.contains_key("message") {
            obj.insert(
                "message".to_string(),
                json!(format!("Phản hồi nhật ký (HTTP {status}).")),
            );
        }
    }
    Ok(data)
}

/// Đọc bộ quy tắc lọc chống thông báo rác từ `GET /api/notification-rules`.
pub async fn fetch_notification_rules(
    base_url: &str,
    sync_passkey: &str,
    user_id: &str,
) -> Result<Value, SyncError> {
    let valid_url = validate_cloud_api_url(base_url)?;
    let clean_passkey = sync_passkey.trim();
    if clean_passkey.is_empty() {
        return Ok(json!({
            "ok": false,
            "message": "Vui lòng nhập Mã khóa đồng bộ (Sync Passkey) trước khi tải quy tắc lọc."
        }));
    }

    let effective_user_id = normalize_sync_user_id(user_id);
    let client = Client::builder()
        .timeout(Duration::from_secs(DEFAULT_TIMEOUT_SECS))
        .build()?;

    let response = client
        .get(format!("{valid_url}/api/notification-rules"))
        .header("X-Sync-Passkey", clean_passkey)
        .header("X-Zalo-User-Id", &effective_user_id)
        .send()
        .await?;

    let status = response.status().as_u16();
    let mut data: Value = response.json().await.unwrap_or_else(|_| json!({}));
    if let Some(obj) = data.as_object_mut() {
        if status >= 400 && !obj.contains_key("ok") {
            obj.insert("ok".to_string(), json!(false));
        }
        if !obj.contains_key("message") {
            obj.insert(
                "message".to_string(),
                json!(format!("Phản hồi quy tắc lọc (HTTP {status}).")),
            );
        }
    }
    Ok(data)
}

/// Lưu bộ quy tắc lọc chống thông báo rác lên Cloud qua `PUT /api/notification-rules`.
pub async fn save_notification_rules(
    base_url: &str,
    sync_passkey: &str,
    user_id: &str,
    rules: Value,
) -> Result<Value, SyncError> {
    let valid_url = validate_cloud_api_url(base_url)?;
    let clean_passkey = sync_passkey.trim();
    if clean_passkey.is_empty() {
        return Ok(json!({
            "ok": false,
            "message": "Vui lòng nhập Mã khóa đồng bộ (Sync Passkey) trước khi lưu quy tắc lọc."
        }));
    }

    let effective_user_id = normalize_sync_user_id(user_id);
    let client = Client::builder()
        .timeout(Duration::from_secs(DEFAULT_TIMEOUT_SECS))
        .build()?;

    let response = client
        .put(format!("{valid_url}/api/notification-rules"))
        .header("Content-Type", "application/json")
        .header("X-Sync-Passkey", clean_passkey)
        .header("X-Zalo-User-Id", &effective_user_id)
        .json(&json!({ "rules": rules }))
        .send()
        .await?;

    let status = response.status().as_u16();
    let mut data: Value = response.json().await.unwrap_or_else(|_| json!({}));
    if let Some(obj) = data.as_object_mut() {
        if status >= 400 && !obj.contains_key("ok") {
            obj.insert("ok".to_string(), json!(false));
        }
        if !obj.contains_key("message") {
            obj.insert(
                "message".to_string(),
                json!(format!("Phản hồi lưu quy tắc lọc (HTTP {status}).")),
            );
        }
    }
    Ok(data)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kiem_tra_validate_cloud_api_url() {
        assert_eq!(
            validate_cloud_api_url("https://zalo-expense-miniapp.vercel.app/").unwrap(),
            "https://zalo-expense-miniapp.vercel.app"
        );
        assert_eq!(
            validate_cloud_api_url("http://localhost:3005").unwrap(),
            "http://localhost:3005"
        );
        assert!(validate_cloud_api_url("http://example.com").is_err());
        assert!(validate_cloud_api_url("   ").is_err());
    }

    #[test]
    fn kiem_tra_normalize_sync_user_id() {
        assert_eq!(normalize_sync_user_id(""), "owner_default");
        assert_eq!(normalize_sync_user_id("  123456  "), "123456");
    }
}
