/**
 * 정보 모듈의 교통정보 (민 2026-12-25): 도시 사이 기차·버스와 공항에서 시내까지 걸리는 시간.
 * 시간표는 때마다 바뀌어서 숫자만 따로 떼어 두고, 관리자 사이트 "정보 모듈"에서 새 버전으로 바꿔 넣어요.
 * 여기 있는 기본값은 2026-12-25 시간표를 모두 읽어서 계산한 값이에요 (받은 것이 없을 때 써요).
 *
 * total = 역·터미널·공항에 도착해서 내릴 때까지. 기다리는 시간과 타는 준비(10분)가 들어 있어요.
 * 역까지 가는 시간과 내려서 가는 시간은 숙소·장소 위치에 따라 달라서 엔진이 거리로 따로 재요.
 */
import type { Leg, Minutes, TravelMode } from '../engine/types';
import { ROAD } from './road';
import { transitOf, type Transit } from './transit';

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
  jeju: [126.5219, 33.5113],
  gyeonggi: [127.0142, 37.2851],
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
/** 도시 안에서 이동하는 시간 */
export interface CityMove {
  /** 택시: [잡고 타고 내리는 분, 직선 1km 에 더 걸리는 분] */
  taxi: [number, number];
  /** 9시부터 21시까지 한 시간마다 길이 평소의 몇 배 걸리는지: [월~목, 금, 토, 일·공휴일] */
  busy?: number[][];
  /** 버스: [걷고 기다리는 분, 직선 1km 에 더 걸리는 분, 급행버스를 타는 거리(km). 그 뒤로는 1km 에 절반만 더 걸려요]. 지하철은 역 사이 시간표(rail.ts)를 써요 */
  bus?: [number, number, number?];
}
export interface TransportInfo {
  /** 시간표 날짜 (YYYY-MM-DD) */
  asOf: string;
  hops: Hop[];
  air: AirWay[];
  /** 도시마다 도시 안 이동 시간. 없는 도시는 엔진 설정의 값을 써요 */
  local?: Record<string, CityMove>;
}

/** 이 도시, 이 날의 이동 값. at(시각) = 그 시각에 길이 몇 배 걸리는지 (택시) */
export interface Moves {
  taxi: [number, number];
  at: (t: Minutes) => number;
  /** 차로 갈 때 막히는 길 (서울) */
  road?: Road;
  /** 지하철과 버스 */
  transit?: Transit;
}
/** kind: 0 월~목 · 1 금 · 2 토 · 3 일요일과 공휴일 */
export function movesOf(info: TransportInfo, city: string, kind: number, walkMinPerKm = 18.6): Moves | undefined {
  const m = info.local?.[city];
  if (!m) return undefined;
  const row = m.busy?.[kind];
  const at = row ? (t: Minutes) => row[hourIx(t, row.length)] : () => 1;
  return {
    taxi: m.taxi,
    at,
    ...(ROAD[city] && m.busy ? { road: roadOf(city, m.busy, kind) } : {}),
    ...(m.bus ? { transit: transitOf(city, m.bus, walkMinPerKm, kind) } : {}),
  };
}
const hourIx = (t: Minutes, n: number) => Math.max(0, Math.min(n - 1, Math.floor(t / 60) - 9));

