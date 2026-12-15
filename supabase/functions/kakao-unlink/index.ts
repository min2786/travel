/**
 * 카카오 연결 해제 웹훅 (민 2026-12-16).
 * 카카오 디벨로퍼스 → 앱 → 웹훅 → 연결 해제 웹훅 URL:
 *   https://pmxvusgfgrkopwblrrpo.supabase.co/functions/v1/kakao-unlink
 * 카카오가 GET(쿼리) 또는 POST(form)로 app_id, user_id, referrer_type 을 보내고
 * 헤더 Authorization: KakaoAK {Primary Admin 키} 를 붙여요 (developers.kakao.com/docs/latest/ko/kakaologin/callback).
 * 비밀 KAKAO_ADMIN_KEY(어드민 키)와 KAKAO_APP_ID(앱 ID)는 Supabase 대시보드 Edge Functions → Secrets 에만 넣어요.
 * 카카오 규칙: 3초 안에 항상 200 으로 답해요 (회원이 없거나 오류여도).
 * 이 함수는 Supabase 로그인 토큰 없이 불리므로 verify_jwt = false 로 배포해요.
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

const ADMIN = Deno.env.get('KAKAO_ADMIN_KEY') ?? '';
const APP_ID = Deno.env.get('KAKAO_APP_ID') ?? '';

const ok = (msg: string) => new Response(msg, { status: 200, headers: { 'Content-Type': 'text/plain' } });

function sameSecret(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

Deno.serve(async (req) => {
  try {
    if (!ADMIN) {
      console.warn('kakao-unlink: KAKAO_ADMIN_KEY not set, ignoring');
      return ok('not configured');
    }
    if (!sameSecret(req.headers.get('Authorization') ?? '', `KakaoAK ${ADMIN}`)) {
      console.warn('kakao-unlink: bad Authorization');
      return ok('ignored');
    }
    const url = new URL(req.url);
    let p = url.searchParams;
    if (req.method === 'POST') {
      const ct = req.headers.get('Content-Type') ?? '';
      if (ct.includes('application/json')) {
        const j = await req.json();
        p = new URLSearchParams(Object.entries(j ?? {}).map(([k, v]) => [k, String(v)]));
      } else {
        p = new URLSearchParams(await req.text());
      }
    }
    const userId = p.get('user_id');
    const appId = p.get('app_id');
    const reason = p.get('referrer_type');
    if (!userId) return ok('no user');
    if (APP_ID && appId !== APP_ID) {
      console.warn('kakao-unlink: other app', appId);
      return ok('ignored');
    }
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data, error } = await db.rpc('kakao_unlink', { kakao_id: userId });
    if (error) console.error('kakao-unlink:', error.message);
    else console.log('kakao-unlink:', reason, data);
    return ok('ok');
  } catch (e) {
    console.error('kakao-unlink:', e);
    return ok('error');
  }
});
