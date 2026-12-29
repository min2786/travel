/**
 * 꼭 갈 곳 (새 설문의 "꼭 가고 싶은 곳부터 담기"). 앱이 요청의 wants 로 보내요. 없으면 일정은 지금과 똑같아요.
 *  - day 없음: 언제든. 짜기 전에 가까운 것끼리 날에 나눠 두고, 그날에 밀어 넣어요
 *  - day 만 있음: 꼭 그날에
 *  - at 있음: 공연·예약. 그날 그 시각에 못 박고 앞뒤를 따로 짜요 (index.ts 의 runFixed)
 */
import type { CityPlace } from '../lib/cityCore';
import { kmBetween, placeKey } from './day';
import { WISH } from './facts';
import { parseHoursFor, tripDay } from './hours';
import type { Push } from './trip';

export interface Want {
  /** 앱이 정한 번호. 답의 placed · missed 는 이 번호로 알려 줘요 */
  key: string;
  /** places 의 장소 id (일정용 자료에 있을 때) */
  id?: string;
  name: string;
  lat?: number;
  lng?: number;
  city: string;
  /** 0 = 1일차 */
  day?: number;
  /** 시작 분 · 머무는 분 */
  at?: number;
  dur?: number;
  /** 자료에 없는 곳의 종류 (must eat cafe shop). 없으면 볼거리로 봐요 */
  kind?: string;
}
/**
 * 못 넣은 까닭. city: 이 여행(그날)에 없는 도시 · closed: 닫는 날 · time: 시간이 모자람 · flight: 비행기 시간과 겹침 · clash: 시간이 정해진 다른 일정과 겹침 ·
 * place: 어디인지 모름 · food: 못 먹는다고 고른 음식 · day: 여행에 없는 날
 */
export type MissWhy = 'city' | 'closed' | 'time' | 'flight' | 'clash' | 'place' | 'food' | 'day';
export interface WantsOut {
  placed: string[];
  missed: { key: string; why: MissWhy }[];
}
/** 시간이 정해진 일정 하나 */
export interface Fix {
  key: string;
  p: CityPlace;
  city: string;
  at: number;
  dur: number;
}
interface Item {
  key: string;
  id: string;
  p?: CityPlace;
  city: string;
  day?: number;
  why?: MissWhy;
}
export interface WantPlan {
  items: Item[];
  /** 시각이 없는 곳의 장소 id */
  ids: string[];
  /** 꼭 그날에 갈 곳 */
  pin: Map<string, number>;
  /** 날마다 넣기로 한 곳 (시각이 없는 것) */
  on: Map<number, CityPlace[]>;
  fixed: Map<number, Fix[]>;
  push: Push[];
  /** 자료에 없어서 이름과 좌표로 만든 곳 */
  own: Map<string, CityPlace>;
  days: string[][];
  places: (city: string) => CityPlace[];
}

/** early: 공연·예약 몇 분 전까지 도착할지 · dur: 얼마나 걸리는지 모를 때 · rise: 아무리 일러도 이때부터 */
export const FIX = { early: 15, dur: 120, rise: 330, wake: 60 };
const MAX = 10;
const KINDS = ['must', 'eat', 'cafe', 'shop'];
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

interface Ask {
  wants?: unknown;
  days: string[][];
  dates?: string[];
  hotels?: ({ lat?: number | null; lng?: number | null } | null | undefined)[];
  places: (city: string) => CityPlace[];
  fin?: { at?: number } | null;
  fout?: { at?: number } | null;
}

