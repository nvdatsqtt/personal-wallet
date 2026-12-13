/// <reference types="vite/client" />

// Khai báo kiểu tường minh cho biến môi trường phía Frontend Vite
interface ImportMetaEnv {
  readonly VITE_APP_NAME?: string;
  readonly VITE_ZMP_MOCK_MODE?: string;
  readonly VITE_SYNC_API_URL?: string;
  readonly VITE_DEV_PORT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
