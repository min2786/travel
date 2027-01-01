// 관리자 사이트 "앱 관리 > 여행공유" 탭 전용. 승인된 관리자만 써요 (민 2026-12-28).
// 사용자 글·댓글·신고 다루기와, 유명인·에디터 픽 여행기 템플릿을 만들어 앱에 올리기.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info, x-admin-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
class Bad extends Error {}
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

const CITY: Record<string, string> = { 서울: 'seoul', 경기: 'gyeonggi', 부산: 'busan', 대구: 'daegu', 경주: 'gyeongju', 제주: 'jeju' };
const LS = ['ko', 'ja', 'en', 'zh-Hans', 'zh-Hant'];
const KEY: Record<string, string> = { 'zh-Hans': 'zhHans', 'zh-Hant': 'zhHant' };
const STAY: Record<string, number> = { eat: 60, cafe: 50, shop: 60, must: 80 };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const id_ = (v: unknown) => { if (typeof v !== 'string' || !UUID.test(v)) throw new Bad('번호가 달라요'); return v; };
// deno-lint-ignore no-explicit-any
type Any = any;
const need = <T>(r: { data: T; error: unknown }): T => { if (r.error) { console.error(r.error); throw new Error('db'); } return r.data; };
const langs = (o: Any, n: number) => Object.fromEntries(LS.map((l) => [KEY[l] ?? l, str(o?.[l], n)]).filter(([, v]) => v));
/** 한국어로만 적은 글. 앱은 빈 언어를 한국어로 보여 줘요 */
const same = (s: string) => (s ? { ko: s } : {});

/** 편집기에 적은 것을 아는 칸만 남겨 담아요 */
function tidy(t: Any) {
  const pick = (o: Any, n: number) => Object.fromEntries(LS.map((l) => [l, str(o?.[l], n)]).filter(([, v]) => v));
  const days = (Array.isArray(t?.days) ? t.days : []).slice(0, 30).map((d: Any) => (Array.isArray(d) ? d : []).slice(0, 60).map((p: Any) => ({
    at: /^\d\d:\d\d$/.test(p?.at) ? p.at : '', name: str(p?.name, 120), memo: str(p?.memo, 500), pid: /^[A-Za-z0-9_-]{1,60}$/.test(p?.pid ?? '') ? p.pid : '' })));
  return { kind: t?.kind === 'pick' ? 'pick' : 'star', title: pick(t?.title, 100), word: pick(t?.word, 1000), by: str(t?.by, 100), role: str(t?.role, 100), link: str(t?.link, 500),
    city: CITY[t?.city] ? t.city : '부산', ok: t?.ok === true, ad: t?.ad === true, days: days.length ? days : [[]] };
}

/** 앱에 올릴 모양으로 바꿔요. 장소가 한 곳도 없을 때만 막고, 나머지 빈칸은 채우거나 비워 둔 채 올려요 (민 2026-12-28) */
async function compile(t: ReturnType<typeof tidy>) {
  const days = t.days.map((d: Any[]) => d.filter((p) => p.name || p.pid)).filter((d: Any[]) => d.length); // 빈 날은 빼요
  if (!days.length) throw new Bad('장소를 한 곳이라도 적어 주세요');
  const ids = [...new Set(days.flat().map((p: Any) => p.pid).filter(Boolean))], rows: Any[] = [];
  for (let i = 0; i < ids.length; i += 100) rows.push(...(need(await db.from('places').select('id,kind,name,lat,lng').in('id', ids.slice(i, i + 100))) as Any[]));
  const by = new Map(rows.filter((r) => STAY[r.kind]).map((r) => [r.id, r]));
  const out = days.map((d: Any[]) => {
    let next = 600; // 시간을 안 적은 곳은 앞 장소가 끝나고 30분 뒤 (첫 곳은 10:00)
    return d.map((p) => {
      const r = by.get(p.pid), kind = r?.kind ?? 'must', [h, m] = p.at ? p.at.split(':').map(Number) : [0, Math.min(next, 1410)], start = h * 60 + m;
      next = start + STAY[kind] + 30;
      // DB와 안 이은 곳은 적은 이름만 보여요 (지도 위치와 영업시간은 없어요)
      return { placeId: r?.id ?? null, kind, name: r ? langs(r.name, 120) : same(p.name), memo: same(p.memo), lat: r?.lat ?? null, lng: r?.lng ?? null, start, stay: STAY[kind] };
    }).sort((a, b) => a.start - b.start);
  });
  if (enc.encode(JSON.stringify(out)).length > 180000) throw new Bad('내용이 너무 길어요. 메모나 장소를 조금 줄여 주세요');
  return out;
}

