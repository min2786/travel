/**
 * 지역구 지도 계산 (React 없이 · 테스트에서 바로 돌려요).
 * 좌표 → 지도 화면 위치, 경계 → SVG 경로, 장소 좌표 → 어느 구.
 */
import { DISTRICTS, FOCUS, LANDMARKS, type DistrictInfo, type Landmark } from '../data/districts';
import { SHAPES } from '../data/districtShapes';

export interface CityMapData {
  w: number;
  h: number;
  districts: (DistrictInfo & { path: string; rings: number[][]; lab: [number, number] })[];
  marks: (Landmark & { x: number; y: number })[];
  /** 중심부 상자 (지도 단위 [x, y, 너비, 높이]) · 없으면 undefined */
  focus?: [number, number, number, number];
}

/** 지역구 지도가 있는 도시인지 */
export const hasDistrictMap = (city: string) => !!SHAPES[city] && !!DISTRICTS[city];

/** 위도·경도 → 지도 위치 (만들 때와 같은 등장방형 투영) */
export function project(city: string, lat: number, lng: number): [number, number] | undefined {
  const s = SHAPES[city];
  if (!s) return undefined;
  const [minx, miny, maxx, maxy] = s.box;
  const kx = Math.cos((((miny + maxy) / 2) * Math.PI) / 180);
  const sc = s.w / ((maxx - minx) * kx);
  return [(lng - minx) * kx * sc, (maxy - lat) * sc];
}

const pathOf = (rings: number[][]) =>
  rings
    .map((r) => {
      let p = '';
      for (let i = 0; i < r.length; i += 2) p += `${i ? 'L' : 'M'}${r[i]} ${r[i + 1]}`;
      return `${p}Z`;
    })
    .join('');

const cache = new Map<string, CityMapData>();
export function cityMap(city: string): CityMapData | undefined {
  const hit = cache.get(city);
  if (hit) return hit;
  const s = SHAPES[city];
  const info = DISTRICTS[city];
  if (!s || !info) return undefined;
  const out: CityMapData = {
    w: s.w,
    h: s.h,
    districts: info
      .filter((d) => s.d[d.id])
      .map((d) => ({ ...d, rings: s.d[d.id].r, lab: s.d[d.id].l, path: pathOf(s.d[d.id].r) })),
    marks: (LANDMARKS[city] ?? []).map((m) => {
      const [x, y] = project(city, m.lat, m.lng)!;
      return { ...m, x, y };
    }),
  };
  const f = FOCUS[city];
  if (f) {
    const [x0, y1] = project(city, f[1], f[0])!;
    const [x1, y0] = project(city, f[3], f[2])!;
    const a = Math.max(0, x0);
    const b = Math.max(0, y0);
    out.focus = [a, b, Math.min(s.w, x1) - a, Math.min(s.h, y1) - b];
  }
  cache.set(city, out);
  return out;
}

