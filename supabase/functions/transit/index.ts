/**
 * 대중교통 안내 (공공데이터, 무료). 민 2026-12-16: 유료 TMAP/ODsay 대신 공공데이터, 미니 내비 자리에 보여 줘요.
 * 입력 { kind: 'bus' | 'subway', from: {lat, lng}, to?: {lat, lng} }
 *
 * kind 'bus' (전국 TAGO 실시간) 출력 {
 *   ok, stop?: { id, name, no?, dist_m, city },            // 출발지에서 가장 가까운 정류장
 *   to_stop?: { id, name, dist_m },                        // 도착지 근처 정류장 (to 가 있고 직행 버스가 있을 때)
 *   buses: [{ no, route_id, kind?, arr_min, prev_stops, direct, ride_stops? }]  // 곧 오는 버스, 직행 먼저
 * }
 *
 * kind 'subway' (하이브리드, 민 2026-12-16: 실시간 되는 곳은 실시간, 나머지는 시간표) 출력 {
 *   ok, station?: { name, line?, dist_m, city? }, realtime: boolean,
 *   trains: [{ dest, min, line?, msg? }],                   // 실시간일 때 곧 오는 열차 (방향별 앞의 2대)
 *   headway?: { every_min, running, first }                // 실시간이 없을 때 배차 간격 어림
 * }
 *   - 서울: SEOUL_SUBWAY_KEY 가 있으면 서울 열린데이터광장 실시간 도착 (swopenapi), 없으면 시간표
 *   - 그 밖(대구·부산·광주·대전 등): 배차 간격 어림 headway { every_min, running } (TAGO 지하철 시간표 API 폐기됨)
 *   - 가장 가까운 역 찾기: KAKAO_REST_KEY 가 있으면 카카오 로컬(지하철역 카테고리), 없으면 OpenStreetMap Overpass
 *
 * 키 (Supabase → Edge Functions → Secrets): DATA_GO_KR_KEY (공공데이터포털 일반 인증키, Decoding/Encoding 다 돼요),
 *   선택 SEOUL_SUBWAY_KEY (data.seoul.go.kr 실시간 지하철 인증키), 선택 KAKAO_REST_KEY (카카오 REST API 키).
 * 쓰는 API: 버스정류소정보(근처 정류장·경유 노선), 버스도착정보, 버스노선정보(노선 정류장 순서), 지하철정보(역·시간표).
 * 로그인 없이 둘러보기에서도 쓰도록 공개 함수예요 (verify_jwt = false). 결과는 30초 캐시.
 */
const RAW = Deno.env.get('DATA_GO_KR_KEY') ?? '';
const KEY = RAW.includes('%') ? decodeURIComponent(RAW) : RAW;
const BASE = 'https://apis.data.go.kr/1613000';
const SEOUL = Deno.env.get('SEOUL_SUBWAY_KEY') ?? '';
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

type P = { lat: number; lng: number };
type Stop = { id: string; name: string; no?: string; city: string; lat: number; lng: number; dist_m: number };

