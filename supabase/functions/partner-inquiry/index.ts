// 공식 홈페이지 사업제휴 폼 접수 → partner_inquiries (관리자 '제휴문의' 게시판).
// 홈페이지 Worker(travel-home)가 /api/partner 로 받은 JSON 에 country 를 붙여 보내고, 원래 IP 는 x-client-ip 헤더로 와요.
// 응답: 200 {ok:true} · 400 입력 오류 · 429 너무 많이 보냄 · 500 서버 오류.
// website 칸(스팸 로봇용 빈 칸)에 값이 있으면 저장하지 않고 200 {ok:true} 를 돌려줘요.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-client-ip',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });
const bad = (field: string) => json({ ok: false, error: 'invalid', field }, 400);

const LIMIT_10M = 3; // 같은 곳에서 10분에 3건
const LIMIT_DAY = 10; // 같은 곳에서 하루 10건
const LIMIT_HOUR_ALL = 60; // 전체 1시간 60건 (몰려 오면 잠시 막기)

let SALT = '';
async function salt() {
  if (SALT) return SALT;
  const { data } = await db.from('admin_secret').select('v').eq('k', 'token').maybeSingle();
  SALT = data?.v ?? 'partner-inquiry';
  return SALT;
}
async function hashIp(ip: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`partner:${await salt()}:${ip}`));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 64);
}
// 앞뒤 공백을 지우고, 줄바꿈 말고 제어문자는 빼요
const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim() : '');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  try {
    const raw = await req.text();
    if (raw.length > 20000) return bad('body');
    let b: Record<string, unknown>;
    try {
      b = JSON.parse(raw);
    } catch {
      return bad('body');
    }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return bad('body');

    if (clean(b.website)) return json({ ok: true }); // 스팸 로봇

    const company = clean(b.company), name = clean(b.name), email = clean(b.email);
    const phone = clean(b.phone), industry = clean(b.industry), message = clean(b.message);
    const kind = clean(b.kind) || 'etc', lang = clean(b.lang), country = clean(b.country).toUpperCase();
    if (!company || company.length > 100) return bad('company');
    if (!name || name.length > 50) return bad('name');
    if (!email || email.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad('email');
    if (phone.length > 30) return bad('phone');
    if (industry && !/^i[1-8]$/.test(industry)) return bad('industry');
    if (!['ad', 'partner', 'etc'].includes(kind)) return bad('kind');
    if (!message || message.length > 4000) return bad('message');
    if (lang && !['ko', 'ja', 'en'].includes(lang)) return bad('lang');
    if (b.agree !== true) return bad('agree');

    const ip = clean(req.headers.get('x-client-ip')) || clean(req.headers.get('cf-connecting-ip')) ||
      clean((req.headers.get('x-forwarded-for') ?? '').split(',')[0]);
    const ip_hash = ip ? await hashIp(ip.slice(0, 100)) : null;

    const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
    const all = await db.from('partner_inquiries').select('id', { count: 'exact', head: true }).gte('created_at', ago(3600e3));
    if (all.error) throw all.error;
    if ((all.count ?? 0) >= LIMIT_HOUR_ALL) return json({ ok: false, error: 'too_many' }, 429);
    if (ip_hash) {
      const [m10, d1] = await Promise.all([
        db.from('partner_inquiries').select('id', { count: 'exact', head: true }).eq('ip_hash', ip_hash).gte('created_at', ago(600e3)),
        db.from('partner_inquiries').select('id', { count: 'exact', head: true }).eq('ip_hash', ip_hash).gte('created_at', ago(86400e3)),
      ]);
      if (m10.error || d1.error) throw m10.error ?? d1.error;
      if ((m10.count ?? 0) >= LIMIT_10M || (d1.count ?? 0) >= LIMIT_DAY) return json({ ok: false, error: 'too_many' }, 429);
    }

    const { error } = await db.from('partner_inquiries').insert({
      company, name, email,
      phone: phone || null,
      industry: industry || null,
      kind, message,
      lang: lang || null,
      country: /^[A-Z]{2}$/.test(country) ? country : null,
      ip_hash,
    });
    if (error) throw error;
    return json({ ok: true });
  } catch (e) {
    console.error('partner-inquiry', e instanceof Error ? e.message : e);
    return json({ ok: false, error: 'server' }, 500);
  }
});
