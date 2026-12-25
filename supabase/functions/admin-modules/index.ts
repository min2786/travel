// 관리자 사이트 "마스터플랜" 메뉴의 모듈별 버전 (개인화 · 취향 · 광고 · 엔진 규칙). 하는 일은 logic.ts 에 있어요.
// 로그인 확인은 admin-strategy 와 같은 방식이에요.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { Bad, handle, type Module, type Store } from './logic.ts';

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

// deno-lint-ignore no-explicit-any
const ok = <T>(r: { data: any; error: any }): T => {
  if (r.error) throw r.error;
  return r.data as T;
};
const store: Store = {
  draft: async (m: Module) => ok(await db.from('engine_module_drafts').select('payload,updated_by,updated_at').eq('module', m).maybeSingle()),
  saveDraft: async (module, payload, by) => {
    ok(await db.from('engine_module_drafts').upsert({ module, payload, updated_by: by, updated_at: new Date().toISOString() }));
  },
  release: async (m, v) => ok(await db.from('engine_module_releases').select('payload').eq('module', m).eq('version', v).maybeSingle()),
  releases: async (m) => ok(await db.from('engine_module_releases').select('version,note,created_by,created_at').eq('module', m).order('version', { ascending: false }).limit(40)),
  addRelease: async (r) => {
    ok(await db.from('engine_module_releases').insert(r));
  },
  applied: async (m) => ok(await db.from('engine_module_applied').select('version,kind,applied_by,applied_at').eq('module', m).order('id', { ascending: false }).limit(40)),
  apply: async (r) => {
    ok(await db.from('engine_module_applied').insert(r));
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('POST only', 405);
  const id = await verify((req.headers.get('x-admin-token') ?? '').trim());
  if (!id) return fail('로그인이 필요해요', 401);
  const { data: me } = await db.from('admin_accounts').select('email,status,must_change').eq('id', id).maybeSingle();
  if (me?.status !== 'approved' || me.must_change) return fail('권한이 없어요', 403);
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== 'object') return fail('bad json');
  try {
    return json(await handle(store, String(b.action ?? ''), b, String(me.email)));
  } catch (e) {
    if (e instanceof Bad) return fail(e.message);
    console.error(e);
    // 두 사람이 같은 때 저장하면 버전 번호가 겹쳐요 (23505)
    return (e as { code?: string })?.code === '23505' ? fail('다른 사람이 방금 새 버전을 저장했어요. 새로고침해 주세요', 409) : fail('처리하지 못했어요. 잠시 뒤 다시 해 주세요', 500);
  }
});
