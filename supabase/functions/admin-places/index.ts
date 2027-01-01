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
const PID = /^[^\s",()\\]{1,80}$/; // 한글이 든 ID 도 있어요
const countOf = async (region: string) => {
  const { count, error } = await db.from('places').select('region', { count: 'exact' }).eq('region', region).limit(1);
  return error ? null : count;
};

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
    // 바뀐 곳만 골라 받을 때 (한 번에 200곳까지)
    if (Array.isArray(b.ids)) {
      const ids = b.ids.map(String).filter((x: string) => PID.test(x)).slice(0, 200);
      if (!ids.length) return json({ rows: [] });
      const { data, error } = await db.from('places').select('*').in('id', ids);
      return error ? fail('불러오지 못했어요', 500) : json({ rows: data });
    }
    const page = Math.trunc(Number(b.page ?? 0));
    if (!(page >= 0 && page < 100)) return fail('bad page');
    let q = db.from('places').select('*', page ? {} : { count: 'exact' }); // 세는 건 첫 쪽에서만
    if (b.region) q = q.eq('region', String(b.region)); // 도시 하나만
    const { data, error, count } = await q.order('id').range(page * PAGE, page * PAGE + PAGE - 1);
    // 마지막 쪽을 넘어가면 PostgREST 가 416 을 줘요 → 빈 쪽으로 봐요
    if (error) return error.code === 'PGRST103' ? json({ rows: [], total: null, size: PAGE }) : fail('불러오지 못했어요', 500);
    if (page) return json({ rows: data, size: PAGE });
    const { data: lg } = await db.from('admin_data_log').select('target_id,at,actor').eq('target', 'place').order('id', { ascending: false }).limit(PAGE);
    const last: Record<string, { at: string; actor: string }> = {};
    for (const r of lg ?? []) last[r.target_id] ??= { at: r.at, actor: r.actor };
    return json({ rows: data, total: count, size: PAGE, last });
  }

  // 데이터 탭 목록: 서버가 찾아서 50곳씩 줘요. after 는 앞 쪽이 준 next (마지막으로 본 곳) 그대로예요
  if (b.action === 'page' || b.action === 'count') {
    const s = (x: unknown, n: number) => String(x ?? '').slice(0, n);
    const f = { p_region: s(b.region, 40), p_kind: s(b.kind, 40), p_miss: s(b.miss, 20), p_q: s(b.q, 100).trim() };
    if (b.action === 'count') {
      const { data, error } = await db.rpc('admin_places_count', f);
      return error ? fail('수를 세지 못했어요', 500) : json(data);
    }
    const after = Array.isArray(b.after) && b.after.length === 3 ? b.after.map(String) : null;
    const { data, error } = await db.rpc('admin_places_page', { ...f, p_after: after, p_limit: Math.min(200, Math.max(1, Math.trunc(Number(b.limit) || 50))) });
    return error ? fail('불러오지 못했어요', 500) : json(data);
  }

  // 도시 목록과 도시별 장소 수
  if (b.action === 'regions') {
    const regions: { region: string; count: number }[] = [];
    // 이름 순서로 앞과 뒤에서 한 도시씩 함께 찾아 가운데서 만나요 (한쪽에서만 찾으면 두 배로 기다려요)
    const back: typeof regions = [];
    for (let lo = '', hi = ''; regions.length + back.length < 100;) {
      const next = (up: boolean) => { let q = db.from('places').select('region').gt('region', lo); if (hi) q = q.lt('region', hi); return q.order('region', { ascending: up }).limit(1); };
      const [x, y] = await Promise.all([next(true), next(false)]);
      if (x.error || y.error) return fail('불러오지 못했어요', 500);
      if (!x.data.length || !y.data.length) break;
      lo = x.data[0].region; hi = y.data[0].region;
      regions.push({ region: lo, count: 0 });
      if (lo === hi) break;
      back.unshift({ region: hi, count: 0 });
    }
    regions.push(...back);
    const n = await Promise.all(regions.map((r) => countOf(r.region)));
    if (n.some((x) => x === null)) return fail('불러오지 못했어요', 500);
    regions.forEach((r, i) => (r.count = n[i]!));
    return json({ regions });
  }

  // 자동 동기화: since 뒤에 고친 장소의 id·고친 시각, log 뒤의 수정 기록, 도시별 장소 수만 가볍게 줘요
  if (b.action === 'sync') {
    const now = new Date().toISOString();
    const want = (Array.isArray(b.regions) ? b.regions : []).map(String).slice(0, 100);
    const since = String(b.since ?? '');
    if (want.length && !/^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:\d\d)$/.test(since)) return fail('bad since');
    const log = Math.max(0, Math.trunc(Number(b.log) || 0));
    const changed = async () => {
      const out: unknown[] = [];
      for (let p = 0; want.length && p < 100; p++) {
        const { data, error } = await db.from('places').select('id,updated_at').in('region', want).gt('updated_at', since)
          .order('updated_at').order('id').range(p * PAGE, p * PAGE + PAGE - 1);
        if (error) { if (error.code === 'PGRST103') break; return null; }
        for (const r of data) out.push([r.id, r.updated_at]);
        if (data.length < PAGE) break;
      }
      return out;
    };
    const [ch, lg, n] = await Promise.all([
      changed(),
      db.from('admin_data_log').select('id,target,target_id,action,at,actor').gt('id', log).order('id', { ascending: false }).limit(PAGE),
      Promise.all(want.map(countOf)),
    ]);
    if (!ch || lg.error || n.some((x) => x === null)) return fail('불러오지 못했어요', 500);
    return json({ now, changed: ch, logs: lg.data, counts: Object.fromEntries(want.map((r, i) => [r, n[i]])) });
  }

  // 서울 구별로 앱에 보이는 곳을 종류별로 세요 (숨긴 곳 제외). 세는 일은 데이터베이스 함수가 한 번에 해요
  if (b.action === 'areas') {
    const { data, error } = await db.rpc('admin_seoul_areas');
    return error ? fail('불러오지 못했어요', 500) : json(data);
  }
  return fail('unknown action');
});
