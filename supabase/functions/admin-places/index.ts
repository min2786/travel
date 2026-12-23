// 관리자 사이트 "데이터" 탭 전용 (읽기만). 서버가 한 번에 1,000곳까지만 주기 때문에 장소를 나눠서 보내요.
// 로그인 확인은 admin-api 와 같은 방식: admin_secret 으로 서명한 토큰 + 승인된 관리자.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info, x-admin-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });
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

const PAGE = 1000;
const GU = '종로 중 용산 성동 광진 동대문 중랑 성북 강북 도봉 노원 은평 서대문 마포 양천 강서 구로 금천 영등포 동작 관악 서초 강남 송파 강동'.split(' ');
const GU_RE = new RegExp(`(?:^|[\\s,(])(${GU.join('|')})구(?=[\\s,)]|$)`);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('POST only', 405);
  const id = await verify((req.headers.get('x-admin-token') ?? '').trim());
  if (!id) return fail('로그인이 필요해요', 401);
  const { data: me } = await db.from('admin_accounts').select('status').eq('id', id).maybeSingle();
  if (me?.status !== 'approved') return fail('권한이 없어요', 403);
  const b = await req.json().catch(() => ({}));

  if (b.action === 'rows') {
    // 고친 뒤 한 곳만 다시 받을 때
    if (b.id) {
      const pid = String(b.id);
      const [{ data, error }, { data: lg }] = await Promise.all([
        db.from('places').select('*').eq('id', pid),
        db.from('admin_data_log').select('target_id,at,actor').eq('target', 'place').eq('target_id', pid).order('id', { ascending: false }).limit(1),
      ]);
      return error ? fail('불러오지 못했어요', 500) : json({ rows: data, last: lg?.[0] ? { [pid]: { at: lg[0].at, actor: lg[0].actor } } : {} });
    }
    const page = Math.trunc(Number(b.page ?? 0));
    if (!(page >= 0 && page < 100)) return fail('bad page');
    const { data, error, count } = await db.from('places').select('*', { count: 'exact' }).order('id').range(page * PAGE, page * PAGE + PAGE - 1);
    // 마지막 쪽을 넘어가면 PostgREST 가 416 을 줘요 → 빈 쪽으로 봐요
    if (error) return error.code === 'PGRST103' ? json({ rows: [], total: null, size: PAGE }) : fail('불러오지 못했어요', 500);
    if (page) return json({ rows: data, total: count, size: PAGE });
    const { data: lg } = await db.from('admin_data_log').select('target_id,at,actor').eq('target', 'place').order('id', { ascending: false }).limit(PAGE);
    const last: Record<string, { at: string; actor: string }> = {};
    for (const r of lg ?? []) last[r.target_id] ??= { at: r.at, actor: r.actor };
    return json({ rows: data, total: count, size: PAGE, last });
  }

  // 서울 구별로 앱에 보이는 곳을 종류별로 세요 (숨긴 곳 제외, 주소의 구 이름으로)
  if (b.action === 'areas') {
    const out: Record<string, Record<string, number>> = {};
    let none = 0;
    for (let p = 0; p < 100; p++) {
      const { data, error } = await db.from('places').select('kind,addr:detail->>addr,where:detail->info->where->>ko,hidden:detail->>hidden')
        .eq('region', 'seoul').order('id').range(p * PAGE, p * PAGE + PAGE - 1);
      if (error) { if (error.code === 'PGRST103') break; return fail('불러오지 못했어요', 500); }
      for (const r of data as any[]) {
        if (r.hidden === 'true') continue;
        const g = (GU_RE.exec(r.where ?? '') ?? GU_RE.exec(r.addr ?? ''))?.[1];
        if (!g) { none++; continue; }
        const o = (out[g] ??= {});
        o[r.kind] = (o[r.kind] ?? 0) + 1;
      }
      if (data.length < PAGE) break;
    }
    return json({ areas: out, none });
  }
  return fail('unknown action');
});
