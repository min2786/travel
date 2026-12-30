/**
 * 비 오는 날: 하루 일정에서 밖에서 보는 곳만 실내로 바꿔요 (민 2026-12-26).
 * 하루를 새로 짜지 않아요. 밥집 · 카페 · 숙소 · 직접 넣은 곳 · 다녀온 곳은 자리도 시각도 그대로 두고, 바꿀 자리마다
 *  - 그 시간에 문을 열고
 *  - 앞뒤 장소에서 멀지 않고 (비 오는 날이라 걷는 길은 더 멀게 봐요)
 *  - 이 여행자에게 점수가 높은 실내를 골라요. 알맞은 곳이 없으면 그 자리는 그대로 둬요.
 * 걷는 길이 길면(10분 넘게) 버스 · 지하철 · 택시로 바꿔 알려 줘요.
 */
import type { Leg, Minutes, StopKind } from '../engine/types';
import { areaTier } from '../lib/districts';
import { hasSubway } from '../lib/cityPlan';
import type { CityPlace } from '../lib/cityCore';
import { mergeConfig, type MasterConfig } from './config';
import { candsOn, feltBetween, kmBetween, legBetween, placeKey, readDay, scoreCands, type Cand } from './day';
import { cityAt, dayKind, hoursAt, tripDay, type OpenHours } from './hours';
import type { MasterInput } from './index';
import { RAIN } from './placeTags';
import { DEFAULT_TRANSPORT, movesOf, type LL, type Moves } from './transport';

export interface SwapStop {
  id: string;
  kind: StopKind;
  /** 지금 일정의 시작 · 끝 시각 (분) */
  at: Minutes;
  end: Minutes;
  /** [경도, 위도]. 우리 장소면 없어도 돼요 */
  geo?: LL | null;
  /** 다음 곳까지의 지금 이동 */
  leg?: { mode: string; minutes: number } | null;
  /** 바꾸지 않을 곳 (직접 넣은 곳 · 다녀온 곳) */
  keep?: boolean;
}
export interface SwapReq {
  stops: SwapStop[];
  /** 다른 날에 이미 있는 장소 */
  used?: string[];
}
export interface Swapped {
  from: string;
  to: string;
  kind: StopKind;
  stay: Minutes;
  hours?: Omit<OpenHours, 'gap'>;
}
export interface SwapOut {
  /** 보낸 곳마다: 0 실내 · 1 섞임 · 2 밖 (모르는 곳은 없어요) */
  air: Record<string, number>;
  /** 지금 일정에서 밖에서 보는 곳 (바꾸지 않는 곳도 들어 있어요) */
  outside: string[];
  swaps: Swapped[];
  /** 곳마다 다음 곳까지의 새 이동 (달라지지 않으면 null) */
  legs: (Leg | null)[];
  /** 걷는 시간(분) [지금, 바꾼 뒤] */
  walk: [number, number];
}

/** 자리마다 견줘 볼 실내 후보 수 · 함께 키우는 갈래 수 */
const TRY = 18;
const WIDTH = 24;
/** 비 오는 날 걸을 만한 가장 긴 시간(분). 이보다 길면 탈것을 봐요 · 탈것이 이만큼까지 더 걸려도 바꿔요 · 걷는 1분마다, 가장 긴 시간을 넘긴 1분마다 더 빼는 점수 */
export const WET_WALK = { max: 10, more: 8, each: 0.1, long: 0.3 };
/** 원래 이동보다 이만큼(분)까지만 더 돌아가요 */
const DETOUR = 25;
const NEAR_KM = 5;
/** 머무는 시간: 그곳에서 보통 머무는 시간의 몇 배까지 줄이고 늘릴지 · 뒤 일정이 앞당겨져도 되는 분 · 가장 짧게 · 작은 가게는 가장 길게 */
const STAY = { least: 0.6, most: 1.45, early: 45, floor: 20, shop: 50 };
/** 일정이 앞당겨지는 1분마다 빼는 점수 */
const EARLY = 0.08;
/** 볼거리 자리에 가게를 넣을 때 빼는 점수. 백화점·쇼핑몰처럼 구경할 것이 많은 곳은 조금만 빼고, 작은 가게는 달리 갈 곳이 없을 때만 넣어요 */
const OTHER = { big: 3, small: 14 };
const BIG = /백화점|아울렛|면세점|[가-힣A-Z]몰(?:$| )|스타필드|코엑스|타임스퀘어|아이파크|센텀시티|더현대|시장$|지하상가/;
const HALL: OpenHours = { open: 600, close: 1080 };
const MAX_STOPS = 30;