/** 모양이 이상한 것은 버려요 */
function read(x: unknown): Want[] {
  if (!Array.isArray(x)) return [];
  const seen = new Set<string>();
  const out: Want[] = [];
  for (const w of x as Record<string, unknown>[]) {
    if (!w || typeof w !== 'object' || typeof w.key !== 'string' || !w.key || w.key.length > 80 || seen.has(w.key)) continue;
    if (typeof w.city !== 'string' || typeof w.name !== 'string') continue;
    seen.add(w.key);
    const geo = num(w.lat) && num(w.lng) && w.lat > 32 && w.lat < 39.5 && w.lng > 124 && w.lng < 132;
    out.push({
      key: w.key,
      id: typeof w.id === 'string' && w.id && w.id.length <= 80 ? w.id : undefined,
      name: w.name.slice(0, 80),
      ...(geo ? { lat: w.lat as number, lng: w.lng as number } : {}),
      city: w.city,
      day: num(w.day) ? Math.floor(w.day) : undefined,
      at: num(w.at) && w.at >= 0 && w.at < 1440 && num(w.day) ? Math.round(w.at) : undefined,
      dur: num(w.dur) && w.dur > 0 ? Math.min(720, Math.round(w.dur)) : undefined,
      kind: KINDS.includes(w.kind as string) ? (w.kind as string) : undefined,
    });
    if (out.length >= MAX) break;
  }
  return out;
}

/** 그날 가는 도시에 이 도시가 없으면 넣을 자리: 이튿날 가는 도시면 끝에, 어제 있던 도시면 앞에 */
function addCity(days: string[][], d: number, city: string, force: boolean): boolean {
  if (days[d].includes(city)) return true;
  if (days[d + 1]?.[0] === city) days[d] = [...days[d], city];
  else if (days[d - 1]?.[days[d - 1].length - 1] === city) days[d] = [city, ...days[d]];
  else if (force) days[d] = [...days[d], city];
  else return false;
  return true;
}

