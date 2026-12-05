// POST /functions/v1/get-portone-payment-config
// 브라우저 결제창이 사용할 공개 식별자만 반환합니다. PORTONE_API_SECRET 등 서버 비밀값은 반환하지 않습니다.
// 결제 모드는 PORTONE_CHANNEL_KEY에 지정된 PortOne 채널(테스트/실연동)에 따라 결정됩니다.
//
// 안전결제 스위치(platform_settings.safe_payment_enabled)가 꺼져 있으면 403 SAFE_PAYMENT_DISABLED 로
// 거절합니다 — 화면에서 결제 버튼을 숨기는 것만으로는 막은 것이 아니기 때문입니다(원칙 4).
import { createAdminClient } from "../_shared/supabaseClients.ts";
import { readSafePaymentSwitch } from "../_shared/payout.ts";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  if (req.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" });

  try {
    const { enabled } = await readSafePaymentSwitch(createAdminClient());
    if (!enabled) return json(403, { error: "SAFE_PAYMENT_DISABLED" });
  } catch (e) {
    console.error("[get-portone-payment-config] 안전결제 스위치 조회 실패:", e);
    return json(503, { error: "SETTINGS_UNAVAILABLE" });
  }

  const storeId = Deno.env.get("PORTONE_STORE_ID")?.trim();
  const channelKey = Deno.env.get("PORTONE_CHANNEL_KEY")?.trim();
  if (!storeId || !channelKey) {
    console.error("[get-portone-payment-config] PORTONE_STORE_ID 또는 PORTONE_CHANNEL_KEY가 설정되지 않았습니다.");
    return json(500, { error: "PORTONE_CONFIG_MISSING" });
  }

  // 이 두 값은 결제 요청 시 브라우저 SDK가 사용해야 하는 공개 식별자입니다.
  return json(200, { storeId, channelKey });
});
