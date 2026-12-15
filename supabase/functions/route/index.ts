/**
 * 길찾기: 두 곳 사이 대중교통/도보 경로 → 미니 내비 단계로.
 * 입력 { from: {lat, lng, name?}, to: {lat, lng, name?}, mode?: 'transit' | 'walk' }
 * 출력 { total_min, legs: [{ mode: 'walk'|'bus'|'subway', minutes, distance_m, line?, from?, to?, stops?, steps?: string[] }] }
 * 키: secrets 에 TMAP_APP_KEY (SK open API) 또는 ODSAY_API_KEY. 둘 다 있으면 TMAP 먼저.
 */
import { handle, json } from '../_shared/http.ts';

type P = { lat: number; lng: number; name?: string };
type Leg = {
  mode: 'walk' | 'bus' | 'subway';
  minutes: number;
  distance_m: number;
  line?: string;
  from?: string;
  to?: string;
  stops?: number;
  steps?: string[];
};

const TMAP = Deno.env.get('TMAP_APP_KEY');
const ODSAY = Deno.env.get('ODSAY_API_KEY');
const min = (sec: number) => Math.max(1, Math.round(sec / 60));

async function tmapWalk(a: P, b: P) {
  const r = await fetch('https://apis.openapi.sk.com/tmap/routes/pedestrian?version=1', {
    method: 'POST',
    headers: { appKey: TMAP!, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      startX: a.lng,
      startY: a.lat,
      endX: b.lng,
      endY: b.lat,
      startName: a.name ?? 'start',
      endName: b.name ?? 'end',
    }),
  });
  const g = await r.json();
  const f = g.features ?? [];
  const p = f[0]?.properties ?? {};
  const steps = f.map((x: any) => x.properties?.description).filter((d?: string) => !!d && d.trim() !== '');
  const leg: Leg = { mode: 'walk', minutes: min(p.totalTime ?? 0), distance_m: p.totalDistance ?? 0, steps };
  return { total_min: leg.minutes, legs: [leg] };
}

async function tmapTransit(a: P, b: P) {
  const r = await fetch('https://apis.openapi.sk.com/transit/routes', {
    method: 'POST',
    headers: { appKey: TMAP!, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ startX: a.lng, startY: a.lat, endX: b.lng, endY: b.lat, count: 1, lang: 0, format: 'json' }),
  });
  const g = await r.json();
  const it = g.metaData?.plan?.itineraries?.[0];
  if (!it) return null;
  const legs: Leg[] = (it.legs ?? []).map((l: any) => ({
    mode: l.mode === 'WALK' ? 'walk' : l.mode === 'SUBWAY' ? 'subway' : 'bus',
    minutes: min(l.sectionTime ?? 0),
    distance_m: l.distance ?? 0,
    line: l.route,
    from: l.start?.name,
    to: l.end?.name,
    stops: l.passStopList?.stationList ? l.passStopList.stationList.length - 1 : undefined,
    steps: l.steps?.map((s: any) => s.description).filter(Boolean),
  }));
  return { total_min: min(it.totalTime ?? 0), legs };
}

async function odsayTransit(a: P, b: P) {
  const q = new URLSearchParams({ SX: `${a.lng}`, SY: `${a.lat}`, EX: `${b.lng}`, EY: `${b.lat}`, apiKey: ODSAY! });
  const g = await (await fetch(`https://api.odsay.com/v1/api/searchPubTransPathT?${q}`)).json();
  const path = g.result?.path?.[0];
  if (!path) return null;
  const legs: Leg[] = (path.subPath ?? []).map((s: any) => ({
    mode: s.trafficType === 1 ? 'subway' : s.trafficType === 2 ? 'bus' : 'walk',
    minutes: s.sectionTime ?? 0,
    distance_m: s.distance ?? 0,
    line: s.lane?.[0]?.name ?? s.lane?.[0]?.busNo,
    from: s.startName,
    to: s.endName,
    stops: s.stationCount,
  }));
  return { total_min: path.info?.totalTime ?? legs.reduce((t, l) => t + l.minutes, 0), legs };
}

handle(async (req) => {
  const { from, to, mode } = await req.json();
  if (!from?.lat || !to?.lat) return json({ error: 'from/to required' }, 400);
  if (!TMAP && !ODSAY) return json({ error: 'no route key (TMAP_APP_KEY or ODSAY_API_KEY)' }, 501);
  if (mode === 'walk' && TMAP) return json(await tmapWalk(from, to));
  const r = (TMAP && (await tmapTransit(from, to))) || (ODSAY && (await odsayTransit(from, to)));
  if (r) return json(r);
  return TMAP ? json(await tmapWalk(from, to)) : json({ error: 'no route' }, 404);
});
