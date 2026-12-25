/**
 * 도시 안에서 지하철과 버스로 다니는 시간.
 * 지하철: 문 앞 → 역까지 걷기 → 승강장 → (기다리고 타고 갈아타는 시간: rail.ts 의 역 사이 표) → 승강장 → 걷기. 가까운 역 몇 곳을 견줘 가장 빠른 길을 골라요.
 * 버스: 직선거리로 어림해요. 버스가 확실히 빠를 때만 버스를 골라요.
 */
import type { Minutes } from '../engine/types';
import { RAIL, RAIL_DATE } from './rail';
import type { LL } from './transport';

/** 역까지 걸어가는 가장 먼 거리(직선 km)와 앞뒤로 견줄 역 수 */
const STATION_KM = 1.6;
const NEAR = 4;
/** 이보다 가까운 곳은 걷는 편이 빠르면 걸어요 (직선 km) */
const WALK_KM = 1.8;
/** 버스가 이만큼(분) 더 빨라야 버스를 골라요 */
const BUS_GAIN = 5;

/** 가까운 역 번호와 문 앞에서 승강장까지 걸리는 분 */
export type Near = { ix: Int16Array; min: Float64Array };
export interface TransitLeg {
  mode: 'subway' | 'bus' | 'walk';
  minutes: Minutes;
}
export interface Transit {
  /** 그 시각에 지하철에 더하거나 빼는 분 (붐비는 시간에는 열차가 자주 와요) */
  at(t: Minutes): number;
  /** 이 자리에서 가까운 역. 여러 번 물어볼 자리는 한 번만 찾아 두면 빨라요 */
  near(p: LL): Near;
  /** 이 자리에서 떠나 역마다 열차에서 내릴 때까지 걸리는 분. 한 자리에서 여러 곳을 잴 때 한 번만 구해요 */
  open(a: Near): Float64Array;
  /** km: 두 자리의 직선거리, extra: at 의 값 */
  minutes(from: Float64Array, b: Near, km: number, extra: number): Minutes;
  leg(a: LL, b: LL, km: number, extra: number): TransitLeg;
}

interface Table {
  n: number;
  lat: Float64Array;
  lng: Float64Array;
  acc: Float64Array;
  m: Uint8Array;
  near: Map<number, Map<number, Near>>;
}
const tables = new Map<string, Table>();
function tableOf(city: string): Table | undefined {
  const r = RAIL[city];
  if (!r) return undefined;
  let t = tables.get(city);
  if (!t) {
    const n = r.st.length;
    const m = new Uint8Array(n * n);
    for (let i = 0, k = 0; i < n; i++) for (let j = 0; j < i; j++, k++) m[i * n + j] = m[j * n + i] = r.m.charCodeAt(k) - 48;
    t = { n, m, lat: Float64Array.from(r.st, (s) => s[1]), lng: Float64Array.from(r.st, (s) => s[2]), acc: Float64Array.from(r.st, (s) => s[3]), near: new Map() };
    tables.set(city, t);
  }
  return t;
}
const NONE: Near = { ix: new Int16Array(0), min: new Float64Array(0) };
function nearOf(t: Table, p: LL, walkMinPerKm: number): Near {
  let memo = t.near.get(walkMinPerKm);
  if (!memo) t.near.set(walkMinPerKm, (memo = new Map()));
  // 1m 단위로 맞춘 자리로 재고 기억해요 (같은 자리는 늘 같은 값)
  const x = Math.round(p[0] * 1e5);
  const y = Math.round(p[1] * 1e5);
  const key = x * 1e7 + y;
  let v = memo.get(key);
  if (v) return v;
  if (memo.size > 50000) memo.clear();
  const lng = x / 1e5;
  const lat = y / 1e5;
  // 역까지는 몇 km 안이라 평평한 지도로 재도 1m 안팎으로 같아요
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const got: [number, number][] = [];
  for (let i = 0; i < t.n; i++) {
    const dy = (t.lat[i] - lat) * 111.19;
    if (dy > STATION_KM || dy < -STATION_KM) continue;
    const d = Math.hypot((t.lng[i] - lng) * kx, dy);
    if (d <= STATION_KM) got.push([i, d * walkMinPerKm + t.acc[i]]);
  }
  got.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  got.length = Math.min(got.length, NEAR);
  v = { ix: Int16Array.from(got, (g) => g[0]), min: Float64Array.from(got, (g) => g[1]) };
  memo.set(key, v);
  return v;
}

/** 관리자 화면에 보이는 것: 시간표 날짜와 도시마다 역 수 */
export const railInfo = () => ({ date: RAIL_DATE, stations: Object.fromEntries(Object.entries(RAIL).map(([c, r]) => [c, r.st.length])) });

/** bus: [걷고 기다리는 분, 직선 1km 에 더 걸리는 분, 급행버스를 타는 거리(km)] */
export function transitOf(city: string, bus: [number, number, number?], walkMinPerKm: number): Transit {
  const t = tableOf(city);
  const n = t?.n ?? 0;
  const near = (p: LL) => (t ? nearOf(t, p, walkMinPerKm) : NONE);
  const open = (a: Near) => {
    const out = new Float64Array(n).fill(Infinity);
    for (let i = 0; i < a.ix.length; i++) {
      const row = a.ix[i] * n;
      const w = a.min[i];
      for (let j = 0; j < n; j++) {
        const x = w + t!.m[row + j];
        // 같은 역에서 타고 내리는 길은 없어요
        if (x < out[j] && j !== a.ix[i]) out[j] = x;
      }
    }
    return out;
  };
  const sub = (from: Float64Array, b: Near) => {
    let v = Infinity;
    for (let j = 0; j < b.ix.length; j++) {
      const x = from[b.ix[j]] + b.min[j];
      if (x < v) v = x;
    }
    return v;
  };
  const byBus = (km: number) => bus[0] + (bus[2] && km > bus[2] ? (km + bus[2]) / 2 : km) * bus[1];
  /** 0 걷기 · 1 버스 · 2 지하철 */
  const pick = (s: number, by: number, km: number) => (km <= WALK_KM && km * walkMinPerKm <= Math.min(s, by) ? 0 : by + BUS_GAIN <= s ? 1 : 2);
  const toMin = (k: number, s: number, by: number, km: number) => (k === 0 ? Math.max(1, Math.round(km * walkMinPerKm)) : Math.round(k === 1 ? by : s));
  const minutes = (from: Float64Array, b: Near, km: number, extra: number) => {
    const s = sub(from, b) + extra;
    const by = byBus(km);
    return toMin(pick(s, by, km), s, by, km);
  };
  const r = RAIL[city];
  return {
    at: (x) => (!r ? 0 : (x >= 420 && x < 540) || (x >= 1080 && x < 1200) ? r.peak : x >= 1260 ? r.eve : 0),
    near,
    open,
    minutes,
    leg: (a, b, km, extra) => {
      // 한 번만 잴 때는 역 전체를 펴지 않고 가까운 역끼리만 봐요 (minutes 와 같은 값)
      const na = near(a);
      const nb = near(b);
      let s = Infinity;
      for (let i = 0; i < na.ix.length; i++)
        for (let j = 0; j < nb.ix.length; j++) {
          const x = na.min[i] + t!.m[na.ix[i] * n + nb.ix[j]] + nb.min[j];
          if (x < s && na.ix[i] !== nb.ix[j]) s = x;
        }
      s += extra;
      const by = byBus(km);
      const k = pick(s, by, km);
      return { mode: MODES[k], minutes: toMin(k, s, by, km) };
    },
  };
}
const MODES = ['walk', 'bus', 'subway'] as const;