const cache = new Map<string, { t: number; v: unknown }>();
async function tago(path: string, params: Record<string, string | number>, ttl = 30_000): Promise<any[]> {
  const q = new URLSearchParams({ serviceKey: KEY, _type: 'json', numOfRows: '100', pageNo: '1' });
  for (const [k, v] of Object.entries(params)) q.set(k, String(v));
  const url = `${BASE}/${path}?${q}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < ttl) return hit.v as any[];
  const r = await fetch(url, { signal: AbortSignal.timeout(6000) }).catch((e) => {
    usage('data_go_kr', false);
    throw e;
  });
  const text = await r.text();
  let g: any;
  try {
    g = JSON.parse(text);
  } catch {
    usage('data_go_kr', false);
    throw new Error(`tago ${path.split('/')[1]}: ${text.slice(0, 160)}`);
  }
  const head = g?.response?.header;
  if (head && head.resultCode !== '00') {
    usage('data_go_kr', false);
    throw new Error(`tago ${path.split('/')[1]}: ${head.resultCode} ${head.resultMsg}`);
  }
  usage('data_go_kr', true);
  const item = g?.response?.body?.items?.item;
  const list = item == null ? [] : Array.isArray(item) ? item : [item];
  cache.set(url, { t: Date.now(), v: list });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return list;
}

function meters(a: P, b: P) {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(x)));
}

async function nearStops(p: P): Promise<Stop[]> {
  const list = await tago('BusSttnInfoInqireService/getCrdntPrxmtSttnList', { gpsLati: p.lat, gpsLong: p.lng }, 3600_000);
  return list
    .map((s) => ({
      id: String(s.nodeid),
      name: String(s.nodenm),
      no: s.nodeno != null ? String(s.nodeno) : undefined,
      city: String(s.citycode),
      lat: Number(s.gpslati),
      lng: Number(s.gpslong),
      dist_m: meters(p, { lat: Number(s.gpslati), lng: Number(s.gpslong) }),
    }))
    .sort((a, b) => a.dist_m - b.dist_m)
    // 시 경계 근처는 같은 정류장이 이웃 도시 코드로도 나와요 (대구 22 + 경산 37100 등) → 광역시 코드(짧은 쪽) 하나만
    .filter((s, i, all) => !all.some((o, j) => j !== i && o.name === s.name && o.dist_m - s.dist_m < 40 && (o.city.length < s.city.length || (o.city.length === s.city.length && j < i))));
}

const routesAt = (s: Stop) =>
  tago('BusSttnInfoInqireService/getSttnThrghRouteList', { cityCode: s.city, nodeid: s.id }, 3600_000);
const routeStops = (city: string, routeId: string) =>
  tago('BusRouteInfoInqireService/getRouteAcctoThrghSttnList', { cityCode: city, routeId, numOfRows: 300 }, 3600_000);
const arrivals = (s: Stop) =>
  tago('ArvlInfoInqireService/getSttnAcctoArvlPrearngeInfoList', { cityCode: s.city, nodeId: s.id });

async function busInfo(from: P, to?: P) {
  {
    const fromStops = (await nearStops(from)).slice(0, 3);
    if (!fromStops.length) return { ok: true, buses: [] };

    // 출발 정류장 후보 → 도착 정류장 후보로 같은 노선이 순서대로 지나가면 직행
    let direct: { stop: Stop; toStop: Stop; routeId: string; ride: number }[] = [];
    if (to && isFinite(to.lat) && isFinite(to.lng)) {
      const toStops = (await nearStops(to)).slice(0, 3);
      const [fr, tr] = await Promise.all([Promise.all(fromStops.map(routesAt)), Promise.all(toStops.map(routesAt))]);
      const toIds = new Set(tr.flat().map((r) => String(r.routeid)));
      const cands: { stop: Stop; routeId: string }[] = [];
      fr.forEach((rs, i) =>
        rs.forEach((r) => {
          const id = String(r.routeid);
          if (toIds.has(id) && !cands.some((c) => c.routeId === id)) cands.push({ stop: fromStops[i], routeId: id });
        }),
      );
      const checked = await Promise.all(
        cands.slice(0, 6).map(async (c) => {
          const seq = await routeStops(c.stop.city, c.routeId).catch(() => []);
          const ord = (id: string) => seq.filter((x) => String(x.nodeid) === id).map((x) => Number(x.nodeord));
          const a = ord(c.stop.id);
          let best: { toStop: Stop; ride: number } | null = null;
          for (const ts of toStops)
            for (const oa of a)
              for (const ob of ord(ts.id))
                if (ob > oa && (!best || ob - oa < best.ride)) best = { toStop: ts, ride: ob - oa };
          return best ? { stop: c.stop, routeId: c.routeId, ...best } : null;
        }),
      );
      direct = checked.filter((x): x is NonNullable<typeof x> => !!x);
    }

    // 도착 정보: 직행 버스가 서는 정류장(없으면 가장 가까운 정류장)
    const stop = direct[0]?.stop ?? fromStops[0];
    const arr = await arrivals(stop);
    const ride = new Map(direct.filter((d) => d.stop.id === stop.id).map((d) => [d.routeId, d.ride]));
    const buses = arr
      .map((a) => ({
        no: String(a.routeno),
        route_id: String(a.routeid),
        kind: a.routetp ? String(a.routetp) : undefined,
        arr_min: Math.max(0, Math.round(Number(a.arrtime) / 60)),
        prev_stops: Number(a.arrprevstationcnt),
        direct: ride.has(String(a.routeid)),
        ride_stops: ride.get(String(a.routeid)),
      }))
      .sort((a, b) => Number(b.direct) - Number(a.direct) || a.arr_min - b.arr_min)
      .slice(0, 8);
    const toStop = direct.find((d) => d.stop.id === stop.id)?.toStop;
    return {
      ok: true,
      stop: { id: stop.id, name: stop.name, no: stop.no, dist_m: stop.dist_m, city: stop.city },
      to_stop: toStop ? { id: toStop.id, name: toStop.name, dist_m: meters(to!, toStop) } : undefined,
      direct_routes: direct.length,
      buses,
    };
  }
}

// ---------- 지하철 ----------
type Station = { name: string; line?: string; lat: number; lng: number; dist_m: number; seoul: boolean };
const bare = (n: string) => n.replace(/\s*\(.*?\)\s*/g, '').replace(/\s+\S*선$/, '').replace(/역$/, '').trim();

async function nearStation(p: P): Promise<Station | null> {
  if (KAKAO) {
    const q = new URLSearchParams({ category_group_code: 'SW8', x: String(p.lng), y: String(p.lat), radius: '1500', sort: 'distance' });
    const r = await fetch(`https://dapi.kakao.com/v2/local/search/category.json?${q}`, {
      headers: { Authorization: `KakaoAK ${KAKAO}` },
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    usage('kakao_local', !!r && r.ok);
    const d = r && r.ok ? await r.json() : null;
    const f = d?.documents?.[0];
    if (f) {
      const lat = Number(f.y), lng = Number(f.x);
      return {
        name: bare(String(f.place_name).replace(/역\s.*$/, '역')),
        line: String(f.place_name).split(' ').slice(1).join(' ') || undefined,
        lat, lng, dist_m: Number(f.distance) || meters(p, { lat, lng }),
        seoul: String(f.address_name ?? '').startsWith('서울'),
      };
    }
  }
  const ql = `[out:json][timeout:8];nwr(around:1500,${p.lat},${p.lng})[railway=station][station=subway];out tags center 20;`;
  let d: any = null;
  for (const host of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
    const r = await fetch(host, {
      method: 'POST',
      headers: { 'User-Agent': 'michikusa-transit/1.0 (travel app)', Accept: 'application/json' },
      body: new URLSearchParams({ data: ql }),
      signal: AbortSignal.timeout(9000),
    }).catch((e) => {
      console.warn('overpass', host, String(e));
      return null;
    });
    if (r && r.ok) {
      d = await r.json().catch(() => null);
      if (d) break;
    } else if (r) console.warn('overpass', host, r.status, (await r.text()).slice(0, 120));
  }
  const pos = (e: any) => ({ lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon });
  const els = (d?.elements ?? [])
    .filter((e: any) => pos(e).lat != null)
    .map((e: any) => ({ e, dist: meters(p, pos(e)) }))
    .sort((a: any, b: any) => a.dist - b.dist);
  const e = els[0]?.e;
  if (!e) return null;
  const name = bare(e.tags?.['name:ko'] ?? e.tags?.name ?? '');
  // 서울 대략 범위 (실시간 API 는 수도권 전철 전체를 다뤄요)
  const seoul = p.lat > 37.2 && p.lat < 37.9 && p.lng > 126.6 && p.lng < 127.3;
  const q = pos(e);
  return { name, line: e.tags?.line ?? undefined, lat: q.lat, lng: q.lng, dist_m: els[0].dist, seoul };
}