type Input = Pick<MasterInput, 'taste' | 'areas' | 'seed' | 'boost' | 'transport' | 'tags' | 'config'> & {
  /** 그날 도는 도시 → 그 도시 장소 */
  packs: Record<string, CityPlace[]>;
  date?: string;
};

export function rainSwap(inp: Input, req: SwapReq): SwapOut {
  const cfg = mergeConfig(inp.config);
  const stops = (Array.isArray(req.stops) ? req.stops : []).slice(0, MAX_STOPS);
  const air = inp.tags?.air ?? {};
  const cities = Object.keys(inp.packs);
  const places = Object.values(inp.packs).flat();
  const byId = new Map(places.map((p) => [p.id, p]));
  const outside = stops.filter((s) => air[s.id] === 2 && (s.kind === 'must' || s.kind === 'shop')).map((s) => s.id);
  const known = Object.fromEntries(stops.filter((s) => air[s.id] != null).map((s) => [s.id, air[s.id]]));
  const same: SwapOut = { air: known, outside, swaps: [], legs: stops.map(() => null), walk: [0, 0] };
  const day = tripDay(inp.date);
  const memo = new Map<string, Moves | undefined>();
  /** 가는 곳이 있는 도시와 그 도시의 이동 값 */
  const cityOf = (g: LL) => {
    if (cities.length < 2) return cities[0];
    const c = cityAt(g);
    // 좌표만으로는 경기도와 서울을 나누지 못해요. 이 하루에 없는 도시로 나오면 경기도로 봐요
    return c === 'seoul' && !cities.includes(c) && cities.includes('gyeonggi') ? 'gyeonggi' : c;
  };
  const movesTo = (g: LL) => {
    const c = cityOf(g);
    if (!memo.has(c)) memo.set(c, movesOf(inp.transport ?? DEFAULT_TRANSPORT, c, dayKind(day), cfg.travel.walkMinPerKm));
    return memo.get(c);
  };
  const move = inp.taste.move ?? 'transit';
  /** 짧은 길도 탈것으로 */
  const ride: MasterConfig = { ...cfg, travel: { ...cfg.travel, walkMaxKm: 0.05, walkMaxKmLong: 0.05 } };
  const legOf = (a: LL, b: LL, at: Minutes): Leg => {
    const moves = movesTo(b);
    let leg = legBetween(cfg, a, b, move, moves, at);
    if (leg.mode === 'walk' && leg.minutes > WET_WALK.max) {
      const by = legBetween(ride, a, b, move === 'taxi' ? 'taxi' : 'transit', moves, at);
      if (by.mode !== 'walk' && by.minutes <= leg.minutes + WET_WALK.more) leg = by;
    }
    return leg.mode === 'subway' && !hasSubway(cityOf(b)) ? { ...leg, mode: 'bus' } : leg;
  };
  const wet = cfg.weights.rainWalk ?? RAIN.walk;
  /** 이동이 깎는 점수 */
  const cost = (leg: Leg, a: LL, b: LL, at: Minutes) =>
    cfg.weights.travelPerMin * (leg.minutes + (leg.mode === 'walk' ? feltBetween(cfg, a, b, move, movesTo(b), at, wet) : 0)) +
    (leg.mode === 'walk' ? WET_WALK.each * leg.minutes + WET_WALK.long * Math.max(0, leg.minutes - WET_WALK.max) : 0);
  const geoOf = (s: SwapStop): LL | undefined => (s.geo && Number.isFinite(s.geo[0]) && Number.isFinite(s.geo[1]) ? [s.geo[0], s.geo[1]] : byId.get(s.id)?.geo);
  const geos = stops.map(geoOf);

  /**
   * i 번째 곳에서 다음 곳까지 (한쪽이나 양쪽이 바뀌었을 때). 공항과 도시 사이 이동에는 수속 · 기차 시간이 들어 있어서 새로 재지 않고,
   * 도시 안에서 자리가 옮겨진 만큼만 더하거나 빼요
   */
  const legAt = (i: number, a: LL, b: LL): Leg => {
    const at = stops[i].end;
    const old = stops[i].leg;
    if (old && cityOf(a) !== cityOf(b)) return { mode: old.mode as Leg['mode'], minutes: old.minutes };
    const oa = geos[i];
    const ob = geos[i + 1];
    if (old && oa && ob && [stops[i], stops[i + 1]].some((s) => s.kind === 'fixed' || s.kind === 'end'))
      return { mode: old.mode as Leg['mode'], minutes: Math.max(5, old.minutes + legOf(a, b, at).minutes - legOf(oa, ob, at).minutes) };
    return legOf(a, b, at);
  };

  const slots = stops.map((s, i) => air[s.id] === 2 && outside.includes(s.id) && !s.keep && !!geos[i] && s.end > s.at);
  const used = new Set([...(req.used ?? []), ...stops.map((s) => s.id)].map(placeKey));
  let inside: Cand[] = [];
  if (slots.some(Boolean)) {
    inside = cities.flatMap((city) => {
      const all = scoreCands(inp.packs[city].filter((p) => air[p.id] === 0 && (p.kind === 'must' || p.kind === 'shop')), inp.taste, cfg, (g) => {
        const t = areaTier(city, inp.areas?.[city], g);
        return t === 'in' ? cfg.weights.area : t === 'near' ? cfg.weights.areaNear : 0;
      }, undefined, undefined, inp.boost, typeof inp.seed === 'string' ? inp.seed.slice(0, 80) : undefined, inp.tags);
      return candsOn(all, inp.packs[city], used, day);
    });
  }

  interface Way {
    /** 고른 실내 (자리 번호 → 후보). 그대로 두면 없어요 */
    got: Map<number, { c: Cand; stay: Minutes; start: Minutes }>;
    ids: string[];
    pos?: LL;
    t: Minutes;
    score: number;
  }
  let ways: Way[] = [{ got: new Map(), ids: [], pos: undefined, t: stops[0]?.at ?? 0, score: 0 }];
  stops.forEach((s, i) => {
    const here = geos[i];
    const legIn = i ? stops[i - 1].leg?.minutes ?? 0 : 0;
    /** 앞 곳을 떠나는 시각 (막히는 시간을 볼 때만 써요) */
    const off = i ? stops[i - 1].end : s.at;
    if (!slots[i]) {
      ways = ways.map((w) => {
        let score = w.score;
        // 바로 앞을 바꿨으면 여기까지 오는 길을 다시 재요 (늦으면 안 돼요: 아래에서 머무는 시간을 맞춰 뒀어요)
        if (i && w.got.has(i - 1) && w.pos && here) score -= cost(legAt(i - 1, w.pos, here), w.pos, here, off);
        return { ...w, pos: here ?? w.pos, t: s.end, score };
      });
      return;
    }
    const nextGeo = geos[i + 1];
    const nextAt = stops[i + 1]?.at;
    const legOut = s.leg?.minutes ?? 0;
    const grown: Way[] = [];
    for (const w of ways) {
      const from = w.pos;
      // 앞뒤에서 가까우면서 점수가 높은 곳부터 추려요 (제대로 재는 것은 몇 곳만)
      const near = inside
        .filter((c) => !w.ids.includes(placeKey(c.p.id)) && cityOf(c.p.geo as LL) === cityOf(here as LL))
        .map((c) => {
          const km = (from ? kmBetween(from, c.p.geo)! : 0) + (nextGeo ? kmBetween(c.p.geo, nextGeo)! : 0);
          return { c, like: c.base - (c.p.kind !== 'shop' || s.kind === 'shop' ? 0 : BIG.test(c.p.name.ko) ? OTHER.big : OTHER.small), km };
        })
        .sort((a, b) => b.like - a.like - cfg.weights.travelPerMin * 6 * (b.km - a.km))
        .slice(0, TRY);
      let any = false;
      for (const { c, like } of near) {
        readDay(c);
        if (c.closed) continue;
        const g = c.p.geo as LL;
        const a = from ? legAt(i - 1, from, g) : undefined;
        const b = nextGeo ? legAt(i, g, nextGeo) : undefined;
        // 앞뒤가 비었거나 다른 도시면 돌아가는 길을 잴 수 없어요. 원래 가려던 곳 가까이에서만 골라요
        if (![from, nextGeo].some((x) => x && cityOf(x) === cityOf(g)) && kmBetween(here, g)! > NEAR_KM) continue;
        if ((a?.minutes ?? 0) + (b?.minutes ?? 0) > legIn + legOut + DETOUR) continue;
        // 시간을 모르는 실내는 낮에만 연다고 봐요 (화면에는 안 보여 줘요)
        let start = i ? w.t + (a?.minutes ?? 0) : s.at;
        const h = hoursAt(c.hours, start) ?? HALL;
        if (h?.open != null && start < h.open) {
          if (h.open - start > cfg.search.maxWait) continue;
          start = h.open;
        }
        // 다음 곳에 원래 시각에 닿게 떠나요
        const leave = nextAt != null && b ? nextAt - b.minutes : s.end;
        const most = c.p.kind === 'shop' && !BIG.test(c.p.name.ko) ? Math.min(c.stay, STAY.shop) : c.stay * STAY.most;
        let end = Math.min(leave, start + Math.round(most / 5) * 5);
        if (h?.close != null) end = Math.min(end, h.close);
        const stay = end - start;
        if (stay < Math.max(STAY.floor, c.stay * STAY.least)) continue;
        if (h?.lastEntry != null && start > h.lastEntry) continue;
        if (h?.gap && start < h.gap[1] && end > h.gap[0]) continue;
        const early = leave - end;
        if (early > STAY.early && slots[i + 1] !== true) continue;
        // 다음 곳으로 가는 길은 다음 자리에서 재요
        const score = w.score + like - EARLY * Math.max(0, early) - (a && from ? cost(a, from, g, off) : 0);
        any = true;
        grown.push({ got: new Map(w.got).set(i, { c, stay, start }), ids: [...w.ids, placeKey(c.p.id)], pos: g, t: end, score });
      }
      // 알맞은 실내가 없을 때만 그대로 둬요
      if (!any) grown.push({ ...w, pos: here, t: s.end, score: w.score - 100 });
    }
    ways = grown.sort((a, b) => b.score - a.score).slice(0, WIDTH);
  });
  const best = ways.reduce((a, b) => (b.score > a.score ? b : a), ways[0]);
  if (!best) return same;

  const at = stops.map((_, i) => (best.got.get(i)?.c.p.geo as LL | undefined) ?? geos[i]);
  let before = 0;
  let after = 0;
  const legs = stops.map((s, i): Leg | null => {
    const old = s.leg;
    if (old?.mode === 'walk') before += old.minutes;
    const a = at[i];
    const b = at[i + 1];
    let leg: Leg | null = null;
    // 다녀온 곳까지의 이동은 지난 일이라 그대로 둬요
    if (i + 1 < stops.length && old && a && b && !(stops[i + 1].keep && s.keep)) {
      const moved = best.got.has(i) || best.got.has(i + 1);
      if (moved || (old.mode === 'walk' && old.minutes > WET_WALK.max)) {
        const v = moved ? legAt(i, a, b) : legOf(a, b, s.end);
        // 바꾼 곳이 없는 길은 더 늦어지지 않을 때만 탈것으로 바꿔요 (뒤 일정이 밀리지 않게)
        if (moved || (v.mode !== 'walk' && v.minutes <= old.minutes)) leg = v;
      }
    }
    const now = leg ?? old;
    if (now?.mode === 'walk') after += now.minutes;
    return leg;
  });
  return {
    air: known,
    outside,
    swaps: [...best.got].map(([i, { c, stay, start }]) => {
      const { gap: _, ...hours } = hoursAt(c.hours, start) ?? {};
      return { from: stops[i].id, to: c.p.id, kind: c.p.kind as StopKind, stay, ...(c.hours && !c.guess ? { hours } : {}) };
    }),
    legs,
    walk: [before, after],
  };
}
