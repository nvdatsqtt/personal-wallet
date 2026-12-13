# Personal Wallet — Sổ Thu Chi Độc Lập (Android + Rust SQLite)

Ứng dụng Sổ Thu Chi cá nhân độc lập xây dựng bằng **Tauri v2 + Rust (`wallet-core`) + React/Tailwind**, cài trực tiếp bằng file `.apk` trên Android (không cần root) và **đồng bộ hai chiều dùng chung cơ sở dữ liệu Supabase** với bản Zalo Mini App (`zalo-expense-miniapp`).

## 1. Cấu trúc dự án

- `src/` & `shared/`: Giao diện React/Tailwind, bộ phân tích ghi nhanh 1 dòng, quản lý ví & cam kết trả góp.
- `src/adapters/platform.adapter.ts`: Cầu nối Tauri IPC (`invoke`) khi chạy trên Android/Desktop và fallback `localStorage` khi chạy trình duyệt/Vitest.
- `src-tauri/crates/wallet-core/`: Lõi Rust độc lập gồm:
  - `storage.rs`: Lưu trữ SQLite cục bộ bật `PRAGMA journal_mode = WAL` và `PRAGMA busy_timeout = 5000`.
  - `sync.rs`: Gửi đồng bộ HTTPS (`reqwest` + `rustls-tls`) tới `/api/sync` và `/api/ingest-notification` trên Vercel.
- `.github/workflows/build-android-apk.yml`: Workflow tự động test, build và ký `.apk` trên GitHub Actions.

## 2. Dùng chung dữ liệu với Zalo Mini App hiện tại

1. Mở ứng dụng **Sổ Thu Chi** trên Android → vào tab **Cài đặt**.
2. Kiểm tra các trường trong mục **Đồng bộ Cloud (Vercel + Supabase)**:
   - **Địa chỉ Vercel API**: mặc định trỏ sẵn `https://zalo-expense-miniapp.vercel.app`.
   - **Mã khóa đồng bộ cá nhân (Sync Passkey)**: nhập đúng mã `SYNC_PASSKEY` đang dùng ở bản Mini App.
   - **Mã hồ sơ đồng bộ (Sync User ID)**: nhập `owner_default` (hoặc Zalo User ID đang dùng ở bản Mini App).
3. Bấm **Đồng bộ ngay** để kéo và hợp nhất toàn bộ ví, danh mục, giao dịch, ngân sách và khoản trả góp.

## 3. Build & Deploy APK qua GitHub Actions

1. Tạo repository mới trên GitHub và đẩy mã nguồn lên nhánh `main`:
   ```bash
   git remote add origin <URL_REPO_GITHUB_CUA_BAN>
   git push -u origin main
   ```
2. GitHub Actions sẽ tự động chạy `test` và `build-android-apk`, sau đó xuất file `personal-wallet-android-aarch64.apk` tại tab **Actions → Artifacts**.
3. Nếu đẩy tag phiên bản (ví dụ `git tag v0.1.0 && git push --tags`), workflow sẽ tự động tạo **GitHub Release** đính kèm file `.apk`.
4. *(Tùy chọn)* Để ký bản phát hành cố định (cập nhật đè không cần gỡ app cũ), thêm 4 Secrets trong **Settings → Secrets and variables → Actions**:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`

## 4. Kiểm thử cục bộ trên máy dev

```bash
npm install
npm test
npm run typecheck
npm run rust:test
```