/** 차로 가는 길: 동네마다 막히는 정도가 다른 도시 (road.ts) */
export interface Road {
  /** 가까운 동네 번호 (3km 안에 없으면 -1 이라 거리로만 재요) */
  zone(p: LL): number;
  /** 요일 묶음과 시각을 합친 번호 */
  key(t: Minutes): number;
  /** 직선 1km 에 걸리는 분 */
  pace(a: number, b: number, key: number): number;
}
/** 잡고, 타고, 내리는 시간 · 공개된 길 이름별 속도로 잰 시간에 맞춘 배수 */
export const ROAD_FIT = { get: 6.5, by: 1.06 };
const zoneMemo = new Map<string, WeakMap<LL, number>>();
function roadOf(city: string, busy: number[][], kind: number): Road {
  const { at, m } = ROAD[city];
  const n = at.length;
  let memo = zoneMemo.get(city);
  if (!memo) zoneMemo.set(city, (memo = new WeakMap()));
  const slotOf = (k: number, h: number) => (h >= 11 ? 3 : k >= 2 ? 2 : h >= 8 ? 1 : 0);
  // 표는 네 때의 평균이라, 그 안에서 시각마다 다른 만큼은 도시 전체의 시간대 값으로 맞춰요
  const mean = [0, 1, 2, 3].map((s) => {
    const v = (s === 2 ? busy[2] : busy[0]).filter((_, h) => slotOf(s === 2 ? 2 : 0, h) === s);
    return v.reduce((a, x) => a + x, 0) / Math.max(1, v.length);
  });
  return {
    zone: (p) => {
      let z = memo!.get(p);
      if (z === undefined) {
        z = -1;
        let best = 9;
        for (let i = 0; i < n; i++) {
          const x = (at[i][0] - p[0]) * 88.1;
          const y = (at[i][1] - p[1]) * 111.19;
          const d = x * x + y * y;
          if (d < best) [best, z] = [d, i];
        }
        memo!.set(p, z);
      }
      return z;
    },
    key: (t) => kind * 13 + hourIx(t, 13),
    pace: (a, b, key) => {
      const k = Math.floor(key / 13);
      const h = key % 13;
      const s = slotOf(k, h);
      return ((m[s].charCodeAt(a * n + b) - 48) / 10) * ROAD_FIT.by * (busy[k][h] / mean[s]);
    },
  };
}
/** 택시로 걸리는 분 (d: 직선거리 km) */
export const taxiMin = (moves: Moves, a: LL, b: LL, d: number, t: Minutes): number => {
  const r = moves.road;
  const x = r ? r.zone(a) : -1;
  const y = r ? r.zone(b) : -1;
  return Math.round(x >= 0 && y >= 0 ? ROAD_FIT.get + d * r!.pace(x, y, r!.key(t)) : moves.taxi[0] + d * moves.taxi[1] * moves.at(t));
};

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
  // 공개된 도로 속도로 도시마다 84개 길을 다시 재서 맞춘 값 (서울 2026-11 · 부산 2026-07~11 월말 · 대구 2026-08 · 경주는 하루 한 때).
  // 실제 택시 기록과 견준 것은 아니에요. 부산 일요일은 자료가 없어서 평소와 같게 둬요
  local: {
    seoul: {
      taxi: [10, 3.1],
      bus: [14.8, 5.66],
      busy: [
        [1, 0.98, 0.98, 0.96, 0.98, 1.02, 1.07, 1.12, 1.17, 1.2, 1.03, 0.89, 0.84],
        [0.96, 0.97, 0.98, 0.99, 1, 1.07, 1.11, 1.16, 1.25, 1.28, 1.08, 0.91, 0.86],
        [0.83, 0.91, 0.98, 1, 1.03, 1.08, 1.12, 1.18, 1.24, 1.14, 0.98, 0.9, 0.85],
        [0.76, 0.81, 0.85, 0.87, 0.91, 0.95, 0.98, 0.99, 0.99, 0.94, 0.85, 0.81, 0.78],
      ],
    },
    busan: {
      taxi: [7, 3.2],
      bus: [10.4, 5.37],
      busy: [
        [0.98, 0.94, 0.91, 0.86, 0.91, 0.95, 1, 1.07, 1.14, 1.19, 0.87, 0.79, 0.76],
        [0.97, 1.02, 1.11, 1.12, 1.09, 1.1, 1.2, 1.23, 1.37, 1.33, 0.98, 0.88, 0.82],
        [0.92, 1.02, 1.06, 1.09, 1.14, 1.09, 1.09, 1.1, 1.1, 1, 0.88, 0.83, 0.81],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      ],
    },
    daegu: {
      taxi: [7, 2.65],
      // 팔공산처럼 먼 곳은 급행버스가 다녀요
      bus: [14.6, 5.13, 8],
      busy: [
        [1.01, 1, 0.99, 0.96, 0.97, 1.01, 1.04, 1.08, 1.13, 1.24, 0.99, 0.87, 0.84],
        [1.03, 1.02, 1.02, 0.99, 1, 1.03, 1.08, 1.2, 1.31, 1.43, 1.15, 0.94, 0.88],
        [0.89, 0.99, 1.05, 1.06, 1.05, 1.04, 1.01, 1, 1.01, 0.97, 0.92, 0.89, 0.86],
        [0.82, 0.86, 0.87, 0.89, 0.92, 0.93, 0.93, 0.93, 0.93, 0.91, 0.88, 0.86, 0.83],
      ],
    },
    gyeongju: { taxi: [7, 2.2], bus: [16.8, 2.94] },
    // 제주·경기는 잰 자료가 없어서 어림이에요: 공항에서 중문(직선 30km) 차로 50분·버스로 70분, 성산(42km) 차로 1시간·버스로 90분쯤
    jeju: { taxi: [8, 1.3], bus: [20, 1.7] },
    gyeonggi: { taxi: [8, 1.4], bus: [14, 2.2] },
  },
};

