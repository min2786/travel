/**
 * 마스터플랜: 여행 조건 → 시간이 맞는 날마다 일정 (민 2026-12-19).
 * buildCityPlans 와 같은 입력·출력이라 그대로 바꿔 끼울 수 있어요. 대신
 *  - 하루의 틀(시작 · 점심 · 저녁 · 공항 마감 · 짐 찾기)을 먼저 잡고
 *  - 여러 후보를 키워 시간이 안 맞는 것은 버리고
 *  - 만든 일정을 시간 계산기(src/engine computeTimeline)로 한 번 더 검증해요.
 * 규칙 숫자는 모두 MasterConfig (config.ts) 에서 읽어요. React Native 를 안 불러서 서버·웹·테스트에서 그대로 돌아요.
 *
 * 하루에 도시가 여러 곳이면 고른 순서대로 도시마다 따로 짜서 이어요. 어느 도시에 시간을 더 쓸지는 몇 가지로 나눠 짜 보고 점수가 높은 것을 골라요.
 */
import { bestTrip, type Push, type TripSeen } from './trip';
import { FIX, planWants, type Fix, type MissWhy, type Want, type WantPlan, type WantsOut } from './wants';
import type { StopContent } from '../data/daegu';
import { computeTimeline, fmt, hm } from '../engine';
import type { DayPlan, Leg, Minutes, PlanStop, StopKind } from '../engine/types';
import type { Localized } from '../i18n';
import { areaTier } from '../lib/districts';
import type { CityPlace } from '../lib/cityCore';
import { cityLabel, hasSubway, interMin, type CityPlanInput, type CityPlanOut, type PlanHotel } from '../lib/cityPlan';
import type { AdPlan, BoostMap } from './modules';
import { DEFAULT_CONFIG, mergeConfig, type MasterConfig } from './config';
import { STAY_PLACE, FAMILY, familyOf, FAIR_BONUS, HALF_DAY, beenOf, withOf, WISH, wishOf, FAMOUS, visitOf, TRIP, VIEW, HOME_MOVE, LATE_SHOP, FEW_DAYS, FEW_SEE, EASE, WANT_TAG, ZONE_SCORE, DINNER, LANDMARK, LANDMARKS, LANDMARK_ONE, STAND_IN, WIDE, NIGHT_LATE, FIRST, CATCH_UP, MUST_SEE, LONG_SEE, LIKE_PLACES, LIKE_GOAL, LIKE_HITS, HIT_MORE, HIT_NOT, WAKE, NIGHTS, NIGHT_EASY, NIGHT_BAR, LATE_LUNCH, BAR, NIGHT_OUT, NIGHT_SPOTS, NOT_NIGHT, HOTEL_SIGHTS, LATE_FIRST, NIGHT_ONLY, NO_DINNER_AGAIN, OFF_HOUR } from './facts';
import { closeness, ZONE, zonesOf } from './zones';
import { allLives, askIds, asksOf, avoidOf, canLife, groupsOf, isEat, isOnce, lifeAt, lifeMax, lifeOne, LIFE_CAFES, LIFE_DAY, type LifeDay, type LifeOut } from './answers';
import { COURSE, COURSE_ONE_DAY, INSIDE, COURSES, coursesOf, type Course } from './courses';
import { cityAt, dayKind, tripDay, hoursAt, isFairDay, parseHoursFor } from './hours';
import type { OpenHours } from './hours';
import type { RelatedRank } from './related';
import type { TagInfo } from './placeTags';
import { acrossMin, airRide, cityRide, flyFromAirport, flyRide, DEFAULT_TRANSPORT, movesOf, type LL, type Moves, type Ride, type TransportInfo } from './transport';
import { noFood, moreOf, chance, NO_DINNER, note, dayMiss, rainCut, keepLegs, legBetween, feltBetween, candsOn, placeKey, scoreCands, makeLegMemo, maxStopsOf, NOTHING_YET, addTheme, planDay, kmBetween, mtagsOf, type Cand, type DayHad, type DayRequest, type DayResult, type LegMemo, type Scored } from './day';

export { DEFAULT_CONFIG, mergeConfig } from './config';
export type { MasterConfig } from './config';
export { parseHoursFor, tripDay } from './hours';
export type { RelatedRank } from './related';

const L = (ja: string, ko: string): Localized => ({ ja, ko });
const AIRPORT: Record<string, { city: string; name: Localized; geo: [number, number] }> = {
  TAE: { city: 'daegu', name: { ja: '大邱国際空港', ko: '대구국제공항' }, geo: [128.6589, 35.8941] },
  PUS: { city: 'busan', name: { ja: '金海国際空港', ko: '김해국제공항' }, geo: [128.9382, 35.1795] },
  ICN: { city: 'seoul', name: { ja: '仁川国際空港', ko: '인천국제공항' }, geo: [126.4407, 37.4602] },
  GMP: { city: 'seoul', name: { ja: '金浦国際空港', ko: '김포국제공항' }, geo: [126.7942, 37.5587] },
  CJU: { city: 'jeju', name: { ja: '済州国際空港', ko: '제주국제공항' }, geo: [126.4929, 33.507] },
};
const CITY_AIRPORT: Record<string, string> = { daegu: 'TAE', busan: 'PUS', gyeongju: 'PUS', seoul: 'ICN', daejeon: 'ICN', jeju: 'CJU', gyeonggi: 'ICN' };
/** 도시마다 대표 역·터미널 (숙소가 어느 도시에 있는지 볼 때, 교통정보에 없는 길일 때 써요) */
const HUB: Record<string, [number, number]> = { gyeongju: [129.2057, 35.8396], daejeon: [127.4343, 36.3323], daegu: [128.6286, 35.8794], busan: [129.0415, 35.1151], seoul: [126.9707, 37.5547], jeju: [126.4929, 33.507], gyeonggi: [127.0002, 37.2659] };
/** 하루에 도시가 여러 곳일 때 도시를 떠나는 때 (쓸 수 있는 시간 가운데 몇 할이 지났을 때). 다 짜 보고 가장 좋은 것을 써요 */
const SPLITS: Record<number, number[][]> = {
  2: [[0.5], [0.4], [0.6]],
  3: [[0.34, 0.67], [0.25, 0.6], [0.4, 0.75]],
};
/** 두 도시: 0.4 가 가장 좋으면 0.3 도, 0.6 이 가장 좋으면 0.7 도 짜 봐요 */
const FURTHER: Record<string, number[]> = { 0.4: [0.3], 0.6: [0.7] };
const splitsOf = (k: number) => SPLITS[k] ?? [Array.from({ length: k - 1 }, (_, i) => (i + 1) / k)];
/** 떠나는 때를 고를 때는 후보를 이만큼만 키워 가볍게 짜 봐요. 고른 것만 제대로 다시 짜요 (서버 계산 시간을 아껴요) */
const TRY_BEAM = 30;
/** 고른 도시인데 한 곳도 못 들렀을 때 감점 */
const EMPTY_CITY = 40;
const ll = (h?: PlanHotel | null): [number, number] | undefined =>
  h?.lat != null && h?.lng != null ? [h.lng, h.lat] : undefined;

export interface MasterInput extends CityPlanInput {
  taste: CityPlanInput['taste'] & { who?: string | null; avoid?: string[]; region?: string | null; picks?: string[] };
  /** 날짜 ('MM.DD' 꼴, 첫날부터) · 요일별 영업시간·휴무에 써요. 없으면 평일로 봐요 */
  dates?: string[];
  /** 규칙 값 (바꾼 것만 넣어도 돼요) */
  config?: Parameters<typeof mergeConfig>[0];
  /** 일정에 넣지 않을 장소 id */
  excluded?: string[];
  /** 장소별 머무는 시간(분) 직접 지정 */
  stayOver?: Record<string, number>;
  /** 연관 관광지 순위 (한국인이 이어서 가는 순서). 앱은 relatedRank (./related) 를 넘겨요. 없으면 점수에 안 써요 */
  related?: RelatedRank;
  /** 잰 이동 분을 다음 여행에서도 써요 (서버용: places 가 같은 목록을 그대로 돌려주고, 장소를 고치지 않을 때만) */
  keep?: boolean;
  /** 취향·개인화·K-Pick 을 합친 장소별 점수 (./modules 의 combineModules). 없으면 지금과 같아요 */
  boost?: BoostMap;
  /** 여행 번호 (앱이 여행마다 하나 만들어 보내요). 답이 같은 두 사람도 비슷한 점수의 식당·카페·가게는 서로 달라져요. 없으면 지금과 같아요 */
  seed?: string;
  /** 교통정보 (정보 모듈의 지금 버전). 없으면 엔진에 든 기본값을 써요 */
  transport?: TransportInfo;
  /** 날짜별 광고 장소와 상한 (./modules 의 adPlan). 없으면 광고가 없어요 */
  ads?: AdPlan;
  /** 광고를 시험하는 예시 가게. 그날 광고로 넣을 때 말고는 후보에서 빼요 */
  samples?: Set<string>;
  /** 장소 태그 (./placeTags). 없으면 지금과 같아요 */
  tags?: TagInfo;
  /** 날마다 비 오는 정도 (0 안 옴 ~ 1 옴). 태그가 있을 때만 써요. 없으면 지금과 같아요 */
  rain?: (number | null)[];
  /** 꼭 갈 곳 (./wants). 없으면 지금과 같아요 */
  wants?: Want[];
}
/** 엔진 안에서만: 꼭 갈 곳을 날에 나눠 둔 것 */
type Planned = MasterInput & { plan?: WantPlan };

export interface TraceRow {
  id: string;
  name: Localized;
  kind: string;
  start: Minutes;
  end: Minutes;
  leg?: Leg;
  why: string[];
}
export interface DayTrace {
  day: number;
  bags?: 'hotel' | 'carry';
  rows: TraceRow[];
  score: number;
  /** 마감까지 남는 여유 (분) */
  slack: number;
  notes: string[];
  /** 시간 계산기가 찾은 문제 */
  issues: string[];
}
/** 하루 가운데 한 도시에서 고른 것 */
interface Part {
  city: string;
  r: DayResult;
  ads: string[];
  bags?: 'hotel' | 'carry';
}
export interface MasterOut extends CityPlanOut {
  trace: DayTrace[];
  /** 예전에 기존 방식으로 넘긴 까닭이 들어가던 칸 (지금은 모든 여행을 여기서 짜서 늘 비어 있어요) */
  fallback?: string;
  /** 광고 점수를 받아 일정에 든 장소 id. 앱은 여기에 꼭 "광고"라고 보여 줘야 해요 */
  ads?: string[];
  /** 꼭 가고 싶다고 고른 곳마다: in 넣음 · near 바로 옆(같은 곳으로 보는 곳)만 넣음 · closed 여행 내내 닫음 · missed 시간이 안 맞아 못 넣음 · away 이 여행에 없는 도시. 앱이 못 넣은 까닭을 알려 줄 때 써요 */
  wishes?: Record<string, WishState>;
  /** 꼭 갈 곳(wants)을 보냈을 때만 */
  wants?: WantsOut;
  /** 살아보기를 골랐을 때만: 주제마다 하루를 썼는지, 한 곳만 넣었는지, 못 넣었는지 */
  lives?: LifeOut[];
}
export type WishState = 'in' | 'near' | 'closed' | 'missed' | 'away';

/** 화면에 보내는 영업시간 (중간에 쉬는 시간은 엔진만 써요) */
const seen = ({ gap: _, ...h }: OpenHours) => h;

/** 한 도시에 며칠만 있는 짧은 여행은 몇 벌을 짜 보고 여행 전체로 골라요 (./trip) */
export function buildMasterPlans(ask: MasterInput): MasterOut {
  // 아이·어르신과 함께면 하루 속도를 한 단계 낮춰요
  const slow = Math.max(0, ...withOf(ask.taste.picks).map((m) => m.slow));
  let inp: Planned = slow ? { ...ask, taste: { ...ask.taste, pace: Math.max(0, (ask.taste.pace ?? 1) - slow) } } : ask;
  const no = avoidOf(inp.taste.picks, inp.taste.avoid);
  if (no) inp = { ...inp, taste: { ...inp.taste, avoid: no.avoid }, config: { ...inp.config, avoidRules: { ...no.rules, ...inp.config?.avoidRules } } };
  const cfg = mergeConfig(inp.config);
  // 앱은 비행기 시간을 묻지 않았으면 guess 를 붙여 보내요. 꼭 갈 곳이 있으면 시간을 모르는 것으로 봐요 (없으면 보낸 시간 그대로라 예전과 같아요)
  if (inp.wants) inp = { ...inp, fin: unsure(inp.fin), fout: unsure(inp.fout) };
  const plan = inp.wants ? planWants(inp, maxStopsOf(cfg, inp.taste)) : undefined;
  // 옛 서버를 위해 함께 보낸 wish: 는 겹쳐 세지 않아요
  if (plan) inp = { ...inp, plan, days: plan.days, places: plan.places, taste: { ...inp.taste, picks: inp.taste.picks?.filter((x) => !x.startsWith(WISH.key)) } };
  const wished = plan ? plan.ids : wishOf(inp.taste.picks);
  const city = inp.days[0]?.[0];
  const n = inp.days.length;
  const on = (cfg.search.tour ?? 1) * (cfg.search.trip ?? 1);
  const short = !!city && !!TRIP.must[city] && n > 1 && n <= TRIP.days && inp.days.every((d) => d.every((c) => c === city));
  const tries = Math.round(on * (short ? (TRIP.tries[n] ?? 0) : wished.length || (inp.taste.picks ?? []).some((k) => isEat(k) || inp.days.flat().some((c) => askIds(c, k, inp.places(c), inp.tags))) ? WISH.tries : 0));
  if (!tries) return settle(buildOnce(inp, plan?.push)!.out);
  const kept = newKept();
  return settle(bestTrip((push, hope) => buildOnce(inp, push, kept, hope), tries, () => kept.days.size + kept.redo < (short ? (wished.length ? TRIP.wishBuilds : TRIP.builds)[n] : n + WISH.tries * 2), short, plan?.push));
}

/** 살아보기 결과는 고른 한 벌만 세요 (짜 볼 때마다 세면 느려요) */
const settle = (out: MasterOut): MasterOut => (out.lives ? { ...out, lives: (out.lives as unknown as () => LifeOut[])() } : out);

