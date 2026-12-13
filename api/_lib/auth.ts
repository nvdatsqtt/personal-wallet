import crypto from "node:crypto";

/** Danh tính người dùng đã xác thực qua Mã khóa đồng bộ */
export interface VerifiedSyncIdentity {
  zaloUserId: string;
  displayName: string;
}

/**
 * Kiểm tra máy chủ đã cấu hình `SYNC_PASSKEY` hay chưa.
 */
export function hasSyncPasskeyConfig(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = (env.SYNC_PASSKEY || "").trim().replace(/^["']+|["']+$/g, "").trim();
  return raw.length > 0;
}

function safeEqualSecret(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Xác thực yêu cầu bằng `SYNC_PASSKEY` kết hợp mã hồ sơ (`X-User-Id` hoặc `X-Zalo-User-Id`).
 */
export function verifySyncPasskeyIdentity(
  passkeyHeader: string | null,
  userIdHeader: string | null,
  options?: { expectedPasskey?: string }
): VerifiedSyncIdentity {
  const rawExpected = options?.expectedPasskey ?? process.env.SYNC_PASSKEY ?? "";
  const expected = rawExpected.trim().replace(/^["']+|["']+$/g, "").trim();
  if (!expected) {
    throw new Error("Máy chủ chưa cấu hình biến môi trường SYNC_PASSKEY.");
  }

  const provided = (passkeyHeader || "").trim();
  if (!provided || !safeEqualSecret(provided, expected)) {
    throw new Error(
      "Mã khóa đồng bộ (Sync Passkey) chưa đúng hoặc còn trống. Vui lòng nhập đúng mã khóa ở mục Cài đặt."
    );
  }

  const rawUid = (userIdHeader || "").trim();
  const zaloUserId = /^[a-zA-Z0-9_-]{3,64}$/.test(rawUid)
    ? rawUid
    : "owner_default";

  return {
    zaloUserId,
    displayName: "Chủ sổ cá nhân",
  };
}