function inRing(r: number[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i];
    const yi = r[i + 1];
    const xj = r[j];
    const yj = r[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 이 좌표가 어느 구인지 (지도 밖이면 undefined) */
export function districtAt(city: string, lat: number, lng: number): string | undefined {
  const m = cityMap(city);
  const p = project(city, lat, lng);
  if (!m || !p) return undefined;
  return m.districts.find((d) => d.rings.some((r) => inRing(r, p[0], p[1])))?.id;
}

/**
 * 겹치는 랜드마크는 뒤쪽(덜 중요한 것)을 숨겨요. gap = 지도 단위로 아이콘 사이 최소 거리.
 * 공항 · 역은 늘 남겨요.
 */
export function visibleMarks<T extends { x: number; y: number; kind: string }>(marks: T[], gap: number): T[] {
  const out: T[] = [];
  for (const m of marks) {
    if (m.kind !== 'sight' || out.every((o) => Math.hypot(o.x - m.x, o.y - m.y) >= gap)) out.push(m);
  }
  return out;
}

/** 고른 구 점수: 시내 거리(1km당 -0.4)를 넘어설 만큼 커서 고른 구가 먼저 와요 */
export const AREA_BONUS = 8;

/** 고른 구 안에 있는 장소 점수 더하기 (구를 안 골랐거나 좌표가 없으면 0) */
export function areaBonus(city: string, picked: string[] | undefined, geo?: [number, number]) {
  if (!picked?.length || !geo) return 0;
  const id = districtAt(city, geo[1], geo[0]);
  return id && picked.includes(id) ? AREA_BONUS : 0;
}

/** 서로 맞닿은 구 (경계 꼭짓점이 가까우면 이웃으로 봐요 · 지도 단위 2 이내) */
const nbCache = new Map<string, Record<string, string[]>>();
export function neighbors(city: string): Record<string, string[]> {
  const hit = nbCache.get(city);
  if (hit) return hit;
  const m = cityMap(city);
  const out: Record<string, string[]> = {};
  if (m) {
    const pts = m.districts.map((d) => d.rings.flat());
    for (let a = 0; a < pts.length; a++) {
      for (let b = a + 1; b < pts.length; b++) {
        const A = pts[a];
        const B = pts[b];
        let near = false;
        for (let i = 0; i < A.length && !near; i += 2)
          for (let j = 0; j < B.length; j += 2)
            if (Math.abs(A[i] - B[j]) <= 2 && Math.abs(A[i + 1] - B[j + 1]) <= 2) {
              near = true;
              break;
            }
        if (near) {
          (out[m.districts[a].id] ??= []).push(m.districts[b].id);
          (out[m.districts[b].id] ??= []).push(m.districts[a].id);
        }
      }
    }
  }
  nbCache.set(city, out);
  return out;
}

/** 고른 구면 in, 맞닿은 구면 near, 아니면 0 (구를 안 골랐거나 좌표가 없으면 0) */
export function areaTier(city: string, picked: string[] | undefined, geo?: [number, number]): 'in' | 'near' | undefined {
  if (!picked?.length || !geo) return undefined;
  const id = districtAt(city, geo[1], geo[0]);
  if (!id) return undefined;
  if (picked.includes(id)) return 'in';
  const nb = neighbors(city);
  return picked.some((p) => nb[p]?.includes(id)) ? 'near' : undefined;
}

/** 겹치는 이름표는 숨겨요 (앞에 있는 것이 먼저 · 화면 단위 상자). 숨긴 구도 지도 모양을 눌러 고를 수 있어요 */
export function placeLabels<T>(
  items: T[],
  box: (x: T) => { x: number; y: number; w: number; h: number },
  blocked: { x: number; y: number; w: number; h: number }[] = [],
): T[] {
  const taken = [...blocked];
  const out: T[] = [];
  for (const it of items) {
    const b = box(it);
    if (taken.some((t) => b.x < t.x + t.w && t.x < b.x + b.w && b.y < t.y + t.h && t.y < b.y + b.h)) continue;
    taken.push(b);
    out.push(it);
  }
  return out;
}

type Box = { x: number; y: number; w: number; h: number };
const hit = (b: Box, t: Box) => b.x < t.x + t.w && t.x < b.x + b.w && b.y < t.y + t.h && t.y < b.y + b.h;
/** 이름표 자리 잡기: 제자리가 막히면 조금 옮겨 보고(아래 · 위 · 오른쪽 · 왼쪽), 그래도 막히면 숨겨요 */
export function placeShifted<T>(items: T[], box: (x: T) => Box, blocked: Box[] = []): { it: T; dx: number; dy: number }[] {
  const taken = [...blocked];
  const out: { it: T; dx: number; dy: number }[] = [];
  const tries = [
    [0, 0],
    [0, 13],
    [0, -13],
    [16, 0],
    [-16, 0],
  ];
  for (const it of items) {
    const b0 = box(it);
    for (const [dx, dy] of tries) {
      const b = { ...b0, x: b0.x + dx, y: b0.y + dy };
      if (taken.some((t) => hit(b, t))) continue;
      taken.push(b);
      out.push({ it, dx, dy });
      break;
    }
  }
  return out;
}

/** 지금 고른 지역구 (도시 id → 구 id). useTrip 이 여행 설정이 바뀔 때 넣어요 · 화면 밖에서도 읽어요 */
let pickedAreas: Record<string, string[]> | undefined;
export const setPickedAreas = (a: Record<string, string[]> | undefined) => {
  pickedAreas = a;
};
export const getPickedAreas = () => pickedAreas;
/** 고른 구가 하나라도 있는지 */
export const hasPickedAreas = (a: Record<string, string[]> | undefined = pickedAreas) =>
  !!a && Object.values(a).some((v) => v?.length);

/** 좌표가 (어느 도시든) 고른 구 안인지. 구를 안 골랐거나 좌표가 없으면 false */
export function inPickedArea(geo: [number, number] | undefined, a: Record<string, string[]> | undefined = pickedAreas) {
  if (!geo || !a) return false;
  return Object.entries(a).some(([city, ids]) => areaBonus(city, ids, geo) > 0);
}

/**
 * 검색 · 추천 순서 (민 2026-12-19): ① 고른 구 + 취향 맞음 ② 고른 구 나머지 ③ 구 밖 취향 맞음 ④ 나머지.
 * 같은 묶음 안에서는 취향 점수 높은 순, 같으면 원래 순서(거리 · 큐레이터 순 등)를 지켜요.
 * 구를 안 골랐으면 취향 순서 그대로(= 지금 동작). 구 밖 장소도 뒤에 계속 보여요.
 */
export function rankByArea<T>(
  list: T[],
  score: (x: T) => number,
  inArea: (x: T) => boolean,
  active: boolean = hasPickedAreas(),
  /** false 면 묶음 안에서 취향 점수로 다시 줄 세우지 않고 들어온 순서를 지켜요 (가까운순 같은 고른 정렬) */
  byScore = true,
): T[] {
  return list
    .map((x, i) => {
      const s = score(x);
      const tier = active ? (inArea(x) ? 0 : 2) + (s > 0 ? 0 : 1) : 0;
      return { x, i, s, tier };
    })
    .sort((a, b) => a.tier - b.tier || (byScore ? b.s - a.s : 0) || a.i - b.i)
    .map((o) => o.x);
}