/** 같은 여행을 여러 벌 짤 때 함께 쓰는 것. 앞날이 똑같고 그날 밀어 넣을 것도 같으면 그날은 다시 짜지 않아요 */
interface Kept {
  scored: Map<string, Scored[]>;
  zones: Map<string, Map<number, [number, number] | undefined>>;
  courses: Map<string, Map<number, { course: Course; room: number }>>;
  /** 살아보기 날: 날 → 그날 갈 곳들 */
  lives: Map<number, LifeDay>;
  memos: Map<string, LegMemo>;
  /** 숙소 · 공항까지 걸리는 분 (어디로 → 떠나는 자리) */
  ends: Map<string, Map<LL | undefined, number>>;
  /** 조여 봐도 꼭 갈 곳이 안 들어간 날 */
  stuck: Set<string>;
  /** 조여서 다시 짠 횟수 (짜 볼 수 있는 횟수에 함께 세요) */
  redo: number;
  /** 꼭 갈 곳을 넣느라 조인 만큼 (날과 넣을 곳마다) */
  need: Map<string, number>;
  days: Map<string, { parts: Part[]; score: number; notes: string[]; hops: (Partial<Ride> & Pick<Ride, 'leg' | 'after'>)[]; sleepIn: number; begin?: Begin; fix?: FixDay }>;
}
/** 다른 도시에서 자고 넘어온 날의 시작: 오늘 처음 갈 곳까지 바로 가요 */
interface Begin {
  leg: Leg;
  at?: LL;
  start: Minutes;
}
/** 시간이 정해진 일정이 있는 날: 못 넣은 것 · 마지막 장소 뒤에 남은 도시 이동 · 하루가 끝나는 자리 · 하루 시작 */
interface FixDay {
  miss: [string, MissWhy][];
  hop?: Leg;
  at?: LL;
  startAt: Minutes;
}
/** 늘 열려 있는 바닷가 */
const SHORE = /해수욕장|해변/;
/** 꼭 갈 곳을 넣으려고 줄인 머무는 시간. 하루를 보내는 놀이공원도 네 시간은 있어요 */
const shorter = (stay: number, tight: number) => (stay >= 300 ? (tight > 1 ? 240 : 300) : Math.max(Math.min(stay, 45), Math.round((stay * (tight > 1 ? 0.6 : 0.75)) / 5) * 5));
/** guess 가 붙은 비행기는 공항만 남겨요 */
const unsure = <T,>(f: T): T => {
  if (!f || (f as { guess?: unknown }).guess !== true) return f;
  const { at: _, guess: __, ...rest } = f as { at?: number; guess?: boolean };
  return rest as T;
};
/** 이어지는 이동을 한 줄로: 도시 사이 기차가 들어 있으면 기차, 아니면 긴 쪽 */
const joinLegs = (x: Leg | undefined, y: Leg): Leg =>
  !x ? y : { ...(((x.mode === 'train') !== (y.mode === 'train') ? x.mode === 'train' : x.minutes >= y.minutes) ? x : y), minutes: x.minutes + y.minutes };
const newKept = (): Kept => ({ scored: new Map(), zones: new Map(), courses: new Map(), lives: new Map(), memos: new Map(), ends: new Map(), stuck: new Set(), redo: 0, need: new Map(), days: new Map() });