/** 공항 위치 (택시로 먼 길을 갈 때 거리로 재요) */
const AIR_GEO: Record<string, LL> = { ICN: [126.4407, 37.4602], GMP: [126.7942, 37.5587], PUS: [128.9382, 35.1795], TAE: [128.6589, 35.8941], CJU: [126.4929, 33.507] };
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

/** 서울과 경기도를 오갈 때 걸리는 분 (직선 거리로 어림: 서울 한가운데에서 수원 30km 가 전철로 65분, 차로 50분쯤) */
export const acrossMin = (a: LL, b: LL, taxi = false) => Math.round(taxi ? 14 + 1.2 * km(a, b) : 25 + 1.35 * km(a, b));

/** 제주로 갈 때 타는 공항 (도시마다 가까운 곳) */
const JEJU_FROM: Record<string, string> = { seoul: 'GMP', gyeonggi: 'GMP', daejeon: 'GMP', busan: 'PUS', gyeongju: 'PUS', daegu: 'TAE' };
/** 국내선: 한 시간 앞서 가서, 65분 날고, 내려서 나오는 데 20분 (시간표를 모두 잰 값이 아니라 어림) */
export const FLY = { wait: 60, air: 65, out: 20 };
/**
 * 제주와 육지 사이는 비행기로만 가요. a·b 가운데 하나가 제주일 때만 답해요.
 * 앱의 이동 종류에 비행기가 없어서 mode 는 train 으로 두고 그림 이름만 plane 이에요 (옛 앱은 기차로 보여 줘요).
 */
export function flyRide(a: string, b: string, from: LL | undefined, to: LL | undefined, local: Local): Ride | undefined {
  if ((a === 'jeju') === (b === 'jeju')) return undefined;
  const near = JEJU_FROM[a === 'jeju' ? b : a] ?? 'GMP';
  const port = AIR_GEO[near];
  const [up, down] = a === 'jeju' ? [AIR_GEO.CJU, port] : [port, AIR_GEO.CJU];
  const go = from ?? CENTER[a] ?? up;
  // 경기도와 서울처럼 넓은 곳은 역 자료로 재면 너무 길게 나와서 거리로 재요
  const ride = (x: LL, y: LL) => (near === 'GMP' && km(x, y) > 20 ? acrossMin(x, y) : local(x, y));
  return { leg: { mode: 'train', minutes: ride(go, up) + FLY.wait + FLY.air + FLY.out, art: 'plane' }, at: down, after: ride(down, to ?? CENTER[b] ?? down) };
}
/** 국제선 공항(code)과 도시 사이에 국내선을 타야 할 때 (제주로 가거나 제주공항으로 돌아올 때) */
export function flyFromAirport(code: string, city: string, to: LL | undefined, local: Local): Ride | undefined {
  if ((code === 'CJU') === (city === 'jeju')) return undefined;
  const g = AIR_GEO[code];
  const r = code === 'CJU' ? flyRide('jeju', city, g, to, local) : flyRide('seoul', 'jeju', g, to, local);
  if (!r || !g) return undefined;
  // 인천에서는 김포로 옮겨 가고, 김포·김해·대구는 그 공항에서 바로 타요
  return code === 'ICN' || code === 'CJU' ? r : { ...r, leg: { ...r.leg, minutes: FLY.wait + FLY.air + FLY.out } };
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
  for (const [c, m] of Object.entries(p.local ?? {})) {
    if (!Array.isArray(m?.taxi) || !n(m.taxi[0], 0, 40) || !n(m.taxi[1], 0.5, 12)) return `택시 시간을 확인해 주세요: ${c}`;
    if (m.bus && (!n(m.bus[0], 0, 60) || !n(m.bus[1], 0.5, 15) || (m.bus[2] != null && !n(m.bus[2], 1, 50)))) return `버스 시간을 확인해 주세요: ${c}`;
    if (m.busy && (m.busy.length !== 4 || m.busy.some((r) => !Array.isArray(r) || r.length !== 13 || r.some((x) => !n(x, 0.3, 3))))) return `택시 시간대 값을 확인해 주세요: ${c}`;
  }
  return null;
}
