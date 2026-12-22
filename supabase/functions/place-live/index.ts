/**
 * 장소 상세 "실시간 외부 정보 카드" (네이버 지역검색). 민 2026-12-22.
 * 공개 함수 (verify_jwt = false). 아무것도 저장·캐시하지 않아요 (응답 Cache-Control: no-store).
 *
 * 입력 POST { name: string, lat: number, lng: number, area?: string, nearby?: 'meal'|'cafe'|'conv'|'pharmacy'|'atm' }
 *   - name/lat/lng 는 우리 공공데이터 값, area 는 "명동" 같은 동네 이름(근처 검색용, 없으면 name).
 * 출력 { ok: true, place?: Place, nearby?: Place[] }   (매칭 안 되면 place 없음 → 앱은 카드를 만들지 않음)
 *   Place = { name, category, road, addr, link, lat, lng, dist }  — 네이버 원문 그대로(태그·엔티티만 정리).
 *   실패: { ok: false, error: 'rate' | 'quota' | 'upstream' | 'bad_request' }
 *
 * 약관(요약 수준, 변호사 검토 아님): 네이버 API HUB 약관 7.3③ 복제·저장(캐시 포함)·가공 금지, 특약 2.1 결과 독립 노출.
 *   → DB·캐시 저장 없음, 번역·요약 없음, 일치 판정은 그 요청 안에서만 쓰고 버려요. 키는 서버에만 있어요.
 * 키: NAVER_APIHUB_KEY_ID / NAVER_APIHUB_KEY (Supabase Edge Function Secrets).
 */
const KEY_ID = Deno.env.get('NAVER_APIHUB_KEY_ID') ?? '';
const KEY = Deno.env.get('NAVER_APIHUB_KEY') ?? '';
const ENDPOINT = 'https://naverapihub.apigw.ntruss.com/search/v1/local';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

// ── 호출 한도 (인스턴스 메모리의 횟수만, 네이버 값 저장 아님) ──
const DAILY_CAP = 3000; // 네이버 호출 상한(하루). 넘으면 앱은 카드를 접어요.
const PER_IP_PER_MIN = 20;
let day = '';
let used = 0;
const hits = new Map<string, number[]>();
function allow(ip: string): 'ok' | 'rate' | 'quota' {
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  if (day !== today) {
    day = today;
    used = 0;
  }
  if (used >= DAILY_CAP) return 'quota';
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (arr.length >= PER_IP_PER_MIN) return 'rate';
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return 'ok';
}

type Place = { name: string; category: string; road: string; addr: string; link: string; lat: number; lng: number; dist: number };

const decode = (s: string) =>
  s
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .trim();

function meters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const norm = (s: string) => s.toLowerCase().replace(/[\s·・\-_().,'"]/g, '').replace(/(본점|지점|점)$/, '');
function bigrams(s: string) {
  const out = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
  return out;
}
/** 이름 유사도 0~1 (한쪽이 다른 쪽을 포함하면 높게) */
function similarity(a: string, b: string) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) return Math.min(x.length, y.length) >= 3 ? 0.9 : 0.5;
  const A = bigrams(x);
  const B = bigrams(y);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}

async function search(query: string, sort: 'random' | 'comment'): Promise<Place[]> {
  used++;
  const r = await fetch(`${ENDPOINT}?${new URLSearchParams({ query, display: '5', sort })}`, {
    headers: { 'X-NCP-APIGW-API-KEY-ID': KEY_ID, 'X-NCP-APIGW-API-KEY': KEY },
    signal: AbortSignal.timeout(3000),
  });
  if (!r.ok) throw new Error(`naver ${r.status}`);
  const d = await r.json();
  return (d.items ?? []).map((it: any) => ({
    name: decode(String(it.title ?? '')),
    category: decode(String(it.category ?? '')),
    road: decode(String(it.roadAddress ?? '')),
    addr: decode(String(it.address ?? '')),
    link: String(it.link ?? ''),
    lng: Number(it.mapx) / 1e7,
    lat: Number(it.mapy) / 1e7,
    dist: 0,
  }));
}

const NEARBY_WORD: Record<string, string> = { meal: '맛집', cafe: '카페', conv: '편의점', pharmacy: '약국', atm: 'ATM' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json({ ok: false, error: 'bad_request' }, 405);
  if (!KEY_ID || !KEY) return json({ ok: false, error: 'upstream' }, 503);

  let b: any;
  try {
    b = await req.json();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  const name = String(b?.name ?? '').trim();
  const lat = Number(b?.lat);
  const lng = Number(b?.lng);
  const area = String(b?.area ?? '').trim().slice(0, 30);
  const nearby = typeof b?.nearby === 'string' && b.nearby in NEARBY_WORD ? (b.nearby as string) : undefined;
  if (!name || name.length > 60 || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return json({ ok: false, error: 'bad_request' }, 400);
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'anon';
  const gate = allow(ip);
  if (gate !== 'ok') return json({ ok: false, error: gate }, 429);

  try {
    // 1) 같은 가게 찾기: 이름 유사도 ≥ 0.6 이고 우리 좌표 100m 안일 때만 (판정은 이 요청 안에서만 쓰고 버림)
    const cands = await search(area && !name.includes(area) ? `${area} ${name}` : name, 'random');
    let place: Place | undefined;
    let best = 0;
    for (const c of cands) {
      const dist = Math.round(meters(lat, lng, c.lat, c.lng));
      const sim = similarity(name, c.name);
      if (dist <= 100 && sim >= 0.6 && sim > best) {
        best = sim;
        place = { ...c, dist };
      }
    }

    // 2) 근처 더 보기 (선택): 네이버 상위 5곳 중 우리 좌표 600m 안만, 자기 자신은 제외
    let near: Place[] | undefined;
    if (nearby) {
      const list = await search(`${area || name} ${NEARBY_WORD[nearby]}`, 'comment');
      near = list
        .map((c) => ({ ...c, dist: Math.round(meters(lat, lng, c.lat, c.lng)) }))
        .filter((c) => c.dist <= 600 && similarity(name, c.name) < 0.9)
        .sort((a, c) => a.dist - c.dist);
    }
    return json({ ok: true, ...(place ? { place } : {}), ...(near ? { nearby: near } : {}) });
  } catch {
    return json({ ok: false, error: 'upstream' }, 502);
  }
});
