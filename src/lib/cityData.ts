/**
 * 도시 장소 자료를 서버(Supabase places 표)에서 받아 폰에 저장해 두고 쓰는 곳 (민 2026-12-17 "서버에서 받는 방식으로").
 *
 * 1. 앱을 켜면 폰에 저장해 둔 도시 자료를 바로 써요 (인터넷이 없어도 마지막으로 받은 그대로).
 *    처음 설치해서 저장본이 없으면 앱에 들어 있는 대구 샘플을 그대로 써요.
 * 2. 뒤에서 그 도시의 "버전"(장소 개수 + 가장 최근 수정 시각)만 먼저 물어봐요. 같으면 끝.
 * 3. 다르면 그 도시 장소만 통째로 받아, 모양을 하나하나 검사해서 맞는 것만 써요. 다른 도시는 안 받아요.
 * 4. 받은 자료는 폰에 저장하고, 화면을 바로 새 자료로 다시 그려요.
 * 5. 사진은 자료에 주소만 들어 있고, 장소 창을 열 때 그 사진만 받아요.
 *
 * 서버 places.detail(jsonb) 모양 (모두 선택):
 *   content: { note, stamp, stampColor, media[], rating{score,count}, art }   ← 일정 카드 글
 *   info:    { desc, hours, price, where, reviews[], photos[] }                ← 장소 창
 *   near:    { area, cat, dist, hours, tone, leg{mode,minutes}, close, order } ← 주변 추천 목록
 * 이름 · 좌표 · 추천 수(curators) · 에디터 추천(editor_pick)은 places 의 칸 그대로예요.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { CONTENT } from '../data/daegu';
import { DETAILS } from '../data/daeguDetails';
import { applyGeo, NEAR, type NearPlace } from '../data/scenario';
import { cityNear, isStr, parsePlace, type CityPlace } from './cityCore';
import { supabase } from './supabase';

export * from './cityCore';

const KEY = (city: string) => `city:v1:${city}`;
const RETRY_MS = 10 * 60 * 1000;

/* ---------- 앱에 넣기 ---------- */
interface Stored {
  ver: string;
  places: CityPlace[];
}
const packs = new Map<string, Stored>();
let rev = 0;
const subs = new Set<() => void>();
const bump = () => {
  rev++;
  subs.forEach((f) => f());
};

/** 이 도시 장소 자료 (받아 둔 것만). 여러 도시 일정 작업에서 그날 도시 장소를 고를 때 써요 */
export const cityPlaces = (city: string): CityPlace[] => packs.get(city)?.places ?? [];

/** 기준 일정이 서버 도시 장소면, 같은 도시 장소로 추천 후보를 만들어요 (없으면 빈 목록 → 샘플을 써요) */
export function nearFromCity(anchorId: string, skipNames: Set<string>): NearPlace[] {
  for (const s of packs.values()) {
    if (s.places.some((p) => p.id === anchorId)) return cityNear(s.places, anchorId, skipNames);
  }
  return [];
}

/** 서버에 있는 장소 id 인지 (일정 저장 때 places 참조 칸에 넣어도 되는지) */
export const isServerPlace = (id: string) => [...packs.values()].some((p) => p.places.some((x) => x.id === id));

/**
 * 받은 자료를 앱이 이미 쓰는 표(CONTENT · DETAILS · GEO · NEAR)에 덮어써요.
 * 서버에 글이 없는 장소는 앱에 든 글을 그대로 둬요.
 */
function apply(places: CityPlace[]) {
  const near = new Map<string, { order: number; place: NearPlace }[]>();
  for (const p of places) {
    if (p.content) CONTENT[p.id] = p.content;
    if (p.info) DETAILS[p.id] = p.info;
    if (p.geo) applyGeo(p.id, p.geo);
    if (p.near) near.set(p.near.area, [...(near.get(p.near.area) ?? []), p.near]);
  }
  const areas = NEAR as Record<string, NearPlace[]>;
  for (const [area, xs] of near) {
    // 대구 샘플 일정이 쓰는 구역(air · apsan · town)만 바꿔요. 다른 도시 구역은 cityPlaces 로 꺼내 써요
    if (!areas[area]) continue;
    areas[area].splice(0, areas[area].length, ...xs.sort((a, b) => a.order - b.order).map((x) => x.place));
  }
}