async function seoulRealtime(st: Station) {
  const url = `http://swopenapi.seoul.go.kr/api/subway/${encodeURIComponent(SEOUL)}/json/realtimeStationArrival/0/12/${encodeURIComponent(st.name)}`;
  const g = await fetch(url, { signal: AbortSignal.timeout(6000) }).then((r) => r.json()).catch((e) => {
    usage('seoul_subway', false);
    throw e;
  });
  usage('seoul_subway', true);
  const list: any[] = g?.realtimeArrivalList ?? [];
  if (!list.length) throw new Error(`seoul: ${g?.errorMessage?.message ?? g?.message ?? 'no data'}`);
  return list
    .map((a) => ({
      dest: String(a.trainLineNm ?? '').split(' - ')[0].replace(/행$/, ''),
      min: Math.max(0, Math.round(Number(a.barvlDt ?? 0) / 60)),
      msg: a.arvlMsg2 ? String(a.arvlMsg2) : undefined,
      dir: String(a.updnLine ?? ''),
    }))
    .sort((a, b) => a.min - b.min);
}

function kstNow() {
  const k = new Date(Date.now() + 9 * 3600_000);
  return { day: k.getUTCDay(), sec: k.getUTCHours() * 3600 + k.getUTCMinutes() * 60 + k.getUTCSeconds() };
}

