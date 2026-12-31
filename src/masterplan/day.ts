/**
 * 하루 일정 짜기 (마스터플랜 핵심).
 * 하루의 틀(시작 · 끝 · 점심 · 저녁 · 공항 마감)을 먼저 잡고, 장소를 하나씩 붙여 가며 후보 여러 개를 동시에 키워요(빔 서치).
 * 장소를 붙일 때마다 이동 · 영업시간 · 끝 시각(공항이면 짐 찾기까지)을 계산해 안 맞는 것은 버리고, 끝에서 점수가 가장 높은 것을 내요.
 */
import type { BoostMap } from './modules';
import type { Leg, Minutes } from '../engine/types';
import type { CityPlace } from '../lib/cityCore';
import { WHOLE } from './courses';
import { cityAt, hoursAt, parseHoursFor, sunset, type OpenHours, type PlanDay } from './hours';
import { quarter, type Near as Stations } from './transit';
import { ROAD_FIT, taxiMin, type Moves } from './transport';
import type { MasterConfig } from './config';
import { HALF_DAY, HISTORY_MUSEUM, KPOP_ONLY, SNACK_NAME, ASK, SHOW_GUESS, withOf, CLIMB, KID_FUN, visitOf, FAIR_STAY, REST_RISK, AGAIN, BUDGET, DINNER, EASE, MARKET_GUESS, MEAL_NEAR, WANT, WANT_TAG, STAY_PLACE, SAME_PLACE, SEASON_ONLY, STAY_MORE, THEMES, TOUR_MENU, HARD_FOOD, WINTER_COLD, EAT_MARKET, GOOD_HOURS, DARK_NATURE, OFF_HOUR, TURN_BACK, FAR_MOVE, HOME_MOVE, LATE_SHOP, CARRY_STOP, PASS_BY, SIDE_PLACES, MINOR_SIDE, HOME_FOOD, HOME_CUT, BUDGET_FOOD, AVOID_MORE, CAFE_FULL, PALACE_DAY, CARRY_MORE, BAR, OFF_LIKE, ODD_SHOP, VARY_LESS, LANDMARK, LUNCH_MARKET } from './facts';
import { layer, rx, scoreFor, tagRule } from './profiles';
import { MENU_RULES } from './menus';
import { kinOf, KIN_NAME, menuNo, MORE_MENUS, RAIN, RAIN_NOTE, SAME_KIN, GUIDE, type Guide, type TagInfo } from './placeTags';
import { TAG_DEFS, PLACE_MTAGS } from './tags';
import type { RelatedRank } from './related';

type Cat = 'eat' | 'cafe' | 'shop' | 'see';
const CAT: Record<string, Cat> = { eat: 'eat', cafe: 'cafe', shop: 'shop', must: 'see' };
const CAT_LIKES: Record<Cat, string[]> = {
  eat: ['food', 'market'],
  cafe: ['cafe'],
  shop: ['shop'],
  see: ['sight', 'night', 'nature', 'kpop'],
};
const EXPECT_CATS: Record<string, Cat[]> = { sight: ['see'], food: ['eat'], shop: ['shop'], local: ['eat', 'cafe'] };

export interface DayTaste {
  who?: string | null;
  avoid?: string[];
  /** 여행자 지역 (jp · tw · en · zh) */
  region?: string | null;
  /** 직접 만든 선택지 id */
  picks?: string[];
  expect: string | null;
  likes: string[];
  pace: number;
  budget?: number;
  move?: 'transit' | 'taxi' | 'walk';
}

type Geo = [number, number] | undefined;

/** 장소의 마스터플랜 태그 (서버 값 → 없으면 레포 기본표) */
/** 안내 자료의 좋은 시간대 → GOOD_HOURS 와 같은 꼴 */
const hoursOf = (g?: Guide): [number?, number?, number?] | undefined => (g && (g[2] || g[3]) ? [g[2] || undefined, g[3] || undefined] : undefined);
export const mtagsOf = (p: CityPlace): string[] => p.mtags ?? PLACE_MTAGS[p.id] ?? [];

