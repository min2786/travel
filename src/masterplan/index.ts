/**
 * 마스터플랜: 여행 조건 → 시간이 맞는 날마다 일정 (민 2026-12-19).
 * buildCityPlans 와 같은 입력·출력이라 그대로 바꿔 끼울 수 있어요. 대신
 *  - 하루의 틀(시작 · 점심 · 저녁 · 공항 마감 · 짐 찾기)을 먼저 잡고
 *  - 여러 후보를 키워 시간이 안 맞는 것은 버리고
 *  - 만든 일정을 시간 계산기(src/engine computeTimeline)로 한 번 더 검증해요.
 * 규칙 숫자는 모두 MasterConfig (config.ts) 에서 읽어요. React Native 를 안 불러서 서버·웹·테스트에서 그대로 돌아요.
 *
 * 지금은 "날마다 도시 하나"인 여행만 짜요. 도시를 옮기는 날이 있으면 기존 buildCityPlans 로 넘겨요.
 */
import type { StopContent } from '../data/daegu';
import { computeTimeline, fmt, hm } from '../engine';
import type { DayPlan, Leg, Minutes, PlanStop, StopKind } from '../engine/types';
import type { Localized } from '../i18n';
import { areaTier } from '../lib/districts';
import { buildCityPlans, cityLabel, hasSubway, interMin, type CityPlanInput, type CityPlanOut, type PlanHotel } from '../lib/cityPlan';
import type { AdPlan, BoostMap } from './modules';
import { DEFAULT_CONFIG, mergeConfig, type MasterConfig } from './config';
import { parseHoursFor, tripDay } from './hours';
import type { RelatedRank } from './related';
import { cannotEat, legBetween, makeCands, makeLegMemo, planDay, kmBetween, type DayRequest, type LegMemo, type Pick } from './day';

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
/** 다른 도시에서 올 때 내리는 곳 (역 · 터미널) */
const HUB: Record<string, [number, number]> = { gyeongju: [129.2057, 35.8396], daejeon: [127.4343, 36.3323], daegu: [128.6286, 35.8794], busan: [129.0415, 35.1151], seoul: [126.9707, 37.5547] };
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
  /** 취향·개인화·우리가 고른 곳을 합친 장소별 점수 (./modules 의 combineModules). 없으면 지금과 같아요 */
  boost?: BoostMap;
  /** 여행 번호 (앱이 여행마다 하나 만들어 보내요). 답이 같은 두 사람도 비슷한 점수의 식당·카페·가게는 서로 달라져요. 없으면 지금과 같아요 */
  seed?: string;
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
export interface MasterOut extends CityPlanOut {
  trace: DayTrace[];
  /** 마스터플랜이 못 짜서 기존 방식으로 넘겼는지 */
  fallback?: string;
  /** 광고 점수를 받아 일정에 든 장소 id. 앱은 여기에 꼭 "광고"라고 보여 줘야 해요 */
  ads?: string[];
}