/**
 * 실시간이 없는 도시: 배차 간격으로 다음 열차를 어림해요 (TAGO 지하철 시간표 API 는 폐기됨, 2026-12 확인).
 * 대구교통공사 열차시각표 파일을 받아 오면 subway_times 표로 바꿀 자리예요.
 * 간격(분): 출근·퇴근 시간 / 낮 / 밤. 첫차·막차는 대략값.
 */
const HEADWAY: Record<string, { peak: number; day: number; night: number; first: number; last: number }> = {
  대구: { peak: 5, day: 8, night: 10, first: 5 * 60 + 30, last: 24 * 60 },
  부산: { peak: 5, day: 7, night: 10, first: 5 * 60 + 30, last: 24 * 60 + 30 },
  광주: { peak: 6, day: 10, night: 13, first: 5 * 60 + 30, last: 24 * 60 },
  대전: { peak: 5, day: 8, night: 10, first: 5 * 60 + 30, last: 24 * 60 },
  서울: { peak: 3, day: 6, night: 8, first: 5 * 60 + 30, last: 24 * 60 + 30 },
};
function estimate(city: string) {
  const h = HEADWAY[city];
  if (!h) return null;
  const { day, sec } = kstNow();
  let m = Math.floor(sec / 60);
  if (m < 4 * 60) m += 24 * 60; // 새벽 0~4시는 전날 운행으로
  if (m < h.first || m > h.last) return { running: false, every: 0, first: h.first };
  const weekday = day >= 1 && day <= 5;
  const peak = weekday && ((m >= 7 * 60 && m < 9 * 60) || (m >= 18 * 60 && m < 20 * 60));
  const every = peak ? h.peak : m >= 21 * 60 ? h.night : h.day;
  return { running: true, every, first: h.first };
}

/** 역 좌표로 도시 이름 (TAGO 노선 이름과 맞추기용) */
function cityOf(st: Station) {
  if (st.seoul) return '서울';
  const { lat, lng } = st;
  if (lat > 35.75 && lat < 36.05 && lng > 128.4 && lng < 128.8) return '대구';
  if (lat > 35.0 && lat < 35.4 && lng > 128.8 && lng < 129.3) return '부산';
  if (lat > 35.05 && lat < 35.25 && lng > 126.7 && lng < 127.0) return '광주';
  if (lat > 36.2 && lat < 36.5 && lng > 127.25 && lng < 127.5) return '대전';
  return '';
}

async function subwayInfo(from: P) {
  const st = await nearStation(from);
  if (!st || !st.name) return { ok: true, realtime: false, trains: [] };
  const station = { name: st.name, line: st.line, dist_m: st.dist_m };
  if (st.seoul && SEOUL) {
    try {
      const all = await seoulRealtime(st);
      const seen = new Map<string, number>();
      const trains = all.filter((t) => {
        const n = (seen.get(t.dest) ?? 0) + 1;
        seen.set(t.dest, n);
        return n <= 2;
      });
      return { ok: true, station, realtime: true, trains: trains.slice(0, 6) };
    } catch (e) {
      console.warn('subway realtime fallback:', String(e));
    }
  }
  const est = estimate(cityOf(st));
  return {
    ok: true,
    station,
    realtime: false,
    trains: [],
    // 실시간이 없을 때: 배차 간격 어림 (running=false 면 운행 시간 아님)
    headway: est ? { every_min: est.every, running: est.running, first: `${Math.floor(est.first / 60)}:${String(est.first % 60).padStart(2, '0')}` } : undefined,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { kind = 'bus', from, to } = (await req.json()) as { kind?: 'bus' | 'subway'; from?: P; to?: P };
    if (!from || !isFinite(from.lat) || !isFinite(from.lng)) return json({ ok: false, error: 'from required' }, 400);
    if (kind === 'subway') return json(await subwayInfo(from));
    if (!KEY) return json({ ok: false, error: 'DATA_GO_KR_KEY not set', buses: [] });
    return json(await busInfo(from, to));
  } catch (e) {
    console.error('transit:', e);
    return json({ ok: false, error: String((e as Error)?.message ?? e), buses: [], trains: [] });
  }
});
