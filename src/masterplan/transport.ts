/**
 * 정보 모듈의 교통정보 (민 2026-12-25): 도시 사이 기차·버스와 공항에서 시내까지 걸리는 시간.
 * 시간표는 때마다 바뀌어서 숫자만 따로 떼어 두고, 관리자 사이트 "정보 모듈"에서 새 버전으로 바꿔 넣어요.
 * 여기 있는 기본값은 2026-12-25 시간표를 모두 읽어서 계산한 값이에요 (받은 것이 없을 때 써요).
 *
 * total = 역·터미널·공항에 도착해서 내릴 때까지. 기다리는 시간과 타는 준비(10분)가 들어 있어요.
 * 역까지 가는 시간과 내려서 가는 시간은 숙소·장소 위치에 따라 달라서 엔진이 거리로 따로 재요.
 */
import type { Leg, Minutes, TravelMode } from '../engine/types';

export type LL = [number, number];
export interface Stop {
  city: string;
  name: string;
  geo: LL;
}
/** 타고 내리는 곳 */
export const STOPS: Record<string, Stop> = {
  seoul: { city: 'seoul', name: '서울역', geo: [126.9707, 37.5547] },
  suseo: { city: 'seoul', name: '수서역', geo: [127.1018, 37.4874] },
  busan: { city: 'busan', name: '부산역', geo: [129.0415, 35.1151] },
  daegu: { city: 'daegu', name: '동대구역', geo: [128.6286, 35.8794] },
  gyeongju: { city: 'gyeongju', name: '경주역', geo: [129.139, 35.7985] },
  busGyeongju: { city: 'gyeongju', name: '경주시외버스터미널', geo: [129.2057, 35.8396] },
  busDaegu: { city: 'daegu', name: '동대구터미널', geo: [128.629, 35.8775] },
  busNopo: { city: 'busan', name: '부산종합버스터미널', geo: [129.0949, 35.2846] },
  busSasang: { city: 'busan', name: '부산서부버스터미널', geo: [128.9826, 35.164] },
  busHaeundae: { city: 'busan', name: '해운대시외버스정류소', geo: [129.1587, 35.1635] },
  hongdae: { city: 'seoul', name: '홍대입구역', geo: [126.9245, 37.557] },
  sinnonhyeon: { city: 'seoul', name: '신논현역', geo: [127.0253, 37.5045] },
  myeongdong: { city: 'seoul', name: '명동', geo: [126.985, 37.561] },
  gangnam: { city: 'seoul', name: '강남역', geo: [127.0276, 37.4979] },
  jamsil: { city: 'seoul', name: '잠실', geo: [127.1001, 37.5133] },
  sasang: { city: 'busan', name: '사상역', geo: [128.9846, 35.1623] },
  seomyeon: { city: 'busan', name: '서면역', geo: [129.0592, 35.1577] },
  nampo: { city: 'busan', name: '남포역', geo: [129.0345, 35.0979] },
  haeundae: { city: 'busan', name: '해운대역', geo: [129.1586, 35.1637] },
  daeguAirport: { city: 'daegu', name: '대구공항 버스정류장', geo: [128.6589, 35.8941] },
};
/** 어디로 갈지 모를 때 보는 시내 한가운데 */
const CENTER: Record<string, LL> = {
  seoul: STOPS.myeongdong.geo,
  busan: STOPS.seomyeon.geo,
  daegu: [128.594, 35.869],
  gyeongju: [129.2119, 35.8373],
};

export interface Hop {
  from: string;
  to: string;
  by: 'train' | 'bus';
  /** 타는 시간 (가운데값, 분) */
  ride: Minutes;
  /** 낮에 몇 분마다 있는지 */
  every: Minutes;
  /** 하루 편수 */
  runs: number;
  total: Minutes;
}
export interface AirWay {
  /** 공항 (ICN · GMP · PUS · TAE) */
  code: string;
  to: string;
  by: 'subway' | 'bus';
  ride: Minutes;
  total: Minutes;
}
export interface TransportInfo {
  /** 시간표 날짜 (YYYY-MM-DD) */
  asOf: string;
  hops: Hop[];
  air: AirWay[];
}

