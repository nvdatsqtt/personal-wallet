use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::path::Path;
use std::sync::Mutex;
use thiserror::Error;

/// Lỗi phát sinh trong quá trình thao tác với kho lưu trữ SQLite cục bộ.
#[derive(Debug, Error)]
pub enum StorageError {
    #[error("Không thể mở hoặc truy vấn cơ sở dữ liệu SQLite: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("Lỗi đồng bộ khóa truy cập kết nối SQLite")]
    LockPoisoned,
    #[error("Không thể tạo thư mục chứa tệp cơ sở dữ liệu: {0}")]
    Io(#[from] std::io::Error),
}

/// Kho lưu trữ khóa-giá trị (Key-Value) trên SQLite với chế độ WAL chống khóa đồng thời.
pub struct SqliteKvStore {
    conn: Mutex<Connection>,
}

impl SqliteKvStore {
    /// Mở tệp SQLite tại đường dẫn chỉ định, tự tạo thư mục cha và bật WAL + busy_timeout.
    ///
    /// - `path`: Đường dẫn tới tệp `.db` trên thiết bị
    /// - Trả về: `SqliteKvStore` sẵn sàng phục vụ đọc/ghi an toàn luồng
    pub fn open<P: AsRef<Path>>(path: P) -> Result<Self, StorageError> {
        if let Some(parent) = path.as_ref().parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent)?;
            }
        }
        let conn = Connection::open(path)?;
        Self::configure_and_init(conn)
    }

    /// Khởi tạo SQLite trên RAM phục vụ kiểm thử đơn vị.
    pub fn open_in_memory() -> Result<Self, StorageError> {
        let conn = Connection::open_in_memory()?;
        Self::configure_and_init(conn)
    }

    fn configure_and_init(conn: Connection) -> Result<Self, StorageError> {
        // Bắt buộc bật WAL và busy_timeout để tránh lỗi database is locked khi ghi đồng thời
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA busy_timeout = 5000;
            PRAGMA foreign_keys = ON;
            CREATE TABLE IF NOT EXISTS kv_store (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            ",
        )?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    /// Đọc giá trị chuỗi JSON theo khóa `key`. Trả về `None` nếu chưa tồn tại.
    pub fn get(&self, key: &str) -> Result<Option<String>, StorageError> {
        let conn = self.conn.lock().map_err(|_| StorageError::LockPoisoned)?;
        let result = conn
            .query_row(
                "SELECT value FROM kv_store WHERE key = ?1",
                params![key],
                |row| row.get::<_, String>(0),
            )
            .optional()?;
        Ok(result)
    }

    /// Ghi hoặc cập nhật giá trị chuỗi JSON theo khóa `key`.
    pub fn set(&self, key: &str, value: &str) -> Result<(), StorageError> {
        let conn = self.conn.lock().map_err(|_| StorageError::LockPoisoned)?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "
            INSERT INTO kv_store (key, value, updated_at)
            VALUES (?1, ?2, ?3)
            ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = excluded.updated_at
            ",
            params![key, value, now],
        )?;
        Ok(())
    }

    /// Xóa bản ghi theo khóa `key`.
    pub fn remove(&self, key: &str) -> Result<(), StorageError> {
        let conn = self.conn.lock().map_err(|_| StorageError::LockPoisoned)?;
        conn.execute("DELETE FROM kv_store WHERE key = ?1", params![key])?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn kiem_tra_wal_mode_va_crud_tren_tep_tam() {
        let dir = tempdir().expect("Tạo thư mục tạm thất bại");
        let db_path = dir.path().join("nested").join("personal_wallet.db");

        let store = SqliteKvStore::open(&db_path).expect("Mở SQLite thất bại");
        {
            let conn = store.conn.lock().expect("Khóa mutex thất bại");
            let mode: String = conn
                .query_row("PRAGMA journal_mode;", [], |row| row.get(0))
                .expect("Đọc journal_mode thất bại");
            assert_eq!(mode.to_lowercase(), "wal");
        }

        assert_eq!(store.get("k1").unwrap(), None);
        store.set("k1", "{\"amount\":50000}").unwrap();
        assert_eq!(store.get("k1").unwrap(), Some("{\"amount\":50000}".to_string()));

        store.set("k1", "{\"amount\":75000}").unwrap();
        assert_eq!(store.get("k1").unwrap(), Some("{\"amount\":75000}".to_string()));

        store.remove("k1").unwrap();
        assert_eq!(store.get("k1").unwrap(), None);
    }
}
