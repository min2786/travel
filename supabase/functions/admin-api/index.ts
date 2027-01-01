// 관리자 사이트 전용 서버 (앱 로그인과 별개). 관리자 가입 → 승인 → 로그인 → 관리 기능.
// 비밀번호는 PBKDF2 해시로만 저장, 토큰은 DB 의 admin_secret(서버 전용)으로 서명(12시간).
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
let SECRET = '';
async function loadSecret() {
  if (SECRET) return;
  const { data } = await db.from('admin_secret').select('v').eq('k', 'token').maybeSingle();
  SECRET = data?.v ?? '';
}
const enc = new TextEncoder();
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info, x-admin-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  // 브라우저가 미리 확인(OPTIONS) 결과를 기억해서 탭마다 서버를 한 번 더 다녀오지 않게 해요
  'Access-Control-Max-Age': '86400',
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });
const fail = (m: string, s = 400) => json({ error: m }, s);

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64u = (u: Uint8Array) => b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => unb64(s.replace(/-/g, '+').replace(/_/g, '/'));

async function pbkdf2(pw: string, salt: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, k, 256));
}
function same(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
async function hmac(data: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}
async function sign(sub: string) {
  const p = b64u(enc.encode(JSON.stringify({ sub, exp: Date.now() + 12 * 3600e3 })));
  return `${p}.${b64u(await hmac(p))}`;
}
async function verify(tok: string): Promise<string | null> {
  if (!SECRET) return null;
  const [p, s] = tok.split('.');
  if (!p || !s) return null;
  if (!same(await hmac(p), unb64u(s))) return null;
  const o = JSON.parse(new TextDecoder().decode(unb64u(p)));
  return o.exp > Date.now() ? o.sub : null;
}


// ── 텔레그램 알람 · 용량 예측 ──
async function secretGet(k: string) {
  const { data } = await db.from('admin_secret').select('v').eq('k', k).maybeSingle();
  return data?.v ?? '';
}
async function secretSet(k: string, v: string) {
  await db.from('admin_secret').upsert({ k, v });
}
async function tg(text: string): Promise<string | null> {
  const token = await secretGet('telegram_token');
  const chat = await secretGet('telegram_chat');
  if (!token || !chat) return '텔레그램이 아직 설정되지 않았어요';
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text }),
  });
  return r.ok ? null : `텔레그램 전송 실패 (${r.status})`;
}
// 같은 알람은 24시간에 한 번만
async function alertOnce(key: string, text: string) {
  const last = Number(await secretGet('alert:' + key)) || 0;
  if (Date.now() - last < 24 * 3600e3) return false;
  const err = await tg(text);
  if (!err) await secretSet('alert:' + key, String(Date.now()));
  return !err;
}
// Supabase 무료 한도 (DB 500MB, Storage 1GB) · Pro 는 8GB / 100GB 포함
const LIMITS = { db: 500e6, storage: 1e9 };
async function forecast() {
  const { data: rows } = await db.from('usage_snapshots').select('*').order('day', { ascending: true }).limit(60);
  const pts = rows ?? [];
  const calc = (key: 'db_bytes' | 'storage_bytes', limit: number) => {
    const cur = pts.length ? Number(pts[pts.length - 1][key]) : 0;
    let perDay = 0, daysLeft: number | null = null;
    if (pts.length >= 2) {
      const first = pts[0], last = pts[pts.length - 1];
      const span = Math.max(1, (new Date(last.day).getTime() - new Date(first.day).getTime()) / 86400e3);
      perDay = (Number(last[key]) - Number(first[key])) / span;
      if (perDay > 0) daysLeft = Math.max(0, Math.round((limit - cur) / perDay));
    }
    return { cur, limit, perDay: Math.round(perDay), daysLeft, pct: cur / limit };
  };
  const db_ = calc('db_bytes', LIMITS.db), st = calc('storage_bytes', LIMITS.storage);
  const soon = [db_, st].some((x) => x.pct > 0.8 || (x.daysLeft !== null && x.daysLeft < 30));
  return { points: pts.length, db: db_, storage: st,
    advice: soon ? '무료 한도에 가까워지고 있어요. Supabase Pro($25/월) 전환을 검토하세요.' : '지금 추세면 무료 한도로 충분해요.' };
}
async function dailyCheck() {
  await db.rpc('take_usage_snapshot');
  try { await syncUpdates(true); } catch { /* GitHub 가 안 되면 다음에 다시 */ }
  const f = await forecast(), sent: string[] = [];
  for (const [n, x] of [['DB', f.db], ['사진 저장소', f.storage]] as const) {
    if (x.pct > 0.8 && await alertOnce('cap:' + n, `⚠️ ${n} 용량이 무료 한도의 ${(x.pct * 100).toFixed(0)}% 에요.`)) sent.push(n);
    else if (x.daysLeft !== null && x.daysLeft < 30 && await alertOnce('soon:' + n, `⚠️ 지금 추세면 ${n} 가 약 ${x.daysLeft}일 뒤 무료 한도에 닿아요. 요금제 검토가 필요해요.`)) sent.push(n + ' 추세');
  }
  const { count: errs } = await db.from('app_errors').select('*', { count: 'exact', head: true })
    .gt('at', new Date(Date.now() - 24 * 3600e3).toISOString());
  if ((errs ?? 0) >= 5 && await alertOnce('errors', `🐞 최근 24시간 앱 오류가 ${errs}건 기록됐어요. 관리자 사이트의 오류 탭을 확인해 주세요.`)) sent.push('errors');
  // 반복 오류: 24시간에 3번 이상 났거나 이틀 이상 이어진 같은 오류
  const { data: er } = await db.rpc('admin_errors', { days: 7 });
  for (const r of (er?.rows ?? []) as any[]) {
    if ((r.c24 >= 3 || r.days_seen >= 2) && r.c >= 3 && await alertOnce('rep:' + String(r.msg).slice(0, 60), `🔁 반복 오류: ${String(r.msg).slice(0, 100)} (${r.c}번, ${r.days_seen}일째, ${r.screen ?? '화면 모름'})`)) sent.push('repeat error');
  }
  // 반복되는 화면 이상 (3일 이상 이어진 종료·이탈·오래 머묾 등)
  const { data: si } = await db.rpc('admin_screen_issues', { days: 7 });
  const SIT: Record<string, string> = { exit: '앱을 끄는 화면', quick: '바로 나가는 화면', long: '너무 오래 머무는 화면', loop: '계속 되돌아오는 화면', error: '오류가 나는 화면' };
  for (const r of (si ?? []) as any[]) {
    if (r.repeated && await alertOnce(`scr:${r.type}:${r.screen}`, `📉 반복되는 화면 이상: ${r.screen} · ${SIT[r.type] ?? r.type} (${r.repeat_days}일째). 앱 분석 > 화면 분석 > 문제점을 확인해 주세요.`)) sent.push('screen ' + r.screen);
  }
  // 새로 올라온 낮은 별점 후기 (2점 이하, 24시간 이내)
  const { count: lows } = await db.from('reviews').select('*', { count: 'exact', head: true }).lte('stars', 2)
    .gt('created_at', new Date(Date.now() - 24 * 3600e3).toISOString());
  if ((lows ?? 0) > 0 && await alertOnce('lowstar', `⭐ 별점 2점 이하 후기가 최근 24시간에 ${lows}건 올라왔어요. 후기 탭의 집중 관리를 확인해 주세요.`)) sent.push('lowstar');
  const { count } = await db.from('admin_accounts').select('*', { count: 'exact', head: true }).eq('status', 'pending');
  if ((count ?? 0) > 0 && await alertOnce('pending', `🔔 승인 대기 중인 관리자 가입이 ${count}건 있어요.`)) sent.push('pending');
  // 백업은 1분 넘게 걸려서 맨 끝에 해요. 백업이 도중에 끊겨도 위의 알림은 나가요
  try { await makeBackup(); } catch (e) {
    console.error('backup', (e as Error).message);
    await alertOnce('backup', `⚠️ 자동 백업에 실패했어요: ${String((e as Error).message).slice(0, 120)}`);
  }
  return { sent, forecast: f };
}

// ── 백업: 표마다 만 줄씩 나눠 압축(gzip)해 비공개 버킷(admin-backups)의 날짜 폴더에 담아요. 최근 3번만 보관 ──
// 파일 하나가 50MB 를 넘을 수 없고 한 번에 쓸 수 있는 메모리·계산 시간이 정해져 있어서, 조각마다 이 함수를 따로 불러요.
// 받은 글을 풀지 않고 그대로 이어 붙여서 계산이 거의 들지 않아요. manifest.json 은 다 담긴 뒤에만 써요 (없으면 덜 된 백업)
const BK = 'admin-backups', BK_KEEP = 3, BK_PART = 10000, BK_SMALL = 5000;
// 함수가 함수를 부르는 것은 60초에 30번까지예요 (Supabase 제한). 2026-12-25 에 46조각이 되면서 30번째에서 끊겨, 조각 수를 이 안으로 맞춰요
const BK_CALLS = 24, BK_PART_MAX = 80000;
type BkTable = { t: string; o: string[] };
const bkGet = (path: string, init: RequestInit = {}) => {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  return fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/${path}`, { ...init, headers: { apikey: key, authorization: `Bearer ${key}`, ...(init.headers ?? {}) } });
};
// 데이터베이스가 붐비면 시간 제한(8초)에 걸릴 때가 있어요. 잠깐 쉬었다가 세 번까지 다시 해요
async function bkTry<T>(f: () => Promise<T>): Promise<T> {
  for (let n = 1; ; n++) {
    try { return await f(); } catch (e) { if (n > 3) throw e; await new Promise((ok) => setTimeout(ok, 3000 * n)); }
  }
}
async function bkRows({ t, o }: BkTable, from: number, to: number, write: (s: string) => Promise<void>) {
  let n = 0;
  for (let at = from; at < to; at += 1000) {
    const [r, txt] = await bkTry(async () => {
      const r = await bkGet(`${t}?select=*&order=${o.map((x) => `${x}.asc`).join(',')}&limit=${Math.min(1000, to - at)}&offset=${at}`);
      const txt = (await r.text()).trim();
      if (!r.ok) throw new Error(`${t}: ${r.status} ${txt.slice(0, 120)}`);
      return [r, txt] as const;
    });
    const m = /^(\d+)-(\d+)\//.exec(r.headers.get('content-range') ?? ''), got = m ? +m[2] - +m[1] + 1 : 0;
    if (got) { await write((n ? ',' : '') + txt.slice(1, -1)); n += got; }
    if (got < 1000) break;
  }
  return n;
}
async function bkGzip(fill: (write: (s: string) => Promise<void>) => Promise<void>) {
  const gz = new CompressionStream('gzip'), out = new Response(gz.readable).arrayBuffer(), w = gz.writable.getWriter();
  try { await fill((s) => w.write(enc.encode(s))); await w.close(); } catch (e) { await w.abort(e).catch(() => {}); await out.catch(() => {}); throw e; }
  return new Uint8Array(await out);
}
async function backupPart(b: { dir: string; name: string; tables: BkTable[]; from?: number; rows?: number }) {
  const counts: Record<string, number> = {};
  const file = await bkGzip(async (write) => {
    await write('{');
    for (const [i, t] of b.tables.entries()) {
      await write(`${i ? ',' : ''}${JSON.stringify(t.t)}:[`);
      const from = b.from ?? 0;
      counts[t.t] = await bkRows(t, from, from + (b.rows ?? BK_PART), write);
      await write(']');
    }
    await write('}');
  });
  const { error } = await db.storage.from(BK).upload(`${b.dir}/${b.name}`, file, { upsert: true, contentType: 'application/gzip' });
  if (error) throw new Error(error.message);
  return { name: b.name, size: file.length, counts };
}
async function makeBackup() {
  const { data: list, error: le } = await db.rpc('admin_backup_tables');
  if (le) throw new Error(le.message);
  const key = await secretGet('cron'), dir = `backup-${new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)}`;
  const small: BkTable[] = [], jobs: { name: string; tables: BkTable[]; from?: number; rows?: number }[] = [], want: Record<string, number> = {};
  const todo = [...list as BkTable[]];
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let t: BkTable | undefined; (t = todo.shift());) {
      const name = t.t;
      want[name] = await bkTry(async () => {
        const { count, error, status } = await db.from(name).select('*', { count: 'exact', head: true });
        if (error) throw new Error(`${name} 세기: ${error.message || status}`);
        return count ?? 0;
      });
    }
  }));
  // 조각이 너무 많으면 가장 많이 나뉜 표부터 한 조각에 두 배씩 담아요
  const big = (list as BkTable[]).filter((t) => want[t.t] > BK_SMALL).map((t) => ({ t, rows: BK_PART }));
  const parts = (x: { t: BkTable; rows: number }) => Math.ceil(want[x.t.t] / x.rows);
  while (1 + big.reduce((a, x) => a + parts(x), 0) > BK_CALLS) {
    const x = big.filter((y) => y.rows < BK_PART_MAX).sort((a, b) => parts(b) - parts(a))[0];
    if (!x) break;
    x.rows *= 2;
  }
  small.push(...(list as BkTable[]).filter((t) => want[t.t] <= BK_SMALL));
  for (const { t, rows } of big) for (let p = 0; p * rows < want[t.t]; p++) jobs.push({ name: `${t.t}-${String(p + 1).padStart(2, '0')}.json.gz`, tables: [t], from: p * rows, rows });
  jobs.unshift({ name: 'rest.json.gz', tables: small }); // 여행·후기·설정처럼 다시 구할 수 없는 작은 표부터
  await db.storage.from(BK).remove([`${dir}/manifest.json`]); // 같은 날 다시 할 때, 끝나기 전에는 다 된 것처럼 보이지 않게
  const counts: Record<string, number> = {}, files: { name: string; size: number }[] = [], total = jobs.length;
  await Promise.all([0, 1].map(async () => {
    for (let j; (j = jobs.shift());) {
      let r: any, err = '', wait = 0;
      for (let n = 0; n < 3 && !r; n++) {
        if (n) await new Promise((ok) => setTimeout(ok, wait || 3000 * n));
        wait = 0;
        try {
          const x = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/admin-api`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'backup_part', key, dir, ...j }) });
          const y = await x.json(); if (x.ok) r = y; else err = y.error ?? String(x.status);
        } catch (e) {
          err = String((e as Error).message);
          // 호출 제한에 걸리면 얼마나 기다리라고 알려 줘요
          const ms = Number((e as { retryAfterMs?: number }).retryAfterMs);
          if (ms > 0) wait = Math.min(ms, 60_000) + 500;
        }
      }
      if (!r) throw new Error(`${j.name}: ${err}`);
      files.push({ name: r.name, size: r.size });
      for (const [t, c] of Object.entries(r.counts as Record<string, number>)) counts[t] = (counts[t] ?? 0) + c;
    }
  }));
  // 담는 사이에 조금 늘거나 줄 수는 있지만, 크게 모자라면 덜 담긴 거예요
  const short = Object.keys(want).filter((t) => (counts[t] ?? 0) < want[t] * 0.99 - 20);
  if (files.length !== total || short.length) throw new Error(`덜 담겼어요: ${short.join(', ') || files.length + '/' + total}`);
  files.sort((a, b) => (a.name < b.name ? -1 : 1));
  const size = files.reduce((a, f) => a + f.size, 0);
  const { error } = await db.storage.from(BK).upload(`${dir}/manifest.json`, new Blob([JSON.stringify({ made_at: new Date().toISOString(), size, files, counts })], { type: 'application/json' }), { upsert: true, contentType: 'application/json' });
  if (error) throw new Error(error.message);
  // 다 담긴 백업이 3번 모인 뒤에만, 그보다 오래된 것을 지워요 (덜 된 백업은 세지 않아요. 예전 방식 파일도 이때 정리돼요)
  const names = await bkList(), done: string[] = [];
  for (const n of names) {
    if (done.length >= BK_KEEP) break;
    if (n.endsWith('.json')) continue;
    const { data: f } = await db.storage.from(BK).list(n, { limit: 1000 });
    if (f?.some((x) => x.name === 'manifest.json')) done.push(n);
  }
  if (done.length >= BK_KEEP) {
    const edge = done[BK_KEEP - 1];
    for (const n of names.filter((x) => x.slice(0, 17) < edge)) {
      if (n.endsWith('.json')) { await db.storage.from(BK).remove([n]); continue; }
      const { data: f } = await db.storage.from(BK).list(n, { limit: 1000 });
      if (f?.length) await db.storage.from(BK).remove(f.map((x) => `${n}/${x.name}`));
    }
  }
  return { name: dir, counts, size };
}
/* 백업 이름 (새것부터): 예전 것은 backup-날짜.json 파일 하나, 지금 것은 backup-날짜 폴더 */
async function bkList() {
  const { data, error } = await db.storage.from(BK).list('', { limit: 1000 });
  if (error) throw new Error(error.message);
  return (data ?? []).map((f) => f.name).filter((n) => /^backup-\d{4}-\d{2}-\d{2}(\.json)?$/.test(n)).sort().reverse();
}