export function kmBetween(a: Geo, b: Geo) {
  if (!a || !b) return undefined;
  const R = 6371;
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b[1] - a[1]);
  const dLng = r(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[1])) * Math.cos(r(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 같은 도시 안 이동 */
export function legBetween(cfg: MasterConfig, a: Geo, b: Geo, move: DayTaste['move'], moves?: Moves, at?: Minutes): Leg {
  const t = cfg.travel;
  const d = kmBetween(a, b);
  if (d == null) return { mode: 'bus', minutes: 25 };
  const walkMax = move === 'walk' ? t.walkMaxKmLong : t.walkMaxKm;
  if (d <= walkMax) return { mode: 'walk', minutes: Math.max(1, Math.round(d * t.walkMinPerKm)) };
  if (move === 'taxi' && moves?.road && at != null) return { mode: 'taxi', minutes: taxiMin(moves, a!, b!, d, at) };
  if (move === 'taxi') return { mode: 'taxi', minutes: Math.round((moves?.taxi[0] ?? t.taxiBase) + d * (moves?.taxi[1] ?? t.taxiPerKm) * (moves && at != null ? moves.at(at) : 1)) };
  if (moves?.transit) {
    const r = moves.transit.leg(a!, b!, d, at != null ? moves.transit.at(at) : 0);
    return { mode: r.mode, minutes: r.minutes };
  }
  return { mode: d > 4 ? 'subway' : 'bus', minutes: Math.min(t.maxTransit, Math.round(t.transitBase + d * t.transitPerKm)) };
}

/** 걷는 분이 불편한 만큼 (비 오는 날은 1분마다 wet 분 더) */
const feltWalk = (min: number, wet: number) => quarter(EASE.walk * Math.max(0, min - EASE.walkFree) + wet * min);
/** 그 길이 불편해서 더 길게 느끼는 분 (갈아타기 · 많이 걷기 · 붐빔). 점수에만 써요 */
export function feltBetween(cfg: MasterConfig, a: Geo, b: Geo, move: DayTaste['move'], moves?: Moves, at?: Minutes, wet = 0): number {
  const d = kmBetween(a, b);
  if (d == null || move === 'walk') return 0;
  if (d <= cfg.travel.walkMaxKm) return feltWalk(d * cfg.travel.walkMinPerKm, wet);
  if (move === 'taxi' || !moves?.transit) return 0;
  return moves.transit.leg(a!, b!, d, at != null ? moves.transit.at(at) : 0).felt;
}

/** 점수의 까닭. 글은 일정에 든 곳만 필요해서, 만드는 법만 이어 두고 물어볼 때 만들어요 (tell) */
export interface Notes {
  up?: Notes;
  say: () => string | string[];
}
export const note = (up: Notes | undefined, say: () => string | string[]): Notes => ({ up, say });
export const tell = (n: Notes | undefined): string[] => {
  const out: (string | string[])[] = [];
  for (let x = n; x; x = x.up) out.push(x.say());
  return out.reverse().flat();
};

export interface Cand {
  p: CityPlace;
  cat: Cat;
  base: number;
  parts?: Notes;
  stay: number;
  stayNote?: string;
  /** 아직 영업시간을 안 읽은 날 (readDay 가 읽으면 없어져요) */
  day?: number | PlanDay;
  hours?: OpenHours;
  closed: boolean;
  /** 메뉴 묶음 (MENU_RULES 자리의 비트 · 모르거나 안 볼 때는 0) */
  menu?: number;
  /** 메뉴의 큰 갈래 (태그가 있을 때만 · 모르면 0) */
  kin?: number;
  /** 비슷한 곳 묶음 번호 (facts.ts 의 THEMES, 1부터) */
  theme?: number;
  /** 야경 장소: 이 시각(분)보다 일찍 떠나면 야경 점수(lightLoss)를 도로 빼요 */
  duskAt?: Minutes;
  /** 자연 장소: 이 시각(분)보다 늦게 도착하면 어두워서 자연 점수(lightLoss)를 도로 빼요 */
  darkAt?: Minutes;
  lightLoss?: number;
  /** 불빛 없는 자연: 이 시각(분)보다 늦게는 도착하지 않아요 (./facts 의 DARK_NATURE) */
  lastAt?: Minutes;
  /** 겨울에 밋밋한 찬 음식 · 겨울 공원 · 먹는 시장 */
  cold?: boolean;
  park?: boolean;
  bites?: boolean;
  /** 야경·자연 점수가 아니라 시각이 안 맞아 빼는 점수 (./facts 의 GOOD_HOURS) */
  offHour?: boolean;
  /** K-Pick 집 */
  ours?: boolean;
  /** 장소 안내 자료 (./placeTags) */
  guide?: Guide;
  /** 영업시간이 적혀 있지 않아 어림한 것 (화면에는 안 보여 줘요) */
  guess?: boolean;
  /** 쉬는 날을 모를 때 요일마다 빼는 점수 */
  risk?: number[];
  /** 좋아한다고 고른 것 가운데 이 장소에 있는 태그 */
  wants?: string[];
  /** 꼭 갈 곳으로 담은 곳 (바로 옆의 같은 종류라도, 늦은 시각이라도 넣어요) */
  asked?: boolean;
}
/** 쉬는 날(또는 여는 요일)을 알 수 있는 글인지 */
export const tellsRest = (t?: string) => !!t && /휴[무관궁점업]|무휴|매일|상시|24\s*시간|[일월화수목금토](?:요일)?\s*[~\-–]\s*[일월화수목금토]|\/\s*-?\s*(?:매주\s*)?[일월화수목금토]요일/.test(t);
/** 닫는 비율을 볼 종류: 볼거리는 전시관(hall)과 늘 열린 곳(open)을 따로 봐요 */
export const riskKind = (kind: string, name: string) =>
  kind !== 'must' ? kind : /박물관|미술관|기념관|전시관|문화관|역사관|도서관|아트센터|갤러리|과학관|문학관|체험관/.test(name) ? 'hall' : /공원|해변|해수욕장|거리|골목|마을|산$|호$|다리|항$|길$|전망대/.test(name) ? 'open' : 'must';

export interface Pick {
  c: Cand;
  leg?: Leg;
  arrive: Minutes;
  start: Minutes;
  end: Minutes;
  why: string[];
}
/** 짜는 동안의 Pick (까닭 글은 고른 일정만 만들어요) */
type Draw = Omit<Pick, 'why'> & { why: () => string[] };

/** 못 먹는 것을 볼 때 읽는 글: 이름 · 메뉴 · 설명 (한국어) */
export const foodText = (p: CityPlace) => [p.name.ko, p.info?.price?.ko, p.info?.desc.ko].filter(Boolean).join(' ');
/** 못 먹는 것이 적혀 있는 식당인지 */
export const cannotEat = (p: CityPlace, avoid: string[] | undefined, cfg: MasterConfig): boolean =>
  p.kind === 'eat' && !!avoid?.some((a) => cfg.avoidRules[a] && (rx(cfg.avoidRules[a]).test(foodText(p)) || AVOID_MORE[a]?.test(foodText(p))));
/** 짧은 소개를 쓰는 곳의 긴 소개 글 (server.ts 가 채워요). 새 설문의 못 먹는 것(no: · diet:)만 이것까지 읽어요 */
export const FOOD_MORE = new WeakMap<CityPlace, string>();
const HENS = '닭|오리|양고기|양갈비|양꼬치';
/** 고기집 표시(tags.no 의 meat)만 있고 무슨 고기인지 글에 없으면, 돼지나 소를 못 먹는 사람에게는 넣지 않아요 */
const OTHER_MEAT: Record<string, string> = { pork: `한우|소고기|쇠고기|소갈비|갈비탕|등심|안심|차돌|불고기|육회|설렁탕|곰탕|${HENS}`, beef: `돼지|한돈|삼겹|목살|족발|보쌈|${HENS}` };
/** 이 식당에 못 먹는 것이 있는지 (글과 태그를 함께) */
export function noFood(p: CityPlace, avoid: string[] | undefined, cfg: MasterConfig, no?: string[]): boolean {
  if (p.kind !== 'eat' || !avoid?.length) return false;
  if (cannotEat(p, avoid, cfg) || avoid.some((a) => no?.includes(a))) return true;
  // 새 답의 규칙은 answers.ts 가 넣어 줘요. 없으면 여기까지
  if (!cfg.avoidRules.pork) return false;
  const all = `${foodText(p)} ${FOOD_MORE.get(p) ?? ''}`;
  if (avoid.some((a) => cfg.avoidRules[a] && rx(cfg.avoidRules[a]).test(all))) return true;
  const kinds = ['pork', 'beef'].filter((a) => avoid.includes(a));
  return !!no?.includes('meat') && kinds.length > 0 && !rx(kinds.length > 1 ? HENS : OTHER_MEAT[kinds[0]]).test(all);
}
/** 무슨 음식인지 알 수 있는 말 ('한식당이에요' 만으로는 몰라요) */
const KNOWN_FOOD =
  /국수|소바|우동|막국|냉면|쫄면|라면|제면|쌀국|수제비|옹심이|두부|비지|콩국|콩나물|떡볶|파스타|스파게|피자|카레|커리|보리밥|쌈밥|비빔밥|돌솥|찌개|된장|청국장|메밀|묵[밥집]|나물|버섯|파전|감자전|빈대떡|부침|빵|베이글|와플|브런치|샐러드|샌드|토스트|팥|떡|죽[ ,집/]|도넛|케이크|커피|디저트|타코|고랭|락사/;
const UNKNOWN_FOOD = 8;
/** '꼭 있어야' 태그가 있는 곳이 한 종류(식당·카페…)에 이보다 적으면 거르지 않고 먼저 고르기만 해요. 안 그러면 태그가 모자란 도시는 일정이 통째로 비어요 */
const MUST_MIN = 10;
/** 해가 지고 이만큼(분)은 더 있어야 야경을 본 것으로, 해 지기 이만큼(분) 전에는 도착해야 자연을 본 것으로 쳐요 */
const DUSK_MIN = 40;

/** 여행 번호와 장소로 정하는 0~1 사이 값. 무작위가 아니라서 같은 여행은 다시 짜도 그대로예요 */
export function chance(seed: string, id: string): number {
  let h = 0x811c9dc5;
  const s = `${seed}:${id}`;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** 이 장소가 몇 점이고 왜 그런지 */
export function makeCands(
  places: CityPlace[],
  used: Set<string>,
  taste: DayTaste,
  cfg: MasterConfig,
  day: number | PlanDay,
  ...rest: ScoreRest
): Cand[] {
  const out = candsOn(scoreCands(places, taste, cfg, ...rest), places, used, day);
  out.forEach(readDay);
  return out;
}

/** 날짜와 상관없이 정해지는 점수 (여행에 한 번만 매기면 돼요) */
export interface Scored extends Cand {
  /** 야경 점수를 받은 곳 · 자연 점수를 받은 곳 */
  light?: 'dusk' | 'dark';
  /** 0 실내 · 1 안팎이 섞임 · 2 밖 (태그가 있을 때만) */
  air?: number;
}
/** 비 오는 정도(0~1)와 규칙 값으로 정한 감점 [실내, 안팎이 섞임, 밖] */
export const rainCut = (cfg: MasterConfig, rain: number): number[] | undefined =>
  rain > 0 ? [0, rain * (cfg.weights.rainBoth ?? RAIN.air[1]), rain * (cfg.weights.rainOut ?? RAIN.air[2])] : undefined;
/** 그날의 후보: 이미 쓴 곳을 빼고 해 지는 시각을 넣어요. 영업시간은 볼 때 읽어요 (readDay) */
const TWIN = new Map(SAME_PLACE.flatMap((g) => g.map((id) => [id, g[0]] as const)));
/** 같은 곳이면 같은 열쇠 */
export const placeKey = (id: string) => TWIN.get(id) ?? id;
/** 그 철이 아니면 볼 것이 없는 곳인지 (날짜를 모르면 넣지 않아요) */
const offSeason = (id: string, day: number | PlanDay) => {
  const s = SEASON_ONLY[id];
  if (!s) return false;
  const d = typeof day === 'number' ? undefined : day.date;
  const md = d ? (d.getUTCMonth() + 1) * 100 + d.getUTCDate() : 0;
  return md < s[0] || md > s[1];
};
export function candsOn(all: Scored[], places: CityPlace[], used: Set<string>, day: number | PlanDay, missing?: Set<string>, wantScore = WANT.score, again?: { went: [number, number][]; hotel?: [number, number]; score?: number }, wet?: number[], fit = 1): Cand[] {
  const sun = sunset(day, places.find((p) => p.geo)?.geo);
  const out: Cand[] = [];
  const month = typeof day === 'number' ? 0 : (day.date?.getUTCMonth() ?? -1) + 1;
  const winter = fit * (month === 12 || month === 1 || month === 2 ? 1 : 0);
  const chilly = fit * (month >= 11 || (month >= 1 && month <= 3) ? 1 : 0);
  const wd = typeof day === 'number' ? day : day.wd;
  for (const { p, cat, base: b0, parts: p0, stay, stayNote, menu, kin, air, light, lightLoss: loss0, risk, wants, ours, theme, cold, park, bites, guide } of all)
    if (p.geo && !used.has(placeKey(p.id)) && !offSeason(p.id, day)) {
      const cut = risk?.[wd] ?? 0;
      // 좋아한다고 골랐는데 이 여행에 아직 없는 것
      const w = missing?.size && wants?.some((t) => missing.has(t)) ? wantScore : 0;
      // 앞날에 간 동네를 또 가는 것
      const ag = again?.went.length && (again.score ?? AGAIN.score);
      const back = ag && (!again.hotel || kmBetween(p.geo, again.hotel)! > AGAIN.hotelKm) && again.went.some((g) => Math.abs(p.geo![1] - g[1]) * 111 < AGAIN.km && kmBetween(p.geo, g)! < AGAIN.km) ? ag : 0;
      const damp = (air && wet?.[air]) || 0;
      const chill = (cold ? chilly * WINTER_COLD.score : 0) + (park ? winter * (/한강/.test(p.name.ko) ? OFF_HOUR.river : OFF_HOUR.winter) * (wants?.includes('nature') ? (/한강/.test(p.name.ko) ? 0.6 : 0) : 1) : 0);
      const base = b0 - cut + w - back - damp - chill;
      const lightLoss = loss0 && w ? loss0 + w : loss0;
      let parts = cut >= 0.05 ? note(p0, () => `쉬는 날을 몰라요 −${cut.toFixed(1)}`) : p0;
      if (damp) parts = note(parts, () => `${RAIN_NOTE[air!]} −${damp.toFixed(1)}`);
      if (chill) parts = note(parts, () => `${cold ? '추운 철의 찬 음식' : '겨울 공원'} −${chill}`);
      if (back) parts = note(parts, () => `앞날에 간 동네 −${back}`);
      if (w) parts = note(parts, () => `골랐는데 아직 없는 것 +${w}`);
      let duskAt = light === 'dusk' ? sun + DUSK_MIN : undefined;
      let darkAt = light === 'dark' ? sun - DUSK_MIN : undefined;
      let loss = lightLoss;
      let offHour = false;
      // 추운 철에는 해가 진 뒤의 공원 · 한강에 안 가요 (야경이나 자연을 골랐어도)
      const eve = (GOOD_HOURS[p.id]?.[0] ?? 0) >= 960; // 노을·야경을 보러 가는 곳은 겨울에도 해 질 무렵에
      if (light && fit && winter > 0 && park && !eve) {
        offHour = true;
        duskAt = winter >= 1 ? OFF_HOUR.warmFrom : undefined; // 한겨울 공원은 볕이 드는 오후에
        darkAt = sun - OFF_HOUR.early;
        loss = fit * OFF_HOUR.cold;
      }
      if ((!light || eve || GOOD_HOURS[p.id]) && fit && cat !== 'eat' && cat !== 'cafe') {
        const good = GOOD_HOURS[p.id] ?? hoursOf(guide);
        const dim = air === 2 && cat === 'see' && (!mtagsOf(p).includes('night') || (winter > 0 && !!park));
        if (good || dim) {
          offHour = true;
          duskAt = eve ? Math.max(good![0]!, sun - 45) : good?.[0];
          darkAt = good ? good[1] : sun;
          loss = Math.max(eve ? (lightLoss ?? 0) : 0, fit * (good ? (good[2] ?? OFF_HOUR.score) : OFF_HOUR.dark));
        }
      }
      const wild = fit && cat === 'see' ? fixedOf(p).wild : 0;
      const lastAt = wild ? sun - (wild > 1 ? DARK_NATURE.early : 0) : undefined;
      out.push({ ...(lastAt ? { lastAt } : {}), wants, ours, theme, bites, offHour, p, cat, base, parts, stay, stayNote, day, hours: undefined, closed: false, menu, kin, duskAt, darkAt, lightLoss: loss });
    }
  return out;
}
/** 안내 자료의 머무는 시간. 긴 곳은 그대로 넣으면 다른 대표 명소가 빠져서 70분 넘는 부분은 반만 봐요 */
const guideStay = (g?: Guide) => (g ? Math.round(Math.min(g[1], 70 + (g[1] - 70) / 2) / 5) * 5 : 0);
const MUSEUM = /박물관|미술관|기념관|전시관/;
/** 비슷한 곳 묶음 번호 (1부터, 없으면 0) */
const THEME_NO = new Map<string, number>();
const themeNo = (name: string) => {
  let v = THEME_NO.get(name);
  if (v === undefined) THEME_NO.set(name, (v = THEMES.findIndex((t) => t.re.test(name) && !t.not?.test(name)) + 1));
  return v;
};
/** 묶음마다 몇 곳 갔는지를 네 자리(0~15)씩 한 숫자에 담아요 */
export const addTheme = (had: number, theme = 0) => (theme && themeHad(had, theme) < 15 ? had + (1 << (4 * (theme - 1))) : had);
const themeHad = (had: number, theme: number) => (had >>> (4 * (theme - 1))) & 15;
/** 한 곳에서 가장 오래 머무는 시간까지 남은 분 (식사 때를 기다리며 더 머물 때) */
export const moreOf = (c: Cand, cfg: MasterConfig) =>
  // 배·버스 시간이 정해진 반나절 코스는 더 머물지 않아요
  HALF_DAY[c.p.id] ? 0 :
  // 하루를 보내는 놀이공원은 안에서 저녁 먹을 때까지 있어요
  (STAY_PLACE[c.p.name.ko] ?? 0) >= 300 && LINGER(cfg) ? 100 : Math.max(0, Math.floor(Math.min(LINGER(cfg), c.stay * ((STAY_PLACE[c.p.name.ko] ?? c.guide?.[1] ?? 999) <= STAY_MORE.small || c.p.kind === 'shop' || (c.p.minor && c.cat !== 'eat') ? STAY_MORE.smallRatio : (cfg.search.stayMore ?? STAY_MORE.ratio)), Math.max(STAY_MORE.least, (cfg.search.stayTop ?? STAY_MORE.top) - c.stay))));
const isMarket = (p: CityPlace) => p.kind !== 'eat' && p.kind !== 'cafe' && /시장$/.test(p.name.ko);
/** 그날의 영업시간을 읽어 둬요 (한 번만). 점수가 낮아 볼 일이 없는 곳까지 읽지 않으려고 따로 뒀어요 */
export function readDay(c: Cand): void {
  if (c.day === undefined) return;
  const h = parseHoursFor(c.p.info?.hours?.ko ?? c.p.info?.hours?.ja, c.day);
  c.day = undefined;
  c.hours = h.hours;
  const show = ASK.seoul.try_show.includes(c.p.id);
  const guess = show ? SHOW_GUESS : isMarket(c.p) ? MARKET_GUESS : undefined;
  if ((!c.hours || show) && !h.closed && guess) {
    c.hours = { ...guess };
    c.guess = true;
  }
  c.closed = !!h.closed;
  const half = HALF_DAY[c.p.id];
  if (half) {
    if (!h.hours) c.guess = true; // 배 시간은 철마다 달라서 영업시간으로 보여 주지 않아요
    c.hours = { open: half.from, lastEntry: half.last, close: half.close };
  }
}

/** 한 사람이 쓸 만한 값(원): 적힌 메뉴 값의 가운데. 여럿이 나눠 먹는 것은 나눠요. 모르면 undefined */
const PRICES = new Map<string, number>();
export function priceOf(p: CityPlace): number | undefined {
  const t = p.info?.price?.ko;
  if (!t) return undefined;
  let v = PRICES.get(t);
  if (v === undefined) {
    const got: number[] = [];
    for (const part of t.split(/\s\/\s|>|\n/))
      for (const m of part.matchAll(/(\d{1,3}(?:,\d{3})+|\d{4,6})(?=\s*(?:-\s*\d{1,3}(?:,\d{3})+\s*)?원)/g)) {
        let won = Number(m[1].replace(/,/g, ''));
        const people = Number(part.match(/([2-9])\s*(?:인|~\d인)/)?.[1] ?? 0);
        if (people) won /= people;
        else if (won > 30000 && /찜|전골|탕|모[둠듬]|세트|한마리|한판|백숙|[대중소]\)|\([대중소]/.test(part)) won /= 2.5;
        if (won >= 3000) got.push(won);
      }
    got.sort((a, b) => a - b);
    v = got.length ? got[got.length >> 1] : 0;
    if (PRICES.size > 5000) PRICES.clear();
    PRICES.set(t, v);
  }
  return v || undefined;
}

type ScoreRest = [
  areaBonus: (geo?: [number, number]) => number,
  excluded?: Set<string>,
  stayOver?: Record<string, number>,
  boost?: BoostMap,
  seed?: string,
  tags?: TagInfo,
];
/** 이름·설명 글만 보고 정해져서 늘 같은 것 (여행마다 다시 읽지 않게 기억해요) */
interface Fixed {
  food: string;
  hard: number;
  known: boolean;
  climb: boolean;
  kpopOnly: boolean;
  kid: boolean;
  museum: boolean;
  odd: boolean;
  market: boolean;
  bites: boolean;
  cold: boolean;
  theme: number;
  park: boolean;
  /** 해가 지면 안 가는 곳: 1 바닷가 · 2 숲과 오름 */
  wild: number;
  tells: boolean;
  risk: string;
}
const FIXED = new WeakMap<CityPlace, Fixed>();
function fixedOf(p: CityPlace): Fixed {
  let f = FIXED.get(p);
  if (f) return f;
  const ko = p.name.ko;
  const eat = p.kind === 'eat';
  const eats = eat || p.kind === 'cafe';
  const food = eats ? foodText(p) : '';
  const theme = eats ? 0 : themeNo(ko);
  f = {
    food,
    hard: eat ? (HARD_FOOD.re.test(food) ? -HARD_FOOD.score : 0) - (BAR.test(p.info?.desc?.ko ?? '') || BAR.test(ko) ? 12 : 0) : 0,
    known: eat && KNOWN_FOOD.test(food),
    climb: CLIMB.test(ko),
    kpopOnly: !eat && KPOP_ONLY.re.test(ko),
    kid: !eat && KID_FUN.test(ko),
    museum: MUSEUM.test(ko),
    odd: !eat && ODD_SHOP.test(ko),
    market: /시장$/.test(ko),
    bites: !eat && (EAT_MARKET.re.test(ko) || SNACK_NAME.test(ko)),
    cold: eat ? WINTER_COLD.re.test(ko) : p.kind === 'cafe' && /빙수|부빙/.test(ko),
    theme,
    park: theme > 0 && (THEMES[theme - 1].ko === '한강' || THEMES[theme - 1].ko === '공원'),
    wild: !eats && p.geo && DARK_NATURE.re.test(ko) && !DARK_NATURE.lit.test(ko) && DARK_NATURE.cities.includes(cityAt(p.geo)) ? (DARK_NATURE.deep.test(ko) ? 2 : 1) : 0,
    tells: tellsRest(p.info?.hours?.ko ?? p.info?.hours?.ja),
    risk: riskKind(p.kind, ko),
  };
  FIXED.set(p, f);
  return f;
}
export function scoreCands(
  places: CityPlace[],
  taste: DayTaste,
  cfg: MasterConfig,
  areaBonus: (geo?: [number, number]) => number,
  excluded: Set<string> = new Set(),
  stayOver: Record<string, number> = {},
  /** 취향·개인화·K-Pick 을 합친 장소별 점수 (./modules) */
  boost?: BoostMap,
  /** 여행 번호. 있으면 비슷한 점수끼리는 여행마다 다른 곳을 골라요 (없으면 지금과 같아요) */
  seed?: string,
  /** 장소 태그 (./placeTags). 없으면 글자로 알아맞힌 메뉴만 써요 */
  tags?: TagInfo,
  /** 꼭 갈 곳으로 담은 곳: 취향 때문에 빼지 않아요 (못 먹는 것은 그대로 빼요) */
  asked?: Set<string>,
): Scored[] {
  const w = cfg.weights;
  const out: Scored[] = [];
  const lay = layer(cfg, taste);
  const tr = tagRule(cfg, taste);
  const stayPlace = cfg.stayPlace ?? STAY_PLACE;
  const fairStay = cfg.fairStay ?? FAIR_STAY;
  const rest = cfg.restRisk ?? REST_RISK;
  const riskOf: Record<string, number[]> = {};
  for (const k in rest.rate) riskOf[k] = rest.rate[k].map((v) => v * rest.score);
  const tname = (id: string) => (cfg.tags?.length ? cfg.tags : TAG_DEFS).find((t) => t.id === id)?.ko ?? id;
  const hasMust: Record<string, number> = {};
  if (tr.must.length)
    for (const p of places) {
      const mt = mtagsOf(p);
      if (tr.must.every((t) => mt.includes(t))) hasMust[p.kind] = (hasMust[p.kind] ?? 0) + 1;
    }
  // K-POP 장소가 없는 도시는 연예인 · 촬영지로 대신해요
  const kpop = !taste.likes.includes('kpop') || places.some((p) => mtagsOf(p).includes('kpop')) ? 'kpop' : 'celeb';
  const tagOf = (l: string) => (l === 'kpop' ? kpop : WANT_TAG[l]);
  const trLike = kpop === 'celeb' ? tr.like.map((t) => (t === 'kpop' ? kpop : t)) : tr.like;
  /** 한 곳의 점수. parts 를 넘기면 까닭도 적어요 (글 만들기가 점수 셈보다 오래 걸려서 물어볼 때만) */
  const one = (p: CityPlace, parts?: string[]): Scored | undefined => {
    const cat = CAT[p.kind];
    if (!cat || excluded.has(p.id)) return undefined;
    const want = !!asked?.has(p.id);
    const mt = mtagsOf(p);
    const f = fixedOf(p);
    // 꼭 있어야 · 빼 주세요 (태그로 걸러요)
    const soft = (hasMust[p.kind] ?? 0) < MUST_MIN;
    if (!want && !soft && tr.must.some((t) => !mt.includes(t))) return undefined;
    if (!want && tr.no.some((t) => mt.includes(t))) return undefined;
    let s = 0;
    const liked = (soft && tr.must.length ? [...new Set([...tr.must, ...trLike])] : trLike).filter((t) => mt.includes(t));
    if (liked.length && w.likeTag) {
      s += liked.length * w.likeTag;
      parts?.push(`있으면 좋아요 ${liked.map(tname).join('·')} +${liked.length * w.likeTag}`);
    }
    const dark = liked.includes('night') ? (w.dusk ?? 0) : 0;
    if (dark) {
      s += dark;
      parts?.push(`야경을 볼 수 있는 때 +${dark}`);
    }
    if (taste.expect && EXPECT_CATS[taste.expect]?.includes(cat)) {
      s += w.expect;
      parts?.push(`기대하는 것과 맞음 +${w.expect}`);
    }
    // 볼거리는 야경 · 자연 · K-POP 을 골랐으면 그 태그가 있는 곳만 (전에는 아무 볼거리나 올랐어요)
    const lk = CAT_LIKES[cat].filter((l) => taste.likes.includes(l) && (cat !== 'see' || l === 'sight' || mt.includes(tagOf(l)))).length;
    if (lk) {
      s += lk * w.like;
      parts?.push(`좋아하는 종류 +${lk * w.like}`);
    }
    if (cat === 'see') {
      s += w.see;
      parts?.push(`볼거리 기본 +${w.see}`);
    }
    const cur = p.content?.evidence?.curators ?? 0;
    const cs = Math.min(w.curatorsMax, cur / 10);
    if (cs > 0) {
      s += cs;
      parts?.push(`한국인 추천 ${cur}명 +${cs.toFixed(1)}`);
    }
    if (p.content?.evidence?.editorPick) {
      s += w.editorPick;
      parts?.push(`에디터 픽 +${w.editorPick}`);
    }
    // 역사를 고른 사람에게 국립박물관은 덜 알려진 곳이 아니에요
    const history = !!(cfg.search.tour ?? 1) && taste.likes.includes('sight') && HISTORY_MUSEUM.ids.includes(p.id);
    const minor = p.minor && !history;
    if (history) {
      s += HISTORY_MUSEUM.score;
      parts?.push(`역사를 골라서 국립박물관 +${HISTORY_MUSEUM.score}`);
    }
    if (minor) {
      const m = w.minor ?? 6;
      s -= m;
      parts?.push(`덜 알려진 곳 −${m}`);
    }
    const nm = `${p.name.ko} ${p.name.ja}`;
    if (!want && lay.exclude.some((re) => re.test(nm))) return undefined;
    if (cat === 'eat') {
      if (noFood(p, taste.avoid, cfg, tags?.no?.[p.id])) return undefined;
      if (taste.avoid?.some((a) => cfg.avoidRules[a])) {
        const food = f.food;
        // 무슨 음식인지 적혀 있지 않은 식당은 못 먹는 것이 나올 수 있어서, 달리 갈 곳이 없을 때만 넣어요
        if (!f.known && !Object.values(cfg.avoidRules).some((v) => rx(v).test(food))) {
          s -= UNKNOWN_FOOD;
          parts?.push(`무슨 음식인지 몰라요 −${UNKNOWN_FOOD}`);
        }
      }
    }
    const steps = cat === 'eat' || cat === 'cafe' ? BUDGET[taste.budget ?? 1] : undefined;
    const won = steps && (cfg.search.budget ?? 1) ? priceOf(p) : undefined;
    if (steps && won) {
      const b = steps.find(([top]) => won <= top)![1] * (cfg.search.budget ?? 1);
      s += b;
      if (b) parts?.push(`예산(${Math.round(won / 1000)}천 원쯤) ${b > 0 ? '+' : ''}${b}`);
    }
    for (const r of cfg.whoRules) {
      if (!r.off && taste.who && r.who.includes(taste.who) && rx(r.pattern).test(nm)) {
        s += r.score;
        parts?.push(`${r.note} ${r.score > 0 ? '+' : ''}${r.score}`);
      }
    }
    for (const r of cfg.placeRules) {
      if (!r.off && rx(r.pattern).test(nm)) {
        s += r.score;
        parts?.push(`${r.note} ${r.score}`);
      }
    }
    const fx = scoreFor(lay, cat, nm);
    if (fx.score) {
      s += fx.score;
      parts?.push(...fx.parts);
    }
    const fit = cfg.search.tour ?? 1;
    const visit = visitOf((taste as { picks?: string[] }).picks);
    for (const m of withOf((taste as { picks?: string[] }).picks)) {
      const x = f.climb ? -m.climb : m.fun && f.kid ? m.fun : 0;
      s += x;
      if (x) parts?.push(`함께 가는 사람 ${x > 0 ? '+' : ''}${x}`);
    }
    let ours = false;
    let landmark = 0;
    for (const b of boost?.[p.id] ?? []) {
      if (b.ours) ours = true;
      if (b.note === LANDMARK.note) landmark = b.score;
      s += b.score;
      parts?.push(`${b.note} ${b.score > 0 ? '+' : ''}${b.score.toFixed(1)}`);
    }
    const vary = seed ? ((cat === 'see' ? w.varySee : w.vary) ?? 0) * (cat === 'cafe' || cat === 'shop' ? VARY_LESS : 1) * chance(seed, p.id) : 0;
    if (vary) {
      s += vary;
      parts?.push(`여행마다 다르게 +${vary.toFixed(2)}`);
    }
    const ab = areaBonus(p.geo);
    if (ab) {
      s += ab;
      parts?.push(`${ab >= w.area ? '고른 지역구 안' : '고른 지역구 옆 구'} +${ab}`);
    }
    const usual = cfg.stay[p.kind as 'must' | 'eat' | 'cafe' | 'shop'] ?? 50;
    let stay = usual;
    let stayNote: string | undefined;
    const name = `${p.name.ko} ${p.name.ja}`;
    const guide = tags?.guide?.[p.id];
    const known = cat !== 'eat' ? (stayPlace[p.name.ko] ?? (guideStay(guide) || undefined)) : undefined;
    for (const r of cfg.stayRules) {
      if (!r.off && rx(r.pattern).test(name) && cat !== 'eat') {
        stay = r.minutes;
        stayNote = r.note;
        break;
      }
    }
    if (fairStay && cat !== 'eat' && stay > usual) {
      const more = (stay - usual) * w.fillPerMin * fairStay;
      s -= more;
      parts?.push(`머무는 시간이 길어 붙는 점수를 뺌 −${more.toFixed(1)}`);
    }
    if (known) {
      // 오래 머무는 곳이라고 더 좋은 곳은 아니라서, 늘어난 시간만큼 붙는 점수(fillPerMin)는 도로 빼요
      const more = Math.max(0, known - stay) * w.fillPerMin;
      if (more) {
        s -= more;
        parts?.push(`머무는 시간이 길어 붙는 점수를 뺌 −${more.toFixed(1)}`);
      }
      stay = known;
      stayNote = '조사에서 머문 시간';
    }
    // 덜 알려진 작은 곳은 잠깐만
    const tiny = minor && !known && (cfg.search.tour ?? 1) && (cat === 'see' || cat === 'shop') ? MINOR_SIDE[cat] : 0;
    if (tiny && stay > tiny) {
      stay = tiny;
      stayNote = '작은 곳이라 짧게';
    }
    if (lay.stayMul !== 1 && cat !== 'eat') {
      stay = Math.max(10, Math.round(stay * ((known && known <= STAY_MORE.small) || tiny ? Math.min(STAY_MORE.slow, lay.stayMul) : WHOLE.includes(p.id) ? Math.min(1, lay.stayMul) : lay.stayMul)));
      stayNote = `${stayNote ? stayNote + ' · ' : ''}선택에 따라 ×${lay.stayMul.toFixed(2)}`;
    }
    if (HALF_DAY[p.id]) {
      stay = HALF_DAY[p.id].stay;
      stayNote = '반나절 코스';
    }
    if (stayOver[p.id] != null) {
      stay = stayOver[p.id];
      stayNote = '직접 정한 시간';
    }
    // 취향을 골랐는데 볼거리·역사는 안 골랐으면 전시는 짧게
    const offMuseum = !!fit && cat === 'see' && taste.likes.length > 0 && !taste.likes.includes('sight') && f.museum;
    if (offMuseum && stay > OFF_LIKE.museumStay && stayOver[p.id] == null) {
      const more = (stay - OFF_LIKE.museumStay) * w.fillPerMin * (1 - fairStay);
      s -= more;
      stay = OFF_LIKE.museumStay;
      stayNote = '고른 취향이 아니라 짧게';
    }
    const off = fit * ((offMuseum ? OFF_LIKE.museum : 0) + (f.odd ? OFF_LIKE.odd : 0) + (p.name.ko === '하이커 그라운드' && taste.likes.length && !taste.likes.includes('kpop') ? OFF_LIKE.kpop : 0));
    if (off) {
      s -= off;
      parts?.push(`고른 취향이 아닌 곳 −${off}`);
    }
    if (fit && f.kpopOnly && taste.likes.length && !taste.likes.includes('kpop') && !taste.picks?.includes('buy_kpop')) {
      s -= fit * KPOP_ONLY.score;
      parts?.push(`K-POP 을 안 고른 사람에게는 덜 끌리는 곳 −${KPOP_ONLY.score}`);
    }
    const wants = taste.likes.map((l) => WANT_TAG[l]).filter((t) => t && (mt.includes(t === 'kpop' ? kpop : t) || (t === 'market' && f.market)));
    const menu = cat === 'eat' && w.sameMenu ? menuNo(p, tags) : -1;
    let cold = false;
    if (cat === 'eat' && fit) {
      const no = tags ? (w.sameMenu ? menu : menuNo(p, tags)) : -1;
      const t = fit * ((TOUR_MENU[no] ?? 0) + f.hard);
      if (t) {
        s += t;
        parts?.push(`${t > 0 ? '여행자가 기대하는 음식' : '처음 온 여행자에게 덜 끌리는 음식'} ${t > 0 ? '+' : ''}${t}`);
      }
      cold = no === 2 || f.cold;
    }
    if (cat === 'eat' || cat === 'cafe') {
      const food = f.food;
      const x = fit * ((HOME_FOOD[taste.region ?? '']?.test(food) ? HOME_CUT : 0) + (cat === 'eat' && BUDGET_FOOD[taste.budget ?? 1]?.re.test(food) ? BUDGET_FOOD[taste.budget ?? 1].cut : 0));
      if (x) {
        s -= x;
        parts?.push(`자기 나라 음식이거나 예산과 안 맞는 집 −${x}`);
      }
    }
    if (cat === 'cafe' && f.cold) cold = true;
    const pass = fit * (PASS_BY[p.name.ko] ?? 0);
    if (pass) {
      s -= pass;
      parts?.push(`지나가며 보는 곳 −${pass}`);
    }
    if (minor && fit && (cat === 'see' || cat === 'shop')) {
      const x = fit * visit.side * MINOR_SIDE.cut * (mt.includes('hot') ? 0.5 : 1);
      s -= x;
      parts?.push(`일부러 갈 만큼 알려진 곳은 아님 −${x}`);
    }
    const side = SIDE_PLACES[p.name.ko];
    if (side && fit && !(side.unless && (taste.who === side.unless || taste.likes.includes(side.unless)))) {
      s -= fit * visit.side * side.cut;
      parts?.push(`처음 온 사람이 일부러 갈 곳은 아님 −${fit * visit.side * side.cut}`);
    }
    if (guide && fit) {
      const mine = !!guide[4]?.some((l) => taste.likes.includes(l));
      const g = cfg.search.guide ?? 1;
      const score = (cat === 'eat' || cat === 'cafe' ? GUIDE.food : GUIDE.see)[mine ? Math.max(2, guide[0]) : guide[0]] ?? 0;
      // 이미 따로 뺀 곳(SIDE_PLACES)은 두 번 빼지 않아요
      const x = fit * g * ((side && score < 0 ? 0 : cat === 'eat' || cat === 'cafe' ? score : score * (score < 0 ? visit.side : visit.fame)) + (mine ? GUIDE.liked : 0));
      if (x) {
        s += x;
        parts?.push(`처음 온 여행자에게 맞는 정도 ${x > 0 ? '+' : ''}${x}`);
      }
    }
    const risk = f.tells ? undefined : riskOf[f.risk];
    return { wants: wants.length ? wants : undefined, theme: f.theme, cold, park: f.park, bites: f.bites, ours, guide, p, cat, base: s, parts: undefined, stay, stayNote, risk, closed: false, menu: menu < 0 ? 0 : 1 << menu, ...(tags ? { kin: kinOf(menu), air: cat === 'see' || cat === 'shop' ? tags.air?.[p.id] : undefined } : {}), ...(dark ? { light: 'dusk', lightLoss: dark + fit * 0.7 * landmark + w.likeTag + (taste.likes.includes('night') ? (cfg.search.dayNight ?? WANT.dayNight) : 0) } : liked.includes('nature') && !mt.includes('night') ? { light: 'dark', lightLoss: w.likeTag } : {}) };
  };
  for (const p of places) {
    const c = one(p);
    if (!c) continue;
    c.parts = note(undefined, () => {
      const parts: string[] = [];
      one(p, parts);
      return parts;
    });
    out.push(c);
  }
  return out;
}

/**
 * 여러 날에 걸쳐 다시 쓰는 이동 분 표. 같은 자리에서 같은 장소까지 걸리는 분은 날이 바뀌어도 같아서 한 번만 계산해요.
 * 같은 도시 · 같은 이동 방법 · 같은 규칙 값으로 짜는 날끼리만 같은 표를 넘겨요.
 */
export interface LegMemo {
  /** 장소 → 칸 번호 */
  cols: Map<CityPlace, number>;
  /** 칸 수 (그 도시의 장소 수) */
  n: number;
  /** 그 시각의 사정(택시는 막히는 때, 지하철은 걸리는 분이 같은 때끼리 묶은 번호) → 자리 → 칸마다 이동 분 (아직 안 잰 칸은 0) */
  rows: Map<number, Map<Geo, Int16Array>>;
  /** 다른 여행과도 함께 쓰는 표: 장소에서 떠나는 줄만 (숙소처럼 여행마다 다른 자리는 rows 에). 서버에서만 써요 */
  keep?: LegKeep;
  /** 칸마다 연관 자료의 번호 (없으면 -1) */
  relIds?: number[];
  /** 칸마다 가까운 역 */
  stations?: Stations[];
}
const NO_NEXT = new Map<number, number>();
export interface LegKeep {
  /** 장소들의 자리 (좌표 배열 그 자체로 견줘요) */
  geos: Set<Geo>;
  rows: LegMemo['rows'];
  relIds: number[];
  /** 칸마다 가까운 역 */
  stations?: Stations[];
}
const KEEPS = new WeakMap<CityPlace[], Map<string, LegKeep>>();
/** 기억해 둘 줄 수 (서울 한 줄이 약 13KB) */
const KEEP_ROWS = 600;
/** 같은 장소 목록 · 같은 이동 값(key)이면 앞선 여행에서 잰 이동 분을 이어서 써요. 결과는 같고 서버 계산만 줄어요 */
export function keepLegs(places: CityPlace[], key: string): LegKeep {
  let m = KEEPS.get(places);
  if (!m) KEEPS.set(places, (m = new Map()));
  let k = m.get(key);
  if (!k) {
    if (m.size > 5) m.clear();
    m.set(key, (k = { geos: new Set(places.map((p) => p.geo).filter((g) => !!g)), rows: new Map(), relIds: new Array(places.length) }));
  }
  let n = 0;
  for (const r of k.rows.values()) n += r.size;
  if (n > KEEP_ROWS) k.rows.clear();
  return k;
}
export function makeLegMemo(places: CityPlace[]): LegMemo {
  const cols = new Map<CityPlace, number>();
  places.forEach((p, i) => cols.set(p, i));
  return { cols, n: places.length, rows: new Map() };
}

export interface DayRequest {
  /** 밤에 도착한 첫날: 저녁부터 */
  dinnerFirst?: boolean;
  start: Minutes;
  startPos: Geo;
  /** 마감 (밤 숙소 도착, 또는 공항이면 공항 도착 마감) */
  deadline: Minutes;
  /** 마지막 장소 뒤 끝내는 과정: 마지막 위치와 시각에서 마감까지 걸리는 분을 돌려줘요. 못 하면 undefined */
  finish: (pos: Geo) => { minutes: number } | undefined;
  /** 끝 과정에서 짐을 들고 다니는 경우 */
  carry?: boolean;
  /** 마무리가 그날 밤 숙소로 가는 길인지 */
  bed?: boolean;
  taste: DayTaste;
  weekday: number;
  /** 한국인이 이어서 많이 가는 순서(연관 관광지) 점수. 없으면 안 써요 */
  related?: RelatedRank;
  /** 이 날 쓸 수 있는 시간을 목표 비율로 계산할 때 쓰는 끝 시각 보정 */
  mealCheck?: boolean;
  /** 여러 날 함께 쓰는 이동 분 표. 없으면 하루 안에서만 기억해요 (결과는 같아요) */
  memo?: LegMemo;
  /** 이 도시, 이 날의 이동 값 (정보 모듈의 교통정보). 없으면 엔진 설정의 값을 써요 */
  moves?: Moves;
  /** 이날 저녁을 먹기 좋은 시각을 이만큼(분) 늦춰요 */
  dinnerLate?: Minutes;
  /** 앞선 날에 이미 먹은 메뉴 묶음 (Cand.menu 를 합친 값) */
  menus?: number;
  /** 바로 앞 끼니의 큰 갈래 (Cand.kin) */
  kin?: number;
  /** 이 여행에서 묶음마다 몇 곳 갔는지 (addTheme) */
  themes?: number;
  /** 긴 여행이라 묶음마다 빼지 않고 더 가도 되는 수 */
  themeMore?: number;
  /** 비 오는 정도 (0~1). 걷는 길을 더 싫어해요 */
  rain?: number;
  /**
   * 하루에 도시가 여러 곳일 때 그중 한 도시만 짜는 경우: 오늘 앞선 도시에서 이미 한 것.
   * 못 넣은 식사·종류의 감점은 여기서 안 빼고, 하루를 다 짠 뒤에 dayMiss 로 한 번만 빼요
   */
  had?: DayHad;
  /** 하루의 일부만 짜지만 이 끼니는 꼭 여기서 먹어야 할 때 (공연 앞뒤) */
  need?: { lunch?: boolean; dinner?: boolean };
  /** 이 도시에서 넣을 수 있는 가장 많은 곳 수 (had 가 있을 때) */
  /** 저녁을 못 넣은 날에 늘리는 곳 수 */
  moreStops?: number;
  maxStops?: number;
}

/** 오늘 지금까지 한 것 (다음 도시로 이어 줘요) */
export interface DayHad {
  lunch: boolean;
  dinner: boolean;
  cafes: number;
  /** 넣은 종류 (CAT_BIT 를 더한 값) */
  cats: number;
  stops: number;
}
export const NOTHING_YET: DayHad = { lunch: false, dinner: false, cafes: 0, cats: 0, stops: 0 };

export interface DayResult {
  picks: Pick[];
  score: number;
  /** 마감까지 남는 여유 (분) */
  slack: number;
  usedMin: number;
  notes: string[];
  /** 오늘 지금까지 한 것 (앞선 도시에서 한 것까지) */
  had: DayHad;
}

interface State {
  /** 오늘 지금까지 이동한 분 */
  moved: number;
  t: Minutes;
  pos: Geo;
  picks: Draw[];
  score: number;
  lunch: boolean;
  dinner: boolean;
  cafes: number;
  /** 오늘 넣은 종류 (CAT_BIT 를 더한 값) */
  cats: number;
  /** 이 여행에서 지금까지 먹은 메뉴 묶음 */
  menus: number;
  /** 바로 앞 끼니의 큰 갈래 */
  kin: number;
  /** 이 여행에서 묶음마다 몇 곳 갔는지 */
  themes: number;
  /** 오늘 넣은 곳의 칸 번호 (picks 와 같은 순서) */
  cols: number[];
  stayTotal: number;
  /** 점심을 마친 시각 (안 먹었거나 모르면 없음) */
  ate?: Minutes;
}
/** 종류 번호 (숫자 배열에 담을 때 써요) · CAT_BIT[CATS[k]] 는 1 << k */
const CATS: Cat[] = ['eat', 'cafe', 'shop', 'see'];
const CAT_BIT: Record<Cat, number> = { eat: 1, cafe: 2, shop: 4, see: 8 };

/** 아직 고르지 않은 다음 한 곳. 목록·설명 글은 살아남은 것만 만들어요 (전부 만들면 서버 계산 시간을 넘겨요) */
interface Draft {
  turn: number;
  full: number;
  s: State;
  c: Cand;
  /** 칸 번호 */
  i: number;
  arrive: Minutes;
  start: Minutes;
  end: Minutes;
  score: number;
  /** 가지치기 점수 */
  part: number;
  mealKind?: 'lunch' | 'dinner';
  repeat: boolean;
  rel: number;
  relName: string;
  relRank: number;
  firstLiked: boolean;
  /** 순서 번호 (앞선 일정 · 앞선 후보일수록 작아요). 점수가 같으면 번호가 작은 쪽이 앞 */
  seq: number;
}

/** 한 자리에서 후보마다 걸리는 이동 분 */
interface Near {
  /** 0 은 아직 안 잰 칸 */
  mins: Int16Array;
  /** 불편해서 더 길게 느끼는 분. 묶음에 들 만한 후보만 그때 재요 */
  felt?: (i: number) => number;
  /** 아직 안 잰 칸을 재서 mins 에 적고 돌려줘요 */
  time: (i: number) => number;
}

/** 어떤 곳 다음에 가면 연관 점수를 받는 후보들 (칸 번호 · 바로 다음일 때 점수 · 순위) */
interface RelNext {
  cols: number[];
  vals: number[];
  ranks: number[];
}

/**
 * sweep 이 읽고 쓰는 값. 후보마다 변하지 않는 값은 planDay 가 하루에 한 번 숫자 배열(칸 번호로 읽어요)에 담아 두고,
 * 일정(State)을 하나 볼 때마다 "지금 보는 일정" 칸만 바꿔요.
 */
interface Sweep {
  legFree: number;
  legPer: number;
  dayFree: number;
  dayPer: number;
  // ---- 후보마다 (하루 동안 그대로)
  /** 종류 번호 (CATS 순서) */
  catIx: Uint8Array;
  /** 메뉴 묶음 (Cand.menu) */
  menuBit: Int32Array;
  /** 메뉴의 큰 갈래 (Cand.kin) */
  kinOfs: Uint8Array;
  /** 비슷한 곳 묶음 (Cand.theme) · 묶음마다 지금까지 간 수 · 그래서 빼는 점수 */
  themeOfs: Uint8Array;
  themeCut: Float64Array;
  /** 야경 · 자연 점수를 도로 빼는 시각 · 점수 (Cand 와 같아요. 해당 없으면 NaN 이라 비교가 늘 거짓이에요) */
  duskAt: Float64Array;
  /** 이 시각 전에 시작하면 lightLoss 를 빼요 (홍대 거리는 오후부터) */
  fromAt: Float64Array;
  darkAt: Float64Array;
  lightLoss: Float64Array;
  bases: Float64Array;
  stays: Float64Array;
  /** 영업시간 (없으면 NaN: 비교가 늘 거짓이라 "제한 없음"과 같아요) */
  opens: Float64Array;
  lastIns: Float64Array;
  closes: Float64Array;
  /** 중간에 문을 닫는 시간 (없으면 NaN) */
  gapFrom: Float64Array;
  gapTo: Float64Array;
  /** 그 후보에서 하루를 마무리하는 데 걸리는 분 (아직 안 잰 칸은 NaN, 마무리할 수 없으면 Infinity) */
  rests: Float64Array;
  /** 받을 수 있는 가장 높은 점수 (이동 감점 전, 머무는 시간 점수 포함) */
  bound: Float64Array;
  /** 큰 것부터 훑다가 bound 로도 순위에 못 들면 그 뒤는 안 봐도 되는지 */
  canStop: boolean;
  // ---- 규칙 값
  tpm: number;
  fpm: number;
  target: number;
  meal: number;
  repeatKind: number;
  newCat: number;
  sameMenu: number;
  sameKin: number;
  maxWait: number;
  /** 식사 때까지 앞 장소에서 더 머물 수 있는 가장 긴 시간(분) · 그 1분당 감점 */
  linger: number;
  idle: number;
  /** 식당까지 이동 1분에 더 빼는 점수 (식당은 가까운 곳에도 많아서) */
  eatFar: number;
  /** 식당까지 eatNear 분을 넘으면 넘은 1분마다 더 빼는 점수 (이름난 집이라도 먼 길을 가지 않게) */
  eatNear: number;
  eatOver: number;
  /** 저녁을 dinAt 앞에 먹으면 빼는 점수 (1분마다) */
  early: number;
  /** 일러서 빼는 점수는 여기까지만 */
  earlyMax: number;
  /** 이날 저녁을 먹기 좋은 시각 */
  dinAt: number;
  /** 저녁 때까지 앞 장소에서 더 머물 수 있는 시간 (앞 장소가 문을 닫기 전까지) */
  stayOn: number;
  /** 못 먹고 지나가면 빼는 점수 (점심 · 저녁, 이미 먹었거나 안 먹어도 되는 날은 0). 마지막 곳이면 그 뒤에 먹을 자리가 없어요 */
  missL: number;
  missD: number;
  lastOne: boolean;
  /** K-Pick 집인지 (1). 가까울수록 일찍 먹어도 봐줘요 (oursNear 분에서 이동 1분마다 oursLess 분씩 줄어요) */
  ours: Uint8Array;
  oursNear: number;
  oursLess: number;
  /** 불편해서 더 길게 느끼는 1분마다 빼는 점수 */
  ease: number;
  lunch0: number;
  lunch1: number;
  dinner0: number;
  dinner1: number;
  deadline: number;
  /** 좋아하는 종류 (1 << 종류 번호 를 더한 값) */
  likedMask: number;
  // ---- 지금 보는 일정
  t: number;
  score: number;
  stayTotal: number;
  cats: number;
  menus: number;
  kin: number;
  /** 같은 종류가 연달아 나오는지 볼 종류 번호 (없으면 -1) */
  repCat: number;
  cafeFull: boolean;
  lunch: boolean;
  dinner: boolean;
  /** 연관 점수: relAt 이 mark 와 같은 칸만 relVal 을 받아요 */
  relAt: Int32Array;
  relVal: Float64Array;
  mark: number;
  /** 영업시간을 읽은 칸 (1) · 읽기 */
  ready: Uint8Array;
  read: (i: number) => void;
  /** 여기부터는 순위에 못 들어서 멈췄는지 */
  over: boolean;
  // ---- 결과 (살아남은 후보)
  outIx: Int32Array;
  outStart: Float64Array;
  outScore: Float64Array;
  outPart: Float64Array;
  /** 0 식당 아님 · 1 점심 · 2 저녁 */
  outMeal: Uint8Array;
  /** 점심때 가면 끼니가 되는 시장 */
  feeds: Uint8Array;
}

/**
 * 지금 보는 일정 뒤에 붙일 수 있는 후보를 list 의 from ~ to 칸에서 추려 out* 에 담고, 담은 개수를 돌려줘요.
 * 시간(이동 · 문 여는 시각 · 마감 · 식사 시간대)이 맞고 점수가 cutoff 이상인 것만 남아요.
 * 가장 많이 도는 곳이라 숫자 배열만 읽는 작은 함수로 따로 뒀어요 (장소가 수백 곳이면 하루에 수십만 번 돌아요).
 */
/** 한 번에 훑는 후보 수 */
const SLICE = 96;
const LINGER = (cfg: MasterConfig) => cfg.search.linger ?? MEAL_NEAR.linger;
const EASE_ON = (cfg: MasterConfig) => cfg.search.ease ?? EASE.on;
function sweep(k: Sweep, list: Int32Array, { mins, time, felt }: Near, cutoff: number, from: number, to: number, far = 0, miss = 0): number {
  let count = 0;
  const { catIx, bases, stays, opens, lastIns, closes, rests, bound, canStop } = k;
  const { tpm, fpm, target, meal, repeatKind, newCat, maxWait, linger, idle, lunch0, lunch1, dinner0, dinner1, deadline } = k;
  const { gapFrom, gapTo, dinAt, stayOn, ours, oursNear, oursLess, missL, missD, lastOne } = k;
  const { ready, t, score, stayTotal, repCat, cafeFull, lunch, dinner, relAt, relVal, mark } = k;
  const { outIx, outStart, outScore, outPart, outMeal, menuBit, menus, sameMenu, themeOfs, themeCut, kinOfs, kin, sameKin, duskAt, fromAt, darkAt, lightLoss, feeds } = k;
  // 오늘 아직 안 넣은 좋아하는 종류
  const firstMask = k.likedMask & ~k.cats;
  k.over = false;
  // miss: 이 list 에서 무엇을 골라도 빠지는, 못 먹고 지나가는 감점
  // far: 이 list 의 후보가 꼭 치르는 이동 감점 (아직 식사 때가 아니면 그만큼 먼 식당만 들어갈 수 있어요)
  const sBase = score + fpm * Math.min(stayTotal, target) - far - miss;
  const sTop = sBase + far + 1e-6;
  // 식당은 가는 길에 더 빼는 점수까지 미리 봐요 (빼는 값일 때만)
  const eatMore = catIx[list[0]] === 0 && k.eatFar > 0 ? k.eatFar : 0;
  const per = tpm + eatMore;
  for (let x = from; x < to; x++) {
    const i = list[x];
    if (canStop && sBase + bound[i] < cutoff) {
      k.over = true;
      break;
    }
    // 이동 분과 영업시간은 순위에 들 만한 곳만 그때 재고 읽어요
    const move1 = mins[i] || time(i);
    // 가는 길만 빼도 묶음에 못 들면 더 볼 것 없어요 (작은 수는 셈 끝자리 차이)
    if (canStop && sTop + bound[i] - per * move1 < cutoff) continue;
    if (!ready[i]) k.read(i);
    const ci = catIx[i];
    if (ci === 1 && cafeFull) continue;
    const arrive = t + move1;
    let start = arrive;
    const open = opens[i];
    if (arrive < open) {
      if (open - arrive > (ci === 0 ? Math.max(maxWait, linger) : maxWait)) continue;
      start = open;
    }
    if (ci === 0 && linger) {
      // 아직 식사 때가 아니면 멀리 돌아가는 대신 앞 장소에서 조금 더 머물러요
      const from = !lunch && start <= lunch1 ? lunch0 - 30 : !dinner ? dinner0 - 30 : 0;
      if (start < from) {
        if (from - arrive > linger) continue;
        start = from;
      }
    }
    const stay = stays[i];
    // 중간에 문을 닫는 시간(브레이크타임)과 겹치면, 다시 열 때까지 기다릴 만할 때만 가요
    if (start < gapTo[i] && start + stay > gapFrom[i]) {
      start = gapTo[i];
      if (start - arrive > (ci === 0 ? Math.max(maxWait, linger) : maxWait)) continue;
    }
    if (start > lastIns[i]) continue;
    const best = ours[i] ? dinAt - Math.max(0, oursNear - oursLess * move1) : dinAt;
    if (ci === 0 && stayOn && !dinner && start >= dinner0 - 30 && start < best) {
      // 저녁이 이르면 앞 장소에서 조금 더 머물다 먹어요 (마감 · 문 닫는 시각에 걸리면 그대로)
      const later = Math.min(best, arrive + stayOn);
      const rest = rests[i];
      if (later > start && !(later > lastIns[i]) && !(later + stay > closes[i]) && !(later < gapTo[i] && later + stay > gapFrom[i]) && later + stay + (rest === rest ? rest : 90) <= deadline) start = later;
    }
    const end = start + stay;
    if (end > closes[i]) continue;
    // 아직 안 잰 칸(NaN)은 여기서 안 걸러지고, planDay 가 재서 다시 봐요
    if (end + rests[i] > deadline) continue;
    let sc = bases[i] - tpm * move1;
    if (move1 > k.legFree) sc -= k.legPer * (move1 - k.legFree);
    if (move1 > k.dayFree) sc -= k.dayPer * (move1 - k.dayFree);
    if (ci === 0) {
      sc -= idle * (linger ? start - arrive : 0) + k.eatFar * move1;
      if (move1 > k.eatNear) sc -= k.eatOver * (move1 - k.eatNear);
    }
    if (end < duskAt[i] || start < fromAt[i] || start > darkAt[i]) sc -= lightLoss[i];
    // 식당은 점심 · 저녁 때만
    let mealKind = 0;
    if (ci === 0) {
      const inL = !lunch && start >= lunch0 - 30 && start <= lunch1;
      const inD = !dinner && start >= dinner0 - 30 && start <= dinner1;
      if (!inL && !inD) continue;
      mealKind = inL ? 1 : 2;
      sc += meal;
      if (mealKind === 2 && start < best) sc -= Math.min(k.earlyMax, k.early * (best - start));
      if (menuBit[i] & menus) sc -= sameMenu;
      else if (kin && kinOfs[i] === kin) sc -= sameKin;
    }
    // 먹는 시장에 점심때 가면 거기서 점심을 먹은 것으로 봐요
    if (feeds[i] && !lunch && start >= lunch0 - 30 && start <= lunch1 - 20) {
      mealKind = 1;
      sc += meal;
    }
    if (themeOfs[i]) sc -= themeCut[themeOfs[i]];
    if (ci === repCat) sc -= repeatKind;
    if (relAt[i] === mark && relVal[i] > 0) sc += relVal[i];
    if (firstMask & (1 << ci)) sc += newCat;
    let total = score + sc;
    let part = total + fpm * Math.min(stayTotal + stay, target);
    if (missL && mealKind !== 1 && (lastOne || end > lunch1)) part -= missL;
    if (missD && mealKind !== 2 && (lastOne || end > dinner1)) part -= missD;
    if (part < cutoff) continue;
    // 불편한 길은 더 빼요. 재는 데 오래 걸려서 묶음에 들 만한 곳만 재요
    if (felt) {
      const f = k.ease * felt(i);
      total -= f;
      part -= f;
      if (part < cutoff) continue;
    }
    outIx[count] = i;
    outStart[count] = start;
    outScore[count] = total;
    outPart[count] = part;
    outMeal[count] = mealKind;
    count++;
  }
  return count;
}

/** 하루에 넣을 수 있는 가장 많은 곳 수 (여행 속도와 선택에 따라) */
export const maxStopsOf = (cfg: MasterConfig, taste: DayTaste) =>
  Math.max(2, cfg.pace.maxStops[Math.max(0, Math.min(2, taste.pace))] + layer(cfg, taste).stopsDelta);
/** 좋아한다고 고른 종류 (식당은 식사로 따로 봐요) */
const likedCatsOf = (taste: DayTaste) =>
  (['shop', 'see', 'cafe'] as Cat[]).filter(
    (c) => CAT_LIKES[c].some((l) => taste.likes.includes(l)) || (!!taste.expect && EXPECT_CATS[taste.expect]?.includes(c)),
  );
/** 하루(from ~ to)에 식사 시간대를 90분 이상 쓸 수 있으면 그 식사는 꼭 넣어요 */
const needMeal = (win: [number, number], from: Minutes, to: Minutes) => Math.min(win[1], to) - Math.max(win[0], from) >= 90;
const menuName = (no: number) => MENU_RULES[no]?.ko ?? MORE_MENUS[no - MENU_RULES.length];
const NO_LUNCH = '점심 시간대에 맞는 식당을 찾지 못했어요';
export const NO_DINNER = '저녁 시간대에 맞는 식당을 찾지 못했어요';

/** 여러 도시를 도는 하루를 다 짠 뒤: 못 넣은 식사 · 좋아하는 종류의 감점과 알림 */
export function dayMiss(had: DayHad, taste: DayTaste, cfg: MasterConfig, from: Minutes, to: Minutes): { minus: number; notes: string[] } {
  const w = cfg.weights;
  const notes: string[] = [];
  let minus = 0;
  if (needMeal(cfg.meals.lunch, from, to) && !had.lunch) {
    minus += w.missingMeal;
    notes.push(NO_LUNCH);
  }
  if (needMeal(cfg.meals.dinner, from, to) && !had.dinner) {
    minus += w.missingMeal;
    notes.push(NO_DINNER);
  }
  for (const c of likedCatsOf(taste)) if (!(had.cats & CAT_BIT[c])) minus += w.missingCat;
  return { minus, notes };
}

/** 하루 후보를 키워서 가장 좋은 일정을 내요 */
export function planDay(cands: Cand[], req: DayRequest, cfg: MasterConfig): DayResult {
  const w = cfg.weights;
  const move = req.taste.move ?? 'transit';
  const had = req.had;
  /** 비 오는 날 걷는 1분마다 더 느끼는 분 */
  const wet = (req.rain ?? 0) * (w.rainWalk ?? RAIN.walk);
  const maxStops = had ? Math.max(0, req.maxStops ?? maxStopsOf(cfg, req.taste) - had.stops) : Math.min(req.maxStops ?? 99, maxStopsOf(cfg, req.taste) + (req.moreStops ?? 0));
  const ratio = cfg.pace.fillRatio[Math.max(0, Math.min(2, req.taste.pace))];
  // 같은 자리에서 마무리까지 걸리는 시간은 하루 안에서 변하지 않아 한 번만 계산해요
  const tails = new Map<Geo, number | undefined>();
  const tail = (pos: Geo) => {
    if (!tails.has(pos)) tails.set(pos, req.finish(pos)?.minutes);
    return tails.get(pos);
  };
  const free0 = req.deadline - req.start - (tail(req.startPos) ?? 0);
  const target = Math.max(0, free0 * ratio);
  // 식사가 들어갈 시간대인지. 하루의 일부만 짤 때(had)는 여기서 안 보고 dayMiss 가 하루를 통째로 봐요
  const lastFree = req.deadline - (tail(req.startPos) ?? 0);
  const needLunch = req.need ? !!req.need.lunch : !had && needMeal(cfg.meals.lunch, req.start, lastFree);
  const needDinner = req.need ? !!req.need.dinner : !had && (!!req.dinnerFirst || needMeal(cfg.meals.dinner, req.start, lastFree));
  const likedCats = had ? [] : likedCatsOf(req.taste);
  const homePer = cfg.search.homePer ?? HOME_MOVE.per * (cfg.search.tour ?? 1);
  const finalScore = (s: State) => {
    let x = s.score + w.fillPerMin * Math.min(s.stayTotal, target);
    if (needLunch && !s.lunch) x -= w.missingMeal;
    if (needDinner && !s.dinner) x -= w.missingMeal;
    for (const cat of likedCats) if (!(s.cats & CAT_BIT[cat])) x -= w.missingCat;
    if (req.carry) x -= w.carryBags + (s.picks.length ? (cfg.search.tour ?? 1) * (CARRY_MORE + CARRY_STOP * (s.picks.length - 1)) : 0);
    if (req.bed && homePer && s.picks.length) x -= homePer * Math.max(0, s.moved + (tail(s.pos) ?? 0) - HOME_MOVE.free);
    return x;
  };

  // 좋아하는 종류인지 (종류 번호 순서)
  const likedCat = CATS.map(
    (cat) =>
      cat !== 'eat' &&
      (CAT_LIKES[cat].some((l) => req.taste.likes.includes(l)) ||
        (!!req.taste.expect && !!EXPECT_CATS[req.taste.expect]?.includes(cat))),
  );
  /** 저녁 먹기 좋은 시각: 점심을 마치고 다시 배고플 때 */
  const after = cfg.search.dinnerAfter ?? DINNER.after;
  /** 일찍 떠나야 하는 날은 저녁도 일찍 */
  const leave = lastFree - (cfg.search.dinnerLeave ?? DINNER.leave);
  const dinnerAt = (s: State) => Math.min(leave, (after && s.ate !== undefined ? Math.max(DINNER.from, Math.min(DINNER.to, s.ate + after)) : DINNER.at) + (req.dinnerLate ?? 0));
  const oursNear = cfg.search.dinnerNear ?? DINNER.near;
  /** 비슷한 곳을 이미 여러 번 갔으면 빼는 점수 */
  const themeMinus = (themes: number, theme: number) => {
    const t = THEMES[theme - 1];
    const over = themeHad(themes, theme) + 1 - t.free - (req.themeMore ?? 0) - (t.like && req.taste.likes.includes(t.like) ? 1 : 0);
    return over > 0 ? Math.min(over, 3) * t.cut * (cfg.search.theme ?? 1) : 0;
  };
  const grow = (d: Draft): State => {
    const { s, c, arrive, start, end } = d;
    let leg = legBetween(cfg, s.pos, c.p.geo, move, req.moves, s.t);
    const last = s.picks[s.picks.length - 1];
    /** 식사 때까지 앞 장소에서 더 머무는 시간 (문 열기를 기다리는 것도 앞 장소에서 보내요) */
    let more = d.mealKind && last && LINGER(cfg) ? Math.floor(start - arrive) : 0;
    let came = arrive + more;
    // 늦게 떠나면 길이 막히는 정도가 달라져서, 떠나는 시각에 맞춰 이동을 다시 재요 (식사 시작보다 늦지 않게)
    while (more > 0) {
      const next = legBetween(cfg, s.pos, c.p.geo, move, req.moves, s.t + more);
      const late = s.t + more + next.minutes - start;
      if (late <= 0) {
        leg = next;
        came = s.t + more + next.minutes;
        break;
      }
      more = Math.max(0, Math.floor(more - late));
      if (!more) came = arrive;
    }
    const go = leg;
    /** 까닭 글은 고른 일정에만 필요해요 (묶음에 든 일정마다 만들면 서버 계산을 많이 써요) */
    const why = () => {
      const why = tell(c.parts);
      if (go.minutes) why.push(`이동 ${go.minutes}분 −${((w.travelPerMin + (d.mealKind ? k.eatFar : 0)) * go.minutes).toFixed(1)}`);
      const over = d.mealKind ? k.eatOver * Math.max(0, arrive - s.t - k.eatNear) : 0;
      if (over >= 0.05) why.push(`밥집이 ${k.eatNear}분 넘게 멀어요 −${over.toFixed(1)}`);
      const felt = EASE_ON(cfg) * feltBetween(cfg, s.pos, c.p.geo, move, req.moves, s.t, wet);
      if (felt >= 1) why.push(`길이 불편해요(갈아타기·걷기·붐빔) −${(w.travelPerMin * felt).toFixed(1)}`);
      if (d.mealKind) why.push(`${d.mealKind === 'lunch' ? '점심' : '저녁'} 시간 ${c.cat === 'eat' ? '식당' : '시장 먹거리'} +${w.meal}`);
      const soon = d.mealKind === 'dinner' ? Math.min(k.earlyMax, k.early * Math.max(0, dinnerAt(s) - (c.ours ? Math.max(0, k.oursNear - k.oursLess * (arrive - s.t)) : 0) - start)) : 0;
      if (soon >= 0.1) why.push(`저녁이 일러서 −${soon.toFixed(1)}`);
      if (w.sameMenu && c.menu && c.menu & s.menus) why.push(`이 여행에서 이미 먹은 메뉴(${menuName(31 - Math.clz32(c.menu))}) −${w.sameMenu}`);
      else if (k.sameKin && c.kin && c.cat === 'eat' && c.kin === s.kin) why.push(`바로 앞 끼니와 비슷한 음식(${KIN_NAME[c.kin]}) −${k.sameKin}`);
      if (c.offHour && ((c.duskAt && start < c.duskAt) || (c.darkAt && start > c.darkAt))) why.push(`볼 것이 적은 시각이라 −${c.lightLoss}`);
      if (!c.offHour && c.duskAt && end < c.duskAt) why.push(`해가 지기 전에 떠나서 야경 점수 −${c.lightLoss}`);
      if (!c.offHour && c.darkAt && start > c.darkAt) why.push(`어두워진 뒤라 자연 점수 −${c.lightLoss}`);
      const alike = c.theme ? themeMinus(s.themes, c.theme) : 0;
      if (alike) why.push(`이 여행에서 비슷한 곳(${THEMES[c.theme! - 1].ko})을 이미 봄 −${alike}`);
      if (d.turn) why.push(`왔던 동네로 되돌아감 −${d.turn}`);
      if (d.full) why.push(`먹은 지 얼마 안 됨 −${d.full.toFixed(1)}`);
      if (d.repeat) why.push(`같은 종류 연속 −${w.repeatKind}`);
      if (d.rel > 0) why.push(`한국인 이동 연관(${d.relName} ${d.relRank}위) +${d.rel.toFixed(1)}`);
      if (d.firstLiked) why.push(`오늘 처음 넣는 좋아하는 종류 +${w.newCat}`);
      if (c.stayNote) why.push(`머무는 시간 ${c.stay}분 (${c.stayNote})`);
      if (start > arrive && !more && !(d.mealKind && last && LINGER(cfg))) why.push(`문 열 때까지 ${start - arrive}분 기다림`);
      return why;
    };
    const before = more
      ? [...s.picks.slice(0, -1), { ...last, c: { ...last.c, stay: last.c.stay + more }, end: last.end + more, why: () => [...last.why(), `식사 때까지 ${more}분 더 머물러요`] }]
      : s.picks;
    return {
      t: end,
      pos: c.p.geo,
      picks: [...before, { c, leg, arrive: came, start, end, why }],
      score: d.score,
      lunch: s.lunch || d.mealKind === 'lunch',
      dinner: s.dinner || d.mealKind === 'dinner',
      cafes: s.cafes + (c.cat === 'cafe' ? 1 : 0),
      cats: s.cats | CAT_BIT[c.cat],
      menus: s.menus | (c.menu ?? 0),
      kin: c.cat === 'eat' ? (c.kin ?? 0) : s.kin,
      themes: addTheme(s.themes, c.theme),
      cols: [...s.cols, d.i],
      stayTotal: s.stayTotal + c.stay,
      moved: s.moved + leg.minutes,
      ate: d.mealKind === 'lunch' ? end : s.ate,
    };
  };

  let beam: State[] = [{ t: req.start, pos: req.startPos, picks: [], score: 0, lunch: had?.lunch ?? false, dinner: had?.dinner ?? false, cafes: had?.cafes ?? 0, cats: had?.cats ?? 0, menus: req.menus ?? 0, kin: req.kin ?? 0, themes: req.themes ?? 0, cols: [], stayTotal: 0, moved: 0 }];
  const finals: State[] = [...beam];
  // 장소가 많아도 가볍게 (결과는 그대로). 후보마다 변하지 않는 값은 숫자 배열에 미리 담아 두고 점수 · 시간을 그 배열로만 계산해요.
  // 다음 한 곳은 "가장 좋은 beam 개"만 들고 있어서 순위에 못 드는 후보는 만들지도 않아요
  const n = cands.length;
  const width = Math.max(1, cfg.search.beam);
  const tpm = w.travelPerMin;
  const fpm = w.fillPerMin;
  const relMax = req.related && w.related ? w.related : 0;
  // 칸 번호: 여러 날 함께 쓰는 표가 있으면 그 표의 번호, 없으면(또는 표에 없는 장소가 있으면) 후보 순서
  const colOf = new Int32Array(n);
  let shared = req.memo;
  if (shared) {
    const seen = new Uint8Array(shared.n);
    for (let k = 0; k < n; k++) {
      const col = shared.cols.get(cands[k].p);
      if (col === undefined || seen[col]) {
        shared = undefined;
        break;
      }
      seen[col] = 1;
      colOf[k] = col;
    }
  }
  if (!shared) for (let k = 0; k < n; k++) colOf[k] = k;
  const size = shared ? shared.n : n;
  const keep = shared?.keep;
  const rows: LegMemo['rows'] = shared ? shared.rows : new Map();
  /** 칸 번호 → 후보 */
  const at: Cand[] = new Array(size);
  /** 칸 번호 → 후보 순서 (점수가 같을 때 앞선 후보가 남아요) */
  const ordOf = new Int32Array(size);
  let likedMask = 0;
  likedCat.forEach((on, ci) => {
    if (on) likedMask |= 1 << ci;
  });
  const k: Sweep = {
    catIx: new Uint8Array(size),
    menuBit: new Int32Array(size),
    kinOfs: new Uint8Array(size),
    themeOfs: new Uint8Array(size),
    themeCut: new Float64Array(THEMES.length + 1),
    duskAt: new Float64Array(size),
    fromAt: new Float64Array(size),
    darkAt: new Float64Array(size),
    lightLoss: new Float64Array(size),
    bases: new Float64Array(size),
    stays: new Float64Array(size),
    opens: new Float64Array(size),
    lastIns: new Float64Array(size),
    closes: new Float64Array(size),
    gapFrom: new Float64Array(size),
    gapTo: new Float64Array(size),
    rests: new Float64Array(size).fill(NaN),
    bound: new Float64Array(size),
    canStop: false,
    tpm,
    fpm,
    target,
    meal: w.meal,
    repeatKind: w.repeatKind,
    newCat: w.newCat,
    sameMenu: w.sameMenu ?? 0,
    sameKin: w.sameKin ?? SAME_KIN,
    maxWait: cfg.search.maxWait,
    linger: LINGER(cfg),
    idle: cfg.search.idlePerMin ?? MEAL_NEAR.idlePerMin,
    eatFar: cfg.search.eatPerMin ?? MEAL_NEAR.eatPerMin,
    eatNear: MEAL_NEAR.near,
    eatOver: cfg.search.eatOver ?? MEAL_NEAR.overPerMin,
    ease: tpm * EASE_ON(cfg),
    legFree: FAR_MOVE.leg,
    legPer: cfg.search.legPer ?? FAR_MOVE.legPer,
    dayFree: FAR_MOVE.day,
    dayPer: cfg.search.dayPer ?? FAR_MOVE.dayPer,
    early: cfg.search.dinnerEarly ?? DINNER.perMin,
    earlyMax: cfg.search.dinnerMax ?? DINNER.max,
    dinAt: 0,
    stayOn: 0,
    missL: 0,
    missD: 0,
    lastOne: false,
    ours: new Uint8Array(size),
    oursNear,
    oursLess: oursNear / (DINNER.reach),
    lunch0: cfg.meals.lunch[0],
    lunch1: cfg.meals.lunch[1],
    dinner0: cfg.meals.dinner[0],
    dinner1: cfg.meals.dinner[1],
    deadline: req.deadline,
    likedMask,
    t: 0,
    score: 0,
    stayTotal: 0,
    cats: 0,
    menus: 0,
    kin: 0,
    repCat: -1,
    cafeFull: false,
    lunch: false,
    dinner: false,
    relAt: new Int32Array(size),
    relVal: new Float64Array(size),
    mark: 0,
    ready: new Uint8Array(size),
    read: () => {},
    over: false,
    outIx: new Int32Array(size),
    outStart: new Float64Array(size),
    outScore: new Float64Array(size),
    outPart: new Float64Array(size),
    outMeal: new Uint8Array(size),
    feeds: new Uint8Array(size),
  };
  const k0 = k;
  const { catIx, menuBit, kinOfs, themeOfs, duskAt, fromAt, darkAt, lightLoss, ours, bases, stays, opens, lastIns, closes, gapFrom, gapTo, rests, bound, relAt, relVal, outIx, outStart, outScore, outPart, outMeal } = k;
  const hasGeo = new Uint8Array(size);
  const lngs = new Float64Array(size);
  const lats = new Float64Array(size);
  const cosLats = new Float64Array(size);
  const noEatList: number[] = [];
  const eatList: number[] = [];
  const relIds: number[] = keep ? keep.relIds : shared ? (shared.relIds ??= new Array(size)) : new Array(size);
  /** 연관 자료에 있는 번호인지 (번호로 찾을 수 있을 때만) */
  const relNo = req.related?.id && req.related.next ? (id: number) => id >= 0 && !!req.related!.next!(id) : undefined;
  /** 오늘 후보 가운데 연관 자료에 있는 칸 */
  const relCols: number[] = [];
  // 이동 · 머무는 시간 점수의 방향이 보통과 같을 때만 중간에 멈출 수 있어요 (규칙 값을 이상하게 바꿔도 결과가 틀리지 않게)
  const tr = cfg.travel;
  const [taxiBase, taxiPerKm] = req.moves?.taxi ?? [tr.taxiBase, tr.taxiPerKm];
  const transit = move === 'taxi' ? undefined : req.moves?.transit;
  let canStop =
    fpm >= 0 && tpm >= 0 && tr.walkMinPerKm >= 0 && taxiBase >= 0 && taxiPerKm >= 0 && tr.transitBase >= 0 && tr.transitPerKm >= 0 && tr.maxTransit >= 0;
  for (let k = 0; k < n; k++) {
    const c = cands[k];
    const i = colOf[k];
    const ci = CATS.indexOf(c.cat);
    at[i] = c;
    ordOf[i] = k;
    catIx[i] = ci;
    bases[i] = c.base;
    menuBit[i] = c.menu ?? 0;
    kinOfs[i] = c.kin ?? 0;
    themeOfs[i] = c.theme ?? 0;
    duskAt[i] = c.offHour ? NaN : (c.duskAt ?? NaN);
    fromAt[i] = c.offHour ? (c.duskAt ?? NaN) : NaN;
    darkAt[i] = c.darkAt ?? NaN;
    lightLoss[i] = c.lightLoss ?? 0;
    if (c.ours) ours[i] = 1;
    const feed = !!c.bites && LUNCH_MARKET.test(c.p.name.ko) && (cfg.search.tour ?? 1) > 0 && (cfg.search.marketLunch ?? 1) > 0 && !req.taste.avoid?.length;
    if (feed) k0.feeds[i] = 1;
    stays[i] = c.stay;
    const known = !!relMax && (relNo ? relNo((relIds[i] ??= req.related!.id!(c.p.name.ko) ?? -1)) : (req.related!.known?.(c.p.name.ko) ?? true));
    if (known) relCols.push(i);
    bound[i] =
      c.base +
      (feed ? Math.max(0, w.meal) : 0) +
      Math.max(0, ci === 0 ? w.meal : likedCat[ci] ? w.newCat : 0) +
      (ci === 0 ? Math.max(0, -(w.sameMenu ?? 0), -(w.sameKin ?? SAME_KIN)) : Math.max(0, -w.repeatKind)) +
      (known ? Math.max(0, relMax) : 0) +
      fpm * Math.max(0, c.stay) +
      1e-6;
    if (!(bound[i] === bound[i])) canStop = false;
    const g = c.p.geo;
    if (g) {
      hasGeo[i] = 1;
      lngs[i] = g[0];
      lats[i] = g[1];
      cosLats[i] = Math.cos((g[1] * Math.PI) / 180);
    }
    (ci === 0 ? eatList : noEatList).push(i);
  }
  const byBound = (a: number, b: number) => bound[b] - bound[a] || ordOf[a] - ordOf[b];
  const noEats = Int32Array.from(noEatList.sort(byBound));
  const eats = Int32Array.from(eatList.sort(byBound));
  // 한 번 이동하고 문 열기를 기다리는 데 걸리는 가장 긴 시간
  const walkMax = move === 'walk' ? tr.walkMaxKmLong : tr.walkMaxKm;
  const reach =
    move === 'taxi' || transit
      ? Infinity
      : Math.max(25, tr.maxTransit, Math.ceil(walkMax * tr.walkMinPerKm) + 1) + Math.max(cfg.search.maxWait, LINGER(cfg));
  const mealNear = (s: State, win: [number, number]) => s.t <= win[1] && s.t + reach >= win[0] - 30;
  /** 식당에 들어가려면 적어도 몇 분은 이동해야 하는지 (식사 때가 될 때까지, 문 열기를 기다리는 시간은 빼고) */
  const farOf = (s: State) => {
    let m = Infinity;
    if (!s.lunch && s.t <= cfg.meals.lunch[1]) m = cfg.meals.lunch[0] - 30 - Math.max(cfg.search.maxWait, LINGER(cfg)) - s.t;
    if (!s.dinner && s.t <= cfg.meals.dinner[1]) m = Math.min(m, cfg.meals.dinner[0] - 30 - Math.max(cfg.search.maxWait, LINGER(cfg)) - s.t);
    return m > 0 && m < Infinity ? tpm * m : 0;
  };
  const nears = new Map<number, Map<Geo, Near>>();
  /** 칸마다 가까운 역 (지하철) */
  const stations: Stations[] = keep ? (keep.stations ??= new Array(size)) : shared ? (shared.stations ??= new Array(size)) : new Array(size);
  /** 차로 갈 때 막히는 길 (서울) */
  const road = move === 'taxi' ? req.moves?.road : undefined;
  const zoneIx: number[] = new Array(size);
  // 이동 분: kmBetween · legBetween 과 글자 그대로 같은 식이에요 (그쪽을 바꾸면 여기도 같이 바꿔요). 좌표 계산만 미리 해 둔 값을 써요
  const timer = (mins: Int16Array, pos: Geo, busy: number, clock: number) => {
    const cosPos = pos ? Math.cos((pos[1] * Math.PI) / 180) : 0;
    let here: Float64Array | undefined;
    const zoneAt = road && pos ? road.zone(pos) : -1;
    return (i: number): number => {
      if (!pos || !hasGeo[i]) return (mins[i] = 25);
      const dLat = ((lats[i] - pos[1]) * Math.PI) / 180;
      const dLng = ((lngs[i] - pos[0]) * Math.PI) / 180;
      const h = Math.sin(dLat / 2) ** 2 + cosPos * cosLats[i] * Math.sin(dLng / 2) ** 2;
      const d = 2 * 6371 * Math.asin(Math.sqrt(h));
      return (mins[i] =
        d <= walkMax
          ? Math.max(1, Math.round(d * tr.walkMinPerKm))
          : move === 'taxi'
            ? road && zoneAt >= 0 && (zoneIx[i] ??= road.zone(at[i].p.geo!)) >= 0
              ? Math.round(ROAD_FIT.get + d * road.pace(zoneAt, zoneIx[i], busy))
              : Math.round(taxiBase + d * taxiPerKm * (road ? req.moves!.at(clock) : busy))
            : transit
              ? transit.minutes((here ??= transit.open(transit.near(pos))), (stations[i] ??= transit.near(at[i].p.geo!)), d, busy)
              : Math.min(tr.maxTransit, Math.round(tr.transitBase + d * tr.transitPerKm)));
    };
  };
  const sub = <V,>(m: Map<number, Map<Geo, V>>, busy: number) => {
    let v = m.get(busy);
    if (!v) m.set(busy, (v = new Map()));
    return v;
  };
  /** 영업시간도 볼 때 읽어요. 쉬는 날인 곳은 문을 영영 안 여는 것으로 둬서 sweep 이 걸러요 */
  k.read = (i: number) => {
    const c = at[i];
    readDay(c);
    k.ready[i] = 1;
    opens[i] = c.closed ? Infinity : (c.hours?.open ?? NaN);
    lastIns[i] = c.lastAt === undefined ? (c.hours?.lastEntry ?? NaN) : Math.min(c.hours?.lastEntry ?? c.lastAt, c.lastAt);
    closes[i] = c.hours?.close ?? NaN;
    gapFrom[i] = c.hours?.gap?.[0] ?? NaN;
    gapTo[i] = c.hours?.gap?.[1] ?? NaN;
  };
  /** feltBetween 과 같은 값 (한 번 잰 것은 15초 단위에 1 을 더해 적어 둬요. 0 은 아직 안 잰 칸) */
  const feltFrom = (pos: Geo, busy: number) => {
    const memo = new Uint8Array(size);
    const here = transit && pos ? transit.near(pos) : undefined;
    return (i: number) => {
      if (memo[i]) return (memo[i] - 1) / 4;
      const d = hasGeo[i] ? kmBetween(pos, at[i].p.geo) : null;
      const f =
        d == null ? 0 : d <= walkMax ? feltWalk(d * tr.walkMinPerKm, wet) : here ? transit!.felt(here, (stations[i] ??= transit!.near(at[i].p.geo!)), d, busy) : 0;
      memo[i] = f * 4 + 1;
      return f;
    };
  };
  const nearOf = (pos: Geo, t: Minutes) => {
    const busy = move === 'taxi' && req.moves ? (road ? road.key(t) : req.moves.at(t)) : (transit?.at(t) ?? 0);
    const near = sub(nears, busy);
    // 때가 달라도 걸리는 분이 같으면 한 번만 재요
    const rowKey = transit ? transit.same(busy) : busy;
    let v = near.get(pos);
    if (!v) {
      const row = sub(keep?.geos.has(pos) ? keep.rows : rows, rowKey);
      let mins = row.get(pos);
      if (!mins) row.set(pos, (mins = new Int16Array(size)));
      v = { mins, time: timer(mins, pos, busy, t), felt: k.ease && move !== 'walk' ? feltFrom(pos, busy) : undefined };
      near.set(pos, v);
    }
    return v;
  };
  // 연관 점수: 넣은 곳마다 "이어서 많이 가는 후보"를 한 번만 찾아 두고, 일정마다 그 후보들에만 점수를 적어 둬요
  const nexts = new Map<number, RelNext>();
  const nextOf = (q: number) => {
    let v = nexts.get(q);
    if (!v) {
      v = { cols: [], vals: [], ranks: [] };
      nexts.set(q, v);
      const name = at[q].p.name.ko;
      // 자료에 없는 이름은 어느 후보와도 연관이 없어요
      const r = req.related!;
      // 번호로 찾을 수 있으면 이름을 다시 읽지 않아요 (결과는 같아요)
      const id = r.id?.(name);
      const next = r.id && r.next ? ((id !== undefined && r.next(id)) || NO_NEXT) : undefined;
      if (next !== NO_NEXT && (r.known?.(name) ?? true))
        for (const j of relCols) {
          const to = next && (relIds[j] ??= r.id!(at[j].p.name.ko) ?? -1);
          const rk = next ? (to === id ? undefined : next.get(to!)) : r(name, at[j].p.name.ko);
          if (rk === undefined || rk > w.relatedMaxRank) continue;
          v.cols.push(j);
          v.vals.push(w.related * (1 - (0.6 * (rk - 1)) / Math.max(1, w.relatedMaxRank - 1)));
          v.ranks.push(rk);
        }
    }
    return v;
  };
  // 일정 하나를 볼 때마다 번호(mark)를 올려서, 이번 일정에서 적은 칸만 읽어요
  const relPick = new Int32Array(size);
  const relRanks = new Float64Array(size);
  let mark = 0;
  k.canStop = canStop;
  // 살아남은 후보 묶음: 맨 앞(heap[0])이 가장 나쁜 것. 점수가 같으면 순서 번호가 큰 쪽이 더 나빠요.
  // 훑는 순서와 상관없이 "점수 높은 순 → 순서 번호 작은 순"으로 beam 개가 남아서, 차례대로 다 만들어 줄 세운 것과 결과가 같아요
  const heap: Draft[] = [];
  const worse = (a: Draft, b: Draft) => a.part < b.part || (a.part === b.part && a.seq > b.seq);
  // 식사를 놓친 감점은 마지막 채점에서도 빼지만, 묶음을 추릴 때 안 보면 구경만 채운 일정이 저녁을 넣은 일정을 밀어내요
  const missOn = cfg.search.miss ?? 1;
  const fit = cfg.search.tour ?? 1;
  const catCafe = CATS.indexOf('cafe');
  const catShop = CATS.indexOf('shop');
  const turnOn = cfg.search.turn ?? TURN_BACK.score;
  for (let step = 0; step < maxStops; step++) {
    heap.length = 0;
    let cutoff = -Infinity;
    for (let si = 0; si < beam.length; si++) {
      const s = beam[si];
      const withEats = (!s.lunch && mealNear(s, cfg.meals.lunch)) || (!s.dinner && mealNear(s, cfg.meals.dinner));
      const sBase = s.score + fpm * Math.min(s.stayTotal, target);
      const far = withEats ? farOf(s) : 0;
      const near = nearOf(s.pos, s.t);
      const { mins } = near;
      const picks = s.picks;
      const np = picks.length;
      const prev = np ? picks[np - 1] : undefined;
      const sT = s.t;
      const sCats = s.cats;
      mark++;
      if (relCols.length)
        // 방금 들른 곳과의 연관은 전부, 오늘 앞서 들른 다른 곳과의 연관은 절반
        for (let q = 0; q < np; q++) {
          const nx = nextOf(s.cols[q]);
          for (let x = 0; x < nx.cols.length; x++) {
            const j = nx.cols[x];
            const v = q === np - 1 ? nx.vals[x] : nx.vals[x] / 2;
            if (relAt[j] !== mark) {
              relAt[j] = mark;
              relVal[j] = 0;
            }
            if (v > relVal[j]) {
              relVal[j] = v;
              relPick[j] = q;
              relRanks[j] = nx.ranks[x];
            }
          }
        }
      k.t = sT;
      k.score = s.score;
      k.stayTotal = s.stayTotal;
      k.dayFree = Math.max(0, FAR_MOVE.day - s.moved);
      k.cats = sCats;
      k.menus = s.menus;
      k.kin = s.kin;
      for (let q = 1; q < k.themeCut.length; q++) k.themeCut[q] = themeMinus(s.themes, q);
      // 같은 종류가 연달아 나오는지 (식당은 안 봐요)
      k.repCat = prev && prev.c.cat !== 'eat' ? CATS.indexOf(prev.c.cat) : -1;
      k.cafeFull = s.cafes >= cfg.search.cafeMax;
      const longer = prev ? moreOf(prev.c, cfg) : 0;
      k.linger = longer;
      k.dinAt = dinnerAt(s);
      k.missL = needLunch && !s.lunch && missOn ? w.missingMeal : 0;
      k.missD = needDinner && !s.dinner && missOn ? w.missingMeal : 0;
      k.lastOne = step === maxStops - 1;
      k.stayOn = prev && k.early > k.idle && (cfg.search.dinnerStay ?? 1) ? Math.max(0, Math.min(longer, (hoursAt(prev.c.hours, prev.start)?.close ?? Infinity) - prev.end)) : 0;
      k.lunch = s.lunch;
      k.dinner = s.dinner;
      k.mark = mark;
      // 숫자만으로 추린 뒤(sweep), 남은 것만 하나씩 더 확인해 묶음에 넣어요
      // 좋은 후보부터 조금씩 훑어요. 앞에서 묶음이 차면 순위에 못 드는 뒤쪽은 이동 분도 영업시간도 안 봐도 돼요 (남는 묶음은 훑는 순서와 상관없이 같아요)
      let fromNo = 0;
      let fromEat = withEats ? 0 : eats.length;
      const endEat = eats.length;
      const missNo = canStop ? (sT > cfg.meals.lunch[1] ? Math.max(0, k.missL) : 0) + (k.lastOne || sT > cfg.meals.dinner[1] ? Math.max(0, k.missD) : 0) : 0;
      while (fromNo < noEats.length || fromEat < endEat) {
      // 식당은 볼거리를 다 훑은 뒤에 봐요. 저녁을 늦출 수 있는지(rests)는 앞서 잰 곳만 정확해서, 번갈아 훑으면 순서에 따라 답이 달라져요
      const eatTurn = fromNo >= noEats.length;
      const count = eatTurn ? sweep(k, eats, near, cutoff, fromEat, Math.min(endEat, fromEat + SLICE), far) : sweep(k, noEats, near, cutoff, fromNo, Math.min(noEats.length, fromNo + SLICE), 0, missNo);
      if (eatTurn) fromEat = k.over ? endEat : fromEat + SLICE;
      else fromNo = k.over ? noEats.length : fromNo + SLICE;
      scan: for (let x = 0; x < count; x++) {
        const i = outIx[x];
        let part = outPart[x];
        const seq = si * n + ordOf[i];
        // 묶음이 찼고 가장 나쁜 것보다 낫지 않으면 넘겨요 (점수가 같으면 순서 번호가 작은 쪽이 남아요)
        if (heap.length >= width && !(part > cutoff || (part === cutoff && seq < heap[0].seq))) continue;
        const c = at[i];
        const ci = catIx[i];
        const start = outStart[x];
        const end = start + stays[i];
        // 앞 장소에서 더 머물 수 있는지 (문 닫는 시각 전까지만)
        if (ci === 0 && prev && k.linger && start > sT + mins[i] && prev.end + start - sT - mins[i] > (hoursAt(prev.c.hours, prev.start)?.close ?? Infinity)) continue;
        let rest = rests[i];
        if (rest !== rest) {
          const r = tail(c.p.geo);
          rest = rests[i] = r == null ? Infinity : r;
        }
        if (rest === Infinity || end + rest > req.deadline) continue;
        if (fit && !c.asked && (ci === catCafe || ci === catShop) && start >= LATE_SHOP.from && mins[i] > LATE_SHOP.min) continue;
        // 오늘 이미 넣은 곳
        for (let q = 0; q < np; q++) if (placeKey(picks[q].c.p.id) === placeKey(c.p.id)) continue scan;
        // 바로 옆(같은 건물·같은 몰)에 같은 종류를 또 넣지 않아요
        if (ci !== 0 && !c.asked)
          for (let q = 0; q < np; q++)
            if (picks[q].c.cat === c.cat && (kmBetween(picks[q].c.p.geo, c.p.geo) ?? 9) < cfg.search.sameSpotKm) continue scan;
        // 왔던 동네로 멀리 되돌아가는 것 · 먹는 시장과 식사, 점심과 저녁이 너무 가까운 것
        let turn = 0;
        if (turnOn && np > 1 && mins[i] >= TURN_BACK.min)
          for (let q = 0; q < np - 1; q++)
            if ((kmBetween(picks[q].c.p.geo, c.p.geo) ?? 9) < TURN_BACK.km) {
              turn = turnOn;
              break;
            }
        let full = 0;
        if (fit && (ci === 0 || c.bites))
          for (let q = np - 1; q >= 0; q--) {
            const x = picks[q];
            if (x.c.cat !== 'eat' && !x.c.bites) continue;
            // 앞서 먹은 것을 마치고 얼마나 지났는지
            const since = start - x.end;
            if (ci === 0 && x.c.cat === 'eat') full = fit * EAT_MARKET.mealPer * Math.max(0, EAT_MARKET.meals - since);
            else if (since < EAT_MARKET.gap) full = fit * (req.taste.likes.includes('market') ? EAT_MARKET.liked : EAT_MARKET.score);
            break;
          }
        if (fit && ci === 0 && prev && prev.c.cat === 'cafe' && start - prev.end < CAFE_FULL.gap) full += fit * CAFE_FULL.score;
        // 하루에 궁궐만 셋씩 보지 않게
        if (fit && c.theme === 1) {
          let seen = 0;
          for (let q = 0; q < np; q++) if (picks[q].c.theme === 1) seen++;
          if (seen) full += fit * (seen >= PALACE_DAY.free ? PALACE_DAY.score : PALACE_DAY.second);
        }
        if (turn || full) {
          part -= turn + full;
          if (heap.length >= width && !(part > cutoff || (part === cutoff && seq < heap[0].seq))) continue;
        }
        const rel = relAt[i] === mark && relVal[i] > 0 ? relVal[i] : 0;
        const d: Draft = {
          s,
          c,
          i,
          arrive: sT + mins[i],
          start,
          end,
          score: outScore[x] - turn - full,
          turn,
          full,
          part,
          mealKind: outMeal[x] === 1 ? 'lunch' : outMeal[x] === 2 ? 'dinner' : undefined,
          repeat: ci === k.repCat,
          rel,
          relName: rel > 0 ? picks[relPick[i]].c.p.name.ko : '',
          relRank: rel > 0 ? relRanks[i] : 0,
          firstLiked: likedCat[ci] && !(sCats & (1 << ci)),
          seq,
        };
        let j: number;
        if (heap.length < width) {
          j = heap.length;
          heap.push(d);
          while (j > 0) {
            const up = (j - 1) >> 1;
            if (!worse(d, heap[up])) break;
            heap[j] = heap[up];
            j = up;
          }
        } else {
          j = 0;
          const m = heap.length;
          for (;;) {
            let kid = 2 * j + 1;
            if (kid >= m) break;
            if (kid + 1 < m && worse(heap[kid + 1], heap[kid])) kid++;
            if (!worse(heap[kid], d)) break;
            heap[j] = heap[kid];
            j = kid;
          }
        }
        heap[j] = d;
        if (heap.length >= width) cutoff = heap[0].part;
      }
      }
    }
    if (!heap.length) break;
    beam = heap
      .slice()
      .sort((a, b) => b.part - a.part || a.seq - b.seq)
      .map(grow);
    finals.push(...beam);
  }
  let best = finals[0];
  let bestX = -Infinity;
  for (const s of finals) {
    const x = finalScore(s);
    if (x > bestX) {
      bestX = x;
      best = s;
    }
  }
  const rest = tail(best.pos) ?? 0;
  const notes: string[] = [];
  if (needLunch && !best.lunch) notes.push(NO_LUNCH);
  if (needDinner && !best.dinner) notes.push(NO_DINNER);
  return {
    picks: best.picks.map((p) => ({ ...p, why: p.why() })),
    score: bestX,
    slack: req.deadline - (best.t + rest),
    usedMin: best.stayTotal,
    notes,
    had: { lunch: best.lunch, dinner: best.dinner, cafes: best.cafes, cats: best.cats, stops: (had?.stops ?? 0) + best.picks.length },
  };
}
