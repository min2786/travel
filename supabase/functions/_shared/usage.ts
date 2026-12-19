// 외부 API 호출 수 기록 (관리자 사이트 유지관리 탭용). 이름·내용 없이 서비스별 횟수·토큰만 세요. 실패해도 본 기능에는 영향 없어요.
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

export function usage(service: string, ok: boolean, tokensIn = 0, tokensOut = 0) {
  if (!SB_URL || !SB_KEY) return;
  const p = fetch(`${SB_URL}/rest/v1/rpc/log_api_call`, {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_service: service, p_ok: ok, p_in: tokensIn, p_out: tokensOut }),
  }).catch(() => {});
  (globalThis as any).EdgeRuntime?.waitUntil?.(p);
}
