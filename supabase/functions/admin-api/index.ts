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

const LIST_TABLES: Record<string, string> = {
  inquiries: 'created_at', announcements: 'created_at', admin_costs: 'month',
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
  if (a === 'stats') { const { data, error } = await db.rpc('admin_stats'); return error ? fail(error.message, 500) : json(data); }
  if (a === 'users') { const { data, error } = await db.rpc('admin_users'); return error ? fail(error.message, 500) : json({ rows: data }); }
  if (a === 'reviews') { const { data, error } = await db.rpc('admin_reviews'); return error ? fail(error.message, 500) : json({ rows: data }); }
  if (a === 'review_delete') { await db.from('reviews').delete().eq('id', b.id); return json({ ok: true }); }

  // 문의·공지·비용 공통 목록/추가/수정/삭제
  const t = String(b.table ?? '');
  if (a === 'list' && t in LIST_TABLES) {
    const { data, error } = await db.from(t).select('*').order(LIST_TABLES[t], { ascending: false });
    return error ? fail(error.message, 500) : json({ rows: data });
  }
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
