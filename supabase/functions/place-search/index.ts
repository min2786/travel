/**
 * 장소 이름 검색 (온보딩 숙소 · 꼭 지킬 일정). 공개 함수 (verify_jwt = false), 결과 10분 캐시.
 * 입력 { q: string, kind?: 'hotel' | 'any', near?: { lat, lng } }
 * 출력 { ok, source: 'kakao' | 'osm', places: [{ name, addr, lat, lng, cat? }] }
 *   - KAKAO_REST_KEY 가 있으면 카카오 로컬 키워드 검색 (숙박은 AD5 카테고리), 한국 장소에 가장 정확해요.
 *   - 없으면 OpenStreetMap Nominatim (한국만, 무료 · 초당 1회 정책 지킴).
 */
const KAKAO = Deno.env.get('KAKAO_REST_KEY') ?? '';
// 호출 수 기록 (관리자 사이트 유지관리 탭용, 서비스별 횟수만). 실패해도 본 기능에는 영향 없어요.
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
function usage(service: string, ok: boolean, tokensIn = 0, tokensOut = 0) {
  if (!SB_URL || !SB_KEY) return;
  const p = fetch(`${SB_URL}/rest/v1/rpc/log_api_call`, {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_service: service, p_ok: ok, p_in: tokensIn, p_out: tokensOut }),
  }).catch(() => {});
  (globalThis as any).EdgeRuntime?.waitUntil?.(p);
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Place = { name: string; addr: string; lat: number; lng: number; cat?: string };
const cache = new Map<string, { t: number; v: Place[] }>();
let lastOsm = 0;

async function kakao(q: string, hotel: boolean, near?: { lat: number; lng: number }): Promise<Place[]> {
  const p = new URLSearchParams({ query: q, size: '8' });
  if (hotel) p.set('category_group_code', 'AD5');
  if (near) {
    p.set('x', String(near.lng));
    p.set('y', String(near.lat));
  }
  const r = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?${p}`, {
    headers: { Authorization: `KakaoAK ${KAKAO}` },
    signal: AbortSignal.timeout(5000),
  });
  usage('kakao_local', r.ok);
  if (!r.ok) throw new Error(`kakao ${r.status}`);
  const d = await r.json();
  return (d.documents ?? []).map((f: any) => ({
    name: String(f.place_name),
    addr: String(f.road_address_name || f.address_name || ''),
    lat: Number(f.y),
    lng: Number(f.x),
    cat:
      String(f.category_name ?? '')
        .split(' > ')
        .pop() || undefined,
  }));
}

/** Photon (komoot, OpenStreetMap 기반 · 키 없음). Nominatim 이 클라우드 IP 를 막을 때 씀 */
async function photon(q: string): Promise<Place[]> {
  const p = new URLSearchParams({ q, limit: '8', bbox: '124.5,33.0,131.0,38.7' });
  const r = await fetch(`https://photon.komoot.io/api/?${p}`, {
    headers: { 'User-Agent': 'michikusa-korea/1.0 (travel app place search)' },
    signal: AbortSignal.timeout(7000),
  });
  usage('osm_photon', r.ok);
  if (!r.ok) throw new Error(`photon ${r.status}`);
  const d = await r.json();
  return (d.features ?? [])
    .filter((f: any) => (f.properties?.countrycode ?? 'KR') === 'KR')
    .map((f: any) => {
      const g = f.properties ?? {};
      return {
        name: String(g.name ?? q),
        addr: [g.state, g.city, g.district, g.street, g.housenumber].filter(Boolean).join(' '),
        lat: Number(f.geometry?.coordinates?.[1]),
        lng: Number(f.geometry?.coordinates?.[0]),
        cat: g.osm_value ? String(g.osm_value) : undefined,
      };
    });
}

async function osm(q: string): Promise<Place[]> {
  try {
    return await nominatim(q);
  } catch (e) {
    console.warn(String(e));
    return await photon(q);
  }
}

async function nominatim(q: string): Promise<Place[]> {
  const wait = 1100 - (Date.now() - lastOsm);
  if (wait > 0) await new Promise((res) => setTimeout(res, wait));
  lastOsm = Date.now();
  const p = new URLSearchParams({ q, format: 'jsonv2', countrycodes: 'kr', limit: '8', 'accept-language': 'ko' });
  const r = await fetch(`https://nominatim.openstreetmap.org/search?${p}`, {
    headers: { 'User-Agent': 'michikusa-korea/1.0 (travel app place search)' },
    signal: AbortSignal.timeout(7000),
  });
  usage('osm_nominatim', r.ok);
  if (!r.ok) throw new Error(`nominatim ${r.status}`);
  const d = await r.json();
  return (d ?? []).map((f: any) => {
    const parts = String(f.display_name ?? '').split(', ');
    return {
      name: String(f.name || parts[0] || q),
      addr: parts.slice(1, 4).reverse().join(' '),
      lat: Number(f.lat),
      lng: Number(f.lon),
      cat: f.type ? String(f.type) : undefined,
    };
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: 'bad json' }, 400);
  }
  const q = String(body?.q ?? '')
    .trim()
    .slice(0, 80);
  // 한 글자부터 (민 2026-12-16)
  if (q.length < 1) return json({ ok: true, places: [] });
  const hotel = body?.kind === 'hotel';
  const near = body?.near && Number.isFinite(body.near.lat) && Number.isFinite(body.near.lng) ? body.near : undefined;
  const key = `${KAKAO ? 'k' : 'o'}|${hotel}|${q}|${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ''}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < 600_000) return json({ ok: true, source: KAKAO ? 'kakao' : 'osm', places: hit.v });
  try {
    let places = KAKAO ? await kakao(q, hotel, near) : [];
    if (KAKAO && hotel && !places.length) places = await kakao(q, false, near);
    if (!KAKAO) places = await osm(q);
    cache.set(key, { t: Date.now(), v: places });
    return json({ ok: true, source: KAKAO ? 'kakao' : 'osm', places });
  } catch (e) {
    return json({ ok: false, error: String(e), places: [] });
  }
});
