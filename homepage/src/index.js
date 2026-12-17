// 접속 국가를 <html data-geo="JP"> 로 넣어 줘요. 페이지의 i18n.js 가 이걸 보고 언어를 정해요.
// 한국(KR)·모름 → 한국어, 일본(JP) → 일본어, 그 밖 → 영어. 사용자가 고른 언어가 있으면 그게 우선이에요.
export default {
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(request);
    const type = res.headers.get('content-type') || '';
    if (!type.includes('text/html')) return res;
    const country = (request.cf && request.cf.country) || '';
    if (!/^[A-Z]{2}$/.test(country)) return res;
    const out = new HTMLRewriter()
      .on('html', { element(el) { el.setAttribute('data-geo', country); } })
      .transform(res);
    const headers = new Headers(out.headers);
    headers.append('Vary', 'CF-IPCountry');
    headers.set('Cache-Control', 'no-cache');
    return new Response(out.body, { status: out.status, headers });
  },
};