export function buildMasterPlans(inp: MasterInput): MasterOut {
  const cfg = mergeConfig(inp.config);
  const { days, taste } = inp;
  const n = days.length;
  const single = days.every((d) => d.length <= 1);
  if (!single || n < 2) {
    // 여기서도 못 먹는 것은 빼요
    const places = (city: string) => inp.places(city).filter((p) => !cannotEat(p, taste.avoid, cfg));
    return { ...buildCityPlans({ ...inp, places, hoursOn: (text, d) => parseHoursFor(text, tripDay(inp.dates?.[d])) }), trace: [], fallback: !single ? '도시를 옮기는 날이 있어요' : '하루짜리 여행' };
  }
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
  const memoOf = (city: string) => {
    let m = memos.get(city);
    if (!m) memos.set(city, (m = makeLegMemo(inp.places(city))));
    return m;
  };

  const cityOf = (d: number) => days[d][0] ?? days[Math.max(0, d - 1)]?.[0] ?? 'seoul';
  const inAp = inp.fin?.airport ?? CITY_AIRPORT[cityOf(0)] ?? 'ICN';
  const outAp = inp.fout?.airport ?? CITY_AIRPORT[cityOf(n - 1)] ?? inAp;
  const apOf = (code: string) => AIRPORT[code] ?? { city: cityOf(0), name: L(`${code}空港`, `${code} 공항`), geo: undefined };
  const hotelOf = (k: number) => inp.hotels?.[k] ?? null;
  /** 밤 k 숙소가 있는 도시: 좌표를 알면 가장 가까운 도시, 모르면 그날 도시 */
  const nightCity = (k: number): string => {
    const own = cityOf(k);
    const g = ll(hotelOf(k));
    if (!g || !HUB[own]) return own;
    return Object.keys(HUB).reduce((a, b) => (kmBetween(g, HUB[b])! < kmBetween(g, HUB[a])! ? b : a), own);
  };
  /** 도시 사이 이동 */
  const between = (a: string, b: string): Leg =>
    move === 'taxi' ? { mode: 'taxi', minutes: interMin(a, b) } : { mode: 'train', minutes: interMin(a, b), art: 'train' };
  const hotelName = (k: number): Localized => {
    const h = hotelOf(k);
    if (h?.name) return { ja: h.name, ko: h.name };
    const c = cn(cityOf(k));
    return L(`${c.ja}の宿`, `${c.ko} 숙소`);
  };
  const airportIn = (code: string, city: string, from?: [number, number]): Leg => {
    // 다른 도시의 공항 (경주 ↔ 김해공항): 도시 사이 이동까지 더해요 (buildCityPlans 와 같은 식)
    const apCity = AIRPORT[code]?.city;
    if (apCity && apCity !== city) {
      const minutes = interMin(city, apCity) + (cfg.airportMin[code] ?? 40) - 15;
      return move === 'taxi' ? { mode: 'taxi', minutes } : { mode: 'train', minutes, art: 'train' };
    }
    const g = AIRPORT[code]?.geo;
    const d = kmBetween(from, g);
    const m = cfg.airportMin[code] ?? (d != null ? Math.round(cfg.travel.transitBase + d * cfg.travel.transitPerKm) : 40);
    return { mode: move === 'taxi' ? 'taxi' : 'subway', minutes: m };
  };

  for (let d = 0; d < n; d++) {
    const last = d === n - 1;
    const city = cityOf(d);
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
      if (h?.name && nightCity(0) === city) {
        stops[0].legToNext = airportIn(inAp, city, ll(h));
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
      } else if (a.geo && a.city !== city) {
        // 숙소를 몰라도 공항에서 그 도시까지 가는 시간은 빼 둬요
        stops[0].legToNext = airportIn(inAp, city);
        startT += stops[0].legToNext.minutes;
        startPos = HUB[city];
      } else startPos = a.geo;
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
        stops[0].legToNext = between(from, city);
        startT += stops[0].legToNext.minutes;
        startPos = HUB[city];
      }
    }

    // ---- 하루 끝 설정
    const hotelHere = hotelOf(last ? d - 1 : d);
    const hg = ll(hotelHere);
    const hotelCity = nightCity(last ? d - 1 : d);
    const toHotel = (pos?: [number, number]): Leg => (hotelCity !== city ? between(city, hotelCity) : legBetween(cfg, pos, hg, move));
    const apOut = apOf(outAp);
    const arriveBy = last ? (inp.fout ? inp.fout.at - cfg.day.airportBuffer : hm('16:30')) : undefined;
    const cands = (adOff: Set<string>) => {
      const adDay = inp.ads?.days[d];
      const boost: BoostMap = { ...inp.boost };
      for (const [id, score] of Object.entries(adDay ?? {})) if (!adOff.has(id)) boost[id] = [...(boost[id] ?? []), { score, note: '광고' }];
      return makeCands(inp.places(city), used, taste, cfg, day, (g) => {
        const t = areaTier(city, inp.areas?.[city], g);
        return t === 'in' ? cfg.weights.area : t === 'near' ? cfg.weights.areaNear : 0;
      }, excluded, inp.stayOver, boost, typeof inp.seed === 'string' ? inp.seed.slice(0, 80) : undefined);
    };
    /** 광고가 상한보다 많이 들면, 넘친 광고의 점수를 빼고 다시 짜요 */
    const capped = (req: DayRequest) => {
      const adOff = new Set<string>();
      const room = inp.ads ? Math.max(0, Math.min(inp.ads.perDay, inp.ads.perTrip - adsUsed.length)) : 0;
      if (!room) for (const id of Object.keys(inp.ads?.days[d] ?? {})) adOff.add(id);
      for (;;) {
        const r = planDay(cands(adOff), req, cfg);
        const ads = r.picks.map((p) => p.c.p.id).filter((id) => inp.ads?.days[d]?.[id] != null && !adOff.has(id));
        const over = [...ads].sort((a, b) => inp.ads!.days[d][b] - inp.ads!.days[d][a]).slice(room);
        if (!over.length) return { r, ads };
        for (const id of over) adOff.add(id);
      }
    };
    const baseReq = { start: startT, startPos, taste, weekday, related: inp.related, memo: memoOf(city), menus };
    let bagsUsed: 'hotel' | 'carry' | undefined;
    let res;
    let adsHere: string[];
    if (!last) {
      const req: DayRequest = {
        ...baseReq,
        deadline: cfg.day.end,
        finish: (pos) => ({ minutes: toHotel(pos).minutes }),
      };
      ({ r: res, ads: adsHere } = capped(req));
    } else {
      const viaHotel: DayRequest = {
        ...baseReq,
        deadline: arriveBy!,
        finish: (pos) => ({
          minutes: legBetween(cfg, pos, hg, move).minutes + cfg.day.bagPick + airportIn(outAp, city, hg).minutes,
        }),
      };
      const carry: DayRequest = {
        ...baseReq,
        deadline: arriveBy!,
        carry: true,
        finish: (pos) => ({ minutes: airportIn(outAp, city, pos).minutes }),
      };
      // 숙소가 다른 도시면 짐 찾으러 되돌아가지 않고 아침에 들고 나와요
      const modes = hotelCity !== city ? (['carry'] as const) : cfg.bags === 'auto' ? (['hotel', 'carry'] as const) : ([cfg.bags] as const);
      const tries = modes.map((m) => ({ m, ...capped(m === 'hotel' ? viaHotel : carry) }));
      const best = tries.sort((a, b) => b.r.score - a.r.score)[0];
      bagsUsed = best.m;
      res = best.r;
      adsHere = best.ads;
    }

    // ---- 고른 장소를 일정에 놓기
    let prevStop = stops[stops.length - 1];
    const setLeg = (leg?: Leg) => {
      if (!leg) return;
      prevStop.legToNext = prevStop.legToNext
        ? { ...(prevStop.legToNext.minutes >= leg.minutes ? prevStop.legToNext : leg), minutes: prevStop.legToNext.minutes + leg.minutes }
        : leg;
    };
    // lug 에서 첫 장소까지 · 앞 정류장의 이동은 이미 airport→hotel 이 있어요 (ap 에서 lug 로)
    adsUsed.push(...adsHere);
    for (const p of res.picks as Pick[]) {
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
    const endPos = res.picks.length ? res.picks[res.picks.length - 1].c.p.geo : startPos;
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
        setLeg(legBetween(cfg, endPos, hg, move));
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
        setLeg(airportIn(outAp, city, hg));
      } else {
        setLeg(airportIn(outAp, city, endPos));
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
    if (!hasSubway(city)) for (const s of stops) if (s.legToNext?.mode === 'subway') s.legToNext.mode = 'bus';
    const plan: DayPlan = { day: d + 1, startAt, stops };
    plans.push(plan);

    // ---- 시간 계산기로 검증
    const tl = computeTimeline(plan);
    const issues: string[] = [];
    for (const r of tl.stops) {
      for (const i of r.issues) issues.push(`${content[r.stop.id]?.name.ko ?? r.stop.id}: ${i.code} ${i.minutes}분`);
    }
    const rows: TraceRow[] = res.picks.map((p) => {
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
    trace.push({ day: d + 1, bags: bagsUsed, rows, score: res.score, slack: res.slack, notes: res.notes, issues });
  }
  return { plans, content, geo, trace, ...(adsUsed.length ? { ads: adsUsed } : {}) };
}
