/**
 * 도시 안에서 지하철과 버스로 다니는 시간.
 * 지하철: 문 앞 → 역까지 걷기 → 승강장 → (기다리고 타고 갈아타는 시간: rail.ts 의 역 사이 표) → 승강장 → 걷기. 가까운 역 몇 곳을 견줘 가장 빠른 길을 골라요.
 * 버스: 직선거리로 어림해요. 버스가 확실히 빠를 때만 버스를 골라요.
 */
import type { Minutes } from '../engine/types';
import { CROWD } from './crowd';
import { EASE } from './facts';
import { LINES } from './lines';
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
  /** 불편해서 더 길게 느끼는 분 (갈아타기 · 많이 걷기 · 붐빔) */
  felt: number;
  changes: number;
}
export interface Transit {
  /** 그 시각의 때 번호: 0 낮 · 1 출근 · 2 다섯 시 · 3 퇴근 · 4 밤 (토요일은 +5, 일요일은 +10) */
  at(t: Minutes): number;
  /** 걸리는 분이 같은 때끼리 묶은 번호 (붐비는 정도만 다른 때는 한 번만 재려고) */
  same(slot: number): number;
  /** 이 자리에서 가까운 역. 여러 번 물어볼 자리는 한 번만 찾아 두면 빨라요 */
  near(p: LL): Near;
  /** 이 자리에서 떠나 역마다 열차에서 내릴 때까지 걸리는 분 . 한 자리에서 여러 곳을 잴 때 한 번만 구해요 */
  open(a: Near): Float64Array;
  /** km: 두 자리의 직선거리, slot: at 이나 same 의 값 */
  minutes(from: Float64Array, b: Near, km: number, slot: number): Minutes;
  leg(a: LL, b: LL, km: number, slot: number): TransitLeg;
  /** 그 길이 불편해서 더 길게 느끼는 분 (leg 의 felt 와 같은 값) */
  felt(a: Near, b: Near, km: number, slot: number): number;
}

interface Table {
  n: number;
  lat: Float64Array;
  lng: Float64Array;
  acc: Float64Array;
  m: Uint8Array;
  near: Map<number, Map<number, Near>>;
  /** 역마다 지나는 노선(비트)과, 한 번 갈아타면 갈 수 있는 노선 */
  line: Int32Array;
  next: Int32Array;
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
    const line = Int32Array.from(LINES[city]?.length === n ? LINES[city] : new Array(n).fill(1));
    const meet = new Int32Array(32);
    for (const v of line) for (let b = 0; b < 31; b++) if (v & (1 << b)) meet[b] |= v;
    const next = Int32Array.from(line, (v) => meet.reduce((o, x, b) => (b < 31 && v & (1 << b) ? o | x : o), 0));
    t = { line, next, n, m, lat: Float64Array.from(r.st, (s) => s[1]), lng: Float64Array.from(r.st, (s) => s[2]), acc: Float64Array.from(r.st, (s) => s[3]), near: new Map() };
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
export function transitOf(city: string, bus: [number, number, number?], walkMinPerKm: number, kind = 0): Transit {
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
  /** 요일 묶음: 0·1 평일, 2 토, 3 일요일과 공휴일 */
  const crowd = CROWD[city]?.[kind <= 1 ? 0 : kind - 1];
  const crush = Float64Array.from({ length: 5 * n }, (_, x) => (crowd ? Math.max(0, (crowd[Math.floor(x / n)].charCodeAt(x % n) - 48) * 5 - EASE.seat) : 0));
  const full = (s: number, slot: number) => crush[(slot % 5) * n + s];
  const tired = (walk: number) => EASE.walk * Math.max(0, walk - EASE.walkFree);
  const changesOf = (s: number, e: number) => (t!.line[s] & t!.line[e] ? 0 : t!.next[s] & t!.line[e] ? 1 : 2);
  /** 지하철이 불편한 정도. wa · wb: 문 앞에서 승강장까지 */
  const feltSub = (s: number, e: number, wa: number, wb: number, slot: number) =>
    EASE.change * changesOf(s, e) + tired(wa + wb) + (EASE.crowd * t!.m[s * n + e] * (full(s, slot) + full(e, slot))) / 2;
  const byBus = (km: number) => bus[0] + (bus[2] && km > bus[2] ? (km + bus[2]) / 2 : km) * bus[1];
  /** 0 걷기 · 1 버스 · 2 지하철 */
  const pick = (s: number, by: number, km: number) => (km <= WALK_KM && km * walkMinPerKm <= Math.min(s, by) ? 0 : by + BUS_GAIN <= s ? 1 : 2);
  const toMin = (k: number, s: number, by: number, km: number) => (k === 0 ? Math.max(1, Math.round(km * walkMinPerKm)) : Math.round(k === 1 ? by : s));
  const r = RAIL[city];
  /** 붐비는 시간에는 열차가 자주 와요 */
  const extras = r ? [0, r.peak, 0, r.peak, r.eve] : [0, 0, 0, 0, 0];
  /** 요일마다 붐비는 정도가 달라서, 때 번호에 요일을 합쳐 둬요 */
  const dayKey = 5 * (kind <= 1 ? 0 : kind - 1);
  const minutes = (from: Float64Array, b: Near, km: number, slot: number) => {
    const s = sub(from, b) + extras[slot % 5];
    const by = byBus(km);
    return toMin(pick(s, by, km), s, by, km);
  };
  const got: TransitLeg = { mode: 'bus', minutes: 0, felt: 0, changes: 0 };
  /** 한 번만 잴 때는 역 전체를 펴지 않고 가까운 역끼리만 봐요 (걸리는 분은 minutes 와 같은 값) */
  const ride = (na: Near, nb: Near, km: number, slot: number): TransitLeg => {
    let s = Infinity;
    let bi = 0;
    let bj = 0;
    for (let i = 0; i < na.ix.length; i++) {
      const row = na.ix[i] * n;
      const wa = na.min[i];
      for (let j = 0; j < nb.ix.length; j++) {
        const x = wa + t!.m[row + nb.ix[j]] + nb.min[j];
        if (x < s && na.ix[i] !== nb.ix[j]) {
          s = x;
          bi = i;
          bj = j;
        }
      }
    }
    s += extras[slot % 5];
    const by = byBus(km);
    const k = pick(s, by, km);
    got.mode = MODES[k];
    got.minutes = toMin(k, s, by, km);
    got.felt = quarter(k === 0 ? tired(km * walkMinPerKm) : k === 1 ? EASE.bus : feltSub(na.ix[bi], nb.ix[bj], na.min[bi], nb.min[bj], slot));
    got.changes = k === 2 ? changesOf(na.ix[bi], nb.ix[bj]) : 0;
    return got;
  };
  return {
    at: (x) => dayKey + (!r ? 0 : x >= 420 && x < 540 ? 1 : x >= 1020 && x < 1080 ? 2 : x >= 1080 && x < 1200 ? 3 : x >= 1260 ? 4 : 0),
    same: (slot) => [0, 1, 0, 1, 4][slot % 5],
    near,
    open,
    minutes,
    felt: (a, b, km, slot) => ride(a, b, km, slot).felt,
    leg: (a, b, km, slot) => ({ ...ride(near(a), near(b), km, slot) }),
  };
}
/** 더 느끼는 분은 15초 단위로 재요 (많아도 63분) */
export const quarter = (x: number) => Math.min(252, Math.round(x * 4)) / 4;
const MODES = ['walk', 'bus', 'subway'] as const;
