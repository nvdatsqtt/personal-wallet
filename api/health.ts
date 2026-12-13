import { handleCorsPreflight, jsonResponse } from "./_lib/cors.js";
import { hasSupabaseConfig } from "./_lib/supabase-sync.js";
import { hasSyncPasskeyConfig } from "./_lib/auth.js";

/**
 * Endpoint kiểm tra trạng thái hoạt động của Vercel Serverless API và kết nối Supabase.
 */
export default {
  async fetch(request: Request): Promise<Response> {
    const origin = request.headers.get("origin");
    if (request.method === "OPTIONS") {
      return handleCorsPreflight(origin);
    }

    return jsonResponse(
      {
        ok: true,
        service: "personal-wallet-api",
        supabaseConfigured: hasSupabaseConfig(),
        passkeyConfigured: hasSyncPasskeyConfig(),
        timestamp: new Date().toISOString(),
      },
      200,
      origin
    );
  },
};
