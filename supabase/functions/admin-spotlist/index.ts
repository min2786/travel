// 관리자 사이트 "가볼만한곳디비" 탭 전용. 승인된 관리자가 로그인했을 때만 리스트를 보내요 (민 2026-12-28 "관리자 외에는 절대 비밀").
// 이 저장소는 누구나 볼 수 있으니 리스트를 코드나 자료 파일로 넣지 않아요. 원본은 DB 의 admin_spotlist 표(서버 전용)에만 있어요.
// 자료 넣기: 같은 표에 id='_up' 줄(한 번 쓰는 열쇠의 해시와 끝나는 때)이 있을 때만 받아요. 다 넣으면 그 줄을 지워요.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info, x-admin-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (m: string, s = 400) => json({ error: m }, s);
const enc = new TextEncoder();
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

let SECRET = '';
async function verify(tok: string): Promise<string | null> {
  if (!SECRET) SECRET = (await db.from('admin_secret').select('v').eq('k', 'token').maybeSingle()).data?.v ?? '';
  const [p, s] = tok.split('.');
  if (!SECRET || !p || !s) return null;
  try {
    const k = await crypto.subtle.importKey('raw', enc.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('HMAC', k, unb64u(s), enc.encode(p)))) return null;
    const o = JSON.parse(new TextDecoder().decode(unb64u(p)));
    return o.exp > Date.now() ? String(o.sub) : null;
  } catch { return null; }
}
const hex = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const okId = (s: unknown): s is string => typeof s === 'string' && /^[a-z][a-z-]{1,30}$/.test(s);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('POST only', 405);

  const up = req.headers.get('x-upload-key');
  if (up) {
    const { data } = await db.from('admin_spotlist').select('v').eq('id', '_up').maybeSingle();
    const g = data ? JSON.parse(data.v) : null;
    if (!g || !(Date.parse(g.until) > Date.now()) || (await hex(up)) !== g.hash) return fail('권한이 없어요', 403);
    const { id, v } = await req.json().catch(() => ({}));
    if (!okId(id) || !Array.isArray(v)) return fail('자료 모양이 달라요');
    const { error } = await db.from('admin_spotlist').upsert({ id, v: JSON.stringify(v), updated_at: new Date().toISOString() });
    return error ? fail('못 넣었어요', 500) : json({ ok: true, n: v.length });
  }

  const who = await verify((req.headers.get('x-admin-token') ?? '').trim());
  if (!who) return fail('로그인이 필요해요', 401);
  const { data: me } = await db.from('admin_accounts').select('status,must_change').eq('id', who).maybeSingle();
  if (me?.status !== 'approved' || me.must_change) return fail('권한이 없어요', 403);
  const { city } = await req.json().catch(() => ({}));
  if (!okId(city)) return fail('도시를 골라 주세요');
  const { data, error } = await db.from('admin_spotlist').select('v').eq('id', city).maybeSingle();
  if (error) return fail('자료를 못 읽었어요', 500);
  if (!data) return fail('자료가 없어요', 404);
  return new Response(`{"v":${data.v}}`, { headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
});
