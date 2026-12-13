# Personal Wallet — Sổ Thu Chi Đa Nền Tảng (Web Vercel + Android APK)

Ứng dụng Sổ Thu Chi cá nhân độc lập chạy đồng thời trên **Web (Vercel)** và **Android APK (Tauri v2 + Rust SQLite WAL)**, **dùng chung cơ sở dữ liệu Supabase** và hỗ trợ **Webhook MacroDroid + Cron nhắc hạn + Bộ lọc chống thông báo rác**.

## 1. Cấu trúc dự án

- `src/` & `shared/`: Giao diện React/Tailwind, bộ phân tích ghi nhanh 1 dòng, quản lý ví & cam kết trả góp, và `shared/notification-rules.ts` (bộ lọc chống thông báo rác).
- `api/` & `vercel.json`: Các Vercel Serverless Functions (`/api/sync`, `/api/ingest-notification`, `/api/notification-rules`, `/api/cron-reminders`, `/api/health`) kết nối Supabase Cloud.
- `src-tauri/crates/wallet-core/`: Lõi Rust gồm SQLite (`WAL + busy_timeout=5000`) và đồng bộ HTTPS (`reqwest` + `rustls-tls`).
- `.github/workflows/build-android-apk.yml`: Workflow tự động test, build và ký `.apk` trên GitHub Actions.

## 2. Triển khai Web + API trên Vercel (1 Repo duy nhất)

1. Đẩy repository `/mnt/Data2/personal-wallet/` lên GitHub (`git push -u origin main`).
2. Tạo hoặc kết nối dự án trên **Vercel** với repo GitHub này (`vercel.json` đã cấu hình sẵn `outputDirectory: "dist"` và Cron `0 1 * * *`).
3. Khai báo các biến môi trường trên Vercel:
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SYNC_PASSKEY` (lấy giống bản hiện tại để dùng chung database).
   - `CRON_SECRET`, `ZALO_BOT_TOKEN`, `ZALO_REMINDER_CHAT_ID`, `ZALO_REMINDER_USER_ID` (cho Cron nhắc hạn).
   - `CORS_ALLOWED_ORIGIN`: nhập domain Vercel của bạn (ví dụ `https://personal-wallet-abc.vercel.app,http://localhost:3006`).
4. Sau khi deploy, bản **Web** sẽ tự đồng bộ same-origin với `/api/sync` trên chính domain Vercel mới.

## 3. Cài đặt Android APK & Dùng chung dữ liệu

1. Vào tab **Actions → Build Android APK (Tauri v2 + Rust)** trên GitHub để tải `personal-wallet-android-aarch64.apk` về điện thoại cài (không cần root).
2. Mở app → **Cài đặt** → nhập:
   - **Địa chỉ Vercel API**: URL project Vercel của bạn (hoặc `https://zalo-expense-miniapp.vercel.app`).
   - **Mã khóa đồng bộ (`Sync Passkey`)** và **Mã hồ sơ đồng bộ (`Sync User ID`)**: nhập đúng thông tin đang dùng trên Supabase.
3. Bấm **Đồng bộ ngay** để hợp nhất hai chiều giữa Web, Android APK và Supabase.

## 4. Tùy chỉnh Bộ lọc thông báo biến động số dư (Chống rác)

- Vào **Cài đặt → Bộ lọc thông báo biến động số dư**:
  - Bật **Chỉ nhận thông báo có dấu +/- hoặc từ khóa biến động thật** để chặn tin quảng cáo có số tiền.
  - Thêm/bớt **Từ khóa chặn rác** (OTP, voucher, khuyến mãi, nhắc hạn...), **Từ khóa bắt buộc**, **Nguồn ứng dụng được phép** và **Ánh xạ nguồn → Ví**.
  - Dùng **Hộp thử nghiệm trực tiếp** (hoặc bấm **"Thử lọc mẫu này"** ngay trên dòng Nhật ký MacroDroid) để kiểm tra trước khi bấm **Lưu bộ lọc lên Cloud**.

## 5. Kiểm thử cục bộ trên máy dev

```bash
npm install
npm test
npm run build
npm run rust:test
```