const COLS = 'id,kind,name,lat,lng,curators,editor_pick,detail';

async function readCache(city: string): Promise<Stored | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY(city));
    const s = raw ? (JSON.parse(raw) as Stored) : null;
    if (s && isStr(s.ver) && Array.isArray(s.places)) return s;
  } catch {
    // 저장본이 깨졌으면 없는 셈 치고 다시 받아요
  }
  return null;
}

/** 서버 버전: 장소 개수 + 가장 최근 수정 시각 (지운 장소도 개수로 알아채요) */
async function serverVer(city: string): Promise<string | null> {
  if (!supabase) return null;
  const { data, count, error } = await supabase
    .from('places')
    .select('updated_at', { count: 'exact' })
    .eq('region', city)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) return null;
  return `${count ?? 0}|${data?.[0]?.updated_at ?? ''}`;
}

const lastTry = new Map<string, number>();
const inflight = new Map<string, Promise<void>>();

async function refresh(city: string) {
  if (!supabase) return;
  lastTry.set(city, Date.now());
  const ver = await serverVer(city);
  if (!ver || ver === packs.get(city)?.ver) return;
  if (ver.startsWith('0|')) return; // 서버에 아직 이 도시 장소가 없으면 받을 것도 없어요
  // 서버는 한 번에 1,000줄까지만 줘요. 나눠서 끝까지 받고, 중간에 실패하면 받아 둔 자료를 그대로 써요
  const data: unknown[] = [];
  for (;;) {
    const r = await supabase.from('places').select(COLS).eq('region', city).order('id').range(data.length, data.length + 499);
    if (r.error || !Array.isArray(r.data)) return;
    data.push(...r.data);
    if (r.data.length < 500) break;
  }
  const places = data.map(parsePlace).filter((p): p is CityPlace => !!p);
  if (!places.length) return;
  const s = { ver, places };
  packs.set(city, s);
  apply(places);
  AsyncStorage.setItem(KEY(city), JSON.stringify(s)).catch(() => {});
  bump();
}

/**
 * 이 도시들 자료를 준비해요: 폰 저장본을 먼저 쓰고, 뒤에서 서버 버전을 확인해 바뀌었으면 받아요.
 * 실패해도 앱은 그대로 (저장본이나 앱에 든 샘플로) 돌아가고, 10분 뒤 앱으로 돌아올 때 다시 해 봐요.
 */
export async function ensureCities(cities: string[]) {
  const list = [...new Set(cities.filter((c) => isStr(c) && /^[a-z0-9_-]{1,40}$/.test(c)))];
  await Promise.all(
    list.map(async (city) => {
      if (!packs.has(city)) {
        const s = await readCache(city);
        if (s && !packs.has(city)) {
          packs.set(city, s);
          apply(s.places);
          bump();
        }
      }
      if (inflight.has(city)) return inflight.get(city);
      const job = refresh(city)
        .catch(() => {})
        .finally(() => inflight.delete(city));
      inflight.set(city, job);
      return job;
    }),
  );
}

// 앱으로 돌아왔을 때 10분이 지났으면 받아 둔 도시들을 다시 확인해요
AppState.addEventListener('change', (st) => {
  if (st !== 'active') return;
  const due = [...packs.keys()].filter((c) => Date.now() - (lastTry.get(c) ?? 0) > RETRY_MS);
  if (due.length) ensureCities(due);
});

/** 도시 자료가 바뀌면 다시 그려야 하는 화면에서 써요 (값이 바뀔 때마다 숫자가 올라가요) */
export function useCityRev() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => rev,
    () => rev,
  );
}

/** 테스트용: 받은 자료를 지워요 */
export function _resetCityData() {
  packs.clear();
  lastTry.clear();
  rev = 0;
}
