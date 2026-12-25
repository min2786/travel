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
  /** 그 시각에 더하거나 빼는 분 (붐비는 시간에는 열차가 자주 와서 덜 기다려요) */
  at(t: Minutes): number;
  /** 이 자리에서 가까운 역. 여러 번 물어볼 자리는 한 번만 찾아 두면 빨라요 */
  near(p: LL): Near;
  /** km: 두 자리의 직선거리 · extra: at(시각) */
  leg(a: Near, b: Near, km: number, extra: number): TransitLeg;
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
  const r = RAIL[city];
  return {
    at: (x) => (!r ? 0 : (x >= 420 && x < 540) || (x >= 1080 && x < 1200) ? r.peak : x >= 1260 ? r.eve : 0),
    near: (p) => (t ? nearOf(t, p, walkMinPerKm) : NONE),
    leg: (a, b, km, extra) => {
      let sub = Infinity;
      for (let i = 0; i < a.ix.length; i++) {
        const row = a.ix[i] * t!.n;
        for (let j = 0; j < b.ix.length; j++) {
          // 가까운 역부터 보므로, 걷는 시간만으로 이미 늦으면 뒤는 안 봐요
          const w = a.min[i] + b.min[j];
          if (w >= sub) break;
          const x = w + t!.m[row + b.ix[j]];
          if (x < sub && a.ix[i] !== b.ix[j]) sub = x;
        }
      }
      sub += extra;
      const by = bus[0] + (bus[2] && km > bus[2] ? (km + bus[2]) / 2 : km) * bus[1];
      const walk = km * walkMinPerKm;
      if (km <= WALK_KM && walk <= Math.min(sub, by)) return { mode: 'walk', minutes: Math.max(1, Math.round(walk)) };
      return by + BUS_GAIN <= sub ? { mode: 'bus', minutes: Math.round(by) } : { mode: 'subway', minutes: Math.round(sub) };
    },
  };
}
