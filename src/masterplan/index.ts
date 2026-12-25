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
import type { StopContent } from '../data/daegu';
import { computeTimeline, fmt, hm } from '../engine';
import type { DayPlan, Leg, Minutes, PlanStop, StopKind } from '../engine/types';
import type { Localized } from '../i18n';
import { areaTier } from '../lib/districts';
import { cityLabel, hasSubway, interMin, type CityPlanInput, type CityPlanOut, type PlanHotel } from '../lib/cityPlan';
import type { AdPlan, BoostMap } from './modules';
import { DEFAULT_CONFIG, mergeConfig, type MasterConfig } from './config';
import { cityAt, dayKind, tripDay } from './hours';
import type { RelatedRank } from './related';
import { airRide, cityRide, DEFAULT_TRANSPORT, movesOf, type LL, type Ride, type TransportInfo } from './transport';
import { dayMiss, keepLegs, legBetween, candsOn, scoreCands, makeLegMemo, maxStopsOf, NOTHING_YET, planDay, kmBetween, type Cand, type DayRequest, type DayResult, type LegMemo, type Scored } from './day';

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
};
const CITY_AIRPORT: Record<string, string> = { daegu: 'TAE', busan: 'PUS', gyeongju: 'PUS', seoul: 'ICN', daejeon: 'ICN' };
/** 도시마다 대표 역·터미널 (숙소가 어느 도시에 있는지 볼 때, 교통정보에 없는 길일 때 써요) */
const HUB: Record<string, [number, number]> = { gyeongju: [129.2057, 35.8396], daejeon: [127.4343, 36.3323], daegu: [128.6286, 35.8794], busan: [129.0415, 35.1151], seoul: [126.9707, 37.5547] };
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
  /** 취향·개인화·우리가 고른 곳을 합친 장소별 점수 (./modules 의 combineModules). 없으면 지금과 같아요 */
  boost?: BoostMap;
  /** 여행 번호 (앱이 여행마다 하나 만들어 보내요). 답이 같은 두 사람도 비슷한 점수의 식당·카페·가게는 서로 달라져요. 없으면 지금과 같아요 */
  seed?: string;
  /** 교통정보 (정보 모듈의 지금 버전). 없으면 엔진에 든 기본값을 써요 */
  transport?: TransportInfo;
  /** 날짜별 광고 장소와 상한 (./modules 의 adPlan). 없으면 광고가 없어요 */
  ads?: AdPlan;
}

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
}

