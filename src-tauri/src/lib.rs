use serde_json::Value;
use tauri::{Manager, State};
use wallet_core::{
    storage::SqliteKvStore,
    sync::{
        fetch_ingest_logs, fetch_notification_rules, save_notification_rules, sync_bidirectional,
    },
    updater::{check_github_release, download_apk_to_file, ReleaseUpdateInfo},
};

const GITHUB_RELEASE_REPO: &str = "nvdatsqtt/personal-wallet";

/// Trạng thái dùng chung của ứng dụng chứa kết nối SQLite cục bộ.
pub struct AppState {
    pub store: SqliteKvStore,
}

#[tauri::command]
fn storage_get(state: State<'_, AppState>, key: String) -> Result<Option<String>, String> {
    state.store.get(&key).map_err(|e| e.to_string())
}

#[tauri::command]
fn storage_set(state: State<'_, AppState>, key: String, value: String) -> Result<(), String> {
    state.store.set(&key, &value).map_err(|e| e.to_string())
}

#[tauri::command]
fn storage_remove(state: State<'_, AppState>, key: String) -> Result<(), String> {
    state.store.remove(&key).map_err(|e| e.to_string())
}

#[tauri::command]
async fn cloud_sync(
    base_url: String,
    sync_passkey: String,
    user_id: String,
    payload: Value,
) -> Result<Value, String> {
    sync_bidirectional(&base_url, &sync_passkey, &user_id, payload)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn cloud_fetch_ingest_logs(
    base_url: String,
    sync_passkey: String,
    user_id: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    fetch_ingest_logs(&base_url, &sync_passkey, &user_id, limit.unwrap_or(10))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn cloud_get_notification_rules(
    base_url: String,
    sync_passkey: String,
    user_id: String,
) -> Result<Value, String> {
    fetch_notification_rules(&base_url, &sync_passkey, &user_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn cloud_save_notification_rules(
    base_url: String,
    sync_passkey: String,
    user_id: String,
    rules: Value,
) -> Result<Value, String> {
    save_notification_rules(&base_url, &sync_passkey, &user_id, rules)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn check_app_update(app: tauri::AppHandle) -> Result<ReleaseUpdateInfo, String> {
    let current = app.package_info().version.to_string();
    check_github_release(GITHUB_RELEASE_REPO, &current)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn download_update_apk(
    app: tauri::AppHandle,
    download_url: String,
) -> Result<String, String> {
    let cache_dir = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    let apk_path = cache_dir.join("updates").join("personal-wallet-update.apk");
    download_apk_to_file(&download_url, &apk_path)
        .await
        .map_err(|e| e.to_string())?;
    Ok(apk_path.to_string_lossy().to_string())
}

/// Điểm khởi chạy chung cho cả Android (`mobile_entry_point`) và Desktop.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e.to_string()))?;
            let db_path = app_data_dir.join("personal_wallet.db");
            let store = SqliteKvStore::open(db_path)
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e.to_string()))?;
            app.manage(AppState { store });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage_get,
            storage_set,
            storage_remove,
            cloud_sync,
            cloud_fetch_ingest_logs,
            cloud_get_notification_rules,
            cloud_save_notification_rules,
            check_app_update,
            download_update_apk
        ])
        .run(tauri::generate_context!())
        .expect("Khởi chạy ứng dụng Sổ Thu Chi thất bại");
}
