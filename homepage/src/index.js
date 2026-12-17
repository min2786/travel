// 1) 접속 국가를 <html data-geo="JP"> 로 넣어 줘요. 페이지의 i18n.js 가 이걸 보고 언어를 정해요.
//    한국(KR)·모름 → 한국어, 일본(JP) → 일본어, 그 밖 → 영어. 사용자가 고른 언어가 있으면 그게 우선이에요.
// 2) 사업제휴 폼: POST /api/partner → env.PARTNER_ENDPOINT (Supabase 공개 함수) 로 넘겨요.
//    접속 국가(country)를 붙이고, 원래 접속 IP 를 x-client-ip 로 넘겨 같은 IP 제한에 쓰게 해요.
const MAX = 12000;

async function partner(request, env) {
  if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
  if (!env.PARTNER_ENDPOINT) return Response.json({ ok: false, error: 'not configured' }, { status: 503 });
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return Response.json({ ok: false }, { status: 403 });
  const text = await request.text();
  if (text.length > MAX) return Response.json({ ok: false }, { status: 413 });
  let data;
  try { data = JSON.parse(text); } catch { return Response.json({ ok: false }, { status: 400 }); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return Response.json({ ok: false }, { status: 400 });
  if (data.website) return Response.json({ ok: true }); // 스팸 방지 칸에 값이 있으면 조용히 버려요
  const country = (request.cf && request.cf.country) || '';
  const body = JSON.stringify({ ...data, country: /^[A-Z]{2}$/.test(country) ? country : null });
  const headers = { 'content-type': 'application/json', 'x-client-ip': request.headers.get('cf-connecting-ip') || '' };
  try {
    const r = await fetch(env.PARTNER_ENDPOINT, { method: 'POST', headers, body });
    const out = await r.text();
    return new Response(out || JSON.stringify({ ok: r.ok }), { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  } catch {
    return Response.json({ ok: false }, { status: 502 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/partner') return partner(request, env);
    const res = await env.ASSETS.fetch(request);
    const type = res.headers.get('content-type') || '';
    if (!type.includes('text/html')) return res;
    const country = (request.cf && request.cf.country) || '';
    const out = new HTMLRewriter()
      .on('html', { element(el) {
        el.setAttribute('data-api', '1');
        if (/^[A-Z]{2}$/.test(country)) el.setAttribute('data-geo', country);
      } })
      .transform(res);
    const headers = new Headers(out.headers);
    headers.append('Vary', 'CF-IPCountry');
    headers.set('Cache-Control', 'no-cache');
    return new Response(out.body, { status: out.status, headers });
  },
};