const hop = (from: string, to: string, by: Hop['by'], ride: number, every: number, runs: number, total: number): Hop => ({ from, to, by, ride, every, runs, total });
const air = (code: string, to: string, by: AirWay['by'], ride: number, total: number): AirWay => ({ code, to, by, ride, total });

/** 기차·시외버스: 그날 모든 편의 출발·도착 시각에서 계산. 공항: 공항공사·서울관광재단·부산김해경전철 안내에서 계산 */
export const DEFAULT_TRANSPORT: TransportInfo = {
  asOf: '2026-12-25',
  hops: [
    hop('seoul', 'busan', 'train', 163, 16, 64, 183),
    hop('seoul', 'daegu', 'train', 113, 13, 84, 129),
    hop('seoul', 'gyeongju', 'train', 133, 29, 32, 165),
    hop('suseo', 'busan', 'train', 156, 25, 40, 176),
    hop('suseo', 'daegu', 'train', 104, 25, 40, 126),
    hop('suseo', 'gyeongju', 'train', 125, 51, 20, 160),
    hop('daegu', 'busan', 'train', 47, 11, 101, 65),
    hop('daegu', 'gyeongju', 'train', 17, 22, 47, 39),
    hop('busan', 'gyeongju', 'train', 33, 24, 42, 56),
    hop('busGyeongju', 'busNopo', 'bus', 51, 18, 50, 66),
    hop('busGyeongju', 'busSasang', 'bus', 67, 40, 20, 97),
    hop('busGyeongju', 'busHaeundae', 'bus', 71, 60, 15, 106),
    hop('busGyeongju', 'busDaegu', 'bus', 56, 20, 42, 76),
  ],
  air: [
    air('ICN', 'hongdae', 'subway', 51, 61),
    air('ICN', 'seoul', 'subway', 59, 69),
    air('ICN', 'myeongdong', 'bus', 80, 90),
    air('ICN', 'gangnam', 'bus', 80, 90),
    air('ICN', 'jamsil', 'bus', 90, 100),
    air('GMP', 'hongdae', 'subway', 14, 28),
    air('GMP', 'seoul', 'subway', 22, 36),
    air('GMP', 'sinnonhyeon', 'subway', 30, 44),
    air('PUS', 'sasang', 'subway', 7, 18),
    air('PUS', 'seomyeon', 'subway', 26, 36),
    air('PUS', 'nampo', 'subway', 42, 52),
    air('PUS', 'haeundae', 'subway', 51, 61),
    air('PUS', 'busGyeongju', 'bus', 60, 105),
    air('PUS', 'busDaegu', 'bus', 81, 106),
    air('TAE', 'daeguAirport', 'bus', 0, 8),
  ],
};

