/**
 * Tạo tập header CORS an toàn cho Web Vercel, Tauri Dev và các nguồn được phép.
 */
export function buildCorsHeaders(
  origin: string | null,
  allowedEnv: string = process.env.CORS_ALLOWED_ORIGIN ||
    "http://localhost:3006,http://localhost:3005"
): Record<string, string> {
  const allowedList = allowedEnv
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const allowOrigin =
    origin && (allowedList.includes("*") || allowedList.includes(origin))
      ? origin
      : allowedList[0] || "*";

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, X-Sync-Passkey, X-Zalo-User-Id, X-User-Id",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/**
 * Tạo phản hồi JSON chuẩn kèm header CORS cho Vercel Serverless Functions.
 */
export function jsonResponse(
  body: unknown,
  status: number,
  origin: string | null
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...buildCorsHeaders(origin),
    },
  });
}

/**
 * Trả phản hồi cho yêu cầu preflight `OPTIONS`.
 */
export function handleCorsPreflight(origin: string | null): Response {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(origin),
  });
}