export function buildMasterPlans(inp: MasterInput): MasterOut {
  const cfg = mergeConfig(inp.config);
  const { days, taste } = inp;
  const n = days.length;
  const move = taste.move ?? 'transit';
  const cn = (c: string) => inp.cityName?.(c) ?? cityLabel(c);
  const content: Record<string, StopContent> = {};
  const geo: Record<string, [number, number]> = {};
  const used = new Set<string>();
  const excluded = new Set(inp.excluded ?? []);
  const plans: DayPlan[] = [];
  const trace: DayTrace[] = [];
  const adsUsed: string[] = [];
  /** 앞선 날에 먹은 메뉴 묶음 */
  let menus = 0;
  // 같은 도시의 날끼리 이동 분 표를 함께 써요 (이동 방법과 규칙 값은 여행 안에서 같아요)
  const memos = new Map<string, LegMemo>();
  /** 도시마다 장소 점수 (날짜와 상관없는 것) */
  const scored = new Map<string, Scored[]>();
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
    return Object.keys(HUB).reduce((a, b) => (kmBetween(g, HUB[b])! < kmBetween(g, HUB[a])! ? b : a), own);
  };
  const info = inp.transport ?? DEFAULT_TRANSPORT;
  /** 이 도시의 이동 값 (kind = 요일 묶음, 모르면 평일) */
  const movesAt = (city: string, kind = 0) => movesOf(info, city, kind, cfg.travel.walkMinPerKm);
  const inCity = (a: LL, b: LL) => legBetween(cfg, a, b, move, movesAt(cityAt(b))).minutes;
  /** 도시 사이 이동: 떠나는 곳에서 내리는 역·터미널까지. 교통정보에 없는 길은 어림 값으로 봐요 */
  const between = (a: string, b: string, from?: LL, to?: LL): Partial<Ride> & Pick<Ride, 'leg' | 'after'> =>
    cityRide(info, a, b, from, to, inCity) ?? { leg: { mode: 'train', minutes: interMin(a, b), art: 'train' }, at: HUB[b], after: to && HUB[b] ? inCity(HUB[b], to) : 0 };
  /** 내려서 갈 곳까지 합친 이동 */
  const door = (r: Pick<Ride, 'leg' | 'after'>): Leg => ({ ...r.leg, minutes: r.leg.minutes + r.after });
  const hotelName = (k: number): Localized => {
    const h = hotelOf(k);
    if (h?.name) return { ja: h.name, ko: h.name };
    const c = cn(lastOf(k));
    return L(`${c.ja}の宿`, `${c.ko} 숙소`);
  };
  /** 공항과 도시 사이 이동 (가는 길과 오는 길이 같은 값) */
  const airTo = (code: string, city: string, to?: LL): Partial<Ride> & Pick<Ride, 'leg' | 'after'> => {
    const r = airRide(info, code, city, to, inCity, move === 'taxi');
    if (r) return r;
    // 교통정보에 없는 공항·도시: 설정의 어림 값
    const apCity = AIRPORT[code]?.city;
    if (apCity && apCity !== city) return { leg: { mode: 'train', minutes: interMin(city, apCity) + (cfg.airportMin[code] ?? 40) - 15, art: 'train' }, at: HUB[city], after: 0 };
    const d = kmBetween(to, AIRPORT[code]?.geo);
    const minutes = cfg.airportMin[code] ?? (d != null ? Math.round(cfg.travel.transitBase + d * cfg.travel.transitPerKm) : 40);
    return { leg: { mode: move === 'taxi' ? 'taxi' : 'subway', minutes }, at: HUB[city], after: 0 };
  };
  const airportIn = (code: string, city: string, to?: LL) => door(airTo(code, city, to));
  /** 돌아가는 공항까지 걸리는 분. 하루를 여러 번 짜 보는 동안 같은 자리를 자꾸 물어서 기억해 둬요 */
  const outMins = new Map<string, number>();
  const toAirport = (city: string, pos?: LL): number => {
    const key = `${city} ${pos}`;
    let v = outMins.get(key);
    if (v === undefined) outMins.set(key, (v = airportIn(outAp, city, pos).minutes));
    return v;
  };

  /** 지하철이 없는 도시 안에서는 버스로 안내해요 */
  const local = (leg: Leg, c: string): Leg => (leg.mode === 'subway' && !hasSubway(c) ? { ...leg, mode: 'bus' } : leg);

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

    // ---- 하루 시작
    if (d === 0) {
      const a = apOf(inAp);
      const at = inp.fin?.at ?? hm('11:05');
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
      if (n > 1 && h?.name && nightCity(0) === city) {
        stops[0].legToNext = local(airportIn(inAp, city, ll(h)), city);
        startT += stops[0].legToNext.minutes;
        sc({ id: 'lug', kind: 'stay', stayMin: cfg.day.bagDrop });
        const nm = hotelName(0);
        content.lug = {
          name: { ja: `${nm.ja}に荷物を預ける`, ko: `${nm.ko}에 짐 맡기기` },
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
      const same = !last && !!h?.name && hotelOf(d)?.name === h.name;
      const id = d === 1 ? 'co' : `co${d}`;
      const co = h?.checkOut ?? hm('11:00');
      startAt = last ? Math.min(cfg.day.start, co) : cfg.day.start;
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
    const toBed = (pos?: [number, number]): Leg => legBetween(cfg, pos, hg, move, movesAt(endCity, kind), last ? arriveBy! - 120 : cfg.day.end - 30);
    const toHotel = (pos?: [number, number]): Leg => (hotelCity && hotelCity !== endCity ? door(between(endCity, hotelCity, pos, hg)) : local(toBed(pos), endCity));
    const apOut = apOf(outAp);
    const arriveBy = last ? (inp.fout ? inp.fout.at - cfg.day.airportBuffer : hm('16:30')) : undefined;
    const candMemo = new Map<string, Cand[]>();
    const cands = (city: string, adOff: Set<string>) => {
      const key = [city, ...adOff].join();
      let v = candMemo.get(key);
      if (!v) candMemo.set(key, (v = candsOf(city, adOff)));
      return v;
    };
    const candsOf = (city: string, adOff: Set<string>) => {
      const adDay = inp.ads?.days[d];
      const boost: BoostMap = { ...inp.boost };
      for (const [id, score] of Object.entries(adDay ?? {})) if (!adOff.has(id)) boost[id] = [...(boost[id] ?? []), { score, note: '광고' }];
      // 광고가 없는 날은 점수가 날마다 같아서 여행에 한 번만 매겨요
      const plain = !Object.keys(adDay ?? {}).some((id) => !adOff.has(id));
      let all = plain ? scored.get(city) : undefined;
      if (!all) {
        all = scoreCands(inp.places(city), taste, cfg, (g) => {
          const t = areaTier(city, inp.areas?.[city], g);
          return t === 'in' ? cfg.weights.area : t === 'near' ? cfg.weights.areaNear : 0;
        }, excluded, inp.stayOver, boost, typeof inp.seed === 'string' ? inp.seed.slice(0, 80) : undefined);
        if (plain) scored.set(city, all);
      }
      return candsOn(all, inp.places(city), used, day);
    };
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
        const r = planDay(seen.size ? all.filter((c) => !seen.has(c.p.id)) : all, req, use);
        const ads = r.picks.map((p) => p.c.p.id).filter((id) => inp.ads?.days[d]?.[id] != null && !adOff.has(id));
        const over = [...ads].sort((a, b) => inp.ads!.days[d][b] - inp.ads!.days[d][a]).slice(room);
        if (!over.length) return { r, ads };
        for (const id of over) adOff.add(id);
      }
    };
    const baseReq = { start: startT, startPos, taste, weekday, related: inp.related, memo: memoOf(endCity), moves: movesAt(endCity, kind), menus };
    const deadline = last ? arriveBy! : cfg.day.end;
    /** 마지막 도시를 짜고 하루를 끝내요 (밤 숙소로, 마지막 날은 공항으로) */
    const finishDay = (more: Partial<DayRequest> = {}, before: Part[] = [], use = cfg): Part => {
      if (!last) return { city: endCity, ...capped({ ...baseReq, ...more, deadline, finish: (pos) => ({ minutes: toHotel(pos).minutes }) }, endCity, before, use) };
      const viaHotel: DayRequest = {
        ...baseReq,
        ...more,
        deadline,
        finish: (pos) => ({
          minutes: toBed(pos).minutes + cfg.day.bagPick + toAirport(endCity, hg),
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
      return tries.sort((a, b) => b.r.score - a.r.score)[0];
    };
    let parts: Part[];
    let score: number;
    let notes: string[];
    /** 도시 사이 이동 (hops[i] = route[i] → route[i + 1]). 떠나는 자리를 알면 거기서 가까운 역으로 다시 재요 */
    let hops = route.slice(1).map((c, i) => between(route[i], c));
    if (!hops.length) {
      parts = [finishDay()];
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
        let hopped = 0;
        route.forEach((c, i) => {
          const more = { start: t, startPos: pos, menus: ate, had, maxStops: Math.max(1, most - had.stops - (n1 - i)) };
          const part: Part =
            i === n1
              ? finishDay(more, got, use)
              : { city: c, ...capped({ ...baseReq, ...more, memo: memoOf(c), moves: movesAt(c, kind), deadline: Math.round(startT + free * cuts[i]) + hopped, finish: () => ({ minutes: 0 }) }, c, got, use) };
          got.push(part);
          had = part.r.had;
          for (const p of part.r.picks) ate |= p.c.menu ?? 0;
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
      hopTo(p.seg);
      setLeg(p.leg);
      const pl = p.c.p;
      stops.push({ id: pl.id, kind: pl.kind as StopKind, stayMin: p.c.stay, ...(p.c.hours ? { hours: p.c.hours } : {}) });
      prevStop = stops[stops.length - 1];
      used.add(pl.id);
      menus |= p.c.menu ?? 0;
      if (!pl.content) {
        content[pl.id] = { name: pl.name, note: pl.info?.desc ?? L('', ''), stamp: L('行った！', '다녀옴!'), stampColor: '#d0461e' };
      }
    }
    hopTo(hops.length);
    const endPos = end.r.picks.length ? end.r.picks[end.r.picks.length - 1].c.p.geo : hops.length ? hops[hops.length - 1].at : startPos;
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
      if (bagsUsed === 'hotel') {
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
        note: inp.fout
          ? {
              ja: `${no}${fmt(inp.fout.at)}発・${fmt(arriveBy!)}までに空港へ`,
              ko: `${no}${fmt(inp.fout.at)} 출발 · ${fmt(arriveBy!)}까지 공항 도착`,
            }
          : L(`${fmt(arriveBy!)}までに空港へ`, `${fmt(arriveBy!)}까지 공항 도착`),
        stamp: L('出国！', '출국!'),
        stampColor: '#6d5bb8',
      };
      if (apOut.geo) geo.fly = apOut.geo;
    }
    const plan: DayPlan = { day: d + 1, startAt, stops };
    plans.push(plan);

    // ---- 시간 계산기로 검증
    const tl = computeTimeline(plan);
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
    trace.push({ day: d + 1, bags: bagsUsed, rows, score, slack: end.r.slack, notes, issues });
  }
  return { plans, content, geo, trace, ...(adsUsed.length ? { ads: adsUsed } : {}) };
}