/** hope: 이번에 새로 넣어 보려는 곳들. 그날 못 들어갔으면 남은 날은 짜지 않고 그만둬요 (undefined) */
function buildOnce(inp: Planned, push: Push[] = [], kept: Kept = newKept(), hope: Push[] = []): { out: MasterOut; seen: TripSeen } | undefined {
  const cfg = mergeConfig(inp.config);
  const { days, taste } = inp;
  const n = days.length;
  const move = taste.move ?? 'transit';
  const visit = visitOf(taste.picks);
  const plan = inp.plan;
  const wishes = plan ? plan.ids : wishOf(taste.picks);
  const asking = plan ? new Set(plan.ids) : undefined;
  /** 시간이 정해진 일정 가운데 못 넣은 것 */
  const fixMiss = new Map<string, MissWhy>();
  const famous = (city: string, id: string) => !!FAMOUS[city]?.includes(id);
  const cn = (c: string) => inp.cityName?.(c) ?? cityLabel(c);
  const content: Record<string, StopContent> = {};
  const geo: Record<string, [number, number]> = {};
  const used = new Set<string>();
  /** 좋아한다고 골랐는데 이 여행에 아직 없는 태그 */
  const went: [number, number][] = [];
  const missing = new Set((inp.taste.likes ?? []).map((l) => WANT_TAG[l]).filter(Boolean));
  /** 고른 취향마다 이 여행에서 채운 곳 수 (LIKE_HITS 가 있는 도시) */
  const tally: Record<string, number> = {};
  const goalFit = (cfg.search.tour ?? 1) * (cfg.search.likeGoal ?? 1.5);
  const goalOf = (l: string) => LIKE_GOAL.goal[l]?.[n <= 2 ? 0 : n <= 4 ? 1 : 2] ?? 0;
  const excluded = new Set([...(inp.excluded ?? []), ...beenOf(inp.taste.picks)]);
  if (plan) {
    for (const x of plan.items) excluded.delete(x.id);
    for (const l of plan.fixed.values()) for (const f of l) used.add(placeKey(f.p.id));
  }
  const plans: DayPlan[] = [];
  const trace: DayTrace[] = [];
  const seenDays: TripSeen['days'] = [];
  const adsUsed: string[] = [];
  /** 앞선 날에 먹은 메뉴 묶음 */
  let menus = 0;
  /** 바로 앞 끼니의 큰 갈래 */
  let kin = 0;
  /** 비슷한 곳(궁궐 · 한강 …)을 이 여행에서 몇 곳 갔는지 */
  let themes = 0;
  /** K-POP 은 이틀이 넘는 여행이면 두 곳까지 챙겨요 */
  let kpopLeft = n > 2 ? (cfg.search.kpop ?? 2) : 1;
  /** 좋아하는 야경을 보고 들어갈 수 있게 조금 늦게까지 */
  const answer = (o: Record<string, unknown>) => (inp.taste.picks ?? []).find((x) => o[x] !== undefined);
  const mates = withOf(inp.taste.picks);
  const nightOn = (cfg.search.nightOut ?? 1) * (cfg.search.tour ?? 1) > 0;
  /** 언제까지 놀지. 답이 없으면 보통, 가족과 느긋한 여행은 (야경을 고르지 않았으면) 전처럼 */
  const nightKey = nightOn ? answer(NIGHTS) : undefined;
  const nights = nightOn ? (nightKey ? NIGHTS[nightKey] : (mates.length > 0 || ((inp.taste.who === 'family' || inp.taste.pace === 0) && !inp.taste.likes?.includes('night'))) ? NIGHT_EASY : NIGHTS.night_mid) : undefined;
  const wake = answer(WAKE);
  const dayStart = wake ? WAKE[wake] : cfg.day.start;
  const usualEnd = cfg.day.end + (inp.taste.likes?.includes('night') ? (cfg.search.nightLate ?? NIGHT_LATE) : 0);
  const dayEnd = nights ? Math.min(usualEnd, nights.end) : usualEnd;
  /** 어젯밤 늦게까지 놀아서 오늘 아침을 늦출 분 */
  let sleepIn = 0;
  const wetOf = (d: number) => (inp.tags?.air ? Math.max(0, Math.min(1, Number(inp.rain?.[d]) || 0)) : 0);
  // 같은 도시의 날끼리 이동 분 표를 함께 써요 (이동 방법과 규칙 값은 여행 안에서 같아요)
  const { memos, scored, zones, courses, lives } = kept;
  const lifeOf = allLives(taste.picks);
  /** 이 여행의 어느 도시에도 첫째 것이 없으면 비슷한 것으로 바꿔 봐요 (부산만 가는 여행의 한강 피크닉) */
  const nearLife = new Map(lifeOf.map((life) => [life, !days.flat().some((c) => canLife(life, c, inp.places(c)))]));
  const oneMemo = new Map<string, Set<string>>();
  const asks = asksOf(taste.picks);
  const memoOf = (city: string) => {
    let m = memos.get(city);
    if (!m) {
      memos.set(city, (m = makeLegMemo(inp.places(city))));
      if (inp.keep) m.keep = keepLegs(inp.places(city), JSON.stringify([move, cfg.travel, info.local?.[city] ?? 0]));
    }
    return m;
  };

  /** 날마다 도는 도시 (고른 순서). 안 고른 날은 어제 마지막 도시 */
  const routes: string[][] = [];
  days.forEach((list, d) => {
    const r = list.filter((c, i) => c !== list[i - 1]);
    const before = routes[d - 1];
    routes.push(r.length ? r : [before?.[before.length - 1] ?? AIRPORT[inp.fin?.airport ?? '']?.city ?? 'seoul']);
  });
  const lastOf = (d: number) => routes[d][routes[d].length - 1];
  const inAp = inp.fin?.airport ?? CITY_AIRPORT[routes[0][0]] ?? 'ICN';
  const outAp = inp.fout?.airport ?? CITY_AIRPORT[lastOf(n - 1)] ?? inAp;
  const apOf = (code: string) => AIRPORT[code] ?? { city: routes[0][0], name: L(`${code}空港`, `${code} 공항`), geo: undefined };
  const hotelOf = (k: number) => inp.hotels?.[k] ?? null;
  /** 밤 k 숙소가 있는 도시: 좌표를 알면 가장 가까운 도시, 모르면 그날 도시 */
  const nightCity = (k: number): string => {
    const own = lastOf(k);
    const g = ll(hotelOf(k));
    if (!g || !HUB[own]) return own;
    // 경기도는 서울과 붙어 있어서, 여행에 경기도가 있을 때만 견줘요 (서울 여행의 분당 숙소는 서울로 봐요)
    return Object.keys(HUB).filter((c) => c !== 'gyeonggi' || routes.some((r) => r.includes(c))).reduce((a, b) => (kmBetween(g, HUB[b])! < kmBetween(g, HUB[a])! ? b : a), own);
  };
  const info = inp.transport ?? DEFAULT_TRANSPORT;
  /** 이 도시의 이동 값 (kind = 요일 묶음, 모르면 평일) */
  const movesMemo = new Map<string, Moves | undefined>();
  const movesAt = (city: string, kind = 0) => {
    const key = `${city} ${kind}`;
    if (!movesMemo.has(key)) movesMemo.set(key, movesOf(info.local?.[city] ? info : DEFAULT_TRANSPORT, city, kind, cfg.travel.walkMinPerKm));
    return movesMemo.get(key);
  };
  const inCity = (a: LL, b: LL) => legBetween(cfg, a, b, move, movesAt(cityAt(b))).minutes;
  /** 서울과 경기도 사이는 역을 거치지 않고 도시 안에서처럼 지하철·버스로 가요 */
  const nextDoor = (a: string, b: string, from?: LL, to?: LL): (Partial<Ride> & Pick<Ride, 'leg' | 'after'>) | undefined => {
    if ([a, b].sort().join('-') !== 'gyeonggi-seoul') return undefined;
    const s = from ?? HUB[a];
    const e = to ?? HUB[b];
    return { leg: { mode: move === 'taxi' ? 'taxi' : 'subway', minutes: acrossMin(s, e, move === 'taxi') }, at: e, after: 0 };
  };
  /** 도시 사이 이동: 떠나는 곳에서 내리는 역·터미널까지. 교통정보에 없는 길은 어림 값으로 봐요 */
  const between = (a: string, b: string, from?: LL, to?: LL): Partial<Ride> & Pick<Ride, 'leg' | 'after'> =>
    flyRide(a, b, from, to, inCity) ?? cityRide(info, a, b, from, to, inCity) ?? nextDoor(a, b, from, to) ?? { leg: { mode: 'train', minutes: interMin(a, b), art: 'train' }, at: HUB[b], after: to && HUB[b] ? inCity(HUB[b], to) : 0 };
  /** 내려서 갈 곳까지 합친 이동 */
  const door = (r: Pick<Ride, 'leg' | 'after'>): Leg => ({ ...r.leg, minutes: r.leg.minutes + r.after });
  /** 취향을 채우는 곳: 정해 둔 목록에, 안내 자료에서 그 취향에 맞는다고 본 볼거리·매장을 더해요 */
  const hitMemo = new Map<string, Record<string, string[]> | undefined>();
  const hitsOf = (city: string) => {
    if (hitMemo.has(city)) return hitMemo.get(city);
    const base = LIKE_HITS[city];
    const out = base && { ...base };
    const guide = inp.tags?.guide;
    if (out && guide)
      for (const l of HIT_MORE) {
        const more = inp.places(city).filter((p) => (p.kind === 'must' || p.kind === 'shop') && guide[p.id]?.[4]?.includes(l) && guide[p.id][0] >= 2 && !out[l]?.includes(p.id) && !HIT_NOT[l]?.includes(p.id)).map((p) => p.id);
        if (more.length) out[l] = [...(out[l] ?? []), ...more];
      }
    hitMemo.set(city, out);
    return out;
  };
  const viewOn = (cfg.search.view ?? 1.6) * (cfg.search.tour ?? 1);
  /** 도심에 묵고 남산타워를 여는 날이 남아 있으면 남산타워를 먼저 */
  const towerFirst = new Map<string, boolean>();
  const viewShare = (city: string, id: string) => {
    const [top] = VIEW.at[city] ?? [];
    if (!top || id === top) return 1;
    let v = towerFirst.get(city);
    if (v === undefined) {
      const p = inp.places(city).find((q) => q.id === top);
      const at = routes.map((r, i) => (r.includes(city) ? i : -1)).filter((i) => i >= 0);
      const near = at.some((i) => (kmBetween(ll(hotelOf(Math.min(i, n - 2))), p?.geo) ?? 0) < VIEW.km);
      const open = !!p && at.some((i) => i < n - 1 && !parseHoursFor(p.info?.hours?.ko ?? undefined, tripDay(inp.dates?.[i])).closed);
      towerFirst.set(city, (v = near && open));
    }
    return v ? VIEW.other : 1;
  };
  const viewSeen = (city: string) => !!VIEW.at[city]?.some((id) => used.has(placeKey(id))) || !VIEW.at[city];
  const hotelName = (k: number): Localized => {
    const h = hotelOf(k);
    if (h?.name) return { ja: h.name, ko: h.name };
    const c = cn(lastOf(k));
    return L(`${c.ja}の宿`, `${c.ko} 숙소`);
  };
  /** 공항과 도시 사이 이동 (가는 길과 오는 길이 같은 값) */
  const airTo = (code: string, city: string, to?: LL): Partial<Ride> & Pick<Ride, 'leg' | 'after'> => {
    const r = flyFromAirport(code, city, to, inCity) ?? airRide(info, code, city, to, inCity, move === 'taxi');
    if (r) return r;
    const air = AIRPORT[code];
    if (city === 'gyeonggi' && air?.city === 'seoul') {
      const e = to ?? HUB[city];
      return { leg: { mode: move === 'taxi' ? 'taxi' : 'bus', minutes: acrossMin(air.geo, e, move === 'taxi') }, at: e, after: 0 };
    }
    // 교통정보에 없는 공항·도시: 설정의 어림 값
    const apCity = AIRPORT[code]?.city;
    if (apCity && apCity !== city) return { leg: { mode: 'train', minutes: interMin(city, apCity) + (cfg.airportMin[code] ?? 40) - 15, art: 'train' }, at: HUB[city], after: 0 };
    const d = kmBetween(to, AIRPORT[code]?.geo);
    const minutes = cfg.airportMin[code] ?? (d != null ? Math.round(cfg.travel.transitBase + d * cfg.travel.transitPerKm) : 40);
    return { leg: { mode: move === 'taxi' ? 'taxi' : 'subway', minutes }, at: HUB[city], after: 0 };
  };
  const airportIn = (code: string, city: string, to?: LL) => door(airTo(code, city, to));
  /** 돌아가는 공항까지 걸리는 분. 하루를 여러 번 짜 보는 동안 같은 자리를 자꾸 물어서 기억해 둬요 */
  /** 자리마다 걸리는 분을 한 번만 재요 (what: 어디로 가는지) */
  const once = (what: string, pos: LL | undefined, get: () => number): number => {
    let m = kept.ends.get(what);
    if (!m) kept.ends.set(what, (m = new Map()));
    let v = m.get(pos);
    if (v === undefined) m.set(pos, (v = get()));
    return v;
  };
  const toAirport = (city: string, pos?: LL): number => once(city, pos, () => airportIn(outAp, city, pos).minutes);

  /** 볼거리가 멀리 떨어져 있는 곳(제주·경기)에서 하루를 다 보내는 날은 먼 길을 덜 꺼려요 */
  const wideCfg: MasterConfig = {
    ...cfg,
    weights: { ...cfg.weights, travelPerMin: cfg.weights.travelPerMin * WIDE.travel },
    search: { ...cfg.search, legPer: WIDE.legPer, dayPer: WIDE.dayPer },
  };

  /** 지하철이 없는 도시 안에서는 버스로 안내해요 */
  const local = (leg: Leg, c: string): Leg => (leg.mode === 'subway' && !hasSubway(c) ? { ...leg, mode: 'bus' } : leg);

  /** 도시마다 날짜별로 갈 동네 (그 도시에서만 하루를 다 보내는 날이 이틀 이상일 때) */
  const zoneMin = cfg.search.zoneMin ?? ZONE.min;
  const zoneMax = cfg.search.zoneMax ?? ZONE.max;
  /** 걸리는 시간 + 불편해서 더 느끼는 시간 (평일 낮) */
  const feltMin = (city: string) => {
    const m = movesAt(city);
    const ease = cfg.search.ease ?? EASE.on;
    const rail = move === 'transit' ? m?.transit : undefined;
    return (a: LL, b: LL) => {
      // 지하철·버스는 한 번에 재요 (아래 식과 같은 값)
      const d = rail ? kmBetween(a, b)! : 0;
      if (rail && d > cfg.travel.walkMaxKm) {
        const r = rail.leg(a, b, d, rail.at(780));
        return r.minutes + ease * r.felt;
      }
      return legBetween(cfg, a, b, move, m, 780).minutes + ease * feltBetween(cfg, a, b, move, m, 780);
    };
  };
  /** 동네 가운데에서 얼마나 편하게 갈 수 있는지 (여러 날 같은 답이라 한 번만 재요) */
  const reach = new Map<LL, Map<string, number>>();
  const inZone = (city: string, g: LL) => {
    let r = reach.get(g);
    if (!r) reach.set(g, (r = new Map()));
    const far = feltMin(city);
    return (p: CityPlace) => {
      let v = r.get(p.id);
      if (v === undefined) r.set(p.id, (v = closeness(far(g, p.geo!), zoneMin, zoneMax)));
      return v;
    };
  };
  /** 도시마다 날짜별 코스와 그날 넣을 수 있는 곳 수 */
  const courseOn = (cfg.search.course ?? 1) * (cfg.search.tour ?? 1);
  const zoneOf = (city: string, all: Scored[]) => {
    let z = zones.get(city);
    if (!z) {
      zones.set(city, (z = new Map()));
      const ds = routes.map((r, i) => (r.length === 1 && r[0] === city ? i : -1)).filter((i) => i >= 0);
      if (ds.length > (COURSE_ONE_DAY.includes(city) || lifeOf.length ? 0 : 1)) {
        const zd = ds.map((i) => {
          const inAt = inp.fin?.at ?? hm('11:05');
          const outAt = inp.fout?.at ?? hm('19:00');
          const room = i === 0 ? (inAt <= 720 ? 3 : inAt <= 900 ? 2 : inAt <= 1020 ? 1 : 0) : i === n - 1 ? (outAt >= 1140 ? 2 : outAt >= 900 ? 1 : 0) : 4;
          return { day: tripDay(inp.dates?.[i]), hotel: ll(hotelOf(i === n - 1 ? i - 1 : i)), from: i > 0 && COURSE_ONE_DAY.includes(city) ? ll(hotelOf(i - 1)) : undefined, room, wet: rainCut(cfg, wetOf(i)), early: i === n - 1 && outAt < 960, gate: i === 0 || i === n - 1, out: i === n - 1 };
        });
        // 살아보기: 시간이 가장 많은 날에, 그 주제가 잘 모인 동네로. 그날은 코스를 정하지 않아요
        const free = ds.map((_, k) => k).filter((k) => zd[k].room >= 3 && !lives.has(ds[k]) && !plan?.on.get(ds[k])?.length && !plan?.fixed.has(ds[k])).sort((a, b) => zd[b].room - zd[a].room || a - b);
        const took = new Set([...lives.values()].flatMap((v) => v.ids));
        for (const life of lifeOf) {
          if (lives.size >= lifeMax(n)) break;
          if ([...lives.values()].some((v) => v.life === life)) continue;
          const tries = free.map((k) => ({ k, v: lifeAt(life, city, all, (c) => !parseHoursFor(c.p.info?.hours?.ko ?? undefined, zd[k].day).closed && !excluded.has(c.p.id) && !c.asked, took, (id) => (inp.seed ? chance(inp.seed, life + id) : 0), zd[k].hotel, nearLife.get(life)) }));
          const hit = tries.filter((t) => t.v).sort((a, b) => zd[b.k].room - zd[a.k].room || b.v!.groups - a.v!.groups || a.k - b.k)[0];
          if (!hit) continue;
          lives.set(ds[hit.k], hit.v!);
          free.splice(free.indexOf(hit.k), 1);
          zd[hit.k].room = 0;
          for (const id of hit.v!.ids) took.add(id);
        }
        const at = zonesOf(all, zd, feltMin(city), zoneMin, zoneMax);
        ds.forEach((i, k) => z!.set(i, lives.get(i)?.at ?? at[k]));
        const cs = courseOn ? coursesOf(city, all, zd, taste, COURSE_ONE_DAY.includes(city) ? (a, b) => acrossMin(a, b, move === 'taxi') : feltMin(city), visit.seen ? (id) => (famous(city, id) ? visit.fame : 1) : undefined) : undefined;
        const mine = new Map<number, { course: Course; room: number }>();
        cs?.forEach((course, k) => {
          if (!course) return;
          mine.set(ds[k], { course, room: zd[k].room });
          // 동네의 가운데는 코스에서 가장 중심인 곳으로
          const top = Object.entries(course.core).sort((a, b) => b[1] - a[1]).map(([id]) => all.find((c) => c.p.id === id)?.p.geo).find((g) => g);
          if (top) z!.set(ds[k], top);
        });
        // 꼭 갈 곳이 있는 날: 놀이공원에서 하루를 보내는 코스와 겹치거나, 넓은 곳에서 코스가 그곳과 멀면 그 둘레로 옮겨요
        for (const i of plan ? ds : []) {
          const mustGo = [...(plan!.fixed.get(i) ?? []).filter((f) => f.city === city).map((f) => f.p), ...(plan!.on.get(i) ?? [])];
          const to = mustGo.find((p) => p.geo)?.geo;
          const c = mine.get(i)?.course;
          if (!to || (!c?.whole && !COURSE_ONE_DAY.includes(city)) || (c && !c.whole && (kmBetween(to, z!.get(i)) ?? 0) <= COURSE.near)) continue;
          if (c?.whole && mustGo.some((p) => p.id === c.whole)) continue;
          mine.delete(i);
          z!.set(i, to);
        }
        courses.set(city, mine);
      }
    }
    return z;
  };

  /** 앞날에 간 곳과 시각 (같은 날을 다시 짜지 않으려고) */
  let past = '';
  for (let d = 0; d < n; d++) {
    const last = d === n - 1;
    const route = routes[d];
    /** 오늘 처음 가는 도시 · 마지막 도시 */
    const city = route[0];
    const endCity = lastOf(d);
    const day = tripDay(inp.dates?.[d]);
    const weekday = day.wd;
    const stops: PlanStop[] = [];
    const sc = (s: PlanStop) => stops.push(s);
    let startAt: Minutes;
    let startT: Minutes;
    let startPos: [number, number] | undefined;
    const fixes = plan?.fixed.get(d) ?? [];

    // ---- 하루 시작
    if (d === 0) {
      const a = apOf(inAp);
      let at = inp.fin?.at ?? hm('11:05');
      // 첫날에 시간이 정해진 일정이 있는데 비행기 시간을 모르면, 그 전에 닿는 비행기로 봐요
      const bed0 = n > 1 && nightCity(0) === city ? ll(hotelOf(0)) : undefined;
      const toFix = (drop: boolean) => {
        const f = fixes[0];
        const a1 = cfg.day.arrivalBuffer + (drop ? airportIn(inAp, city, bed0).minutes + cfg.day.bagDrop : airportIn(inAp, city, f.p.geo).minutes);
        return a1 + (drop ? (city === f.city ? (bed0 && f.p.geo ? inCity(bed0, f.p.geo) : 25) : door(between(city, f.city, bed0, f.p.geo)).minutes) : city === f.city ? 0 : door(between(city, f.city, undefined, f.p.geo)).minutes) + FIX.early;
      };
      if (fixes.length && inp.fin?.at == null) at = Math.min(at, Math.max(hm('06:00'), Math.floor((fixes[0].at - toFix(true)) / 5) * 5));
      /** 숙소에 들르면 늦는 날은 짐을 들고 바로 가요 */
      const rushed = fixes.length > 0 && at + toFix(true) - FIX.early > fixes[0].at;
      startAt = at;
      sc({ id: 'ap', kind: 'fixed', stayMin: cfg.day.arrivalBuffer, fixedStart: at });
      const no = inp.fin?.no ? `${inp.fin.no} ` : '';
      content.ap = {
        name: { ja: `${a.name.ja} 到着 (${no}${fmt(at)}着)`, ko: `${a.name.ko} 도착 (${no}${fmt(at)} 착)` },
        note: L('入国審査・荷物・SIM/両替', '입국 심사 · 짐 · 유심/환전'),
        stamp: L('入国！', '입국!'),
        stampColor: '#2f6f9f',
      };
      if (a.geo) geo.ap = a.geo;
      startT = at + cfg.day.arrivalBuffer;
      const h = hotelOf(0);
      if (n > 1 && h?.name && nightCity(0) === city && !rushed) {
        stops[0].legToNext = local(airportIn(inAp, city, ll(h)), city);
        startT += stops[0].legToNext.minutes;
        sc({ id: 'lug', kind: 'stay', stayMin: cfg.day.bagDrop });
        const nm = hotelName(0);
        content.lug = {
          name: startT >= (h.checkIn ?? hm('15:00')) ? { ja: `${nm.ja}にチェックイン`, ko: `${nm.ko} 체크인` } : { ja: `${nm.ja}に荷物を預ける`, ko: `${nm.ko}에 짐 맡기기` },
          note: L(
            `チェックイン${fmt(h.checkIn ?? hm('15:00'))}・荷物だけ先に`,
            `체크인 ${fmt(h.checkIn ?? hm('15:00'))} · 짐 먼저`,
          ),
          stamp: L('チェックイン', '체크인'),
          stampColor: '#0b6e69',
        };
        if (ll(h)) geo.lug = ll(h)!;
        startT += cfg.day.bagDrop;
        startPos = ll(h) ?? a.geo;
      } else if (a.geo) {
        // 숙소를 몰라도 공항에서 시내까지 가는 시간은 빼 둬요. 내린 역·정류장에서 첫 장소로 가요
        const r = airTo(inAp, city);
        stops[0].legToNext = local(r.leg, city);
        startT += r.leg.minutes;
        startPos = r.at ?? a.geo;
      }
    } else {
      const h = hotelOf(d - 1);
      // 숙소를 아직 안 정했으면 같은 도시에서 자는 동안은 짐을 두고 나온다고 봐요
      const same = !last && (h?.name ? hotelOf(d)?.name === h.name : !hotelOf(d)?.name && nightCity(d - 1) === nightCity(d));
      const id = d === 1 ? 'co' : `co${d}`;
      const co = h?.checkOut ?? hm('11:00');
      const wakeAt = dayStart + (wake ? 0 : sleepIn);
      startAt = last ? Math.min(wakeAt, co) : wakeAt;
      sleepIn = 0;
      sc({ id, kind: 'stay', stayMin: 10 });
      const nm = hotelName(d - 1);
      content[id] = same
        ? {
            name: { ja: `${nm.ja}を出発`, ko: `${nm.ko}에서 출발` },
            note: L('今夜も同じ宿・荷物は置いたまま', '오늘 밤도 같은 숙소 · 짐은 두고 가요'),
            stamp: L('いってきます', '다녀올게요'),
            stampColor: '#0b6e69',
          }
        : {
            name: { ja: `${nm.ja}をチェックアウト`, ko: `${nm.ko} 체크아웃` },
            note: L(`チェックアウト${fmt(co)}まで`, `체크아웃 ${fmt(co)}까지`),
            stamp: L('チェックアウト', '체크아웃'),
            stampColor: '#0b6e69',
          };
      if (ll(h)) geo[id] = ll(h)!;
      startT = startAt + 10;
      startPos = ll(h);
      const from = nightCity(d - 1);
      if (from !== city) {
        // 어젯밤 숙소가 다른 도시: 도시 사이 이동부터
        const r = between(from, city, ll(h));
        stops[0].legToNext = r.leg;
        startT += r.leg.minutes;
        startPos = r.at;
      }
    }

    // ---- 하루 끝 설정
    const night = last ? d - 1 : d;
    const hg = ll(hotelOf(night));
    /** 하루짜리 여행은 숙소가 없어요 */
    const hotelCity = night < 0 ? undefined : nightCity(night);
    const kind = dayKind(day);
    /** 하루 끝에 숙소로 (마지막 날은 짐 찾으러). 그 무렵 길이 막히는 정도로 봐요 */
    const toBed = (pos?: [number, number]): Leg => legBetween(cfg, pos, hg, move, movesAt(endCity, kind), last ? arriveBy! - 120 : dayEnd - 30);
    const toHotel = (pos?: [number, number]): Leg => (hotelCity && hotelCity !== endCity ? door(between(endCity, hotelCity, pos, hg)) : local(toBed(pos), endCity));
    const apOut = apOf(outAp);
    let arriveBy = last ? (inp.fout && !(plan && inp.fout.at == null) ? inp.fout.at - cfg.day.airportBuffer : hm('16:30')) : undefined;
    // 마지막 날에 시간이 정해진 일정이 있는데 비행기 시간을 모르면, 그 뒤에 떠나는 것으로 봐요
    if (last && fixes.length && inp.fout?.at == null)
      for (const f of fixes) arriveBy = Math.max(arriveBy!, Math.ceil((f.at + f.dur + 10 + Math.max(airportIn(outAp, f.city, f.p.geo).minutes, f.city === endCity && hotelCity === endCity ? toBed(f.p.geo).minutes + cfg.day.bagPick + airportIn(outAp, endCity, hg).minutes : 0)) / 5) * 5);
    // 공항 마감이 자정을 넘지 않게
    if (last && fixes.length && inp.fout?.at == null) arriveBy = Math.min(arriveBy!, hm('23:55'));
    // 시각은 없어도 마지막 날에 갈 곳을 담았으면, 거기 들를 만큼은 늦게 떠나는 것으로 봐요 (밤 10시까지 공항)
    const stay = last && inp.fout?.at == null ? (plan?.on.get(d) ?? []) : [];
    if (stay.length) {
      const hops0 = route.slice(1).reduce((a, c, i) => a + between(route[i], c).leg.minutes, 0);
      const goes = startT + hops0 + stay.reduce((a, p) => a + (STAY_PLACE[p.name.ko] ?? 80) + 30, 0) + (stay.some((p) => p.kind === 'eat') ? 0 : 75) + airportIn(outAp, endCity, stay[stay.length - 1].geo).minutes;
      arriveBy = Math.max(arriveBy!, Math.min(hm('22:00'), Math.ceil(goes / 5) * 5));
    }
    /** 오늘 넣기로 한, 꼭 갈 곳 */
    const today0 = new Set(plan ? push.filter((v) => v.day === d).flatMap((v) => [...v.ids]).filter((id) => asking!.has(id) && !used.has(placeKey(id))) : []);
    /** 꼭 갈 곳이 안 들어간 날을 다시 짤 때 얼마나 조일지 (0: 안 조임) */
    let tight = 0;
    const candMemo = new Map<string, Cand[]>();
    const tightMemo = new Map<string, Cand[]>();
    const cands = (city: string, adOff: Set<string>) => {
      const key = [city, ...adOff].join();
      let v = candMemo.get(key);
      if (!v) candMemo.set(key, (v = candsOf(city, adOff)));
      if (!tight) return v;
      // 조여서 다시 짤 때는 후보를 새로 만들지 않고 꼭 갈 곳의 머무는 시간만 줄여요
      let t = tightMemo.get(`${tight}|${key}`);
      if (!t) tightMemo.set(`${tight}|${key}`, (t = v.map((c) => (c.asked && today0.has(c.p.id) ? { ...c, stay: shorter(c.stay, tight) } : c))));
      return t;
    };
    const candsOf = (city: string, adOff: Set<string>) => {
      const adDay = inp.ads?.days[d];
      const here = routes.filter((r) => r.includes(city)).length;
      const known = visit.fame * (cfg.search.landmark ?? 1) * (here >= LANDMARK.days || here < n || LANDMARK_ONE.includes(city) ? LANDMARK.full : 0);
      const [first0, , , first1] = FIRST[city] ?? [];
      // 대표 명소가 이 날 쉬면 대신 갈 곳을 챙겨요
      const shut: CityPlace[] = [];
      if (known)
        for (const id of Object.keys(STAND_IN)) {
          const p = LANDMARKS[city]?.[id] ? inp.places(city).find((q) => q.id === id) : undefined;
          if (p && parseHoursFor(p.info?.hours?.ko ?? undefined, day).closed) shut.push(p);
        }
      // 점수는 쉬는 대표 명소와 광고가 같은 날끼리 같아서 한 번만 매겨요
      const adToday = Object.entries(adDay ?? {}).filter(([id]) => !adOff.has(id));
      const scoreKey = [city, ...shut.map((p) => p.id), ...adToday.map((x) => x.join('='))].join('|');
      let all = scored.get(scoreKey);
      if (!all) {
        const boost: BoostMap = { ...inp.boost };
        if (visit.local !== 1) for (const [id, list] of Object.entries(boost)) if (list.some((x) => x.ours)) boost[id] = list.map((x) => (x.ours && x.score > 0 ? { ...x, score: x.score * visit.local } : x));
        if (visit.seen) for (const id of (FAMOUS[city] ?? []).filter((x) => !wishes.includes(x))) boost[id] = [...(boost[id] ?? []), { score: -visit.seen, note: '여러 번 왔으면 이미 봤을 곳' }];
        const first = n <= LANDMARK.short ? (FIRST[city] ?? []) : [];
        const few = here < n && here <= 4 ? (cfg.search.few ?? FEW_DAYS) : n <= LANDMARK.short ? (cfg.search.few ?? FEW_DAYS) * 0.4 : 0;
        if (known) for (const [id, x] of Object.entries(LANDMARKS[city] ?? {})) boost[id] = [...(boost[id] ?? []), { score: known * x * (first.includes(id) ? LANDMARK.more : 1) + (first.includes(id) || here <= 4 ? ((cfg.search.palace ?? 12) + few) * (id === first0 ? 1 : id === first1 ? 0.6 : 0) : 0), note: LANDMARK.note }];
        if (known && here < n && here <= 2) for (const [id, x] of Object.entries(FEW_SEE[city] ?? {})) boost[id] = [...(boost[id] ?? []), { score: x * (cfg.search.fewSee ?? 1), note: '짧게 들러도 볼 곳' }];
        for (const p of shut) for (const [k, x] of Object.entries(STAND_IN[p.id])) boost[k] = [...(boost[k] ?? []), { score: known * x + (p.id === first0 && k === 'se-changdeokgung' ? few : 0), note: `${p.name.ko} 대신` }];
        const fit = cfg.search.tour ?? 1;
        if (fit) for (const l of taste.likes) for (const [id, x] of Object.entries(LIKE_PLACES[city]?.[l] ?? {})) boost[id] = [...(boost[id] ?? []), { score: fit * x * (famous(city, id) ? visit.fame : 1), note: '고른 취향이면 기대하는 곳' }];
        for (const [id, score] of adToday) boost[id] = [...(boost[id] ?? []), { score, note: '광고' }];
        const live = new Set(adToday.map(([id]) => id));
        const out = inp.samples ? new Set([...excluded, ...[...inp.samples].filter((id) => !live.has(id))]) : excluded;
        all = scoreCands(inp.places(city), taste, cfg, (g) => {
          const t = areaTier(city, inp.areas?.[city], g);
          return t === 'in' ? cfg.weights.area : t === 'near' ? cfg.weights.areaNear : 0;
        }, out, inp.stayOver, boost, typeof inp.seed === 'string' ? inp.seed.slice(0, 80) : undefined, inp.tags, asking);
        scored.set(scoreKey, all);
      }
      // 채울 곳 목록이 있는 도시는 아래에서 취향마다 따로 세요
      const hits = goalFit ? hitsOf(city) : undefined;
      const lack = hits ? new Set([...missing].filter((t) => !hits[t])) : missing;
      const list = candsOn(all, inp.places(city), used, day, lack, cfg.search.want, { went, hotel: hg, score: cfg.search.again }, rainCut(cfg, wetOf(d)), cfg.search.tour ?? 1);
      if (asking)
        for (let i = list.length - 1; i >= 0; i--) {
          const id = list[i].p.id;
          if (!asking.has(id)) continue;
          list[i].asked = true;
          // 바닷가는 밤에도 걸을 수 있어요 (자료의 영업시간은 물놀이하는 시간이에요)
          if (SHORE.test(list[i].p.name.ko)) list[i] = { ...list[i], day: undefined, hours: undefined, closed: false };
          if ((plan!.pin.get(id) ?? d) !== d) list.splice(i, 1);
        }
      // 저녁이 있는 날에는 야경 명소를 낮에 가지 않아요
      if (d < n - 1 && (cfg.search.tour ?? 1)) for (const c of list) if (NIGHT_ONLY.includes(c.p.id)) c.lightLoss = (c.lightLoss ?? 0) + OFF_HOUR.nightOnly;
      // 떠날 날이 다가오는데 아직 못 본 대표 명소
      const left = routes.slice(d).filter((r) => r.includes(city)).length;
      const soon = here > 1 ? visit.fame * (cfg.search.tour ?? 1) * (CATCH_UP[left] ?? 0) : 0;
      // 전망을 아직 못 봤으면
      if (viewOn && (visit.fame || taste.likes.includes('night')) && here >= 2 && !viewSeen(city))
        for (const c of list) {
          if (!VIEW.at[city].includes(c.p.id)) continue;
          const nightly = taste.likes.includes('night');
          const eve = d >= n - 2;
          // 짧은 여행에서 야경을 고르지 않았으면 낮 자리는 홍대·성수에 남겨 둬요 (저녁 뒤에는 그대로 챙겨요)
          const x = viewOn * viewShare(city, c.p.id) * ((here <= 3 && !nightly ? 0 : VIEW.day + (eve ? VIEW.last : 0)) + (nightly ? VIEW.like : 0));
          if (nightly && c.duskAt) c.duskAt = Math.max(c.duskAt, VIEW.dark);
          if (!x) continue;
          c.base += x;
          if (eve && !nightly && !NIGHT_ONLY.includes(c.p.id)) c.lightLoss = (c.lightLoss ?? 0) * 0.4;
          else if (c.lightLoss) c.lightLoss += x;
          c.parts = note(c.parts, () => `전망을 아직 못 봐서 +${x}`);
        }
      if (route.length === 1) zoneOf(city, all);
      const course = route.length === 1 ? courses.get(city) : undefined;
      const today = course?.get(d)?.course.core;
      if (today && COURSE_ONE_DAY.includes(city)) {
        // 고장 사이가 멀어서 오늘 코스 둘레에서만 골라요 (꼭 가고 싶다고 고른 곳과 다시 짤 때 미는 곳은 그대로)
        const mid = zones.get(city)?.get(d);
        const keep = new Set([...wishes, ...push.filter((v) => v.day === d).flatMap((v) => [...v.ids]), ...Object.keys(adDay ?? {})]);
        const whole = course!.get(d)!.course.whole;
        const big = new Set((COURSES[city] ?? []).flatMap((c) => (c.whole && c.whole !== whole ? [c.whole] : [])));
        for (const c of list) if (c.p.id === whole) c.base += COURSE.whole;
        const near = list.filter((c) => {
          if (today[c.p.id] || keep.has(c.p.id)) return true;
          const sight = c.cat === 'see' || c.cat === 'shop';
          // 놀이공원에서 하루를 보내는 날에는 다른 볼거리와 카페를 더하지 않고, 밥도 안에서 먹어요
          if (big.has(c.p.id) || (whole && (sight || c.cat === 'cafe'))) return false;
          if (INSIDE[c.p.id] && INSIDE[c.p.id] !== whole) return false;
          return (kmBetween(c.p.geo, mid) ?? 0) <= (sight ? COURSE.near : whole ? COURSE.wholeFood : COURSE.nearFood);
        });
        list.length = 0;
        list.push(...near);
      }
      // 코스가 없는 날(도착한 날 …)에는 숙소에서 너무 먼 곳과, 다른 날 하루를 보내는 먼 고장은 빼요 (판교에 묵으면서 수원을 이틀 이어서 오가지 않게)
      const bedNow = ll(hotelOf(last ? d - 1 : d));
      if (!today && bedNow && COURSE_ONE_DAY.includes(city)) {
        const taxi = move === 'taxi' ? 1 : 0;
        const towns = [...(course ?? [])].flatMap(([, v]) => {
          const top = v.room < 3 ? undefined : Object.entries(v.course.core).sort((a, b) => b[1] - a[1]).map(([id]) => all.find((c) => c.p.id === id)?.p.geo).find((g) => g);
          return top && acrossMin(bedNow, top, !!taxi) >= COURSE.back[taxi] ? [top] : [];
        });
        const rest = list.filter(
          (c) =>
            wishes.includes(c.p.id) ||
            push.some((x) => x.day === d && [...x.ids].includes(c.p.id)) ||
            !c.p.geo ||
            (acrossMin(bedNow, c.p.geo, !!taxi) <= COURSE.reach[taxi] && towns.every((t) => (kmBetween(c.p.geo, t) ?? 99) > COURSE.town)),
        );
        list.length = 0;
        list.push(...rest);
      }
      // 우도·DMZ 반나절 코스: 온전한 하루에 한 번만, 맞는 사람에게만 (꼭 가고 싶다고 고르면 언제나)
      for (let i = list.length - 1; i >= 0; i--) {
        const c = list[i];
        const h = HALF_DAY[c.p.id];
        if (!h || wishes.includes(c.p.id)) continue;
        const full = d > 0 && d < n - 1 && route.length === 1;
        const long = here >= (h.like && taste.likes.includes(h.like) ? (h.likeDays ?? h.days) : h.days);
        const inCourse = !COURSE_ONE_DAY.includes(city) || !!today?.[c.p.id];
        if (!full || !long || !inCourse || !(cfg.search.tour ?? 1) || (h.dry && rainCut(cfg, wetOf(d)))) {
          list.splice(i, 1);
          continue;
        }
        c.base += h.score;
        c.parts = note(c.parts, () => `반나절 코스 +${h.score}`);
      }
      // 장날에만 여는 오일장: 시장을 고른 사람에게는 마침 장날이면 챙겨요
      if (taste.likes.includes('market') && (cfg.search.tour ?? 1))
        for (const c of list)
          if (isFairDay(c.p.info?.hours?.ko, day)) {
            c.base += FAIR_BONUS;
            c.parts = note(c.parts, () => `마침 장날 +${FAIR_BONUS}`);
          }
      /** 뒷날 코스의 중심이라 그날까지 아껴 둘 곳 → 얼마나 아낄지 */
      const saved = new Map<string, number>();
      for (const [k, v] of course ?? [])
        if (k > d) for (const id of Object.keys(v.course.core)) if (!today?.[id]) saved.set(id, Math.max(saved.get(id) ?? 0, v.course.gate ? 0.2 : v.room >= (COURSE_ONE_DAY.includes(city) ? 2 : 3) ? 1 : v.room === 2 ? 0.6 : 0.2));
      const mustSee = soon ? (MUST_SEE[city] ?? []).filter((id) => (saved.get(id) ?? 0) < 0.6) : [];
      // 사고 싶은 것·해 보고 싶은 것: 아직 한 곳도 못 갔으면 오늘 갈 수 있는 곳 가운데 하나를 밀어요
      // 음식은 오늘 다니는 동네에서 가까운 집으로
      const mid1 = asks.some(isEat) ? ((route.length === 1 ? zoneOf(city, all).get(d) : undefined) ?? hg) : undefined;
      const less = (k: string, ids: string[], c: Cand) => (isEat(k) ? Math.min(30, 3 * (kmBetween(mid1, c.p.geo) ?? 0)) - (inp.seed ? 8 * chance(inp.seed, k + c.p.id) : 0) : ids.indexOf(c.p.id));
      for (const k of asks) {
        const ids = askIds(city, k, inp.places(city), inp.tags);
        if (!ids) continue;
        const has = new Set(ids);
        const done = ids.some((id) => used.has(id));
        const c = done ? undefined : list.filter((x) => has.has(x.p.id) && !(isEat(k) && x.closed)).sort((a, b) => b.base - less(k, ids, b) - (a.base - less(k, ids, a)))[0];
        // 체험은 한 번이면 돼요 (공연이나 찜질방이 하루에 둘씩 들어가지 않게)
        if (isOnce(k) || (isEat(k) && c)) for (let i = list.length - 1; i >= 0; i--) if (has.has(list[i].p.id) && list[i] !== c && !list[i].asked) list.splice(i, 1);
        if (!c) continue;
        c.base += WISH.score;
        if (c.lightLoss && !c.offHour) c.lightLoss += WISH.score;
        // 야시장처럼 저녁에만 여는 가게도 넣을 수 있게
        if (k.startsWith('todo:')) c.asked = true;
        // 야시장을 낮에 가면 그냥 시장이에요: 저녁 전이면 준 점수를 도로 빼요
        if (k === 'todo:야시장' && !c.offHour && !c.duskAt) {
          c.duskAt = LIFE_DAY.eve;
          c.lightLoss = LIFE_DAY.score;
        }
        c.parts = note(c.parts, () => `고른 답을 채우는 곳 +${WISH.score}`);
      }
      // 하루를 못 쓴 살아보기: 그 주제의 곳을 하나라도 챙겨요
      for (const life of route.length === 1 ? lifeOf : []) {
        // 하루를 받았는데 그날 첫째 것이 빠졌으면(쉬는 날 · 시간) 뒷날에 한 번 더 챙겨요
        if ([...lives].some(([k, v]) => v.life === life && k >= d)) continue;
        let ids = oneMemo.get(life + city);
        if (!ids) oneMemo.set(life + city, (ids = lifeOne(life, city, all, nearLife.get(life)!)));
        if (!ids.size || [...ids].some((id) => used.has(id))) continue;
        const c = list.filter((x) => ids!.has(x.p.id) && !x.closed).sort((a, b) => b.base - a.base)[0];
        if (!c) continue;
        c.base += WISH.score;
        if (c.lightLoss && !c.offHour) c.lightLoss += WISH.score;
        c.parts = note(c.parts, () => `살아보기(${life}) 한 곳 +${WISH.score}`);
      }
      // 가족 여행: 함께 즐길 곳을 아직 못 갔으면 오늘 갈 수 있는 곳 가운데 하나를 밀어요
      const fun = (cfg.search.tour ?? 1) ? familyOf(taste, city) : undefined;
      if (fun && Object.keys(fun).filter((id) => used.has(id)).length < (routes.filter((r) => r.includes(city)).length >= FAMILY.long ? 2 : 1)) {
        const like = (c: Cand) => c.base + fun[c.p.id];
        const c = list.filter((x) => x.p.id in fun && (today?.[x.p.id] || (saved.get(x.p.id) ?? 0) < 0.6)).sort((a, b) => like(b) - like(a))[0];
        if (c) {
          // 큰 나들이는 하루에 하나만 (어린이대공원 · 롯데월드 · 아쿠아리움이 한날 몰리지 않게)
          for (let i = list.length - 1; i >= 0; i--) if (list[i] !== c && list[i].p.id in fun && !wishes.includes(list[i].p.id)) list.splice(i, 1);
          const x = FAMILY.score + fun[c.p.id] + (left <= 2 && !Object.keys(fun).some((id) => used.has(id)) ? FAMILY.rush : 0);
          c.base += x;
          if (c.lightLoss && !c.offHour) c.lightLoss += x;
          c.parts = note(c.parts, () => `가족이 함께 즐길 곳 +${x}`);
        }
      }
      // 고른 곳 바로 옆(서울타워의 케이블카)에 먼저 가면 고른 곳을 못 가게 돼요. 오늘이나 뒷날 갈 수 있으면 옆은 빼 둬요
      for (const id of wishes) {
        if (used.has(placeKey(id))) continue;
        const p = inp.places(city).find((q) => q.id === id);
        if (!p) continue;
        const later = list.some((c) => c.p.id === id) || routes.some((r, k) => k > d && k < n - 1 && r.includes(city) && !parseHoursFor(p.info?.hours?.ko ?? undefined, tripDay(inp.dates?.[k])).closed);
        if (later) for (let i = list.length - 1; i >= 0; i--) if (list[i].p.id !== id && !wishes.includes(list[i].p.id) && placeKey(list[i].p.id) === placeKey(id)) list.splice(i, 1);
      }
      const asked = wishes.filter((id) => today?.[id] || (saved.get(id) ?? 0) < 0.6);
      for (const c of list)
        if (asked.includes(c.p.id)) {
          const x = WISH.score + (left <= 2 ? WISH.rush : 0);
          c.base += x;
          // 해 지기 전에 문을 닫는 야경 명소(앞산전망대 케이블카)는 낮에라도 가요
          const h = c.duskAt && !c.offHour ? parseHoursFor(c.p.info?.hours?.ko ?? undefined, day).hours : undefined;
          if (h && Math.min(h.lastEntry ?? 1440, (h.close ?? 1440) - 20) < c.duskAt!) {
            c.duskAt = undefined;
            c.lightLoss = undefined;
          } else if (c.lightLoss && !c.offHour) c.lightLoss += x;
          c.parts = note(c.parts, () => `꼭 가고 싶다고 고른 곳 +${x}`);
        }
      const longSee = new Set<string>();
      for (const c of list)
        if (mustSee.includes(c.p.id)) {
          c.base += soon;
          c.parts = note(c.parts, () => `아직 못 본 대표 명소 +${soon}`);
        }
      // 오래 있는 여행이면 홍대 · 성수, 고른 취향이면 창덕궁 · 서울숲 · 한강도
      if (soon) {
        const month = Number(String(inp.dates?.[d] ?? '').slice(0, 2));
        const cool = month >= 11 || (month >= 1 && month <= 3);
        const x = new Map<string, number>();
        for (const v of LONG_SEE[city] ?? []) if (here >= v.days && (!v.like || taste.likes.includes(v.like)) && !(v.warm && cool)) x.set(v.id, Math.max(x.get(v.id) ?? 0, v.x));
        for (const c of list) {
          const v = soon * (x.get(c.p.id) ?? 0);
          if (!v) continue;
          c.base += v;
          longSee.add(c.p.id);
          c.parts = note(c.parts, () => `이만큼 머물면 볼 곳 +${v.toFixed(1)}`);
        }
      }
      // 숙소 바로 옆의 명소는 한 번은 보게
      if (hg && (cfg.search.tour ?? 1))
        for (const c of list) {
          const x = HOTEL_SIGHTS.at[c.p.id];
          if (x && (kmBetween(hg, c.p.geo) ?? 9) < HOTEL_SIGHTS.km) {
            c.base += x;
            c.parts = note(c.parts, () => `숙소 바로 옆 명소 +${x}`);
          }
        }
      const firstHit = new Set<string>();
      const cafeDay = taste.likes.includes('cafe') ? goalFit * (cfg.search.cafeDay ?? LIKE_GOAL.cafeDay) : 0;
      if (cafeDay)
        for (const c of list)
          if (c.cat === 'cafe') {
            c.base += cafeDay;
            c.parts = note(c.parts, () => `카페를 골라서 +${cafeDay}`);
          }
      if (hits)
        for (const l of taste.likes) {
          const need = goalOf(l) - (tally[l] ?? 0);
          if (need <= 0 || !hits[l]) continue;
          const x = goalFit * ((tally[l] ? LIKE_GOAL.more : LIKE_GOAL.first) + (need >= left ? LIKE_GOAL.rush : 0));
          for (const c of list)
            if (hits[l].includes(c.p.id)) {
              c.base += x;
              if (c.lightLoss && !c.offHour) c.lightLoss += x;
              if (!tally[l]) firstHit.add(c.p.id);
              c.parts = note(c.parts, () => `고른 취향을 채우는 곳 +${x}`);
            }
        }
      const own = cfg.search.zoneOwn ?? ZONE_SCORE.own;
      const hold = cfg.search.zoneHold ?? ZONE_SCORE.hold;
      if ((own || hold) && route.length === 1) {
        const z = zoneOf(city, all);
        const mine = z.get(d);
        const later = [...z].filter(([k, g]) => k > d && g).map(([, g]) => inZone(city, g!));
        const here = mine && inZone(city, mine);
        for (const c of list) {
          if (c.cat === 'eat' || !c.p.geo) continue;
          const core = courseOn * (cfg.search.courseOwn ?? COURSE.own) * (today?.[c.p.id] ?? 0);
          if (core) {
            c.base += core;
            // 야경 장소를 낮에 가면 이 점수도 도로 빼요
            if (c.lightLoss) c.lightLoss += core;
            c.parts = note(c.parts, () => `오늘 코스(${course!.get(d)!.course.ko})의 중심 +${core.toFixed(1)}`);
          }
          const keep = courseOn * COURSE.hold * (saved.get(c.p.id) ?? 0);
          if (keep) {
            c.base -= keep;
            c.parts = note(c.parts, () => `다른 날 코스의 중심 −${keep.toFixed(1)}`);
            continue;
          }
          // 좋아한다고 골랐는데 이 여행에 아직 없는 곳(야경 …)은 오늘 동네가 아니어도 똑같이 봐요
          const wanted = asked.includes(c.p.id) || mustSee.includes(c.p.id) || (longSee.has(c.p.id) && left <= 2) || (firstHit.has(c.p.id) && left <= 2) || !!c.wants?.some((t) => lack.has(t));
          const a = wanted ? 1 : (here?.(c.p) ?? 0);
          const out = today && !core ? courseOn * (cfg.search.courseOut ?? COURSE.out) * (1 - a) : 0;
          if (out) {
            c.base -= out;
            c.parts = note(c.parts, () => `오늘 코스에서 먼 곳 −${out.toFixed(1)}`);
          }
          const b = wanted ? 0 : later.reduce((m, g) => Math.max(m, g(c.p)), 0);
          // 오늘 동네에서 편하게 가는 만큼 더하고, 뒷날 동네에 더 가까운 만큼 빼요
          // 멀어도 챙겨야 하는 곳은 빼지만 않고, 동네 점수를 더하지는 않아요
          if (own && a && !(wanted && today && (here?.(c.p) ?? 0) < 1)) {
            c.base += own * a;
            c.parts = note(c.parts, () => `${wanted ? '골라서 동네 밖이어도 봄' : '오늘 갈 동네에서 편한 곳'} +${(own * a).toFixed(1)}`);
          }
          if (hold && b > a) {
            c.base -= hold * (b - a);
            c.parts = note(c.parts, () => `다른 날 갈 동네 −${(hold * (b - a)).toFixed(1)}`);
          }
        }
      }
      // 살아보기로 정한 곳: 그날은 밀고, 다른 날에는 아껴 둬요
      for (const [k, v] of lives)
        for (const c of list)
          if (v.ids.includes(c.p.id)) {
            c.base += k === d ? LIFE_DAY.score : k > d ? -LIFE_DAY.score : 0;
            if (k === d && c.lightLoss && !c.offHour) c.lightLoss += LIFE_DAY.score;
            // 고깃집·야식집을 점심에 가면 살아보기가 아니에요: 저녁 전에 일어나면 준 점수를 도로 빼요
            if (k === d && v.eve.includes(c.p.id) && !c.offHour && !c.duskAt) {
              c.duskAt = LIFE_DAY.eve;
              c.lightLoss = LIFE_DAY.score;
            }
            c.parts = note(c.parts, () => (k === d ? `살아보기(${v.life}) +${LIFE_DAY.score}` : '살아보기 날에 갈 곳'));
          }
      for (const v of push)
        if (v.day === d)
          for (const c of list)
            if (v.ids.has(c.p.id)) {
              c.base += v.x;
              // 고른 곳이 저녁에 안 들어가면(여름에는 해가 늦게 져요) 빠지는 것보다 낮에라도 가는 게 나아요
              if (c.lightLoss && !c.offHour && v.x !== WISH.push && v.x !== WISH.ask[1]) c.lightLoss += v.x;
              c.parts = note(c.parts, () => `여행 전체로 볼 때 빠진 곳 +${v.x}`);
            }
      return list;
    };
    // 저녁 먹기 좋은 시각은 여행 · 날마다 조금씩 달라요 (모두 같은 시각에 몰리지 않게)
    const spread = cfg.search.dinnerSpread ?? DINNER.spread;
    const dinnerLate = (spread && typeof inp.seed === 'string' ? 15 * Math.floor(chance(inp.seed.slice(0, 80), `dinner${d}`) * (spread / 15 + 1)) : 0) + (last ? 0 : (nights?.dinner ?? 0));
    /** 광고가 상한보다 많이 들면, 넘친 광고의 점수를 빼고 다시 짜요 */
    const capped = (req: DayRequest, city: string, before: Part[] = [], use = cfg) => {
      const adOff = new Set<string>();
      const adsBefore = before.reduce((a, p) => a + p.ads.length, 0);
      const room = inp.ads ? Math.max(0, Math.min(inp.ads.perDay, inp.ads.perTrip - adsUsed.length) - adsBefore) : 0;
      if (!room) for (const id of Object.keys(inp.ads?.days[d] ?? {})) adOff.add(id);
      // 오늘 앞에서 들른 곳 (같은 도시로 돌아오는 날)
      const seen = new Set(before.flatMap((p) => (p.city === city ? p.r.picks.map((x) => x.c.p.id) : [])));
      for (;;) {
        const all = cands(city, adOff);
        const from = seen.size ? all.filter((c) => !seen.has(c.p.id)) : all;
        let r = planDay(from, { ...req, dinnerLate }, use);
        // 저녁을 못 넣은 날은 다시 짜 봐요 (오후 서너 시에 하루가 끝나지 않게): 곳 수를 거의 다 썼으면 한두 곳을 늘려 보고, 그래도 없으면 저녁을 더 무겁게 봐요
        if (!r.had.dinner && !last && !before.length && req.maxStops == null && !req.had && (use.search.tour ?? 1)) {
          const most = maxStopsOf(use, taste);
          const full = r.picks.length >= most;
          const firm: MasterConfig = { ...use, weights: { ...use.weights, missingMeal: use.weights.missingMeal * NO_DINNER_AGAIN } };
          const wants = r.notes.includes(NO_DINNER);
          for (const [more, c] of [...(full ? [[1, use]] : []), ...(wants && r.picks.length >= most - 1 ? [[2, use]] : []), ...(wants ? [[full ? 1 : 0, firm]] : [])] as [number, MasterConfig][]) {
            const x = planDay(from, { ...req, dinnerLate, ...(more ? { maxStops: most + more, moreStops: more } : {}) }, c);
            if (!x.had.dinner) continue;
            r = x;
            break;
          }
        }
        const ads = r.picks.map((p) => p.c.p.id).filter((id) => inp.ads?.days[d]?.[id] != null && !adOff.has(id));
        const over = [...ads].sort((a, b) => inp.ads!.days[d][b] - inp.ads!.days[d][a]).slice(room);
        if (!over.length) return { r, ads };
        for (const id of over) adOff.add(id);
      }
    };
    // 넓은 곳(경기)은 정해진 역에 내리지 않고 오늘 코스로 바로 가요 (전에는 늘 수원역에서 시작해서 파주에 가는 날도 수원을 들렀어요)
    const landed = d === 0 && stops.length === 1 && !!apOf(inAp).geo;
    const across = route.length === 1 && COURSE_ONE_DAY.includes(city) && (d > 0 ? nightCity(d - 1) !== city : landed);
    const beginAt = (to: LL): Begin => {
      const r = d ? between(nightCity(d - 1), city, ll(hotelOf(d - 1)), to) : airTo(inAp, city, to);
      const leg = local(r.leg, city);
      return { leg: d ? r.leg : leg, at: to, start: startAt + stops[0].stayMin + door({ leg, after: r.after }).minutes };
    };
    const begin = (b: Begin) => {
      stops[0].legToNext = b.leg;
      startT = b.start;
      startPos = b.at;
    };
    if (across && fixes.length) {
      if (fixes[0].p.geo) begin(beginAt(fixes[0].p.geo));
    } else if (across) {
      cands(city, new Set());
      const mid = zones.get(city)?.get(d);
      if (mid) begin(beginAt(mid));
    }
    /** 담은 곳이 많은 날은 곳 수를 늘려요 (끼니 둘은 남기고) */
    const extra = Math.max(0, (plan?.on.get(d)?.length ?? 0) + 2 - maxStopsOf(cfg, taste));
    // 카페를 여러 곳 가는 살아보기 날은 하루 카페 수를 늘려요 (그날이 언제인지는 후보를 볼 때 정해져요)
    if (route.length === 1 && lifeOf.some((x) => LIFE_CAFES[x])) cands(city, new Set());
    const cafes = Math.max(plan?.on.get(d)?.filter((p) => p.kind === 'cafe').length ?? 0, LIFE_CAFES[lives.get(d)?.life ?? ''] ?? 0);
    const baseReq = { ...(extra ? { moreStops: extra } : {}), start: startT, startPos, taste, weekday, related: inp.related, memo: memoOf(endCity), moves: movesAt(endCity, kind), menus, kin, themes, themeMore: Math.max(0, Math.floor((n - 3) / 3)), rain: wetOf(d) };
    const lateIn = d === 0 && !last && startT >= LATE_FIRST.from && (cfg.search.tour ?? 1) > 0;
    const deadline = last ? arriveBy! : lateIn ? Math.max(dayEnd, LATE_FIRST.end) : dayEnd;
    /** 밤에 도착한 첫날은 저녁을 늦게라도 먹어요 */
    const calm0 = route.length === 1 && WIDE.cities.includes(city) ? wideCfg : cfg;
    const calm = cafes > calm0.search.cafeMax ? { ...calm0, search: { ...calm0.search, cafeMax: cafes } } : calm0;
    // 놀이공원에서 하루를 보내는 날에는 끼니를 더 챙겨요 (점심도 저녁도 없이 놀이공원만 있던 날)
    const base = courses.get(city)?.get(d)?.course.whole && COURSE_ONE_DAY.includes(city) ? { ...calm, weights: { ...calm.weights, missingMeal: calm.weights.missingMeal * COURSE.wholeMeal } } : calm;
    const dayCfg: MasterConfig = lateIn ? { ...base, weights: { ...base.weights, travelPerMin: base.weights.travelPerMin * LATE_FIRST.far }, meals: { ...base.meals, dinner: [base.meals.dinner[0], LATE_FIRST.dinner] } } : d === 0 && !last && (cfg.search.tour ?? 1) > 0 && startT >= LATE_LUNCH.from && startT <= LATE_LUNCH.to ? { ...base, meals: { ...base.meals, lunch: [base.meals.lunch[0], LATE_LUNCH.end] } } : base;
    /** 마지막 도시를 짜고 하루를 끝내요 (밤 숙소로, 마지막 날은 공항으로) */
    const finishDay = (more: Partial<DayRequest> = {}, before: Part[] = [], use = cfg): Part => {
      if (!last) return { city: endCity, ...capped({ ...baseReq, ...more, deadline: more.deadline ?? deadline, bed: !WIDE.cities.includes(endCity) && !before.length, finish: (pos) => ({ minutes: once(`h${d}`, pos, () => toHotel(pos).minutes) }) }, endCity, before, use) };
      const viaHotel: DayRequest = {
        ...baseReq,
        ...more,
        deadline,
        finish: (pos) => ({
          minutes: once(`b${d}`, pos, () => toBed(pos).minutes) + cfg.day.bagPick + toAirport(endCity, hg),
        }),
      };
      const carry: DayRequest = {
        ...baseReq,
        ...more,
        deadline,
        carry: true,
        finish: (pos) => ({ minutes: toAirport(endCity, pos) }),
      };
      // 숙소가 다른 도시면(하루짜리는 숙소가 없으면) 짐 찾으러 되돌아가지 않고 아침에 들고 나와요
      const modes = hotelCity !== endCity ? (['carry'] as const) : cfg.bags === 'auto' ? (['hotel', 'carry'] as const) : ([cfg.bags] as const);
      const tries = modes.map((bags): Part => ({ city: endCity, bags, ...capped(bags === 'hotel' ? viaHotel : carry, endCity, before, use) }));
      const fits = fixes.length ? tries.filter((x) => x.r.slack >= 0) : tries;
      return (fits.length ? fits : tries).sort((a, b) => b.r.score - a.r.score)[0];
    };
    let parts!: Part[];
    let score!: number;
    let notes!: string[];
    /** 도시 사이 이동 (hops[i] = route[i] → route[i + 1]). 떠나는 자리를 알면 거기서 가까운 역으로 다시 재요 */
    let hops = route.slice(1).map((c, i) => between(route[i], c));
    const dayKey = `${d}|${past}|${push.filter((v) => v.day === d).map((v) => [...v.ids].join()).sort().join(';')}`;
    const again = kept.days.get(dayKey);
    let fix: FixDay | undefined = again?.fix;
    /** 다시 짤 때: 꼭 갈 곳이 i 번째 도시에만 남았는지 */
    const owes = (seq: string[], i: number, got: Part[]) => {
      if (!tight) return false;
      const gone = new Set(got.flatMap((p) => p.r.picks.map((x) => x.c.p.id)));
      const at = (c: string) => inp.places(c).some((p) => today0.has(p.id) && !gone.has(p.id));
      return at(seq[i]) && !seq.slice(i + 1).some(at);
    };
    /** 시간이 정해진 일정(공연·예약)이 있는 날: 그 앞뒤를 따로 짜서 이어요 */
    const runFixed = () => {
      const got: Part[] = [];
      const miss: [string, MissWhy][] = [];
      // 식당 예약이 있으면 그 끼니는 거기서 먹어요 (한 시간 앞에 다른 집에서 또 먹지 않게)
      const booked = (x: (at: Minutes) => boolean) => fixes.some((f) => f.p.kind === 'eat' && x(f.at));
      let had: DayHad = { ...NOTHING_YET, lunch: booked((x) => x > 600 && x < 930), dinner: booked((x) => x >= 960) };
      let here = route[0];
      let ri = 0;
      let t = startT;
      let pos: LL | undefined = startPos;
      let from = startAt;
      let ate = menus;
      let ateKin = kin;
      let saw = themes;
      let pend: Leg | undefined;
      const most = maxStopsOf(cfg, taste) + extra;
      const goTo = (f: Fix, city: string, p: LL | undefined, at: Minutes): Leg =>
        city === f.city ? local(legBetween(cfg, p, f.p.geo, move, movesAt(city, kind), at), city) : door(between(city, f.city, p, f.p.geo));
      const take = (part: Part) => {
        const l = part.r.picks;
        if (l.length && pend) {
          l[0] = { ...l[0], leg: joinLegs(pend, l[0].leg ?? { mode: 'walk', minutes: 0 }) };
          pend = undefined;
        }
        got.push(part);
        had = part.r.had;
        for (const p of l) {
          ate |= p.c.menu ?? 0;
          saw = addTheme(saw, p.c.theme);
          if (p.c.cat === 'eat') ateKin = p.c.kin ?? 0;
          t = p.end;
          pos = p.c.p.geo;
        }
      };
      const hop = (c: string) => {
        const r = between(here, c, pos);
        pend = joinLegs(pend, r.leg);
        t += r.leg.minutes;
        pos = r.at;
        here = c;
      };
      const hopMin = (l: string[]) => l.slice(1).reduce((a, c, i) => a + between(l[i], c).leg.minutes, 0);
      /** 끼니 시간을 공연 앞뒤로 조금 당기거나 늦춘 규칙 값 */
      const mealsAt = (lunch: [number, number], dinner: [number, number]): MasterConfig => ({ ...dayCfg, meals: { lunch, dinner } });
      const [L0, L1] = cfg.meals.lunch;
      const [D0, D1] = cfg.meals.dinner;
      const more = (hold: number): Partial<DayRequest> => ({ start: t, startPos: pos, menus: ate, kin: ateKin, themes: saw, had, maxStops: Math.max(0, most - had.stops - hold), moreStops: undefined });
      /** 도시 하나를 lim 까지 (끝에 f 로 갈 수 있게) */
      const fill = (c: string, lim: Minutes, f?: Fix) => {
        if (lim - t - (f ? goTo(f, c, pos, t).minutes : 0) < 40) return;
        const a = f?.at ?? lim;
        const b = f ? f.at + f.dur : lim;
        const early = !!f && a <= 1170 && b > D1 - 45;
        const use = mealsAt(!!f && a <= 870 && b > L1 - 30 ? [L0 - 40, L1] : had.lunch || t <= L1 - 60 || t > 930 ? [L0, L1] : [L0, t + 60], early ? [D0 - 60, D1] : [D0, D1]);
        const need = { lunch: !had.lunch && Math.min(use.meals.lunch[1], lim) - Math.max(use.meals.lunch[0], t) >= 75, dinner: !had.dinner && b > D1 - 45 && Math.min(use.meals.dinner[1], lim) - Math.max(use.meals.dinner[0], t) >= 75 };
        const hold = f && !need.dinner && !had.dinner && b <= 1290 ? 2 : 1;
        take({ city: c, ...capped({ ...baseReq, ...more(hold), need, memo: memoOf(c), moves: movesAt(c, kind), deadline: Math.floor(lim), bed: !!f, finish: (p) => ({ minutes: f ? goTo(f, c, p, Math.max(t, a - 45)).minutes : 0 }) }, c, got, use) });
      };
      // 아침 일찍 시작하는 일정이면 그만큼 일찍 나서요
      if (d > 0) {
        const late = t + goTo(fixes[0], here, pos, t).minutes + FIX.early - fixes[0].at;
        if (late > 0) {
          const cut = Math.max(0, Math.min(Math.ceil(late / 5) * 5, from - FIX.rise));
          from -= cut;
          t -= cut;
        }
      }
      const t0 = t;
      let had1 = false;
      for (const f of fixes) {
        const end = f.at + f.dur;
        if (t + goTo(f, here, pos, t).minutes > f.at) {
          miss.push([f.key, had1 ? 'clash' : d === 0 ? 'flight' : 'time']);
          continue;
        }
        if (last && end + airportIn(outAp, f.city, f.p.geo).minutes > arriveBy!) {
          miss.push([f.key, 'flight']);
          continue;
        }
        const lim = f.at - FIX.early;
        const nx = route.indexOf(f.city, ri);
        const seq = nx > ri ? route.slice(ri, nx + 1) : [here];
        for (let i = 0; i < seq.length; i++) {
          if (seq[i] !== here) {
            const r = between(here, seq[i], pos);
            if (t + r.leg.minutes + goTo(f, seq[i], r.at, t).minutes > lim) break;
            hop(seq[i]);
          }
          const lastOne = i === seq.length - 1;
          // 꼭 갈 곳이 이 도시에 남아 있고 다음 도시에는 없으면, 다음 일정에 닿을 만큼만 남기고 여기서 다 써요
          const whole = lastOne || owes(seq, i, got);
          fill(here, whole ? lim : t + Math.max(0, lim - t - hopMin(seq.slice(i)) - 30) / (seq.length - i), whole ? f : undefined);
        }
        if (nx > ri) ri = nx;
        // 남는 시간은 앞 장소에서 조금 더 있거나, 아침이면 늦게 나서요
        let go = goTo(f, here, pos, t);
        const gap = lim - t - go.minutes;
        const part = got.filter((x) => x.r.picks.length).pop();
        const tail = part?.r.picks[part.r.picks.length - 1];
        if (part && tail && !fixes.some((x) => x.p === tail.c.p)) {
          const stay = Math.floor(Math.min(gap, moreOf(tail.c, cfg), (hoursAt(tail.c.hours, tail.start)?.close ?? Infinity) - tail.end) / 5) * 5;
          if (stay >= 10 && t + stay + goTo(f, here, pos, t + stay).minutes <= f.at) {
            part.r.picks[part.r.picks.length - 1] = { ...tail, c: { ...tail.c, stay: tail.c.stay + stay }, end: tail.end + stay };
            t += stay;
            go = goTo(f, here, pos, t);
          }
        } else if (!tail && d > 0 && gap > 20) {
          const co = hotelOf(d - 1)?.checkOut ?? hm('11:00');
          const x = Math.max(0, Math.min(Math.floor(gap / 5) * 5, (nightCity(d - 1) === nightCity(night) && !last ? Infinity : co) - from));
          from += x;
          t += x;
          go = goTo(f, here, pos, t);
        }
        const cat = f.p.kind === 'eat' || f.p.kind === 'cafe' || f.p.kind === 'shop' ? f.p.kind : 'see';
        const eat = cat === 'eat';
        const c: Cand = { p: f.p, cat, base: 0, stay: f.dur, closed: false };
        take({
          city: f.city,
          ads: [],
          r: {
            picks: [{ c, leg: go, arrive: t + go.minutes, start: f.at, end, why: ['시간이 정해진 일정'] }],
            score: 0,
            slack: 0,
            usedMin: f.dur,
            notes: [],
            had: { lunch: had.lunch || (eat && f.at < 930 && end > L0), dinner: had.dinner || (eat && f.at >= 960), cafes: had.cafes + (cat === 'cafe' ? 1 : 0), cats: had.cats, stops: had.stops + 1 },
          },
        });
        here = f.city;
        had1 = true;
      }
      const rest = route.slice(ri + 1);
      const seq = [here, ...rest];
      if (seq[seq.length - 1] !== endCity) seq.push(endCity);
      /** 공연 뒤에 저녁을 먹으면 조금 늦게 들어가요 */
      const supper = !had.dinner && t > D1 - 60 && t <= 1290;
      const until = last ? deadline : Math.max(deadline, supper ? Math.min(hm('23:30'), t + 150) : 0);
      for (let i = 0; i < seq.length - 1; i++) {
        const tail = last ? airportIn(outAp, endCity).minutes : 40;
        fill(here, t + Math.max(0, until - tail - t - hopMin(seq.slice(i))) / (owes(seq, i, got) ? 1 : seq.length - i));
        hop(seq[i + 1]);
      }
      const use = mealsAt(had.lunch || t <= L1 - 60 || t > 930 ? [L0, L1] : [L0, t + 60], supper ? [D0, t + 60] : [D0, D1]);
      const stay = until - (last ? toAirport(endCity, pos) : toHotel(pos).minutes);
      const need = { lunch: !had.lunch && Math.min(use.meals.lunch[1], stay) - Math.max(use.meals.lunch[0], t) >= 60, dinner: !had.dinner && Math.min(use.meals.dinner[1], stay) - Math.max(use.meals.dinner[0], t) >= 60 };
      take(finishDay({ ...more(0), need, deadline: until }, got, use));
      const lost = dayMiss(had, taste, cfg, t0, stay);
      return { parts: got, score: got.reduce((a, p) => a + p.r.score, 0) - lost.minus, notes: lost.notes, hops: [] as typeof hops, fix: { miss, hop: pend, at: pos, startAt: from } as FixDay };
    };
    const needKey = `${d}|${[...today0].sort().join()}`;
    /** 짜기 전의 출발 (다시 짤 때 되돌려요) */
    const first0 = { startAt, startT, startPos, leg: stops[0].legToNext };
    const make = () => {
      if (fixes.length) {
        ({ parts, score, notes, hops, fix } = runFixed());
        startAt = fix.startAt;
      } else if (!hops.length) {
        parts = [finishDay(lateIn ? { maxStops: LATE_FIRST.stops, dinnerFirst: startT + 20 <= LATE_FIRST.dinner } : {}, [], dayCfg)];
        // 처음 갈 곳이 정해지면 거기까지 바로 가는 시간으로 한 번 더 짜요 (코스 가운데를 돌아서 가지 않게)
        const to = across ? parts[0].r.picks[0]?.c.p.geo : undefined;
        if (to && (kmBetween(to, startPos) ?? 0) > cfg.travel.walkMaxKm) {
          const b = beginAt(to);
          const x = finishDay({ start: b.start, startPos: b.at }, [], dayCfg);
          if (x.r.picks[0]?.c.p.geo === to) {
            parts = [x];
            begin(b);
          }
        }
        score = parts[0].r.score;
        notes = parts[0].r.notes;
      } else {
        // 도시를 옮기는 날: 떠나는 때를 몇 가지로 바꿔 도시마다 차례로 짜 보고, 하루 점수가 가장 높은 것을 써요
        const n1 = hops.length;
        const near = hops[n1 - 1].at;
        const tail = last ? airportIn(outAp, endCity, near).minutes : toHotel(near).minutes;
        const free = Math.max(0, deadline - tail - startT - hops.reduce((a, h) => a + h.leg.minutes, 0));
        const most = maxStopsOf(cfg, taste);
        const quick: MasterConfig = { ...cfg, search: { ...cfg.search, beam: Math.min(TRY_BEAM, cfg.search.beam) } };
        const run = (cuts: number[], use: MasterConfig) => {
          const got: Part[] = [];
          const went: typeof hops = [];
          let had = NOTHING_YET;
          let t = startT;
          let pos = startPos;
          let ate = menus;
          let ateKin = kin;
          let saw = themes;
          let hopped = 0;
          route.forEach((c, i) => {
            const more = { start: t, startPos: pos, menus: ate, kin: ateKin, themes: saw, had, maxStops: Math.max(1, most - had.stops - (n1 - i)) };
            const part: Part =
              i === n1
                ? finishDay(more, got, use)
                : { city: c, ...capped({ ...baseReq, ...more, memo: memoOf(c), moves: movesAt(c, kind), deadline: Math.round(startT + free * cuts[i]) + hopped, finish: () => ({ minutes: 0 }) }, c, got, use) };
            got.push(part);
            had = part.r.had;
            for (const p of part.r.picks) ate |= p.c.menu ?? 0;
            for (const p of part.r.picks) saw = addTheme(saw, p.c.theme);
            for (const p of part.r.picks) if (p.c.cat === 'eat') ateKin = p.c.kin ?? 0;
            if (i === n1) return;
            const lastPick = part.r.picks[part.r.picks.length - 1];
            if (lastPick) t = lastPick.end;
            const r = between(c, route[i + 1], lastPick?.c.p.geo ?? pos);
            went.push(r);
            t += r.leg.minutes;
            hopped += r.leg.minutes;
            pos = r.at;
          });
          const miss = dayMiss(had, taste, cfg, startT, deadline - tail);
          const x = got.reduce((a, p) => a + p.r.score - (p.r.picks.length ? 0 : EMPTY_CITY), 0) - miss.minus;
          return { parts: got, score: x, notes: miss.notes, cuts, hops: went };
        };
        const tries = splitsOf(route.length).map((cuts) => run(cuts, quick));
        const bestOf = () => tries.reduce((a, b) => (b.score > a.score ? b : a)).cuts;
        const further = route.length === 2 ? FURTHER[bestOf()[0]] : undefined;
        if (further) tries.push(run(further, quick));
        ({ parts, score, notes, hops } = run(bestOf(), cfg));
      }
    };
    if (again) {
      ({ parts, score, notes, hops } = again);
      if (again.begin) begin(again.begin);
      sleepIn = again.sleepIn;
      if (fix) startAt = fix.startAt;
    } else {
      tight = kept.need.get(needKey) ?? 0;
      make();
    }
    if (!again && today0.size) {
      const count = () => parts.reduce((a, p) => a + p.r.picks.filter((x) => today0.has(x.c.p.id)).length, 0) - 100 * (fix?.miss.length ?? 0);
      const state = () => ({ parts, score, notes, hops, fix, startAt, startT, startPos, leg: stops[0].legToNext, tight });
      const back = (x: ReturnType<typeof state>) => {
        ({ parts, score, notes, hops, fix, startAt, startT, startPos, tight } = x);
        stops[0].legToNext = x.leg;
      };
      // 조금 조여 보고, 안 되면 더 조여요. 이 여행을 다시 짤 때 같은 일을 되풀이하지 않게, 통한 만큼(need)과 안 통한 날(stuck)을 적어 둬요
      /** 오늘 쉬는 곳은 아무리 조여도 못 넣어요 */
      const shut = new Set([...today0].filter((id) => inp.places(city).concat(route.length > 1 ? route.slice(1).flatMap((c) => inp.places(c)) : []).some((p) => p.id === id && !SHORE.test(p.name.ko) && parseHoursFor(p.info?.hours?.ko ?? p.info?.hours?.ja, day).closed)));
      const most0 = today0.size - shut.size;
      const lost = () => `${d}|${[...today0].filter((id) => !parts.some((p) => p.r.picks.some((x) => x.c.p.id === id))).sort().join()}|${fix?.miss.length ?? 0}`;
      for (const t of [1, 2]) {
        const most = count();
        const key = `${lost()}|${t}`;
        if (most >= most0) break;
        if (t <= tight || kept.stuck.has(key)) continue;
        const old = state();
        back({ ...old, startAt: first0.startAt, startT: first0.startT, startPos: first0.startPos, leg: first0.leg, tight: t });
        kept.redo++;
        make();
        if (count() > most) kept.need.set(needKey, t);
        else {
          kept.stuck.add(key);
          back(old);
        }
      }
    }
    if (!again && nights?.add && !last && !lateIn) {
      // 저녁을 먹고 한 곳 더 (낮에 갈 곳 수와 따로 세요)
      const p = parts[parts.length - 1];
      const spots = NIGHT_SPOTS[endCity] ?? {};
      const cold = day.date ? [11, 12, 1, 2, 3].includes(day.date.getUTCMonth() + 1) : false;
      const until = d === n - 2 && inp.fout && inp.fout.at < hm('12:30') ? Math.min(nights.end, hm('21:30')) : nights.end;
      const isNight = (c: Cand) => (NIGHT_SPOTS[endCity] ? !!spots[c.p.id] : !!c.wants?.includes('night') || (c.cat === 'see' && mtagsOf(c.p).includes('night')));
      // 이미 저녁 뒤에 밤 볼거리를 보고 있으면 하나는 한 것으로 쳐요
      let room = nights.add - (p.r.picks.some((x) => x.start >= NIGHT_OUT.from && isNight(x.c)) ? 1 : 0);
      let sat = false;
      /** 오늘 코스의 야경 명소 (서울타워). 느긋한 여행도 이것 하나는 보고 들어가요 */
      const gone = new Set(parts.flatMap((x) => x.r.picks.map((y) => y.c.p.id)));
      const must = courseOn ? NIGHT_ONLY.find((id) => courses.get(endCity)?.get(d)?.course.core[id] && !used.has(id) && !gone.has(id)) : undefined;
      let bars = 0;
      for (; room > 0; room--) {
        const tail = p.r.picks[p.r.picks.length - 1];
        if (!tail || !p.r.had.dinner || tail.end < NIGHT_OUT.from || (nights === NIGHT_EASY && tail.end > NIGHT_EASY.early + (must ? 45 : 0))) break;
        const here = tail.c.p.geo;
        const got = new Set(parts.flatMap((x) => x.r.picks.map((y) => placeKey(y.c.p.id))));
        const pool: Cand[] = [];
        for (const c of cands(endCity, new Set(Object.keys(inp.ads?.days[d] ?? {})))) {
          const s = spots[c.p.id];
          // 가까운 카페도 밤에 앉아 쉴 만해요 (추운 밤에 갈 실내가 적어요)
          const sit = c.cat === 'cafe' && !sat && tail.c.p.kind !== 'cafe' && p.r.had.cafes < 2 && !NOT_NIGHT.test(`${c.p.name.ko} ${c.p.info?.desc?.ko ?? ''}`) && (kmBetween(here, c.p.geo) ?? 9) <= NIGHT_OUT.cafe;
          if ((!isNight(c) && !sit) || got.has(placeKey(c.p.id)) || !c.p.geo) continue;
          if (s && ((s.warm && cold) || (s.late && nightKey !== 'night_late') || (s.who && taste.who && !s.who.includes(taste.who)))) continue;
          const go = local(legBetween(cfg, here, c.p.geo, move, movesAt(endCity, kind), tail.end), endCity).minutes;
          const bed = toHotel(c.p.geo).minutes;
          const bar = c.p.kind === 'eat' || BAR.test(`${c.p.name.ko} ${c.p.info?.desc?.ko ?? ''}`);
          if (bar && (bars >= NIGHT_BAR.max || go > NIGHT_BAR.leg)) continue;
          const easy = nights === NIGHT_EASY && c.p.id !== must;
          const view = viewOn && VIEW.at[endCity]?.includes(c.p.id) && !viewSeen(endCity) && !parts.some((x) => x.r.picks.some((y) => VIEW.at[endCity].includes(y.c.p.id))) ? viewShare(endCity, c.p.id) * (VIEW.night + (taste.likes.includes('night') ? VIEW.like : 0)) : 0;
          const pushed = push.some((v) => v.day === d && v.ids.has(c.p.id)) ? TRIP.push : 0;
          const reach = view ? Math.max(s?.far ?? 0, taste.likes.includes('night') ? VIEW.far : VIEW.near) : (s?.far ?? 0);
          const far = easy ? Math.min(NIGHT_EASY.far, reach) : reach;
          if (go > (easy ? NIGHT_EASY.leg : NIGHT_OUT.leg) + far || bed > NIGHT_OUT.bed + far || go + bed - toHotel(here).minutes > (easy ? NIGHT_EASY.detour : NIGHT_OUT.detour) + far) continue;
          // 하루 이동이 너무 길어지면 여기까지
          if (c.p.id !== must && !WIDE.cities.includes(endCity) && parts.length === 1 && parts[0].r.picks.reduce((a, x) => a + (x.leg?.minutes ?? 0), 0) + go + bed > (taste.likes.includes('night') ? HOME_MOVE.nightLike : HOME_MOVE.night)) continue;
          if (sit && go > LATE_SHOP.min) continue;
          pool.push({ ...c, cat: 'see', base: pushed + view + (s?.x ?? (sit ? Math.max(-2, Math.min(3, c.base / 6)) : 2)) + (c.p.id === must ? courseOn * COURSE.night : 0) + NIGHT_OUT.score + (inp.seed ? chance(inp.seed, 'night' + c.p.id) * NIGHT_OUT.vary : 0), stay: s?.stay ?? Math.min(c.stay, 70), menu: 0, kin: 0, theme: 0, darkAt: undefined, parts: note(c.parts, () => '저녁 먹고 한 곳 더') });
        }
        // 야경을 골랐으면 갈 밤 볼거리가 있는 한 카페로 때우지 않아요
        const views = taste.likes.includes('night') ? pool.filter((c) => c.p.kind !== 'cafe') : [];
        if (!pool.length) break;
        const more = planDay(views.length ? views : pool, { ...baseReq, memo: undefined, start: tail.end, startPos: here, deadline: must && nights === NIGHT_EASY ? until + 30 : until, had: p.r.had, maxStops: 1, finish: (pos) => ({ minutes: once(`h${d}`, pos, () => toHotel(pos).minutes) }) }, dayCfg);
        if (!more.picks.length) break;
        sat ||= more.picks[0].c.p.kind === 'cafe';
        if (more.picks[0].c.p.kind === 'eat' || BAR.test(`${more.picks[0].c.p.name.ko} ${more.picks[0].c.p.info?.desc?.ko ?? ''}`)) bars++;
        p.r = { ...p.r, picks: [...p.r.picks, ...more.picks], score: p.r.score, slack: more.slack, usedMin: p.r.usedMin + more.usedMin, had: more.had };
      }
      const lastEnd = p.r.picks[p.r.picks.length - 1]?.end ?? 0;
      if (lastEnd >= hm('22:30')) sleepIn = nights.sleep;
    }
    if (!again && fix && !last) {
      const end = Math.max(...parts.flatMap((p) => p.r.picks.map((x) => x.end)), 0);
      if (end >= hm('22:00')) sleepIn = Math.max(sleepIn, nights?.sleep ?? 0, FIX.wake);
    }
    if (!again) kept.days.set(dayKey, { parts, score, notes, hops, sleepIn, ...(fix ? { fix } : {}), ...(across ? { begin: { leg: stops[0].legToNext!, at: startPos, start: startT } } : {}) });
    if (hope.some((v) => v.day === d && !parts.some((p) => p.r.picks.some((x) => v.ids.has(x.c.p.id))))) return undefined;
    const end = parts[parts.length - 1];
    const bagsUsed = n > 1 ? end.bags : undefined;
    /** seg = 오늘 몇 번째 도시인지 */
    const picks = parts.flatMap((p, seg) => p.r.picks.map((x) => ({ ...x, leg: x.leg && local(x.leg, p.city), seg })));

    // ---- 고른 장소를 일정에 놓기
    let prevStop = stops[stops.length - 1];
    // 이동이 이어지면 한 줄로 합쳐요: 도시 사이 기차가 들어 있으면 기차, 아니면 긴 쪽
    const longer = (x: Leg, y: Leg) => (x.mode === 'train') !== (y.mode === 'train') ? x.mode === 'train' : x.minutes >= y.minutes;
    const setLeg = (leg?: Leg) => {
      if (!leg) return;
      prevStop.legToNext = prevStop.legToNext
        ? { ...(longer(prevStop.legToNext, leg) ? prevStop.legToNext : leg), minutes: prevStop.legToNext.minutes + leg.minutes }
        : leg;
    };
    // lug 에서 첫 장소까지 · 앞 정류장의 이동은 이미 airport→hotel 이 있어요 (ap 에서 lug 로)
    for (const p of parts) adsUsed.push(...p.ads);
    let hop = 0;
    const hopTo = (i: number) => {
      for (; hop < i; hop++) setLeg(hops[hop].leg);
    };
    for (const p of picks) {
      if (!fix) hopTo(p.seg);
      setLeg(p.leg);
      const pl = p.c.p;
      const fixedAt = fixes.find((f) => f.p === pl)?.at;
      if (fixedAt !== undefined) stops.push({ id: pl.id, kind: 'fixed', stayMin: Math.round(p.c.stay), fixedStart: fixedAt });
      else stops.push({ id: pl.id, kind: pl.kind as StopKind, stayMin: Math.round(p.c.stay), ...(p.c.hours && !p.c.guess ? { hours: seen(hoursAt(p.c.hours, p.start)!) } : {}) });
      if (pl.geo) went.push(pl.geo);
      if (plan?.own.has(pl.id) && pl.geo) geo[pl.id] = pl.geo;
      prevStop = stops[stops.length - 1];
      used.add(placeKey(pl.id));
      // 야경은 해가 진 뒤에 있어야, 자연은 어두워지기 전에 있어야 본 것으로 쳐요
      for (const t of p.c.wants ?? []) if (!(t === 'night' && p.c.duskAt && p.end < p.c.duskAt) && !(t === 'kpop' && --kpopLeft > 0)) missing.delete(t);
      for (const l of taste.likes) if (hitsOf(parts[p.seg].city)?.[l]?.includes(pl.id) && !(l === 'night' && p.c.duskAt && p.end < p.c.duskAt)) tally[l] = (tally[l] ?? 0) + 1;
      menus |= p.c.menu ?? 0;
      if (p.c.cat === 'eat') kin = p.c.kin ?? 0;
      themes = addTheme(themes, p.c.theme);
      if (!pl.content) {
        content[pl.id] = { name: pl.name, note: pl.info?.desc ?? L('', ''), stamp: L('行った！', '다녀옴!'), stampColor: '#d0461e' };
      }
    }
    hopTo(hops.length);
    if (fix) for (const [k, why] of fix.miss) fixMiss.set(k, why);
    if (fix?.hop) setLeg(fix.hop);
    const endPos = fix ? fix.at : end.r.picks.length ? end.r.picks[end.r.picks.length - 1].c.p.geo : hops.length ? hops[hops.length - 1].at : startPos;
    if (!last) {
      const id = `h${d + 1}`;
      setLeg(toHotel(endPos));
      sc({ id, kind: 'stay', stayMin: 0 });
      const nm = hotelName(d);
      content[id] = {
        name: { ja: `${nm.ja}に到着`, ko: `${nm.ko} 도착` },
        note: L('おつかれさま', '오늘도 수고했어요'),
        stamp: L('おやすみ', '굿밤'),
        stampColor: '#2f6f9f',
      };
      if (hg) geo[id] = hg;
    } else {
      // 들르는 곳 없이 바로 공항으로 가면 체크아웃할 때 짐을 들고 나와요
      if (bagsUsed === 'hotel' && (picks.length || hops.length)) {
        setLeg(local(toBed(endPos), endCity));
        sc({ id: 'bag', kind: 'stay', stayMin: cfg.day.bagPick });
        const nm = hotelName(d - 1);
        content.bag = {
          name: { ja: `${nm.ja}で荷物を受け取る`, ko: `${nm.ko}에서 짐 찾기` },
          note: L('空港へ向かう前に', '공항 가기 전에'),
          stamp: L('荷物OK', '짐 OK'),
          stampColor: '#2f6f9f',
        };
        if (hg) geo.bag = hg;
        prevStop = stops[stops.length - 1];
        setLeg(local(airportIn(outAp, endCity, hg), endCity));
      } else {
        setLeg(local(airportIn(outAp, endCity, endPos), endCity));
      }
      sc({ id: 'fly', kind: 'end', stayMin: 0, arriveBy });
      const no = inp.fout?.no ? `${inp.fout.no} ` : '';
      content.fly = {
        name: { ja: `${apOut.name.ja}から出国`, ko: `${apOut.name.ko} 출국` },
        note: inp.fout && !(plan && inp.fout.at == null)
          ? {
              ja: `${no}${fmt(inp.fout.at)}発・${fmt(arriveBy!)}までに空港へ`,
              ko: `${no}${fmt(inp.fout.at)} 출발 · ${fmt(arriveBy!)}까지 공항 도착`,
            }
          : L(`${fmt(arriveBy!)}までに空港へ`, `${fmt(arriveBy!)}까지 공항 도착`),
        stamp: L('出国！', '출국!'),
        stampColor: '#6d5bb8',
      };
      if (apOut.geo) geo.fly = apOut.geo;
      // 비행기가 일러서 들를 곳이 없는 날은, 공항에 늦지 않게 숙소에서 그만큼 일찍 나서요
      if (d > 0 && !picks.length) {
        const at = stops.reduce((t, s) => t + s.stayMin + (s.legToNext?.minutes ?? 0), startAt);
        if (at > arriveBy!) startAt = Math.max(hm('04:30'), Math.floor((startAt - (at - arriveBy!)) / 5) * 5);
      }
    }
    const made: DayPlan = { day: d + 1, startAt, stops };
    plans.push(made);

    // ---- 시간 계산기로 검증
    const tl = computeTimeline(made);
    const issues: string[] = [];
    for (const r of tl.stops) {
      for (const i of r.issues) issues.push(`${content[r.stop.id]?.name.ko ?? r.stop.id}: ${i.code} ${i.minutes}분`);
    }
    const rows: TraceRow[] = picks.map((p) => {
      const row = tl.stops.find((x) => x.stop.id === p.c.p.id);
      return {
        id: p.c.p.id,
        name: p.c.p.name,
        kind: p.c.p.kind,
        start: row?.start ?? p.start,
        end: row?.end ?? p.end,
        leg: p.leg,
        why: p.why,
      };
    });
    past += `${d}:${picks.map((p) => `${p.c.p.id},${p.start},${p.end}`).join(' ')}|`;
    let took = 0;
    for (const p of picks) for (const v of push) if (v.day === d && v.ids.has(p.c.p.id)) took += v.x;
    seenDays.push({
      ids: picks.map((p) => p.c.p.id),
      start: rows.map((x) => x.start),
      end: rows.map((x) => x.end),
      meal: picks.map((p) => (p.c.cat === 'eat' ? 1 : 0)),
      move: picks.reduce((a, p) => a + (p.leg?.minutes ?? 0), 0) + (last ? 0 : toHotel(endPos).minutes),
      from: startT,
      to: last ? arriveBy! - toAirport(endCity, hg) : dayEnd - 30,
      free: (last ? arriveBy! - toAirport(endCity, hg) : dayEnd) - startT,
      score: score - took,
    });
    trace.push({ day: d + 1, bags: bagsUsed, rows, score, slack: end.r.slack, notes, issues });
  }
  const home = routes[0][0];
  /** 이 날 문을 열고, 우리가 다니는 시간에 들어갈 수 있는지 */
  const open = (id: string, d: number) => {
    if (plan && (plan.pin.get(id) ?? d) !== d) return false;
    const p = excluded.has(id) ? undefined : routes[d].flatMap((c) => inp.places(c)).find((q) => q.id === id);
    const h = p && parseHoursFor(p.info?.hours?.ko ?? undefined, tripDay(inp.dates?.[d]));
    const { from, to } = seenDays[d];
    // 밤새 여는 곳은 낮에 이어진 영업과 밤에 새로 여는 영업을 따로 봐요
    const parts = h?.hours?.gap ? [hoursAt(h.hours, 0), hoursAt(h.hours, 1439)] : [h?.hours];
    return !!h && !h.closed && parts.some((o) => Math.max(from + 20, o?.open ?? 0) + 40 <= Math.min(to, o?.close ?? 1440, (o?.lastEntry ?? 1440) + 40));
  };
  const wishState = (id: string): WishState => {
    const at = plans.flatMap((p) => p.stops.map((s) => s.id));
    if (at.includes(id)) return 'in';
    const where = routes.flatMap((r, d) => (r.some((c) => inp.places(c).some((p) => p.id === id)) ? [d] : []));
    if (!where.length) return 'away';
    const p = routes.flat().flatMap((c) => inp.places(c)).find((q) => q.id === id)!;
    const shut = where.every((d) => parseHoursFor(p.info?.hours?.ko ?? undefined, tripDay(inp.dates?.[d])).closed || !candsOn([{ p } as Scored], [p], new Set(), tripDay(inp.dates?.[d])).length);
    if (shut) return 'closed';
    return at.some((x) => placeKey(x) === placeKey(id)) ? 'near' : 'missed';
  };
  const wantsOut = (): WantsOut => {
    const at = new Set(plans.flatMap((p) => p.stops.map((s) => s.id)));
    const o: WantsOut = { placed: [], missed: [] };
    for (const x of plan!.items) {
      if (at.has(x.id) && !fixMiss.has(x.key)) o.placed.push(x.key);
      else {
        const why = x.why ?? plan!.items.find((y) => y.id === x.id && y.why)?.why ?? fixMiss.get(x.key) ?? (x.p && noFood(x.p, taste.avoid, cfg, inp.tags?.no?.[x.id]) ? 'food' : wishState(x.id) === 'closed' ? 'closed' : 'time');
        o.missed.push({ key: x.key, why });
      }
    }
    return o;
  };
  const livesOut = (): LifeOut[] =>
    lifeOf.map((life) => {
      const near = nearLife.get(life)!;
      const on = [...lives].find(([, v]) => v.life === life)?.[0];
      const all = new Map(days.flat().flatMap((c) => [...scored].filter(([k]) => k.split('|')[0] === c).flatMap(([, l]) => l.map((x) => [x.p.id, { x, c }] as const))));
      const at = plans.map((p) => p.stops.flatMap((s) => { const v = all.get(s.id); const g = v ? groupsOf(life, v.x, v.c, near) : []; return g.length ? [{ id: s.id, first: g.includes(0) }] : []; }));
      const firsts = at.flatMap((l, k) => (l.some((x) => x.first) ? [k] : []));
      if (!firsts.length) return { life, how: 'none' as const, days: [], ids: [], why: days.flat().some((c) => canLife(life, c, inp.places(c), near)) ? ('no_room' as const) : ('no_place' as const) };
      if (on != null && at[on].length >= 2 && firsts.includes(on)) return { life, how: 'day' as const, days: [on], ids: at[on].map((x) => x.id), ...(near ? { near } : {}) };
      return { life, how: 'one' as const, days: firsts, ids: at.flat().filter((x) => x.first).map((x) => x.id), ...(near ? { near } : {}) };
    });
  return {
    out: { plans, content, geo, trace, ...(lifeOf.length ? { lives: livesOut as unknown as LifeOut[] } : {}), ...(adsUsed.length ? { ads: adsUsed } : {}), ...(plan ? { wants: wantsOut() } : wishes.length ? { wishes: Object.fromEntries(wishes.map((id) => [id, wishState(id)])) } : {}) },
    seen: { days: seenDays, tally, hits: hitsOf(home) ?? {}, likes: taste.likes, city: home, fame: visit.fame, wishes, asks: [...asks.map((k) => askIds(home, k, inp.places(home), inp.tags) ?? []), Object.keys(familyOf(taste, home) ?? {})].filter((x) => x?.length), open },
  };
}
