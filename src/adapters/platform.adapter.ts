import { invoke } from "@tauri-apps/api/core";
import type {
  SyncRequestPayload,
  SyncResponsePayload,
  ZaloUserProfile,
} from "../../shared/ledger.types";
import type { NotificationFilterRules } from "../../shared/notification-rules";
import { expenseEnv } from "../config/env";

export interface IngestLogRecord {
  transaction_id: string;
  source: string;
  raw_text: string;
  created_at: string;
}

/**
 * Giao diện trừu tượng hóa nền tảng thực thi (Tauri Android/Desktop Rust SQLite hoặc Web/Vitest localStorage).
 */
export interface PlatformAdapter {
  isNativeTauri(): boolean;
  getUserProfile(customUserId?: string): Promise<ZaloUserProfile>;
  getStorageItem<T>(key: string): Promise<T | null>;
  setStorageItem<T>(key: string, value: T): Promise<void>;
  removeStorageItem(key: string): Promise<void>;
  cloudSync(params: {
    baseUrl: string;
    syncPasskey: string;
    userId: string;
    payload: SyncRequestPayload;
  }): Promise<SyncResponsePayload>;
  fetchIngestLogs(params: {
    baseUrl: string;
    syncPasskey: string;
    userId: string;
    limit?: number;
  }): Promise<{
    ok: boolean;
    logs: IngestLogRecord[];
    message: string;
  }>;
  getNotificationRules(params: {
    baseUrl: string;
    syncPasskey: string;
    userId: string;
  }): Promise<{
    ok: boolean;
    rules?: NotificationFilterRules;
    message: string;
  }>;
  saveNotificationRules(params: {
    baseUrl: string;
    syncPasskey: string;
    userId: string;
    rules: NotificationFilterRules;
  }): Promise<{
    ok: boolean;
    rules?: NotificationFilterRules;
    message: string;
  }>;
}

interface TauriRuntimeWindow extends Window {
  __TAURI_INTERNALS__?: unknown;
}

const STORAGE_PREFIX = "pw_wallet::";

/**
 * Kiểm tra môi trường chạy có phải WebView của ứng dụng Tauri v2 hay không.
 *
 * @returns `true` nếu đang chạy trong Android/Desktop Tauri, ngược lại `false`
 */
export function detectTauriRuntime(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return Boolean((window as TauriRuntimeWindow).__TAURI_INTERNALS__);
}

/**
 * Khởi tạo PlatformAdapter hỗ trợ chạy mượt trên cả Tauri Android (Rust SQLite + reqwest) và Web/Vitest.
 *
 * @param options - Tùy chọn ép chế độ trình duyệt cho kiểm thử đơn vị
 * @returns Thể hiện `PlatformAdapter`
 */
export function createPlatformAdapter(options?: {
  forceWebMode?: boolean;
}): PlatformAdapter {
  const isNativeTauri = (): boolean => {
    if (options?.forceWebMode) return false;
    return detectTauriRuntime();
  };

  const getUserProfile = async (customUserId?: string): Promise<ZaloUserProfile> => {
    const cleanId = (customUserId || "").trim() || expenseEnv.defaultSyncUserId;
    if (isNativeTauri()) {
      return {
        id: cleanId,
        name: "Chủ sổ cá nhân",
        avatar: "",
        isAuthorized: true,
        source: "tauri",
      };
    }
    return {
      id: cleanId,
      name: "Chủ sổ cá nhân",
      avatar: "",
      isAuthorized: true,
      source: options?.forceWebMode ? "mock" : "web",
    };
  };

  const getStorageItem = async <T,>(key: string): Promise<T | null> => {
    const namespaced = `${STORAGE_PREFIX}${key}`;
    if (isNativeTauri()) {
      try {
        const raw = await invoke<string | null>("storage_get", { key: namespaced });
        if (!raw) return null;
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    }

    try {
      const raw = window.localStorage.getItem(namespaced);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  };

  const setStorageItem = async <T,>(key: string, value: T): Promise<void> => {
    const namespaced = `${STORAGE_PREFIX}${key}`;
    const serialized = JSON.stringify(value);
    if (isNativeTauri()) {
      await invoke<void>("storage_set", { key: namespaced, value: serialized });
      return;
    }
    window.localStorage.setItem(namespaced, serialized);
  };

  const removeStorageItem = async (key: string): Promise<void> => {
    const namespaced = `${STORAGE_PREFIX}${key}`;
    if (isNativeTauri()) {
      await invoke<void>("storage_remove", { key: namespaced });
      return;
    }
    window.localStorage.removeItem(namespaced);
  };

  const cloudSync = async (params: {
    baseUrl: string;
    syncPasskey: string;
    userId: string;
    payload: SyncRequestPayload;
  }): Promise<SyncResponsePayload> => {
    if (!isNativeTauri()) {
      throw new Error("cloudSync qua IPC chỉ khả dụng trong Tauri native.");
    }
    return invoke<SyncResponsePayload>("cloud_sync", {
      baseUrl: params.baseUrl,
      syncPasskey: params.syncPasskey,
      userId: params.userId,
      payload: params.payload,
    });
  };

  const fetchIngestLogs = async (params: {
    baseUrl: string;
    syncPasskey: string;
    userId: string;
    limit?: number;
  }): Promise<{ ok: boolean; logs: IngestLogRecord[]; message: string }> => {
    if (!isNativeTauri()) {
      throw new Error("fetchIngestLogs qua IPC chỉ khả dụng trong Tauri native.");
    }
    return invoke<{ ok: boolean; logs: IngestLogRecord[]; message: string }>(
      "cloud_fetch_ingest_logs",
      {
        baseUrl: params.baseUrl,
        syncPasskey: params.syncPasskey,
        userId: params.userId,
        limit: params.limit ?? 10,
      }
    );
  };

  const getNotificationRules = async (params: {
    baseUrl: string;
    syncPasskey: string;
    userId: string;
  }): Promise<{ ok: boolean; rules?: NotificationFilterRules; message: string }> => {
    if (!isNativeTauri()) {
      throw new Error("getNotificationRules qua IPC chỉ khả dụng trong Tauri native.");
    }
    return invoke<{ ok: boolean; rules?: NotificationFilterRules; message: string }>(
      "cloud_get_notification_rules",
      {
        baseUrl: params.baseUrl,
        syncPasskey: params.syncPasskey,
        userId: params.userId,
      }
    );
  };

  const saveNotificationRules = async (params: {
    baseUrl: string;
    syncPasskey: string;
    userId: string;
    rules: NotificationFilterRules;
  }): Promise<{ ok: boolean; rules?: NotificationFilterRules; message: string }> => {
    if (!isNativeTauri()) {
      throw new Error("saveNotificationRules qua IPC chỉ khả dụng trong Tauri native.");
    }
    return invoke<{ ok: boolean; rules?: NotificationFilterRules; message: string }>(
      "cloud_save_notification_rules",
      {
        baseUrl: params.baseUrl,
        syncPasskey: params.syncPasskey,
        userId: params.userId,
        rules: params.rules,
      }
    );
  };

  return {
    isNativeTauri,
    getUserProfile,
    getStorageItem,
    setStorageItem,
    removeStorageItem,
    cloudSync,
    fetchIngestLogs,
    getNotificationRules,
    saveNotificationRules,
  };
}

export const defaultPlatformAdapter: PlatformAdapter = createPlatformAdapter();