/* 같은 대상에 여러 번 남긴 기록 가운데 마지막 것만 (오류 확인·수정 기록, 빌드 상태) */
/* 서버가 한 번에 1,000줄까지만 줘서, 긴 목록은 나눠 읽어 이어 붙여요. 한 쪽이라도 실패하면 모자란 목록 대신 오류를 내요.
   q 는 부를 때마다 새로 만들고, 끝에 겹치지 않는 칸(id)으로 순서를 정해 둬요. 읽는 사이 줄이 늘면 같은 줄이 두 번 올 수 있어 걸러요 */
const ROWS = 1000, MAX_PAGES = 20;
// deno-lint-ignore no-explicit-any
async function readAll(q: () => any): Promise<{ rows: any[]; cut: boolean; error: any }> {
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
const byNew = (fn: string) => () => db.rpc(fn).order('created_at', { ascending: false }).order('id');
const listed = ({ rows, cut }: { rows: unknown[]; cut: boolean }) => json(cut ? { rows, cut } : { rows });
async function lastLogs(target: string, id?: string): Promise<Record<string, any>> {
  let q = db.from('admin_data_log').select('id,target_id,at,actor,after').eq('target', target).order('id', { ascending: false }).limit(id === undefined ? 1000 : 1);
  if (id !== undefined) q = q.eq('target_id', id);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const out: Record<string, any> = {};
  for (const x of data ?? []) out[x.target_id] ??= x;
  return out;
}

// ── 업데이트 기록: GitHub 에 반영된 기록을 가져와 dev_updates 에 저장 ──
// travel(웹 체험판) 은 공개 저장소: PR 로 병합한 것 + PR 없이 main 에 바로 올린 커밋(from 이후).
// trip-ios(Swift 앱) 는 비공개 저장소라 admin_secret 'github_token'(읽기 전용)이 있어야 읽혀요. PR 을 안 써서 main 커밋만 봐요.
const GH_REPOS: { repo: string; app: string; pr: boolean; priv: boolean; from: string }[] = [
  { repo: 'min2786/trip-ios', app: 'Swift 앱', pr: false, priv: true, from: '2026-12-01T00:00:00Z' },
  { repo: 'min2786/travel', app: '웹 체험판', pr: true, priv: false, from: '2026-12-22T00:46:00Z' },   // 이 앞은 PR 기록에 모두 있어요
];
class GhErr extends Error { constructor(public status: number) { super('GitHub ' + status); } }
async function ghGet(repo: string, path: string, useToken?: string): Promise<any> {
  const token = useToken ?? await secretGet('github_token');
  const call = (t: string) => fetch('https://api.github.com/repos/' + repo + path, {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'travel-admin', ...(t ? { authorization: 'Bearer ' + t } : {}) },
  });
  let r = await call(token);
  // 토큰이 만료돼도 공개 저장소는 계속 읽어요
  if (r.status === 401 && useToken === undefined && !GH_REPOS.find((x) => x.repo === repo)?.priv) r = await call('');
  if (!r.ok) throw new GhErr(r.status);
  return r.json();
}
/* 실패한 까닭을 관리자가 알아볼 말로 */
function ghWhy(status: number, priv: boolean, hasToken: boolean): string {
  if (status === 401) return 'GitHub 토큰이 만료됐거나 맞지 않아요. 새 토큰을 넣어 주세요';
  if (status === 404 && priv) return hasToken ? '토큰에 이 저장소를 읽을 권한이 없어요' : '비공개 저장소라 GitHub 토큰을 넣어야 가져올 수 있어요';
  if (status === 403 || status === 429) return hasToken ? 'GitHub 이 요청을 막았어요. 토큰 권한이나 시간당 한도를 확인해 주세요' : 'GitHub 의 시간당 한도를 넘었어요. 한 시간 뒤에 다시 해 주세요';
  return status ? `GitHub 이 응답하지 않았어요 (${status})` : '가져오다가 멈췄어요. 잠시 뒤 다시 해 주세요';
}
/* main 의 큰 줄기만: 커밋에서 첫 번째 부모를 따라가요. 가지 안의 작은 커밋은 병합 한 줄로 묶여요 */
function mainLine(commits: any[]): any[] {
  const by = new Map(commits.map((c) => [c.sha, c]));
  const out: any[] = [];
  for (let c = commits[0]; c; c = by.get(c.parents?.[0]?.sha)) { out.push(c); by.delete(c.sha); }
  return out;
}
/* 목록에 남길 제목. 빈 글자면 건너뛰어요 (기록만 고친 커밋, 이미 PR 로 남는 병합) */
function updTitle(message: string): string {
  const t = message.split('\n')[0].trim();
  if (/^업데이트 기록/.test(t) || /^Merge pull request #\d+/.test(t) || /\(#\d+\)$/.test(t)) return '';
  const m = /^병합:\s*\S+\s*\((.+)\)$/.exec(t);
  return (m ? m[1] : t).slice(0, 300);
}
const buildOf = (title: string): number | null => { const m = /빌드\s*번호\s*(\d+)/.exec(title); return m ? Number(m[1]) : null; };

/* 앱 저장소의 CHANGELOG.md 를 빌드별로 나눠요: "## 빌드 19 (2026-12-24)" 아래 "- 날짜 구분(…): 내용" 줄들. 빌드 제목보다 위에 있는 줄은 no: null(다음 빌드) */
type AppBuild = { no: number | null; date: string; up: boolean; items: { k: string; t: string }[] };
function parseChangelog(md: string): AppBuild[] {
  const out: AppBuild[] = [];
  let cur: AppBuild = { no: null, date: '', up: false, items: [] }, fence = false;
  for (const l of md.split('\n')) {
    if (l.startsWith('```')) { fence = !fence; continue; }
    if (fence) continue;
    const h = /^##\s*빌드\s*(\d+)\s*(?:\((.*)\))?/.exec(l);
    if (h) {
      if (cur.no !== null || cur.items.length) out.push(cur);
      cur = { no: Number(h[1]), date: /\d{4}-\d\d-\d\d/.exec(h[2] ?? '')?.[0] ?? '', up: /TestFlight\s*업로드/.test(h[2] ?? ''), items: [] };
      continue;
    }
    const i = /^-\s*(\d{4}-\d\d-\d\d)\s*(기획|디자인|개발)?[^:]*:\s*(.+)$/.exec(l);
    if (i) { cur.items.push({ k: i[2] ?? '', t: i[3].replaceAll('`', '').slice(0, 400) }); if (!cur.date) cur.date = i[1]; }
  }
  if (cur.no !== null || cur.items.length) out.push(cur);
  return out;
}
async function syncBuilds(repo: string) {
  const f = await ghGet(repo, '/contents/CHANGELOG.md?ref=main');
  const md = new TextDecoder().decode(Uint8Array.from(atob(String(f.content ?? '').replace(/\s/g, '')), (c) => c.charCodeAt(0)));
  const B = parseChangelog(md);
  if (B.length) await secretSet('app_builds', JSON.stringify(B.slice(0, 40)));
}

async function syncPr(repo: string, app: string, first: boolean): Promise<number> {
  const prs: any[] = await ghGet(repo, `/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=${first ? 100 : 30}`);
  const merged = prs.filter((p) => p.merged_at);
  const have = new Set((await db.from('dev_updates').select('pr').eq('repo', repo).in('pr', merged.map((p) => p.number))).data?.map((x: any) => x.pr) ?? []);
  let added = 0;
  for (const p of merged) {
    if (have.has(p.number)) continue;
    let files: any[] = [];
    try { files = await ghGet(repo, `/pulls/${p.number}/files?per_page=100`); } catch { /* 파일 목록 없이도 기록은 남겨요 */ }
    const names: string[] = files.map((f) => String(f.filename));
    const has = (re: RegExp) => names.some((n) => re.test(n));
    const areas = [has(/^src\//) && '앱', has(/^admin\//) && '관리자', has(/^supabase\//) && '서버'].filter(Boolean) as string[];
    const todo = [has(/^supabase\/migrations\//) && 'SQL 실행', has(/^supabase\/functions\//) && '함수 배포'].filter(Boolean) as string[];
    const { error } = await db.from('dev_updates').insert({
      repo, app, pr: p.number, title: String(p.title).slice(0, 300), merged_at: p.merged_at, author: p.user?.login ?? null,
      sha: p.merge_commit_sha ? String(p.merge_commit_sha).slice(0, 7) : null, url: p.html_url,
      areas: areas.length ? areas : ['기타'], server_todo: todo, files: names.length, build: buildOf(p.title),
      ...(first ? { seen_at: new Date().toISOString(), seen_by: '처음 가져올 때 자동 확인' } : {}),
    });
    if (!error) added++;
  }
  return added;
}

async function syncCommits(repo: string, app: string, first: boolean, from: string): Promise<number> {
  const { data: old } = await db.from('dev_updates').select('sha,pr').eq('repo', repo).order('merged_at', { ascending: false }).limit(1000);
  const have = new Set((old ?? []).map((x: any) => x.sha));
  const done = new Set((old ?? []).filter((x: any) => x.pr === null).map((x: any) => x.sha));   // 여기까지는 지난번에 봤어요 (PR 줄은 기준이 못 돼요: 그 아래에 아직 못 본 커밋이 있을 수 있어요)
  const all: any[] = [];
  for (let page = 1; page <= 10; page++) {
    const p: any[] = await ghGet(repo, `/commits?sha=main&since=${from}&per_page=100&page=${page}`);
    all.push(...p);
    if (p.length < 100 || p.some((c) => done.has(String(c.sha).slice(0, 7)))) break;
  }
  const fresh: { c: any; sha: string; title: string }[] = [];
  for (const c of mainLine(all)) {
    const sha = String(c.sha).slice(0, 7);
    if (done.has(sha)) break;
    if (have.has(sha)) continue;
    const title = updTitle(String(c.commit?.message ?? ''));
    if (title) fresh.push({ c, sha, title });
  }
  let added = 0;
  // 오래된 것부터 넣어요. 중간에 멈춰도 다음에 그 뒤부터 이어져요
  for (const { c, sha, title } of fresh.reverse()) {
    let names: string[] = [];
    if (app !== 'Swift 앱') names = ((await ghGet(repo, `/commits/${c.sha}`)).files ?? []).map((f: any) => String(f.filename));
    const has = (re: RegExp) => names.some((n) => re.test(n));
    const areas = app === 'Swift 앱' ? ['앱'] : [has(/^src\//) && '앱', has(/^admin\//) && '관리자', has(/^supabase\//) && '서버'].filter(Boolean) as string[];
    const todo = [has(/^supabase\/migrations\//) && 'SQL 실행', has(/^supabase\/functions\//) && '함수 배포'].filter(Boolean) as string[];
    const { error } = await db.from('dev_updates').insert({
      repo, app, pr: null, title, merged_at: c.commit?.committer?.date ?? c.commit?.author?.date ?? new Date().toISOString(),
      author: c.author?.login ?? c.commit?.author?.name ?? null, sha, url: c.html_url,
      areas: areas.length ? areas : ['기타'], server_todo: todo, files: names.length, build: buildOf(title),
      ...(first ? { seen_at: new Date().toISOString(), seen_by: '처음 가져올 때 자동 확인' } : {}),
    });
    if (error) throw new Error(error.message);
    added++;
  }
  return added;
}

/* 저장소마다 따로 가져오고, 결과(성공·실패한 까닭)를 'upd_sync_state' 에 남겨 화면에 보여줘요 */
async function syncUpdates(force = false): Promise<{ added: number }> {
  const last = Number(await secretGet('upd_sync_at')) || 0;
  if (!force && Date.now() - last < 5 * 60 * 1000) return { added: 0 };
  const hasToken = !!(await secretGet('github_token'));
  const state: Record<string, { ok: boolean; at: number; why?: string }> = {};
  let added = 0;
  for (const { repo, app, pr, priv, from } of GH_REPOS) {
    const { count } = await db.from('dev_updates').select('*', { count: 'exact', head: true }).eq('repo', repo);
    const first = (count ?? 0) === 0;   // 저장소별로 처음 가져올 땐 모두 '확인함' 으로 시작해요 (옛 기록이 새 알림처럼 쌓이지 않게)
    try {
      if (pr) added += await syncPr(repo, app, first);
      added += await syncCommits(repo, app, first, from);
      if (app === 'Swift 앱') await syncBuilds(repo);
      state[repo] = { ok: true, at: Date.now() };
    } catch (e) {   // 한 저장소가 실패해도 나머지는 가져와요
      state[repo] = { ok: false, at: Date.now(), why: ghWhy(e instanceof GhErr ? e.status : 0, priv, hasToken) };
    }
  }
  await secretSet('upd_sync_state', JSON.stringify(state));
  await secretSet('upd_sync_at', String(Date.now()));
  return { added };
}

// ── Cloudflare 사용량 (읽기 전용 토큰, 대표가 관리자 사이트에서 입력 · admin_secret 에 보관) ──
async function cfCall(path: string, token: string, body?: unknown) {
  const r = await fetch('https://api.cloudflare.com/client/v4' + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return await r.json().catch(() => ({}));
}
async function cfUsage() {
  const token = await secretGet('cf_token');
  if (!token) return { connected: false };
  let acc = await secretGet('cf_account');
  if (!acc) {
    const j: any = await cfCall('/accounts', token);
    acc = j?.result?.[0]?.id ?? '';
    if (!acc) return { connected: true, error: '계정을 찾지 못했어요. 토큰 권한과 계정 리소스를 확인해 주세요.' };
    await secretSet('cf_account', acc);
  }
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  const q = `query($a:String!,$s:Time!,$e:Time!){viewer{accounts(filter:{accountTag:$a}){
    workersInvocationsAdaptive(limit:100,filter:{datetime_geq:$s,datetime_leq:$e}){sum{requests errors} dimensions{scriptName}}}}}`;
  const j: any = await cfCall('/graphql', token, { query: q, variables: { a: acc, s: start, e: now.toISOString() } });
  if (j?.errors?.length) return { connected: true, error: String(j.errors[0].message).slice(0, 160) };
  const rows = (j?.data?.viewer?.accounts?.[0]?.workersInvocationsAdaptive ?? []) as any[];
  const by: Record<string, { requests: number; errors: number }> = {};
  for (const r of rows) {
    const n = r.dimensions?.scriptName ?? '?';
    by[n] = { requests: (by[n]?.requests ?? 0) + r.sum.requests, errors: (by[n]?.errors ?? 0) + r.sum.errors };
  }
  const scripts = Object.entries(by).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.requests - a.requests);
  return { connected: true, since: start, total: scripts.reduce((a, x) => a + x.requests, 0), errors: scripts.reduce((a, x) => a + x.errors, 0), limit: 100000, scripts };
}

const LIST_TABLES: Record<string, string> = {
  inquiries: 'created_at', announcements: 'created_at', admin_costs: 'month', admin_requests: 'created_at', admin_request_comments: 'created_at',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return fail('POST only', 405);
  let b: any;
  try { b = await req.json(); } catch { return fail('bad json'); }
  const a = String(b.action ?? '');
  await loadSecret();
  if (!SECRET) return fail('server not ready', 500);

  // ── 공개: 가입 · 로그인 ──
  if (a === 'daily_check') {
    if (!b.key || b.key !== await secretGet('cron')) return fail('forbidden', 403);
    // 예약(pg_cron)은 답을 5초만 기다려요. 먼저 답하고, 1분 넘게 걸리는 일은 뒤에서 끝까지 해요
    const p = dailyCheck().catch((e) => console.error('daily_check', (e as Error).message));
    // deno-lint-ignore no-explicit-any
    const rt = (globalThis as any).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(p); else await p;
    return json({ ok: true, started: true });
  }
  // 백업 조각 하나 (makeBackup 이 스스로 불러요)
  if (b.action === 'backup_part') {
    if (!b.key || b.key !== await secretGet('cron')) return fail('forbidden', 403);
    try { return json(await backupPart(b)); } catch (e) { return fail(String((e as Error).message), 500); }
  }
  if (a === 'signup') {
    const email = String(b.email ?? '').trim().toLowerCase();
    const pw = String(b.password ?? '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('이메일 형식이 맞지 않아요');
    if (pw.length < 10) return fail('비밀번호는 10자 이상이어야 해요');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const { error } = await db.from('admin_accounts').insert({
      email, name: String(b.name ?? '').slice(0, 40), pw_salt: b64(salt), pw_hash: b64(await pbkdf2(pw, salt)),
      status: 'pending', role: 'admin',
    });
    if (error) return fail(error.code === '23505' ? '이미 가입된 이메일이에요' : '가입에 실패했어요');
    await alertOnce('signup:' + email, `🔔 관리자 가입 신청: ${email}. 관리자 사이트에서 승인해 주세요.`);
    return json({ ok: true, message: '가입 신청이 접수됐어요. 관리자 승인 후 로그인할 수 있어요.' });
  }
  if (a === 'login') {
    const email = String(b.email ?? '').trim().toLowerCase();
    const since = new Date(Date.now() - 15 * 60e3).toISOString();
    const { count } = await db.from('admin_login_attempts').select('*', { count: 'exact', head: true })
      .eq('email', email).eq('ok', false).gt('at', since);
    if ((count ?? 0) >= 5) return fail('시도가 너무 많아요. 15분 뒤에 다시 해 주세요', 429);
    const { data: acc } = await db.from('admin_accounts').select('*').eq('email', email).maybeSingle();
    const good = acc ? same(await pbkdf2(String(b.password ?? ''), unb64(acc.pw_salt)), unb64(acc.pw_hash)) : false;
    await db.from('admin_login_attempts').insert({ email, ok: good });
    if (!good) return fail('이메일 또는 비밀번호가 맞지 않아요', 401);
    if (acc.status === 'pending') return fail('아직 승인 대기 중이에요', 403);
    if (acc.status !== 'approved') return fail('승인되지 않은 계정이에요', 403);
    return json({ token: await sign(acc.id), me: { email: acc.email, name: acc.name, role: acc.role, must_change: acc.must_change } });
  }

  // ── 이후는 전부 승인된 관리자 토큰 필요 ──
  const id = await verify((req.headers.get('x-admin-token') ?? '').trim());
  if (!id) return fail('로그인이 필요해요', 401);
  const { data: me } = await db.from('admin_accounts').select('*').eq('id', id).maybeSingle();
  if (!me || me.status !== 'approved') return fail('권한이 없어요', 403);

  if (a === 'me') return json({ email: me.email, name: me.name, role: me.role, must_change: me.must_change });
  if (a === 'change_password') {
    if (!same(await pbkdf2(String(b.old ?? ''), unb64(me.pw_salt)), unb64(me.pw_hash))) return fail('현재 비밀번호가 맞지 않아요');
    const pw = String(b.password ?? '');
    if (pw.length < 10) return fail('새 비밀번호는 10자 이상이어야 해요');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    await db.from('admin_accounts').update({ pw_salt: b64(salt), pw_hash: b64(await pbkdf2(pw, salt)), must_change: false }).eq('id', id);
    return json({ ok: true });
  }
  if (me.must_change) return fail('먼저 비밀번호를 바꿔 주세요', 403);

  if (a === 'accounts') {
    const { data } = await db.from('admin_accounts').select('id,email,name,role,status,created_at').order('created_at');
    return json({ rows: data });
  }
  if (a === 'account_set') {
    if (b.id === id) return fail('내 계정은 바꿀 수 없어요');
    const { data: t } = await db.from('admin_accounts').select('role').eq('id', b.id).maybeSingle();
    if (!t) return fail('없는 계정이에요');
    if (t.role === 'owner') return fail('대표 계정은 바꿀 수 없어요');
    if (!['approved', 'rejected', 'pending'].includes(b.status)) return fail('bad status');
    await db.from('admin_accounts').update({ status: b.status }).eq('id', b.id);
    return json({ ok: true });
  }
  if (a === 'forecast') return json(await forecast());
  if (a === 'screens') {
    const { data, error } = await db.rpc('admin_screens', { days: Math.min(90, Math.max(1, Number(b.days) || 7)) });
    return error ? fail(error.message, 500) : json({ rows: data });
  }
  if (a === 'paths') {
    const { data, error } = await db.rpc('admin_paths', { days: Math.min(90, Math.max(1, Number(b.days) || 7)) });
    return error ? fail(error.message, 500) : json(data);
  }
  if (a === 'backup_now') {
    try { return json(await makeBackup()); } catch (e) { return fail(String((e as Error).message), 500); }
  }
  if (a === 'backup_list') {
    try {
      const { data: top } = await db.storage.from(BK).list('', { limit: 1000 });
      const rows = await Promise.all((await bkList()).map(async (name) => {
        if (name.endsWith('.json')) { const f = top?.find((x) => x.name === name); return { name, size: f?.metadata?.size ?? 0, at: f?.created_at, ok: true }; }
        const { data } = await db.storage.from(BK).list(name, { limit: 1000 });
        const m = data?.find((x) => x.name === 'manifest.json');
        return { name, size: (data ?? []).reduce((n, f) => n + (f.metadata?.size ?? 0), 0), at: m?.created_at ?? data?.[0]?.created_at, ok: !!m };
      }));
      return json({ rows });
    } catch (e) { return fail(String((e as Error).message), 500); }
  }
  if (a === 'backup_url') {
    const n = String(b.name ?? '');
    if (!/^backup-\d{4}-\d{2}-\d{2}(\.json)?$/.test(n)) return fail('bad name');
    let paths = [n];
    if (!n.endsWith('.json')) {
      const { data, error } = await db.storage.from(BK).list(n, { limit: 1000 });
      if (error) return fail(error.message, 500);
      paths = (data ?? []).map((f) => `${n}/${f.name}`);
    }
    if (!paths.length) return fail('백업 파일이 없어요');
    const urls = await Promise.all(paths.map(async (p) => (await db.storage.from(BK).createSignedUrl(p, 600, { download: p.replace('/', '_') })).data?.signedUrl));
    return urls.some((u) => !u) ? fail('주소를 만들지 못했어요', 500) : json({ url: urls[0], urls });
  }
  // ── 메뉴 숫자 묶음: 화면이 1분마다 묻던 6~7개를 한 번에 답해요. 하나가 안 되면 그 칸만 null (화면은 전 숫자를 그대로 둬요) ──
  if (a === 'badge') {
    const cnt = async (q: PromiseLike<{ count: number | null; error: unknown }>) => { const r = await q; return r.error ? null : r.count ?? 0; };
    const head = (tb: string) => db.from(tb).select('*', { count: 'exact', head: true });
    const [visits, req, sup, pi, unseen, rel, seen, fs] = await Promise.all([
      db.rpc('admin_visits', { days: 7 }),
      cnt(head('admin_requests').eq('status', '접수')),
      cnt(head('support_tickets').neq('status', 'answered')),
      cnt(head('partner_inquiries').eq('status', 'new')),
      cnt(head('dev_updates').is('seen_at', null)),
      db.from('app_config_releases').select('version').order('version', { ascending: false }).limit(1),
      db.from('admin_secret').select('v').eq('k', 'ver_seen').maybeSingle(),
      db.rpc('admin_config_fetch_stats'),
    ]);
    const latest = rel.data?.[0]?.version ?? 0;
    // 확인 기록이 아직 없으면 NEW 없이 (기록은 upd_count 가 처음 한 번 남겨요)
    const upd = unseen === null || rel.error || seen.error ? null
      : { unseen, ver_new: seen.data?.v ? latest > Number(seen.data.v) : false };
    return json({
      visits: visits.error ? null : visits.data, req, sup, pi, upd,
      cfg: rel.error || fs.error ? null : { version: latest || null, rows: fs.data ?? [] },
    });
  }
  if (a === 'visits') {
    const { data, error } = await db.rpc('admin_visits', { days: Math.min(30, Math.max(1, Number(b.days) || 7)) });
    return error ? fail(error.message, 500) : json(data);
  }
  if (a === 'errors') {
    const { data, error } = await db.rpc('admin_errors', { days: Math.min(90, Math.max(1, Number(b.days) || 7)) });
    return error ? fail(error.message, 500) : json(data);
  }
  if (a === 'retention') {
    const { data, error } = await db.rpc('admin_retention');
    return error ? fail(error.message, 500) : json(data);
  }
  if (a === 'screen_issues') {
    const { data, error } = await db.rpc('admin_screen_issues', { days: Math.min(30, Math.max(1, Number(b.days) || 7)) });
    return error ? fail(error.message, 500) : json({ rows: data });
  }
  // ── 업데이트 기록 탭 (앱 관리 > 업데이트 기록). 확인은 관리자 누구나 하면 모두에게 확인 처리 ──
  if (a === 'upd_count' || a === 'upd_list') {
    // 탭을 열 때는 저장된 목록만 바로 보여줘요. GitHub 가져오기는 하루 한 번(daily_check)과 '지금 가져오기' 버튼에서만.
    if (a === 'upd_list' && b.force) { try { await syncUpdates(true); } catch (e) { return fail('GitHub에서 가져오지 못했어요: ' + String((e as Error).message).slice(0, 80)); } }
    // 서로 기다릴 까닭이 없는 읽기는 한꺼번에 물어봐요. 하나라도 실패하면 틀린 숫자를 보이거나 ver_seen 을 잘못 적지 않게 오류로 끝내요
    const full = a === 'upd_list', fine = <T extends { error: unknown }>(r: T): T => { if (r.error) throw new Error('upd'); return r; };
    let cn, lv, sec, parts, blog;
    try {
      [cn, lv, sec, parts, blog] = await Promise.all([
        db.from('dev_updates').select('*', { count: 'exact', head: true }).is('seen_at', null).then(fine),
        db.from('app_config_releases').select('version').order('version', { ascending: false }).limit(1).then(fine),
        db.from('admin_secret').select('k,v').in('k', full ? ['ver_seen', 'upd_sync_state', 'github_token', 'app_builds', 'upd_sync_at'] : ['ver_seen']).then(fine),
        // 한쪽이 많아도 다른 쪽이 밀려나지 않게 저장소마다 따로 읽어요
        full ? Promise.all(GH_REPOS.map(({ repo }) => db.from('dev_updates').select('repo,app,pr,title,merged_at,author,sha,url,areas,server_todo,files,build,seen_at,seen_by').eq('repo', repo).order('merged_at', { ascending: false }).limit(150).then(fine))) : [],
        full ? lastLogs('build') : {},
      ]);
    } catch { return fail('불러오지 못했어요', 500); }
    const count = cn.count, S: Record<string, string> = Object.fromEntries((sec.data ?? []).map((x: any) => [x.k, x.v ?? '']));
    const latest = lv.data?.[0]?.version ?? 0;
    let seenV = S.ver_seen ?? '';
    if (seenV === '') { await secretSet('ver_seen', String(latest)); seenV = String(latest); }   // 처음엔 NEW 없이 시작
    const out: Record<string, unknown> = { unseen: count ?? 0, ver_new: latest > Number(seenV) };
    if (a === 'upd_list') {
      out.rows = parts.flatMap((p) => p.data ?? []).sort((x: any, y: any) => String(y.merged_at).localeCompare(String(x.merged_at)));
      let st: any = {};
      try { st = JSON.parse(S.upd_sync_state || '{}'); } catch { /* 깨졌으면 비워 둬요 */ }
      out.sources = GH_REPOS.map(({ repo, app, priv }) => ({ repo, app, priv, ...(st[repo] ?? {}) }));
      out.gh_token = !!S.github_token;
      try { out.builds = JSON.parse(S.app_builds || '[]'); } catch { out.builds = []; }
      out.build_st = Object.fromEntries(Object.entries(blog).map(([k, x]: [string, any]) => [k, x.after?.st ?? '']));
      out.synced_at = Number(S.upd_sync_at) || null;
    }
    return json(out);
  }
  // 빌드를 어디까지 올렸는지 (올리기 전·TestFlight 베타·정식). admin_data_log 에 남기고 마지막 줄이 지금 상태예요
  if (a === 'build_set') {
    const no = Number(b.no), st = String(b.st ?? '');
    if (!Number.isInteger(no) || no < 1 || no > 99999 || !['before', 'beta', 'prod'].includes(st)) return fail('빌드와 상태를 확인해 주세요');
    const old = (await lastLogs('build', String(no)))[String(no)];
    const { error } = await db.from('admin_data_log').insert({ actor: String(me.email), target: 'build', target_id: String(no), action: 'save', before: old?.after ?? null, after: { st }, note: null });
    return error ? fail('저장하지 못했어요', 500) : json({ ok: true });
  }
  // ── 오류 발송건 탭: 오류 묶음(버전별)·날짜별 수·확인과 수정 기록 ──
  if (a === 'errlog_list') {
    const days = [1, 7, 30].includes(Number(b.days)) ? Number(b.days) : 7;
    const kst = (t: string | number) => new Date(new Date(t).getTime() + 9 * 36e5).toISOString().slice(0, 10);
    const span = Math.max(7, days), now = Date.now();
    const dayList = Array.from({ length: span }, (_, i) => kst(now - (span - 1 - i) * 864e5));
    const from = new Date(dayList[0] + 'T00:00:00+09:00').toISOString(), first = dayList[span - days];
    const rows: any[] = [];
    let cut = false;
    const logs = lastLogs('error');   // 오류를 읽는 동안 함께 물어봐요
    logs.catch(() => {});
    for (let o = 0; ; o += 1000) {
      if (o >= 10000) { cut = true; break; }
      const { data, error } = await db.from('app_errors').select('at,kind,msg,screen,platform,ver').gte('at', from).order('at', { ascending: false }).range(o, o + 999);
      if (error) return fail('불러오지 못했어요', 500);
      rows.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
    const per: Record<string, number> = Object.fromEntries(dayList.map((d) => [d, 0]));
    const G = new Map<string, any>(), R = new Map<string, any>();
    for (const r of rows) {
      const d = kst(r.at), key = `${r.kind}:${r.msg}`;
      if (d in per) per[d]++;
      const w = R.get(key) ?? R.set(key, { c24: 0, days: new Set<string>() }).get(key);
      w.days.add(d); if (now - new Date(r.at).getTime() < 864e5) w.c24++;
      if (d < first) continue;
      const gk = JSON.stringify([key, r.platform, r.ver]);
      const g = G.get(gk) ?? G.set(gk, { key, kind: r.kind, msg: r.msg, platform: r.platform, ver: r.ver, n: 0, last: r.at, scr: {} }).get(gk);
      g.n++; if (r.screen) g.scr[r.screen] = (g.scr[r.screen] ?? 0) + 1;
    }
    const groups = [...G.values()].map(({ scr, ...g }) => {
      const w = R.get(g.key);
      return { ...g, screens: Object.keys(scr).sort((x, y) => scr[y] - scr[x]).slice(0, 4), rep: w.c24 >= 3 || w.days.size >= 2 };
    }).sort((x, y) => y.n - x.n).slice(0, 200);
    const L = await logs;
    const recs = Object.values(L).map((x: any) => ({ key: x.target_id, at: x.at, actor: x.actor, ...x.after }));
    return json({ days, per: dayList.map((d) => ({ d, n: per[d] })), groups, recs, cut });
  }
  if (a === 'errlog_save') {
    const key = String(b.key ?? '');
    if (!key || key.length > 260 || !key.includes(':')) return fail('어떤 오류인지 확인해 주세요');
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' });
    const day = (v: unknown) => { const t = String(v ?? '').trim(); return !t ? null : /^\d{4}-\d\d-\d\d$/.test(t) && !isNaN(Date.parse(t)) && t <= today ? t : undefined; };
    const checked = day(b.checked), fixed = day(b.fixed);
    if (checked === undefined || fixed === undefined) return fail('날짜를 확인해 주세요. 오늘보다 뒤는 넣을 수 없어요');
    if (!checked) return fail('확인한 날을 넣어 주세요');
    if (fixed && fixed < checked) return fail('수정한 날이 확인한 날보다 빨라요');
    const bs = String(b.build ?? '').trim();
    if (bs && !/^\d{1,5}$/.test(bs)) return fail('빌드는 숫자만 넣어 주세요');
    const s = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
    const after = { name: s(b.name, 60), checked, fixed, build: bs ? Number(bs) : null, note: s(b.note, 500), platform: s(b.platform, 20), ver: s(b.ver, 20) };
    const old = (await lastLogs('error', key))[key];
    const { error } = await db.from('admin_data_log').insert({ actor: String(me.email), target: 'error', target_id: key, action: 'save', before: old?.after ?? null, after, note: null });
    return error ? fail('저장하지 못했어요', 500) : json({ ok: true });
  }
  if (a === 'upd_seen') {
    const q = db.from('dev_updates').update({ seen_at: new Date().toISOString(), seen_by: String(me.email).split('@')[0] }).is('seen_at', null);
    const { error } = b.all ? await (b.repo ? q.eq('repo', String(b.repo)) : q)
      : await (b.pr != null ? q.eq('repo', String(b.repo ?? 'min2786/travel')).eq('pr', Number(b.pr)) : q.eq('repo', String(b.repo)).eq('sha', String(b.sha)));
    return error ? fail(error.message, 500) : json({ ok: true });
  }
  if (a === 'ver_seen') {
    const { data: lv } = await db.from('app_config_releases').select('version').order('version', { ascending: false }).limit(1);
    await secretSet('ver_seen', String(lv?.[0]?.version ?? 0));
    return json({ ok: true });
  }
  if (a === 'api_usage') { const { data, error } = await db.rpc('admin_api_usage'); return error ? fail('불러오지 못했어요', 500) : json({ rows: data }); }
  if (a === 'cf_usage') return json(await cfUsage());
  if (a === 'gh_save') {
    if (me.role !== 'owner') return fail('대표만 바꿀 수 있어요', 403);
    const t = String(b.token ?? '').trim();
    if (!t) { await secretSet('github_token', ''); return json({ ok: true }); }
    for (const { repo, priv } of GH_REPOS) {
      if (!priv) continue;
      try { await ghGet(repo, '/commits?sha=main&per_page=1', t); }
      catch (e) { return fail(e instanceof GhErr && e.status === 401 ? '토큰이 맞지 않아요. 다시 확인해 주세요' : `이 토큰으로는 ${repo} 를 읽을 수 없어요. 저장소와 Contents 읽기 권한을 확인해 주세요`); }
    }
    await secretSet('github_token', t);
    try { await syncUpdates(true); } catch { /* 저장은 됐어요. 목록은 다음에 가져와요 */ }
    return json({ ok: true });
  }
  if (a === 'cf_save') {
    if (me.role !== 'owner') return fail('대표만 바꿀 수 있어요', 403);
    const t = String(b.token ?? '').trim();
    if (!t) { await secretSet('cf_token', ''); await secretSet('cf_account', ''); return json({ ok: true }); }
    const v: any = await cfCall('/user/tokens/verify', t);
    let ok = !!v?.success;
    if (!ok) { const al: any = await cfCall('/accounts', t); ok = !!al?.result?.length; }
    if (!ok) return fail('토큰이 맞지 않아요. 다시 확인해 주세요');
    await secretSet('cf_token', t); await secretSet('cf_account', '');
    return json({ ok: true });
  }
  if (a === 'tg_status') {
    return json({ token: !!(await secretGet('telegram_token')), chat: !!(await secretGet('telegram_chat')) });
  }
  if (a === 'tg_save' || a === 'tg_find' || a === 'tg_test') {
    if (me.role !== 'owner') return fail('대표만 바꿀 수 있어요', 403);
    if (a === 'tg_save') {
      if (b.token) await secretSet('telegram_token', String(b.token).trim());
      if (b.chat) await secretSet('telegram_chat', String(b.chat).trim());
      return json({ ok: true });
    }
    if (a === 'tg_find') {
      const token = await secretGet('telegram_token');
      if (!token) return fail('먼저 봇 토큰을 저장해 주세요');
      const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
      const j = await r.json().catch(() => ({}));
      const c = (j.result ?? []).map((u: any) => u.message?.chat).filter(Boolean).pop();
      if (!c) return fail('봇에게 먼저 아무 말이나 보내 주세요');
      await secretSet('telegram_chat', String(c.id));
      return json({ ok: true });
    }
    const err = await tg('✅ 관리자 알람 테스트예요. 잘 도착했어요!');
    return err ? fail(err) : json({ ok: true });
  }
  // ── 공공데이터(TourAPI) 자동 수집 (민 2026-12-17): 서버 함수 kto-collect 가 10분마다 한도 안에서 받아요 ──
  if (a.startsWith('kto_')) {
    const owner = me.role === 'owner';
    const CITY_RE = /^[a-z]{2,20}$/;
    if (a === 'kto_status') {
      const { data, error } = await db.rpc('admin_kto_status');
      if (error) return fail('불러오지 못했어요', 500);
      // 저장해 둔 숫자를 바로 돌려주고, 자료가 바뀌었으면 답을 보낸 뒤에 다시 세요 (10분에 한 번까지)
      if ((data as any)?.counting) {
        const p = (async () => { const { error: e } = await db.rpc('admin_counts_run'); if (e) console.error('admin_counts_run', e.message); })();
        (globalThis as any).EdgeRuntime?.waitUntil?.(p);
      }
      return json({ ...(data as Record<string, unknown>), key: !!(await secretGet('kto_key')), owner });
    }
    if (a === 'kto_save') {
      if (!owner) return fail('대표만 바꿀 수 있어요', 403);
      const k = String(b.key ?? '').trim();
      if (!k) { await secretSet('kto_key', ''); return json({ ok: true }); }
      if (/\s/.test(k) || k.length < 20 || k.length > 300) return fail('키 모양이 맞지 않아요. 공공데이터포털의 일반 인증키를 그대로 붙여 주세요');
      // 국문 서비스를 한 번(1건) 불러서 키를 확인해요
      let raw = k;
      try { if (/%[0-9A-Fa-f]{2}/.test(k)) raw = decodeURIComponent(k); } catch { /* 그대로 */ }
      await db.rpc('kto_use', { p_service: 'KorService2', p_cap: 1000 });
      let msg = '';
      try {
        const u = 'https://apis.data.go.kr/B551011/KorService2/areaBasedList2?' + new URLSearchParams({
          serviceKey: raw, MobileOS: 'ETC', MobileApp: 'michikusa', _type: 'json', numOfRows: '1', pageNo: '1', lDongRegnCd: '11', contentTypeId: '12' });
        const t = await (await fetch(u, { signal: AbortSignal.timeout(15000) })).text();
        try { const j = JSON.parse(t); const c = j?.response?.header?.resultCode; if (c && c !== '0000') msg = String(j.response.header.resultMsg ?? c); }
        catch { msg = t.match(/<returnAuthMsg>([^<]+)/)?.[1] ?? t.match(/<resultMsg>([^<]+)/)?.[1] ?? '응답을 읽지 못했어요'; }
      } catch { msg = 'net'; }
      if (/SERVICE_KEY|NOT_REGISTERED|UNREGISTERED/.test(msg))
        return fail('공공데이터포털이 이 키를 받지 않아요. 키를 다시 확인하거나, 국문 관광정보 서비스 활용신청이 승인됐는지 봐 주세요');
      await secretSet('kto_key', k);
      return json({ ok: true, checked: !msg, note: msg === 'net' ? '공공데이터포털에 연결이 안 돼 확인은 못 했지만 저장했어요' : msg || null });
    }
    if (a === 'kto_run') {
      const tok = await secretGet('kto_cron');
      const city = b.city && CITY_RE.test(String(b.city)) ? String(b.city) : null;
      const p = fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/kto-collect`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-region': 'ap-northeast-2', 'x-kto-token': tok },
        body: JSON.stringify(city ? { city } : {}),
      }).then((r) => r.json()).catch(() => null)
        // 수집이 끝나면 탭에서 읽는 현황 집계를 바로 새로 계산해요 (평소엔 탭을 열었을 때 바뀐 게 있으면)
        .then(async (x) => { await db.rpc('admin_kto_stats_refresh'); return x; });
      // 한 번에 최대 2분쯤 걸려요. 화면은 기다리지 않고 현황을 다시 불러요
      // deno-lint-ignore no-explicit-any
      const ER = (globalThis as any).EdgeRuntime;
      if (ER?.waitUntil) { ER.waitUntil(p); return json({ ok: true, started: true }); }
      return json({ ok: true, result: await p });
    }
    if (a === 'kto_city') {
      if (!owner) return fail('대표만 바꿀 수 있어요', 403);
      const city = String(b.city ?? '');
      if (!CITY_RE.test(city)) return fail('도시를 확인해 주세요');
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof b.enabled === 'boolean') patch.enabled = b.enabled;
      if (b.max != null) { const m = Math.trunc(Number(b.max)); if (!(m >= 20 && m <= 400)) return fail('받을 곳 수는 20~400 사이로 정해 주세요'); patch.max = m; }
      if (b.refresh === true) Object.assign(patch, { phase: 'list', cursor: {}, list_started_at: null, next_list_at: null, note: null });
      const { error } = await db.from('kto_city').update(patch).eq('city', city);
      return error ? fail('바꾸지 못했어요', 500) : json({ ok: true });
    }
    if (a === 'kto_places') {
      const city = String(b.city ?? '');
      if (!CITY_RE.test(city)) return fail('도시를 확인해 주세요');
      const { data, error } = await db.rpc('admin_kto_places', { p_city: city });
      return error ? fail('불러오지 못했어요', 500) : json({ rows: data });
    }
    if (a === 'kto_data') {
      const city = String(b.city ?? '');
      if (!CITY_RE.test(city)) return fail('도시를 확인해 주세요');
      const { data } = await db.from('kto_city').select('data').eq('city', city).maybeSingle();
      return data?.data?.places ? json({ data: data.data }) : fail('아직 묶은 자료가 없어요', 404);
    }
    return fail('unknown action');
  }
  if (a === 'stats') { const { data, error } = await db.rpc('admin_stats'); return error ? fail(error.message, 500) : json(data); }
  if (a === 'users') { const r = await readAll(byNew('admin_users')); return r.error ? fail(r.error.message, 500) : listed(r); }
  if (a === 'reviews') { const r = await readAll(byNew('admin_reviews')); return r.error ? fail(r.error.message, 500) : listed(r); }
  if (a === 'review_delete') { await db.from('reviews').delete().eq('id', b.id); return json({ ok: true }); }

  // ── 고객문의 (앱 설정 → 문의, support_tickets). 기존 inquiries 와는 따로예요 ──
  if (a === 'sup_list') { const { data, error } = await db.rpc('admin_support_tickets'); return error ? fail(error.message, 500) : json({ rows: data }); }
  if (a === 'sup_reply' || a === 'sup_status') {
    const id = String(b.id ?? '');
    if (!/^[0-9a-f-]{36}$/.test(id)) return fail('bad id');
    let row: Record<string, unknown>;
    if (a === 'sup_reply') {
      const ans = String(b.answer ?? '').trim();
      if (!ans || ans.length > 4000) return fail('답변은 1~4000자로 써 주세요');
      row = { answer: ans, status: 'answered', answered_by: String(me.email), answered_at: new Date().toISOString() };
    } else {
      const st = String(b.status ?? '');
      if (!['received', 'checking', 'answered'].includes(st)) return fail('bad status');
      row = { status: st };
    }
    const { error } = await db.from('support_tickets').update(row).eq('id', id);
    return error ? fail(error.message, 500) : json({ ok: true });
  }

  // ── 고객문의 답변 틀 (support_reply_templates) ──
  if (a === 'tpl_list') {
    const { data, error } = await db.from('support_reply_templates').select('*').order('sort').order('created_at');
    return error ? fail(error.message, 500) : json({ rows: data });
  }
  if (a === 'tpl_save') {
    const t = (v: unknown, n: number) => { const s = String(v ?? '').trim(); return s ? s.slice(0, n) : null; };
    const title = t(b.title, 60);
    const row = { title, body_ko: t(b.body_ko, 4000), body_ja: t(b.body_ja, 4000), body_en: t(b.body_en, 4000), sort: Number.isFinite(+b.sort) ? Math.trunc(+b.sort) : 0, updated_by: String(me.email) };
    if (!title) return fail('제목을 써 주세요');
    if (!row.body_ko && !row.body_ja && !row.body_en) return fail('한 언어 이상 내용을 써 주세요');
    const id = String(b.id ?? '');
    if (id && !/^[0-9a-f-]{36}$/.test(id)) return fail('bad id');
    const q = id ? db.from('support_reply_templates').update(row).eq('id', id) : db.from('support_reply_templates').insert(row);
    const { error } = await q;
    return error ? fail(error.message, 500) : json({ ok: true });
  }
  if (a === 'tpl_delete') {
    const id = String(b.id ?? '');
    if (!/^[0-9a-f-]{36}$/.test(id)) return fail('bad id');
    const { error } = await db.from('support_reply_templates').delete().eq('id', id);
    return error ? fail(error.message, 500) : json({ ok: true });
  }

  // ── 제휴문의 (공식 홈페이지 사업제휴 폼 → partner_inquiries) ──
  if (a === 'pi_list') {
    const { data, error } = await db.from('partner_inquiries')
      .select('id,company,name,email,phone,industry,kind,message,lang,country,status,memo,handled_by,created_at,updated_at')
      .order('created_at', { ascending: false }).limit(500);
    return error ? fail(error.message, 500) : json({ rows: data });
  }
  if (a === 'pi_update') {
    const id = String(b.id ?? '');
    if (!/^[0-9a-f-]{36}$/.test(id)) return fail('bad id');
    const row: Record<string, unknown> = { handled_by: String(me.email) };
    if (b.status !== undefined) {
      if (!['new', 'checking', 'done'].includes(String(b.status))) return fail('bad status');
      row.status = String(b.status);
    }
    if (b.memo !== undefined) {
      const m = String(b.memo ?? '').trim();
      if (m.length > 2000) return fail('메모는 2000자까지예요');
      row.memo = m || null;
    }
    const { error } = await db.from('partner_inquiries').update(row).eq('id', id);
    return error ? fail(error.message, 500) : json({ ok: true });
  }
  if (a === 'pi_delete') {
    const id = String(b.id ?? '');
    if (!/^[0-9a-f-]{36}$/.test(id)) return fail('bad id');
    const { error } = await db.from('partner_inquiries').delete().eq('id', id);
    return error ? fail(error.message, 500) : json({ ok: true });
  }

  // ── 마스터플랜(일정 엔진) 규칙 값: 임시본(시험용) → 실제 적용(버전 기록) · 되돌리기 ──
  if (a.startsWith('mp_cfg_')) {
    const actor = String(me.email);
    const TOP = ['weights', 'stay', 'stayRules', 'whoRules', 'placeRules', 'avoidRules', 'meals', 'pace', 'travel', 'airportMin', 'day', 'bags', 'search', 'profiles', 'groups', 'designs'];
    const regexOk = (x: unknown) => { try { new RegExp(String(x)); return String(x).length <= 300; } catch { return false; } };
    const numbersOk = (o: unknown, depth = 0): boolean => {
      if (depth > 9) return false;
      if (typeof o === 'number') return Number.isFinite(o);
      if (Array.isArray(o)) return o.length <= 60 && o.every((x) => numbersOk(x, depth + 1));
      if (o && typeof o === 'object') return Object.values(o as object).every((x) => numbersOk(x, depth + 1));
      return true;
    };
    // 엔진이 깨지지 않게 모양을 검사해요 (모르는 칸 · 잘못된 글 · 너무 큰 값은 거절)
    const checkCfg = (c: any): string | null => {
      if (!c || typeof c !== 'object' || Array.isArray(c)) return '설정 모양이 올바르지 않아요';
      if (JSON.stringify(c).length > 60000) return '설정이 너무 커요';
      for (const k of Object.keys(c)) if (!TOP.includes(k)) return `알 수 없는 칸이에요: ${k}`;
      if (c.bags !== undefined && !['hotel', 'carry', 'auto'].includes(c.bags)) return '짐 처리 값이 올바르지 않아요';
      if (!numbersOk(c)) return '숫자가 올바르지 않아요';
      for (const k of ['stayRules', 'placeRules', 'whoRules']) {
        if (c[k] === undefined) continue;
        if (!Array.isArray(c[k])) return `${k} 모양이 올바르지 않아요`;
        for (const r of c[k]) if (!r || typeof r.pattern !== 'string' || !regexOk(r.pattern)) return `이름 규칙의 글 패턴이 올바르지 않아요: ${String(r?.pattern ?? '').slice(0, 40)}`;
      }
      for (const grp of ['regions', 'choices']) {
        const m = c.profiles?.[grp];
        if (m === undefined) continue;
        if (!m || typeof m !== 'object' || Array.isArray(m)) return '지역·선택 효과 모양이 올바르지 않아요';
        for (const fx of Object.values(m) as any[]) {
          for (const r of fx?.rules ?? []) if (typeof r?.pattern !== 'string' || !regexOk(r.pattern)) return '선택 효과의 이름 규칙 글이 올바르지 않아요';
          for (const x of fx?.exclude ?? []) if (!regexOk(x)) return '뺄 장소 글이 올바르지 않아요';
        }
      }
      if (c.groups !== undefined && (!Array.isArray(c.groups) || c.groups.length > 40)) return '질문 목록이 올바르지 않아요';
      if (c.avoidRules !== undefined) for (const v of Object.values(c.avoidRules ?? {})) if (!regexOk(v)) return '못 먹는 것 패턴이 올바르지 않아요';
      return null;
    };
    const flat = (o: any, pre = '', out: Record<string, unknown> = {}) => {
      if (o && typeof o === 'object' && !Array.isArray(o)) for (const k of Object.keys(o)) flat(o[k], pre ? `${pre}.${k}` : k, out);
      else out[pre] = o;
      return out;
    };
    const diffCfg = (before: any, after: any) => {
      const f1 = flat(before ?? {}), f2 = flat(after ?? {});
      const keys = new Set([...Object.keys(f1), ...Object.keys(f2)]);
      const out: { path: string; before: unknown; after: unknown }[] = [];
      for (const k of keys) if (JSON.stringify(f1[k] ?? null) !== JSON.stringify(f2[k] ?? null)) out.push({ path: k, before: f1[k] ?? null, after: f2[k] ?? null });
      return out.slice(0, 200);
    };
    const live = async () => (await db.from('engine_config_releases').select('version,config,published_at,published_by,note').order('version', { ascending: false }).limit(1)).data?.[0] ?? null;
    if (a === 'mp_cfg_get') {
      const [d, l, r] = await Promise.all([
        db.from('engine_config_draft').select('config,updated_by,updated_at').eq('id', 1).maybeSingle(),
        live(),
        db.from('engine_config_releases').select('version,kind,rollback_of,note,changes,published_by,published_at').order('version', { ascending: false }).limit(40),
      ]);
      if (d.error || r.error) return fail('불러오지 못했어요', 500);
      return json({ draft: d.data ?? null, live: l, releases: r.data ?? [] });
    }
    if (a === 'mp_cfg_draft') {
      const bad = checkCfg(b.config);
      if (bad) return fail(bad);
      const { error } = await db.from('engine_config_draft').upsert({ id: 1, config: b.config, updated_by: actor, updated_at: new Date().toISOString() });
      return error ? fail('저장하지 못했어요', 500) : json({ ok: true });
    }
    if (a === 'mp_cfg_release') {
      const v = Number(b.version);
      const { data } = await db.from('engine_config_releases').select('version,config,note,published_by,published_at').eq('version', v).maybeSingle();
      return data ? json({ release: data }) : fail('그 버전을 찾지 못했어요');
    }
    if (a === 'mp_cfg_discard') {
      const l = await live();
      if (!l) { await db.from('engine_config_draft').delete().eq('id', 1); return json({ ok: true, config: null }); }
      const { error } = await db.from('engine_config_draft').upsert({ id: 1, config: l.config, updated_by: actor, updated_at: new Date().toISOString() });
      return error ? fail('처리하지 못했어요', 500) : json({ ok: true, config: l.config });
    }
    if (a === 'mp_cfg_publish' || a === 'mp_cfg_rollback') {
      let cfg: any, kind = 'publish', rollbackOf: number | null = null;
      if (a === 'mp_cfg_publish') {
        const d = await db.from('engine_config_draft').select('config').eq('id', 1).maybeSingle();
        cfg = d.data?.config;
        if (!cfg) return fail('적용할 임시본이 없어요');
      } else {
        const to = Number(b.to);
        if (!Number.isInteger(to) || to < 1) return fail('버전 번호를 확인해 주세요');
        const r = await db.from('engine_config_releases').select('config').eq('version', to).maybeSingle();
        if (!r.data) return fail('그 버전을 찾지 못했어요');
        cfg = r.data.config; kind = 'rollback'; rollbackOf = to;
      }
      const bad = checkCfg(cfg);
      if (bad) return fail(bad);
      const l = await live();
      const changes = l ? diffCfg(l.config, cfg) : []; // 처음 적용은 비교할 이전 값이 없어요
      if (l && !changes.length) return fail('지금 적용본과 같아서 적용할 게 없어요');
      const version = (l?.version ?? 0) + 1;
      const { error } = await db.from('engine_config_releases').insert({
        version, kind, rollback_of: rollbackOf, config: cfg, changes, note: String(b.note ?? '').slice(0, 500) || null, published_by: actor,
      });
      if (error) return fail('적용하지 못했어요. 잠시 뒤 다시 해 주세요', 409);
      await db.from('engine_config_draft').upsert({ id: 1, config: cfg, updated_by: actor, updated_at: new Date().toISOString() });
      return json({ ok: true, version, changed: changes.length });
    }
    return fail('unknown action');
  }

  // ── 앱 관리: 임시본(자동 저장) → 게시본, 게시 기록·되돌리기·변경 로그 (앱은 게시본만 읽어요) ──
  if (a.startsWith('app_cfg_')) {
    const actor = String(me.email);
    const nice = (m: string) =>
      /nothing to publish/.test(m) ? '게시할 변경이 없어요'
      : /no such version/.test(m) ? '그 버전을 찾지 못했어요'
      : /already same/.test(m) ? '지금 게시본과 같아서 되돌릴 게 없어요'
      : /bad item/.test(m) ? '항목 이름이 올바르지 않아요'
      : '처리하지 못했어요';
    if (a === 'app_cfg_get') {
      const [d, p, r] = await Promise.all([
        db.from('app_config_drafts').select('screen,item,value,updated_by,updated_at'),
        db.from('app_config').select('screen,item,value,version,updated_at'),
        db.from('app_config_releases').select('version,kind,rollback_of,note,changes,published_by,published_at').order('version', { ascending: false }).limit(1),
      ]);
      if (d.error || p.error || r.error) return fail('불러오지 못했어요', 500);
      return json({ drafts: d.data, published: p.data, last: r.data?.[0] ?? null });
    }
    if (a === 'app_cfg_draft' || a === 'app_cfg_save') {
      const items = Array.isArray(b.items) ? b.items : [];
      if (items.length > 80) return fail('한 번에 저장할 수 있는 항목이 너무 많아요');
      for (const it of items) if (JSON.stringify(it?.value ?? null).length > 20000) return fail('내용이 너무 길어요');
      const { data, error } = await db.rpc('admin_app_draft_save', { p_actor: actor, p_items: items, p_manual: a === 'app_cfg_save' });
      if (error) return fail(nice(error.message));
      let pending = 0;
      if (a === 'app_cfg_save') {
        const pr = await db.rpc('admin_app_pending');
        pending = Array.isArray(pr.data) ? pr.data.length : 0;
        await db.from('app_config_log').insert({ actor, action: 'save', note: `저장 · 게시 전 변경 ${pending}곳` });
      }
      return json({ ok: true, changed: data, pending });
    }
    if (a === 'app_cfg_pending') {
      const { data, error } = await db.rpc('admin_app_pending');
      return error ? fail(nice(error.message), 500) : json({ rows: data });
    }
    if (a === 'app_cfg_publish') {
      const { data, error } = await db.rpc('admin_app_publish', { p_actor: actor, p_note: String(b.note ?? '').slice(0, 500) });
      return error ? fail(nice(error.message)) : json({ ok: true, version: data });
    }
    if (a === 'app_cfg_discard') {
      const { data, error } = await db.rpc('admin_app_discard', { p_actor: actor });
      return error ? fail(nice(error.message)) : json({ ok: true, removed: data });
    }
    if (a === 'app_cfg_rollback') {
      const to = Number(b.to);
      if (!Number.isInteger(to) || to < 1) return fail('버전 번호를 확인해 주세요');
      const { data, error } = await db.rpc('admin_app_rollback', { p_actor: actor, p_to: to });
      return error ? fail(nice(error.message)) : json({ ok: true, version: data });
    }
    if (a === 'app_cfg_history') {
      const [r, l] = await Promise.all([
        db.from('app_config_releases').select('version,kind,rollback_of,note,changes,published_by,published_at').order('version', { ascending: false }).limit(50),
        db.from('app_config_log').select('*').order('id', { ascending: false }).limit(300),
      ]);
      if (r.error || l.error) return fail('불러오지 못했어요', 500);
      return json({ releases: r.data, log: l.data });
    }
    if (a === 'app_cfg_fetch_stats') {
      // 앱이 게시본을 받은 결과 (버전별 받은 수 · 실패 수 · 되돌림 · OS), app_config_fetch_log
      const { data, error } = await db.rpc('admin_config_fetch_stats');
      return error ? fail('불러오지 못했어요', 500) : json({ rows: data ?? [] });
    }
    if (a === 'app_cfg_note') {
      const v = Number(b.version);
      const note = String(b.note ?? '').slice(0, 500);
      const { data: old } = await db.from('app_config_releases').select('note').eq('version', v).maybeSingle();
      if (!old) return fail('그 버전을 찾지 못했어요');
      const { error } = await db.from('app_config_releases').update({ note }).eq('version', v);
      if (error) return fail('저장하지 못했어요');
      await db.from('app_config_log').insert({ actor, action: 'note', version: v, before: old.note ?? null, after: note });
      return json({ ok: true });
    }
    if (a === 'app_cfg_upload_url') {
      const s = String(b.screen ?? ''), i = String(b.item ?? '');
      const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[String(b.type ?? '')];
      if (!/^[a-z0-9_]{1,40}$/.test(s) || !/^[a-z0-9_]{1,60}$/.test(i)) return fail('항목 이름이 올바르지 않아요');
      if (!ext) return fail('jpg · png · webp 사진만 올릴 수 있어요');
      const path = `${s}/${i}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
      const { data, error } = await db.storage.from('app-assets').createSignedUploadUrl(path);
      if (error) return fail('올릴 주소를 만들지 못했어요', 500);
      const pub = db.storage.from('app-assets').getPublicUrl(path).data.publicUrl;
      await db.from('app_config_log').insert({ actor, action: 'upload', screen: s, item: i, after: pub });
      return json({ signedUrl: data.signedUrl, path, url: pub });
    }
    if (a === 'app_cfg_deploys') {
      // 웹 앱·관리자 사이트가 마지막으로 언제 올라갔는지 (Cloudflare 토큰이 있을 때만, 읽기만)
      const token = await secretGet('cf_token');
      const acc = await secretGet('cf_account');
      if (!token || !acc) return json({ connected: false });
      const out: Record<string, unknown> = {};
      for (const name of ['travel', 'travel-admin']) {
        const j: any = await cfCall(`/accounts/${acc}/workers/scripts/${name}/deployments`, token);
        const d = j?.result?.deployments?.[0];
        out[name] = d ? { at: d.created_on, by: d.author_email ? String(d.author_email).replace(/(.).*@/, '$1…@') : null, message: d.annotations?.['workers/message'] ?? null }
          : { error: String(j?.errors?.[0]?.message ?? '확인 못 함').slice(0, 120) };
      }
      return json({ connected: true, ...out });
    }
    return fail('unknown action');
  }

  // ── 데이터 탭 (앱 관리 > 데이터): 장소·후기 보기·고치기·숨기기. 모든 변경은 admin_data_log 에 전·후로 남겨요 ──
  if (a.startsWith('data_')) {
    const actor = String(me.email);
    const UUID = /^[0-9a-f-]{36}$/;
    const PID = /^[a-z0-9][a-z0-9_-]{1,60}$/;
    const log = (target: string, target_id: string, action: string, before: unknown, after: unknown, note: string | null = null) =>
      db.from('admin_data_log').insert({ actor, target, target_id, action, before, after, note });
    const PLACE_COLS = ['region', 'kind', 'name', 'lat', 'lng', 'hours', 'curators', 'editor_pick', 'detail'] as const;
    const diff = (o: any, n: any) => {
      const bf: Record<string, unknown> = {}, af: Record<string, unknown> = {};
      for (const k of Object.keys(n)) if (JSON.stringify(o?.[k] ?? null) !== JSON.stringify(n[k] ?? null)) { bf[k] = o?.[k] ?? null; af[k] = n[k]; }
      return { bf, af, n: Object.keys(af).length };
    };
    const cleanPlace = (p: any): Record<string, unknown> | string => {
      const row: Record<string, unknown> = {};
      const region = String(p.region ?? ''), kind = String(p.kind ?? '');
      if (!/^[a-z]{2,20}$/.test(region)) return '도시를 확인해 주세요';
      if (!/^[a-z]{2,12}$/.test(kind)) return '종류를 확인해 주세요';
      if (!p.name || typeof p.name !== 'object' || !String(p.name.ko ?? '').trim()) return '한국어 이름을 써 주세요';
      const name: Record<string, string> = {};
      for (const [k, v] of Object.entries(p.name)) if ((/^[a-z]{2}$/.test(k) || k === 'zh-Hans' || k === 'zh-Hant') && String(v ?? '').trim()) name[k] = String(v).trim().slice(0, 120);
      const lat = Number(p.lat), lng = Number(p.lng);
      if (!(lat > 32 && lat < 39.5 && lng > 124 && lng < 132)) return '위치(위도·경도)가 한국 안이 아니에요';
      if (p.hours != null && typeof p.hours !== 'object') return '영업시간 형식이 맞지 않아요';
      if (p.detail != null && (typeof p.detail !== 'object' || Array.isArray(p.detail))) return '상세 정보 형식이 맞지 않아요';
      const cur = Math.trunc(Number(p.curators ?? 0));
      Object.assign(row, { region, kind, name, lat, lng, hours: p.hours ?? null, curators: Number.isFinite(cur) && cur >= 0 ? cur : 0,
        editor_pick: !!p.editor_pick, detail: p.detail ?? {} });
      if (JSON.stringify(row).length > 60000) return '내용이 너무 길어요';
      return row;
    };
    const refs = async (pid: string) => {
      const [it, st, rv] = await Promise.all([
        db.from('item_details').select('*', { count: 'exact', head: true }).eq('place_id', pid),
        db.from('stamps').select('*', { count: 'exact', head: true }).eq('place_id', pid),
        db.from('reviews').select('*', { count: 'exact', head: true }).eq('place_id', pid),
      ]);
      return { items: it.count ?? 0, stamps: st.count ?? 0, reviews: rv.count ?? 0 };
    };

    if (a === 'data_places') {
      const { data, error } = await db.from('places').select('*').order('region').order('kind').order('id').limit(5000);
      if (error) return fail('불러오지 못했어요', 500);
      const { data: lg } = await db.from('admin_data_log').select('target_id,at,actor').eq('target', 'place').order('id', { ascending: false }).limit(2000);
      const last: Record<string, { at: string; actor: string }> = {};
      for (const r of lg ?? []) if (!last[r.target_id]) last[r.target_id] = { at: r.at, actor: r.actor };
      return json({ rows: data, last });
    }
    if (a === 'data_reviews') {
      const r = await readAll(byNew('admin_reviews'));
      return r.error ? fail('불러오지 못했어요', 500) : listed(r);
    }
    if (a === 'data_place_save') {
      const p = b.place ?? {};
      const pid = String(p.id ?? '').trim();
      if (!PID.test(pid)) return fail('장소 ID는 영문 소문자·숫자·-·_ 로 2~61자예요');
      const row = cleanPlace(p);
      if (typeof row === 'string') return fail(row);
      const { data: old } = await db.from('places').select('*').eq('id', pid).maybeSingle();
      if (b.create) {
        if (old) return fail('같은 ID의 장소가 이미 있어요');
        const { error } = await db.from('places').insert({ id: pid, ...row, photos: [], updated_at: new Date().toISOString() });
        if (error) return fail('추가하지 못했어요: ' + error.message);
        await log('place', pid, 'create', null, row);
        return json({ ok: true });
      }
      if (!old) return fail('그 장소를 찾지 못했어요');
      if (b.base && String(old.updated_at) !== String(b.base)) return fail('그 사이에 다른 곳에서 이 장소를 고쳤어요. 새로 불러온 뒤 다시 고쳐 주세요', 409);
      const d = diff(old, row);
      if (!d.n) return json({ ok: true, changed: 0 });
      const { data: upd, error } = await db.from('places').update({ ...d.af, updated_at: new Date().toISOString() }).eq('id', pid).select('updated_at').single();
      if (error) return fail('저장하지 못했어요: ' + error.message);
      await log('place', pid, 'update', d.bf, d.af, b.note ? String(b.note).slice(0, 300) : null);
      return json({ ok: true, changed: d.n, updated_at: upd.updated_at });
    }
    if (a === 'data_place_delete') {
      const pid = String(b.id ?? '');
      if (!PID.test(pid)) return fail('bad id');
      const { data: old } = await db.from('places').select('*').eq('id', pid).maybeSingle();
      if (!old) return fail('그 장소를 찾지 못했어요');
      const r = await refs(pid);
      if (r.items || r.stamps || r.reviews) return fail(`여행 일정 ${r.items}곳 · 도장 ${r.stamps}개 · 후기 ${r.reviews}개에서 쓰고 있어서 지울 수 없어요`, 409);
      const { error } = await db.from('places').delete().eq('id', pid);
      if (error) return fail('지우지 못했어요: ' + error.message);
      await log('place', pid, 'delete', old, null, b.note ? String(b.note).slice(0, 300) : null);
      return json({ ok: true });
    }
    if (a === 'data_photo_url') {
      const pid = String(b.id ?? '');
      const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[String(b.type ?? '')];
      if (!PID.test(pid)) return fail('bad id');
      if (!ext) return fail('jpg · png · webp 사진만 올릴 수 있어요');
      const path = `${pid}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
      const { data, error } = await db.storage.from('place-photos').createSignedUploadUrl(path);
      if (error) return fail('올릴 주소를 만들지 못했어요', 500);
      return json({ signedUrl: data.signedUrl, path, url: db.storage.from('place-photos').getPublicUrl(path).data.publicUrl });
    }
    if (a === 'data_editor_save') {
      // 에디터가 쓴 글과 사진: places.detail.editor (앱의 EditorNote 와 같은 모양). editor 가 null 이면 글을 내려요
      const pid = String(b.id ?? '');
      if (!PID.test(pid)) return fail('bad id');
      const { data: old } = await db.from('places').select('*').eq('id', pid).maybeSingle();
      if (!old) return fail('그 장소를 찾지 못했어요');
      if (b.base && String(old.updated_at) !== String(b.base)) return fail('그 사이에 다른 곳에서 이 장소를 고쳤어요. 창을 닫았다가 다시 열어 주세요. 쓰던 글은 남아 있어요', 409);
      const was = old.detail?.editor ?? null;
      // 관리자는 한국어만 써요. 한국어가 그대로인 글은 번역을 물려받고, 바뀐 글은 옛 번역을 버려요
      const tr = new Map<string, Record<string, string>>();
      for (const x of [was?.title, was?.body, ...(was?.photos ?? []).map((q: any) => q?.caption), ...(was?.tips ?? []).flatMap((q: any) => [q?.label, q?.text])]) if (x?.ko) tr.set(x.ko, x);
      const txt = (v: unknown, max: number) => { const ko = String(v ?? '').replace(/\r/g, '').trim().slice(0, max); return ko ? (tr.get(ko) ?? { ko }) : null; };
      let editor: Record<string, unknown> | null = null;
      if (b.editor) {
        const e = b.editor, title = txt(e.title, 80), body = txt(e.body, 6000), visited = String(e.visited ?? '');
        if (!title) return fail('제목을 써 주세요');
        if (!body) return fail('글을 써 주세요');
        const thisMonth = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 7);
        if (visited && (!/^20\d\d-(0[1-9]|1[0-2])$/.test(visited) || visited > thisMonth)) return fail('다녀온 달을 확인해 주세요');
        const ph = Array.isArray(e.photos) ? e.photos : [], tp = Array.isArray(e.tips) ? e.tips : [];
        if (ph.length > 12) return fail('사진은 12장까지예요');
        if (tp.length > 6) return fail('팁은 6개까지예요');
        const root = db.storage.from('place-photos').getPublicUrl(`${pid}/`).data.publicUrl;
        const photos = [];
        for (const q of ph) {
          const url = String(q?.url ?? ''), caption = txt(q?.caption, 100);
          if (!url.startsWith(root) || !/^[\w.-]+$/.test(url.slice(root.length))) return fail('사진 주소가 올바르지 않아요');
          photos.push(caption ? { url, caption } : { url });
        }
        const tips = [];
        for (const q of tp) {
          const label = txt(q?.label, 12), text = txt(q?.text, 200);
          if (!label && !text) continue;
          if (!label || !text) return fail('팁은 이름과 내용을 모두 써 주세요');
          tips.push({ label, text });
        }
        editor = { title, body, ...(visited ? { visited } : {}), photos, tips };
      }
      // jsonb 는 칸 순서를 바꿔 돌려주니 순서를 맞춰 비교하고, 그대로면 옛 값을 써요 (안 바뀐 글이 기록에 남지 않게)
      const flat = (v: any): any => Array.isArray(v) ? v.map(flat) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, flat(v[k])])) : v;
      if (editor && JSON.stringify(flat(editor)) === JSON.stringify(flat(was))) editor = was;
      const detail = { ...(old.detail ?? {}) };
      if (editor) detail.editor = editor; else delete detail.editor;
      if (JSON.stringify(detail).length > 60000) return fail('내용이 너무 길어요');
      const d = diff(old, { detail, editor_pick: !!editor });   // 앱은 글이 있으면 늘 에디터 픽으로 보여요
      if (!d.n) return json({ ok: true, changed: 0, updated_at: old.updated_at });
      const { data: upd, error } = await db.from('places').update({ ...d.af, updated_at: new Date().toISOString() }).eq('id', pid).eq('updated_at', old.updated_at).select('updated_at').maybeSingle();
      if (error) return fail('저장하지 못했어요: ' + error.message);
      if (!upd) return fail('방금 다른 곳에서 이 장소를 고쳤어요. 다시 저장해 주세요', 409);
      // 뺀 사진 파일은 지우지 않아요: 수정 기록에서 되돌렸을 때 사진도 그대로 보여야 해요
      await log('place', pid, 'update', d.bf, d.af, !was && editor ? '에디터 글 올림' : was && !editor ? '에디터 글 내림' : '에디터 글 고침');
      return json({ ok: true, changed: d.n, updated_at: upd.updated_at });
    }
    if (a === 'data_photos_set') {
      const pid = String(b.id ?? '');
      if (!PID.test(pid)) return fail('bad id');
      const list = Array.isArray(b.photos) ? b.photos : [];
      if (list.length > 20) return fail('사진은 20장까지예요');
      const out: { url: string; path: string; by: string; at: string; cap?: string }[] = [];
      for (const ph of list) {
        const path = String(ph?.path ?? '');
        if (!path.startsWith(pid + '/') || path.includes('..')) return fail('사진 경로가 올바르지 않아요');
        out.push({ url: db.storage.from('place-photos').getPublicUrl(path).data.publicUrl, path, by: String(ph.by ?? actor), at: String(ph.at ?? new Date().toISOString()),
          ...(ph.cap ? { cap: String(ph.cap).slice(0, 120) } : {}) });
      }
      const { data: old } = await db.from('places').select('photos').eq('id', pid).maybeSingle();
      if (!old) return fail('그 장소를 찾지 못했어요');
      const was = (old.photos ?? []) as { path: string }[];
      const gone = was.filter((x) => !out.some((y) => y.path === x.path)).map((x) => x.path);
      const { error } = await db.from('places').update({ photos: out, updated_at: new Date().toISOString() }).eq('id', pid);
      if (error) return fail('저장하지 못했어요');
      if (gone.length) await db.storage.from('place-photos').remove(gone);
      const added = out.filter((y) => !was.some((x) => x.path === y.path)).length;
      await log('place', pid, added ? 'photo_add' : gone.length ? 'photo_remove' : 'photo_order', { photos: was }, { photos: out });
      return json({ ok: true, photos: out });
    }
    if (a === 'data_review_hide') {
      const rid = String(b.id ?? '');
      if (!UUID.test(rid)) return fail('bad id');
      const hide = !!b.hidden;
      const reason = String(b.reason ?? '').trim().slice(0, 200);
      if (hide && !reason) return fail('숨기는 이유를 골라 주세요');
      const { data: old } = await db.from('reviews').select('hidden,hidden_reason').eq('id', rid).maybeSingle();
      if (!old) return fail('그 후기를 찾지 못했어요');
      const row = hide ? { hidden: true, hidden_reason: reason, hidden_by: actor, hidden_at: new Date().toISOString() }
        : { hidden: false, hidden_reason: null, hidden_by: null, hidden_at: null };
      const { error } = await db.from('reviews').update(row).eq('id', rid);
      if (error) return fail('바꾸지 못했어요');
      await log('review', rid, hide ? 'hide' : 'unhide', old, { hidden: hide, hidden_reason: row.hidden_reason });
      return json({ ok: true });
    }
    if (a === 'data_review_delete') {
      const rid = String(b.id ?? '');
      if (!UUID.test(rid)) return fail('bad id');
      const { data: old } = await db.from('reviews').select('*').eq('id', rid).maybeSingle();
      if (!old) return fail('그 후기를 찾지 못했어요');
      const { error } = await db.from('reviews').delete().eq('id', rid);
      if (error) return fail('지우지 못했어요');
      await log('review', rid, 'delete', old, null, b.note ? String(b.note).slice(0, 300) : null);
      return json({ ok: true });
    }
    if (a === 'data_log') {
      let q = db.from('admin_data_log').select('*').order('id', { ascending: false }).limit(300);
      if (b.target) q = q.eq('target', String(b.target));
      else q = q.not('target', 'in', '(error,build)');   // 오류·빌드 기록은 각자의 탭에서 봐요
      if (b.target_id) q = q.eq('target_id', String(b.target_id));
      const { data, error } = await q;
      return error ? fail('불러오지 못했어요', 500) : json({ rows: data });
    }
    if (a === 'data_undo') {
      // 장소 고친 기록 하나를 되돌려요 (그 칸들만 고치기 전 값으로). 지운 장소는 그대로 다시 만들어요.
      const lid = Number(b.log_id);
      const { data: L } = await db.from('admin_data_log').select('*').eq('id', lid).maybeSingle();
      if (!L || L.target !== 'place') return fail('되돌릴 수 있는 기록이 아니에요');
      const pid = L.target_id;
      if (L.action === 'update') {
        const { data: old } = await db.from('places').select('*').eq('id', pid).maybeSingle();
        if (!old) return fail('그 장소가 지금은 없어요');
        const back: Record<string, unknown> = {};
        for (const k of Object.keys(L.before ?? {})) if ((PLACE_COLS as readonly string[]).includes(k)) back[k] = L.before[k];
        const d = diff(old, back);
        if (!d.n) return fail('이미 그 값이에요');
        const { error } = await db.from('places').update({ ...d.af, updated_at: new Date().toISOString() }).eq('id', pid);
        if (error) return fail('되돌리지 못했어요');
        await log('place', pid, 'update', d.bf, d.af, `기록 #${lid} 되돌림`);
        return json({ ok: true });
      }
      if (L.action === 'delete') {
        const { data: now } = await db.from('places').select('id').eq('id', pid).maybeSingle();
        if (now) return fail('같은 ID의 장소가 이미 있어요');
        const { error } = await db.from('places').insert({ ...L.before, updated_at: new Date().toISOString() });
        if (error) return fail('되돌리지 못했어요: ' + error.message);
        await log('place', pid, 'restore', null, L.before, `기록 #${lid} 되돌림`);
        return json({ ok: true });
      }
      return fail('이 기록은 되돌릴 수 없어요');
    }
    return fail('unknown action');
  }

  // ── 앱 관리: 유료 API 설정 (AI 등. 서비스별 카드 — enabled·모델·한도·예산·안내문구) ──
  if (a.startsWith('paid_api_')) {
    const actor = String(me.email);
    // 서비스 이름 → api_calls/claude usage 기록에 쓰는 서비스 이름, 대략 단가(1M 토큰당 KRW, 환율 대략치)
    const USAGE_SERVICE: Record<string, string> = { ai_fill: 'claude_ai_fill' };
    const KEY_ENV: Record<string, string> = { ai_fill: 'ANTHROPIC_API_KEY' };
    const PRICE: Record<string, { in: number; out: number }> = {
      'claude-haiku-5-5': { in: 0.1 * 1450, out: 0.5 * 1450 },
      'claude-sonnet-5-6': { in: 2 * 1450, out: 10 * 1450 },
      'claude-sonnet-5-5': { in: 2 * 1450, out: 10 * 1450 },
    };
    if (a === 'paid_api_get') {
      const [{ data: cfgs }, { data: logs }] = await Promise.all([
        db.from('paid_api_config').select('*').order('service'),
        db.from('paid_api_config_log').select('id,service,old_value,new_value,changed_by,changed_at').order('changed_at', { ascending: false }).limit(50),
      ]);
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' });
      const monthStart = today.slice(0, 7) + '-01';
      const cards = await Promise.all((cfgs ?? []).map(async (c) => {
        const svc = USAGE_SERVICE[c.service] ?? c.service;
        const [{ data: t1 }, { data: mrows }, { data: top }] = await Promise.all([
          db.from('api_calls').select('calls,errors,tokens_in,tokens_out').eq('service', svc).eq('day', today).maybeSingle(),
          db.from('api_calls').select('calls,tokens_in,tokens_out').eq('service', svc).gte('day', monthStart),
          db.from('paid_api_user_usage').select('user_id,calls').eq('service', c.service).eq('day', today).order('calls', { ascending: false }).limit(10),
        ]);
        const price = PRICE[c.model] ?? { in: 0, out: 0 };
        const estToday = ((t1?.tokens_in ?? 0) / 1e6) * price.in + ((t1?.tokens_out ?? 0) / 1e6) * price.out;
        const monthTotals = (mrows ?? []).reduce((s, r) => ({ calls: s.calls + r.calls, in: s.in + r.tokens_in, out: s.out + r.tokens_out }), { calls: 0, in: 0, out: 0 });
        const estMonth = (monthTotals.in / 1e6) * price.in + (monthTotals.out / 1e6) * price.out;
        return {
          ...c,
          key_registered: !!Deno.env.get(KEY_ENV[c.service] ?? ''),
          today: { calls: t1?.calls ?? 0, errors: t1?.errors ?? 0, est_krw: Math.round(estToday) },
          month: { calls: monthTotals.calls, est_krw: Math.round(estMonth) },
          top_users: top ?? [],
        };
      }));
      return json({ cards, logs: logs ?? [] });
    }
    if (a === 'paid_api_set') {
      const service = String(b.service ?? '');
      if (!service) return fail('서비스를 확인해 주세요');
      const { data: before } = await db.from('paid_api_config').select('*').eq('service', service).maybeSingle();
      if (!before) return fail('없는 서비스예요');
      const next: Record<string, unknown> = { updated_by: actor, updated_at: new Date().toISOString() };
      for (const k of ['enabled', 'model', 'escalate_model', 'escalate_rule', 'daily_limit_per_user', 'daily_limit_total', 'monthly_budget_krw', 'monthly_auto_stop', 'max_output_tokens', 'limit_message']) {
        if (b.config?.[k] !== undefined) next[k] = b.config[k];
      }
      // 단가를 아는 모델(Haiku·Sonnet)만 저장해요. 재시도 모델은 비워도 돼요
      if (next.model !== undefined && !(String(next.model) in PRICE)) return fail('쓸 수 없는 모델이에요');
      if (next.escalate_model && !(String(next.escalate_model) in PRICE)) return fail('쓸 수 없는 재시도 모델이에요');
      if (next.limit_message !== undefined && JSON.stringify(next.limit_message).length > 4000) return fail('안내 문구가 너무 길어요');
      const { error } = await db.from('paid_api_config').update(next).eq('service', service);
      if (error) return fail('저장하지 못했어요', 500);
      await db.from('paid_api_config_log').insert({ service, old_value: before, new_value: { ...before, ...next }, changed_by: actor });
      return json({ ok: true });
    }
    if (a === 'paid_api_rollback') {
      const logId = Number(b.log_id);
      const { data: entry } = await db.from('paid_api_config_log').select('*').eq('id', logId).maybeSingle();
      if (!entry) return fail('그 기록을 찾지 못했어요');
      const restore = { ...entry.old_value, updated_by: actor, updated_at: new Date().toISOString() };
      const { data: before } = await db.from('paid_api_config').select('*').eq('service', entry.service).maybeSingle();
      const { error } = await db.from('paid_api_config').update(restore).eq('service', entry.service);
      if (error) return fail('되돌리지 못했어요', 500);
      await db.from('paid_api_config_log').insert({ service: entry.service, old_value: before, new_value: restore, changed_by: actor, changed_at: new Date().toISOString() });
      return json({ ok: true });
    }
    return fail('unknown action');
  }

  // 문의·공지·비용 공통 목록/추가/수정/삭제
  const t = String(b.table ?? '');
  if (a === 'list' && t in LIST_TABLES) {
    const r = await readAll(() => db.from(t).select('*').order(LIST_TABLES[t], { ascending: false }).order('id'));
    return r.error ? fail(r.error.message, 500) : listed(r);
  }
  if (t === 'admin_requests' && (a === 'insert' || a === 'update')) {
    // 작성자는 서버가 로그인한 계정으로 채우고, 바꿀 수 있는 칸만 받아요. 긴급이 켜지면 텔레그램으로 알려요
    const r = b.row ?? {};
    const row: Record<string, unknown> = {};
    for (const k of ['kind', 'title', 'body', 'status', 'urgent']) if (r[k] !== undefined) row[k] = r[k];
    if (a === 'insert') {
      row.author = me.email;
      const { data, error } = await db.from(t).insert(row).select('id,title,urgent').single();
      if (error) return fail('내용을 확인해 주세요');
      if (data.urgent) await alertOnce('urgent:' + data.id, `🚨 긴급 수정요청: ${String(data.title).slice(0, 80)} (${me.email.split('@')[0]})`);
      return json({ ok: true });
    }
    row.updated_at = new Date().toISOString();
    const { data, error } = await db.from(t).update(row).eq('id', b.id).select('id,title,urgent').single();
    if (error) return fail('내용을 확인해 주세요');
    if (row.urgent === true) await alertOnce('urgent:' + data.id, `🚨 긴급으로 바뀐 수정요청: ${String(data.title).slice(0, 80)} (${me.email.split('@')[0]})`);
    return json({ ok: true });
  }
  if (t === 'admin_request_comments' && a === 'insert') {
    const r = b.row ?? {};
    const { error } = await db.from(t).insert({ request_id: r.request_id, parent_id: r.parent_id ?? null, body: r.body, author: me.email });
    return error ? fail('내용을 확인해 주세요') : json({ ok: true });
  }
  if (t === 'admin_request_comments' && a === 'update') return fail('댓글은 고칠 수 없어요');
  if (a === 'insert' && t in LIST_TABLES && t !== 'inquiries') {
    const { error } = await db.from(t).insert(b.row); return error ? fail(error.message) : json({ ok: true });
  }
  if (a === 'update' && t in LIST_TABLES) {
    const { error } = await db.from(t).update(b.row).eq('id', b.id); return error ? fail(error.message) : json({ ok: true });
  }
  if (a === 'delete' && t in LIST_TABLES) {
    const { error } = await db.from(t).delete().eq('id', b.id); return error ? fail(error.message) : json({ ok: true });
  }
  return fail('unknown action');
});