export function planWants(inp: Ask, most: number): WantPlan | undefined {
  const list = read(inp.wants);
  if (!Array.isArray(inp.wants)) return undefined;
  const n = inp.days.length;
  const days = inp.days.map((d) => [...d]);
  days.forEach((d, i) => {
    if (!d.length && i) d.push(days[i - 1][days[i - 1].length - 1]);
  });
  const own = new Map<string, CityPlace>();
  const items: Item[] = [];
  const fixed = new Map<number, Fix[]>();
  const pin = new Map<string, number>();
  const taken = new Set<string>();
  for (const w of list) {
    const has = w.id ? [w.city, ...new Set(days.flat())].map((c) => inp.places(c).find((p) => p.id === w.id)).find((p) => p) : undefined;
    const geo: [number, number] | undefined = has?.geo ?? (w.lat != null && w.lng != null ? [w.lng, w.lat] : undefined);
    const id = w.id ?? w.key;
    const p: CityPlace = has?.geo && KINDS.includes(has.kind) ? has : { ...(has ?? { id, name: { ja: w.name, ko: w.name } }), kind: has && KINDS.includes(has.kind) ? has.kind : (w.kind ?? 'must'), geo };
    const it: Item = { key: w.key, id, p, city: w.city };
    items.push(it);
    if (taken.has(id)) {
      // 같은 곳을 두 번 담으면 하나로 봐요 (시각이 있는 것은 따로 넣어요)
      if (w.at === undefined) continue;
      it.id = w.key;
      it.p = { ...p, id: w.key };
    }
    taken.add(it.id);
    if (w.day !== undefined && (w.day < 0 || w.day >= n)) {
      it.why = 'day';
      continue;
    }
    if (w.at !== undefined) {
      addCity(days, w.day!, w.city, true);
      fixed.set(w.day!, [...(fixed.get(w.day!) ?? []), { key: w.key, p: it.p!, city: w.city, at: w.at, dur: w.dur ?? FIX.dur }]);
      if (p !== has || it.id !== id) own.set(it.id, it.p!);
      continue;
    }
    if (!geo) {
      it.why = 'place';
      continue;
    }
    if (w.day !== undefined ? !addCity(days, w.day, w.city, false) : !days.some((d) => d.includes(w.city))) {
      it.why = 'city';
      continue;
    }
    if (p !== has) own.set(id, w.dur ? { ...p } : p);
    if (w.day !== undefined) {
      it.day = w.day;
      pin.set(id, w.day);
    }
  }
  for (const [d, l] of fixed) {
    l.sort((a, b) => a.at - b.at);
    // 밤에 끝나는 공연 뒤에 다른 도시로 넘어가지 않고, 이튿날 아침에 가요
    const end = l[l.length - 1];
    const i = days[d].lastIndexOf(end.city);
    if (d < n - 1 && i >= 0 && i < days[d].length - 1 && end.at + end.dur >= 1140) {
      const rest = days[d].splice(i + 1);
      const next = days[d + 1];
      days[d + 1] = [...rest.filter((c) => !next.includes(c)), ...next];
    }
  }
  const mine = new Map<string, CityPlace[]>();
  const places = !own.size
    ? inp.places
    : (city: string) => {
        let v = mine.get(city);
        if (!v) {
          const base = inp.places(city);
          const more = items.filter((x) => !x.why && x.city === city && own.has(x.id)).map((x) => own.get(x.id)!);
          mine.set(city, (v = more.length ? [...base.filter((p) => !own.has(p.id)), ...more] : base));
        }
        return v;
      };

  // ---- 시각이 없는 곳을 날에 나누기: 갈 날이 적은 곳부터, 같은 날에 정해 둔 곳과 가까운 날로
  const free = items.filter((x) => !x.why && ![...fixed.values()].some((l) => l.some((f) => f.key === x.key)));
  const ids = [...new Set(free.map((x) => x.id))];
  const on = new Map<number, CityPlace[]>();
  const room = days.map((_, d) => {
    let v = Math.max(2, most - 2);
    if (d === 0) v = Math.min(v, Math.max(0, Math.floor((1140 - (inp.fin?.at ?? 665) - 190) / 110)));
    if (d === n - 1) v = Math.min(v, Math.max(0, Math.floor(((inp.fout?.at ?? 1110) - 180 - 620) / 110)));
    for (const f of fixed.get(d) ?? []) v -= Math.ceil((f.dur + 45) / 110);
    return Math.max(0, v);
  });
  const shut = (p: CityPlace, d: number) => parseHoursFor(p.info?.hours?.ko ?? undefined, tripDay(inp.dates?.[d])).closed;
  const daysFor = (x: Item) => (x.day !== undefined ? [x.day] : days.flatMap((r, d) => (r.includes(x.city) ? [d] : []))).filter((d) => !shut(x.p!, d));
  const bed = (d: number): [number, number] | undefined => {
    const h = inp.hotels?.[Math.min(d, n - 2)];
    return h?.lat != null && h?.lng != null ? [h.lng, h.lat] : undefined;
  };
  const push: Push[] = [];
  const done = new Set<string>();
  const todo = free.filter((x) => !done.has(x.id) && done.add(x.id)).map((x) => ({ x, ds: daysFor(x) }));
  for (const { x, ds } of todo.sort((a, b) => (a.x.day === undefined ? 1 : 0) - (b.x.day === undefined ? 1 : 0) || a.ds.length - b.ds.length)) {
    const cost = (d: number) => {
      const here = on.get(d) ?? [];
      const near = [...here, ...(fixed.get(d) ?? []).map((f) => f.p)].map((p) => kmBetween(p.geo, x.p!.geo) ?? 5);
      const same = here.filter((p) => p.kind === x.p!.kind).length;
      const twin = here.some((p) => placeKey(p.id) === placeKey(x.id));
      const over = here.length + 1 - room[d];
      return (
        (near.length ? Math.min(...near) : Math.min(8, 3 + (kmBetween(bed(d), x.p!.geo) ?? 6) * 0.3)) +
        (over > 0 ? 40 * over : (here.length / Math.max(1, room[d])) * 5) +
        (x.p!.kind === 'eat' && same >= 2 ? 60 : x.p!.kind === 'eat' && same ? 6 : x.p!.kind === 'cafe' && same ? 15 : 0) +
        (d === 0 || d === n - 1 ? 3 : 0) +
        (days[d].length > 1 ? 4 : 0) +
        (twin ? 100 : 0)
      );
    };
    const d = [...ds].sort((a, b) => cost(a) - cost(b) || a - b)[0];
    if (d === undefined) {
      x.why = 'closed';
      continue;
    }
    on.set(d, [...(on.get(d) ?? []), x.p!]);
    push.push({ ids: new Set([x.id]), day: d, x: WISH.push });
  }
  return { items, ids: ids.filter((id) => !free.some((x) => x.id === id && x.why)), pin, on, fixed, push, own, days, places };
}