/** 공항 위치 (택시로 먼 길을 갈 때 거리로 재요) */
const AIR_GEO: Record<string, LL> = { ICN: [126.4407, 37.4602], GMP: [126.7942, 37.5587], PUS: [128.9382, 35.1795], TAE: [128.6589, 35.8941] };
const km = (a: LL, b: LL) => {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b[1] - a[1]) / 2) ** 2 + Math.cos(r(a[1])) * Math.cos(r(b[1])) * Math.sin(r(b[0] - a[0]) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
/** 고속도로로 가는 먼 택시 길: 타기까지 10분 + 직선 1km 에 1.05분 (인천공항↔명동 50분 안내에 맞춘 값) */
const FAR_TAXI = 25;
const farTaxi = (d: number): Leg => ({ mode: 'taxi', minutes: Math.round(10 + d * 1.05) });

/** 한 번의 긴 이동: 떠나는 곳에서 내리는 곳까지 (leg) 와, 내리는 곳에서 갈 곳까지 (after) */
export interface Ride {
  leg: Leg;
  /** 내리는 곳. 택시는 갈 곳까지 바로 가요 */
  at: LL;
  after: Minutes;
}
/** 도시 안에서 두 곳 사이를 가는 분 (엔진의 이동 규칙) */
type Local = (a: LL, b: LL) => Minutes;

const whole = (r: Ride) => r.leg.minutes + r.after;
const quickest = (all: Ride[]): Ride | undefined => (all.length ? all.reduce((a, b) => (whole(b) < whole(a) ? b : a)) : undefined);
const legOf = (by: TravelMode, minutes: Minutes, coach = by === 'bus'): Leg => ({ mode: by, minutes, ...(by === 'train' ? { art: 'train' } : coach ? { art: 'limo' } : {}) });

/** 도시 사이: 숙소·장소에서 가까운 역과 터미널을 다 견줘서 문에서 문까지 가장 빠른 길을 골라요. 자료가 없는 길이면 undefined */
export function cityRide(info: TransportInfo, a: string, b: string, from: LL | undefined, to: LL | undefined, local: Local): Ride | undefined {
  const out: Ride[] = [];
  for (const h of info.hops) {
    let s = STOPS[h.from];
    let e = STOPS[h.to];
    if (s?.city === b && e?.city === a) [s, e] = [e, s];
    if (s?.city !== a || e?.city !== b) continue;
    out.push({ leg: legOf(h.by, local(from ?? CENTER[a] ?? s.geo, s.geo) + h.total), at: e.geo, after: local(e.geo, to ?? CENTER[b] ?? e.geo) });
  }
  return quickest(out);
}

/** 공항에서 도시로. 다른 도시면 바로 가는 버스와, 공항 도시의 역에서 갈아타는 길을 견줘요. 도시에서 공항으로 갈 때도 같은 값이에요 */
export function airRide(info: TransportInfo, code: string, city: string, to: LL | undefined, local: Local, taxi = false): Ride | undefined {
  const goal = to ?? CENTER[city];
  const out: Ride[] = [];
  const g = AIR_GEO[code];
  if (taxi && g && goal) {
    const d = km(g, goal);
    out.push({ leg: d > FAR_TAXI ? farTaxi(d) : { mode: 'taxi', minutes: local(g, goal) }, at: goal, after: 0 });
    // 택시로 100km 넘게 가지는 않아요 (기차를 타요)
    if (d <= 100) return out[0];
    out.pop();
  }
  for (const w of info.air) {
    const s = w.code === code ? STOPS[w.to] : undefined;
    if (!s) continue;
    if (s.city === city) out.push({ leg: legOf(w.by, w.total, w.ride > 0 && w.by === 'bus'), at: s.geo, after: goal ? local(s.geo, goal) : 0 });
    else {
      const r = cityRide(info, s.city, city, s.geo, to, local);
      if (r) out.push({ ...r, leg: { ...r.leg, minutes: r.leg.minutes + w.total } });
    }
  }
  return quickest(out);
}

/** 관리자 사이트와 서버에서 쓰는 검사: 엔진이 깨지지 않는 모양인지. 괜찮으면 null */
export function checkTransport(x: unknown): string | null {
  const p = x as TransportInfo;
  const n = (v: unknown, a: number, b: number) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
  if (!p || typeof p !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(p.asOf ?? '')) return '시간표 날짜가 없어요';
  if (!Array.isArray(p.hops) || !p.hops.length || !Array.isArray(p.air) || !p.air.length) return '교통 자료가 비어 있어요';
  for (const h of p.hops)
    if (!STOPS[h?.from] || !STOPS[h?.to] || !['train', 'bus'].includes(h.by) || !n(h.ride, 5, 400) || !n(h.total, h.ride, 600)) return `교통 자료를 확인해 주세요: ${STOPS[h?.from]?.name ?? h?.from} → ${STOPS[h?.to]?.name ?? h?.to}`;
  for (const w of p.air) if (!AIR_GEO[w?.code] || !STOPS[w?.to] || !['subway', 'bus'].includes(w.by) || !n(w.ride, 0, 400) || !n(w.total, w.ride, 600)) return `공항 자료를 확인해 주세요: ${w?.code} → ${STOPS[w?.to]?.name ?? w?.to}`;
  return null;
}