/* 서버가 한 번에 1,000줄까지만 줘서, 긴 목록은 나눠 읽어 이어 붙여요. 한 쪽이라도 실패하면 모자란 목록 대신 오류를 내요.
   q 는 부를 때마다 새로 만들고, 끝에 겹치지 않는 칸(id)으로 순서를 정해 둬요. 읽는 사이 줄이 늘면 같은 줄이 두 번 올 수 있어 걸러요 */
const ROWS = 1000, MAX_PAGES = 20;
async function readAll(q: () => Any): Promise<{ rows: Any[]; cut: boolean; error: Any }> {
  const by = new Map();
  for (let p = 0; p < MAX_PAGES; p++) {
    const { data, error } = await q().range(p * ROWS, p * ROWS + ROWS - 1);
    // 줄 수가 딱 떨어지면 다음 쪽이 비어서 PGRST103 이 올 수 있어요. 끝까지 읽은 거예요
    if (error) return p && error.code === 'PGRST103' ? { rows: [...by.values()], cut: false, error: null } : { rows: [], cut: false, error };
    for (const r of data ?? []) if (!by.has(r.id)) by.set(r.id, r);
    if ((data ?? []).length < ROWS) return { rows: [...by.values()], cut: false, error: null };
  }
  return { rows: [...by.values()], cut: true, error: null };
}
const SUG = 'id,log_id,user_id,note,day,stops,applied,status,hidden_by,checked_at,created_at';
const TPL = 'id,kind,status,src,likes,views,comments,updated_at';
const acts: Record<string, (b: Any, me: string) => Promise<unknown>> = {
  async user() {
    const [logs, cms, sgs, reps, bans] = (await Promise.all([
      db.from('share_logs').select('id,owner_id,status,hidden_by,title,word,cities,days,visited,likes,views,comments,checked_at,created_at').eq('kind', 'user').order('created_at', { ascending: false }).limit(200),
      db.from('share_comments').select('id,log_id,user_id,body,status,hidden_by,checked_at,created_at').order('created_at', { ascending: false }).limit(200),
      db.from('share_suggests').select(SUG).order('created_at', { ascending: false }).limit(200),
      db.from('share_reports').select('target_kind,target_id,created_at').order('created_at', { ascending: false }).limit(1000),
      db.from('share_blocks').select('blocked_id').is('user_id', null).limit(500),
    ])).map((r) => need(r as Any)) as Any[][];
    // 신고된 것은 오래됐어도 보여요
    const more = async (t: string, have: Any[], kind: string, cols: string) => {
      const ids = [...new Set(reps.filter((r) => r.target_kind === kind).map((r) => r.target_id))].filter((i) => !have.some((h) => h.id === i)).slice(0, 100);
      return ids.length ? [...have, ...(need(await db.from(t).select(cols).in('id', ids)) as Any[])] : have;
    };
    const L = (await more('share_logs', logs, 'log', 'id,kind,owner_id,status,hidden_by,title,word,cities,days,visited,likes,views,comments,checked_at,created_at')).filter((x) => x.owner_id);
    const C = await more('share_comments', cms, 'comment', 'id,log_id,user_id,body,status,hidden_by,checked_at,created_at');
    const G = await more('share_suggests', sgs, 'suggest', SUG);
    const banned = bans.map((b) => b.blocked_id);
    const who = [...new Set([...L.map((x) => x.owner_id), ...C.map((x) => x.user_id), ...G.map((x) => x.user_id), ...banned])];
    const names = new Map<string, string>();
    for (let i = 0; i < who.length; i += 100) for (const p of need(await db.from('profiles').select('id,display_name').in('id', who.slice(i, i + 100))) as Any[]) names.set(p.id, p.display_name || '');
    const tl = [...new Set([...C, ...G].map((x) => x.log_id))], title = new Map<string, string>();
    for (let i = 0; i < tl.length; i += 100) for (const l of need(await db.from('share_logs').select('id,title').in('id', tl.slice(i, i + 100))) as Any[]) title.set(l.id, l.title?.ko ?? '');
    const rn = (x: Any) => reps.filter((r) => r.target_id === x.id && (!x.checked_at || r.created_at > x.checked_at)).length;
    const line = (x: Any, u: string) => ({ who: u, name: names.get(u) || '이름 없음', banned: banned.includes(u), reports: rn(x), status: x.status, byReports: x.hidden_by === 'reports', at: x.created_at });
    const top = (a: Any, b: Any) => b.reports - a.reports || (a.at < b.at ? 1 : -1);
    return {
      logs: L.map((x) => ({ id: x.id, title: x.title?.ko ?? '', word: x.word?.ko ?? '', cities: x.cities, days: x.days.length, stops: x.days.map((d: Any[]) => d.map((s) => s.name?.ko || s.name?.ja || s.name?.en || '')), visited: x.visited, likes: x.likes, views: x.views, comments: x.comments, ...line(x, x.owner_id) })).sort(top),
      comments: C.map((x) => ({ id: x.id, text: x.body, on: title.get(x.log_id) ?? '', ...line(x, x.user_id) })).sort(top),
      suggests: G.map((x) => ({ id: x.id, text: x.note, on: title.get(x.log_id) ?? '', day: x.day + 1, stops: x.stops.map((s: Any) => s.name?.ko || s.name?.ja || s.name?.en || ''), applied: x.applied, ...line(x, x.user_id) })).sort(top),
      banned: banned.map((u) => ({ who: u, name: names.get(u) || '이름 없음' })),
    };
  },
  async mark(b, me) {
    const t = b.kind === 'comment' ? 'share_comments' : b.kind === 'suggest' ? 'share_suggests' : 'share_logs', id = id_(b.id);
    if (b.what === 'del') { const q = db.from(t).delete().eq('id', id); need(await (t === 'share_logs' ? q.eq('kind', 'user') : q)); return { ok: true }; }
    if (b.what !== 'hide' && b.what !== 'show') throw new Bad('모르는 일이에요');
    const q = db.from(t).update({ status: b.what === 'hide' ? 'hidden' : 'live', hidden_by: b.what === 'hide' ? me : null, checked_at: new Date().toISOString() }).eq('id', id);
    need(await (t === 'share_logs' ? q.eq('kind', 'user') : q));
    return { ok: true };
  },
  async ban(b) {
    const u = id_(b.who);
    if (b.on) { const { error } = await db.from('share_blocks').insert({ user_id: null, blocked_id: u }); if (error && error.code !== '23505') throw new Error('db'); }
    else need(await db.from('share_blocks').delete().is('user_id', null).eq('blocked_id', u));
    return { ok: true };
  },
  async tpl() { return { rows: need(await db.from('share_logs').select(TPL).neq('kind', 'user').order('updated_at', { ascending: false }).limit(300)) }; },
  async tpl_save(b, me) {
    const id = id_(b.id), t = tidy(b.t), now = new Date().toISOString();
    const old = need(await db.from('share_logs').select('kind,status,updated_at').eq('id', id).maybeSingle()) as Any;
    if (old?.kind === 'user') throw new Bad('사용자 글은 고칠 수 없어요');
    if (old && b.seen && old.updated_at !== b.seen) throw new Bad('다른 곳에서 먼저 고쳤어요. 목록에서 다시 열어 주세요');
    const live = b.live === true || (b.live !== false && old?.status === 'live');
    const row: Any = { id, kind: t.kind, src: t, updated_at: now, status: live ? 'live' : 'draft', hidden_by: live ? null : me };
    if (live) Object.assign(row, { title: Object.keys(t.title).length ? langs(t.title, 100) : same(`${t.city} 여행기`), word: langs(t.word, 1000), maker: t.by, job: same(t.role), ad: t.ad, cities: [CITY[t.city]], days: await compile(t), visited: true });
    const r = need(old ? await db.from('share_logs').update(row).eq('id', id).select(TPL).single() : await db.from('share_logs').insert(row).select(TPL).single());
    return { row: r };
  },
  async tpl_del(b) { need(await db.from('share_logs').delete().eq('id', id_(b.id)).neq('kind', 'user')); return { ok: true }; },
  // ── 후기 에디터: 어느 장소에나 여행자 후기를 쓸 수 있는 사람 (민 2026-12-31) ──
  async editors() {
    const E = need(await db.from('review_editors').select('*').order('added_at', { ascending: false }).limit(500)) as Any[];
    if (!E.length) return { rows: [] };
    // 에디터로 정한 사람만 골라 읽어요. 주소가 너무 길어지지 않게 100명씩이에요
    const ids = E.map((x) => x.user_id), part: string[][] = [];
    for (let i = 0; i < ids.length; i += 100) part.push(ids.slice(i, i + 100));
    const U = new Map((await Promise.all(part.map(async (p) => need(await db.rpc('admin_users').in('id', p)) as Any[]))).flat().map((u) => [u.id, u]));
    return { rows: E.map((x) => ({ id: x.user_id, name: U.get(x.user_id)?.display_name || '', email: U.get(x.user_id)?.email || '', reviews: Number(U.get(x.user_id)?.reviews ?? 0), memo: x.memo, by: x.added_by || '', at: x.added_at })) };
  },
  async ed_find(b) {
    const q = str(b.q, 60).toLowerCase();
    if (q.length < 2) throw new Bad('닉네임이나 이메일을 두 글자 이상 적어 주세요');
    const [ed, all] = await Promise.all([db.from('review_editors').select('user_id'), readAll(() => db.rpc('admin_users').order('created_at', { ascending: false }).order('id'))]);
    const on = new Set((need(ed) as Any[]).map((x) => x.user_id));
    return { rows: (need({ data: all.rows, error: all.error }) as Any[]).filter((u) => `${u.display_name ?? ''} ${u.email ?? ''}`.toLowerCase().includes(q)).slice(0, 20)
      .map((u) => ({ id: u.id, name: u.display_name || '', email: u.email || '', provider: u.provider || '', at: u.created_at, on: on.has(u.id) })) };
  },
  async ed_add(b, me) {
    const { error } = await db.from('review_editors').insert({ user_id: id_(b.who), memo: str(b.memo, 200), added_by: me });
    if (error?.code === '23503') throw new Bad('없는 사용자예요');
    if (error && error.code !== '23505') { console.error(error); throw new Error('db'); }
    return { ok: true };
  },
  async ed_memo(b) { need(await db.from('review_editors').update({ memo: str(b.memo, 200) }).eq('user_id', id_(b.who))); return { ok: true }; },
  async ed_del(b) { need(await db.from('review_editors').delete().eq('user_id', id_(b.who))); return { ok: true }; },
  async find(b) {
    const city = CITY[b.city], q = str(b.q, 40).replace(/[%_\\]/g, '');
    if (!city || q.length < 2) throw new Bad('장소 이름을 두 글자 이상 적어 주세요');
    // places 에서 바로 찾으면 서울이 7초 걸려서, 이름만 모아 둔 작은 표에서 먼저 찾아요
    const hit = need(await db.from('places_idx').select('id').eq('region', city).in('kind', Object.keys(STAY)).ilike('t', `%${q.toLowerCase()}%`).limit(60)) as Any[];
    const rows = hit.length ? need(await db.from('places').select('id,kind,name,addr:detail->addr,hidden:detail->hidden,plan:detail->plan').in('id', hit.map((r) => r.id))) as Any[] : [];
    const n = (r: Any) => r.name?.ko ?? '';
    return { rows: rows.filter((r) => r.hidden !== true).sort((a, b) => Number(n(b) === q) - Number(n(a) === q) || Number(a.plan === false) - Number(b.plan === false) || n(a).length - n(b).length).slice(0, 12)
      .map((r) => ({ id: r.id, kind: r.kind, name: n(r), addr: typeof r.addr === 'string' ? r.addr : r.addr?.ko ?? '' })) };
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    const who = await verify((req.headers.get('x-admin-token') ?? '').trim());
    if (!who) return json({ error: '로그인이 필요해요' }, 401);
    const me = (await db.from('admin_accounts').select('status,must_change,name').eq('id', who).maybeSingle()).data;
    if (me?.status !== 'approved' || me.must_change) return json({ error: '권한이 없어요' }, 403);
    const b = await req.json().catch(() => ({}));
    const f = Object.hasOwn(acts, String(b.action)) ? acts[b.action] : null;
    return f ? json(await f(b, me.name || 'admin')) : json({ error: '모르는 요청이에요' }, 400);
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: '서버에서 못 했어요. 잠시 뒤 다시 해 주세요' }, 500);
  }
});
