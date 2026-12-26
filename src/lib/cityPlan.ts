/**
 * 고른 도시의 서버 장소로 실제 일정 만들기 (민 2026-12-17 "1번: 실제 데이터로 연결").
 *
 * 날짜마다 고른 도시 · 밤마다 숙소 · 비행기 시각 · 취향을 받아 하루하루 DayPlan 을 짜요.
 * - 전날 밤 묵은 도시와 오늘 첫 도시가 다르면 아침에 도시 사이 이동을 넣어요.
 * - 하루에 도시가 여러 개면 고른 순서대로 옮겨 다니고, 마지막 날은 출국 공항 도시까지 가요.
 * - 장소 수는 여행 스타일(느긋 3 · 보통 5 · 알차게 7)과 쓸 수 있는 시간으로 정해요.
 * - 점심(11:30~14:00) · 저녁(17:30~20:00) 시간엔 식당을 먼저 넣고, 영업시간 글을 읽어 문 닫은 곳은 피해요.
 * - 도시 사이 이동 시간은 기차·버스 문앞~문앞 어림값이에요 (유료 길찾기는 민 2026-12-15 결정으로 아직 안 써요).
 *
 * React Native 를 안 불러서 테스트에서 바로 돌려요.
 */
import type { StopContent } from '../data/daegu';
import { fmt, hm } from '../engine/time';
import type { DayPlan, Leg, Minutes, OpeningHours, PlanStop, StopKind } from '../engine/types';
import type { Localized } from '../i18n';
import type { CityPlace } from './cityCore';
import { areaBonus } from './districts';

export interface PlanHotel {
  name: string;
  lat?: number;
  lng?: number;
  checkIn: Minutes;
  checkOut: Minutes;
}
export interface PlanFlight {
  no?: string;
  airport: string;
  at: Minutes;
}
/** 일정에 쓰는 취향만 (tasteStore 를 부르면 기기 저장소까지 따라와서 모양만 받아요) */
export interface PlanTaste {
  expect: string | null;
  likes: string[];
  pace: number;
  move?: 'transit' | 'taxi' | 'walk';
}
export interface CityPlanInput {
  /** 날짜마다 도시 (고른 순서) */
  days: string[][];
  /** 밤마다 숙소 (0 = 첫날 밤). 없으면 그 도시 숙소로 써요 */
  hotels?: (PlanHotel | null)[];
  fin?: PlanFlight;
  fout?: PlanFlight;
  taste: PlanTaste;
  /** 도시 id → 장소 */
  places: (city: string) => CityPlace[];
  /** 도시마다 고른 지역구 (온보딩 구역 지도) · 그 구 안 장소를 먼저 */
  areas?: Record<string, string[]>;
  /** 도시 id → 이름 (없으면 아래 표) */
  cityName?: (city: string) => Localized;
  /** d번째 날의 영업시간 (요일·쉬는 날을 봐요). 없으면 글의 첫 시간만 읽어요 */
  hoursOn?: (text: string | undefined, d: number) => { hours?: OpeningHours; closed?: boolean };
}
export interface CityPlanOut {
  plans: DayPlan[];
  content: Record<string, StopContent>;
  /** 숙소·공항 좌표 (경도, 위도) */
  geo: Record<string, [number, number]>;
}

/** 대구만 고른 여행은 다듬은 샘플 일정을 그대로 써요. 다른 도시가 들어가면 새로 짜요 */
export const isGenerated = (days?: string[][]) => !!days?.some((d) => d.some((c) => c !== 'daegu'));
/** 'MM.DD' 날짜를 k일 옮겨요 (12월 다음은 1월) */
export function shiftMD(md: string, k: number) {
  const [m, d] = md.split('.').map(Number);
  const t = new Date(Date.UTC(m === 1 ? 2027 : 2026, m - 1, d + k));
  return `${t.getUTCMonth() + 1}.${t.getUTCDate()}`;
}
/** 연도 없는 'MM.DD' 의 연도: 60일 넘게 지난 날짜면 다음 해로 봐요 */
export function yearOf(md: string, today = new Date()) {
  const [m, d] = md.split('.').map(Number);
  const y = today.getUTCFullYear();
  return Date.UTC(y, m - 1, d) < today.getTime() - 60 * 86400000 ? y + 1 : y;
}
/** 'MM.DD' 날짜의 요일 (0 = 일요일) */
export function weekdayOf(md: string, today = new Date()) {
  const [m, d] = md.split('.').map(Number);
  return new Date(Date.UTC(yearOf(md, today), m - 1, d)).getUTCDay();
}

const CITY_NAME: Record<string, Localized> = {
  daegu: { ja: '大邱', ko: '대구' },
  busan: { ja: '釜山', ko: '부산' },
  gyeongju: { ja: '慶州', ko: '경주' },
  seoul: { ja: 'ソウル', ko: '서울' },
  daejeon: { ja: '大田', ko: '대전' },
  jeju: { ja: '済州', ko: '제주' },
  gyeonggi: { ja: '京畿道', ko: '경기도' },
};

export const cityLabel = (c: string): Localized => CITY_NAME[c] ?? { ja: c, ko: c };

/* ---------- 공항 ---------- */
const AIRPORT: Record<string, { city: string; name: Localized; geo: [number, number] }> = {
  TAE: { city: 'daegu', name: { ja: '大邱国際空港', ko: '대구국제공항' }, geo: [128.6589, 35.8941] },
  PUS: { city: 'busan', name: { ja: '金海国際空港', ko: '김해국제공항' }, geo: [128.9382, 35.1795] },
  ICN: { city: 'seoul', name: { ja: '仁川国際空港', ko: '인천국제공항' }, geo: [126.4407, 37.4602] },
  GMP: { city: 'seoul', name: { ja: '金浦国際空港', ko: '김포국제공항' }, geo: [126.7942, 37.5587] },
  CJU: { city: 'jeju', name: { ja: '済州国際空港', ko: '제주국제공항' }, geo: [126.4929, 33.507] },
};
/** 도시 → 기본 국제선 공항 */
export const CITY_AIRPORT: Record<string, string> = {
  daegu: 'TAE',
  busan: 'PUS',
  gyeongju: 'PUS',
  seoul: 'ICN',
  daejeon: 'ICN',
  jeju: 'CJU',
  gyeonggi: 'ICN',
};

/* ---------- 도시 사이 이동 (기차·버스, 문앞~문앞 어림 분) ---------- */
const INTER: Record<string, number> = {
  'busan-gyeongju': 70,
  'daegu-gyeongju': 70,
  'busan-daegu': 80,
  'daejeon-seoul': 100,
  'busan-seoul': 200,
  'daegu-seoul': 160,
  'gyeongju-seoul': 190,
  'daegu-daejeon': 90,
  'busan-daejeon': 150,
  'daejeon-gyeongju': 140,
  // 경기도는 수원역에서 어림. 제주는 비행기라 엔진(flyRide)이 따로 재고, 여기 값은 문에서 문까지 어림이에요
  'gyeonggi-seoul': 60,
  'daejeon-gyeonggi': 90,
  'daegu-gyeonggi': 150,
  'gyeonggi-gyeongju': 180,
  'busan-gyeonggi': 190,
  'gyeonggi-jeju': 230,
  'jeju-seoul': 210,
  'busan-jeju': 200,
  'daegu-jeju': 190,
  'gyeongju-jeju': 250,
  'daejeon-jeju': 260,
};
export function interMin(a: string, b: string): number {
  if (a === b) return 0;
  return INTER[[a, b].sort().join('-')] ?? 120;
}
/** 공항 → 같은 도시 시내 (또는 시내 → 공항) 어림 분 */
const AIRPORT_IN: Record<string, number> = { TAE: 25, PUS: 40, ICN: 70, GMP: 45, CJU: 25 };

/* ---------- 영업시간 글 읽기 ---------- */
/** "10:00~22:00 (발권 21:30까지) · 연중무휴" → open/close/lastEntry. "24시간"·"상시" → 제한 없음 */
export function parseHours(text?: string): OpeningHours | undefined {
  if (!text) return undefined;
  if (/24\s*시간|상시|24時間|常時/.test(text)) return undefined;
  const m = text.match(/(\d{1,2}):(\d{2})\s*[~〜\-–]\s*(\d{1,2}):(\d{2})/);
  if (!m) return undefined;
  const open = +m[1] * 60 + +m[2];
  let close = +m[3] * 60 + +m[4];
  if (close <= open) close += 1440;
  const out: OpeningHours = { open, close };
  const l = text.match(/(발권|라스트\s*오더|입장|매표|주문|L\.?O\.?)[^\d]{0,6}(\d{1,2}):(\d{2})/);
  if (l) {
    let le = +l[2] * 60 + +l[3];
    if (le < open) le += 1440;
    if (le <= close) out.lastEntry = le;
  }
  return out;
}

/* ---------- 거리 · 이동 ---------- */
function km(a?: [number, number], b?: [number, number]) {
  if (!a || !b) return undefined;
  const R = 6371;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b[1] - a[1]);
  const dLng = toR(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[1])) * Math.cos(toR(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const walkMin = (m: number) => Math.max(1, Math.round((m * 1.3) / 70));
/** 지하철이 없는 도시 (먼 거리도 버스로 안내해요) */
export const hasSubway = (city?: string) => city !== 'gyeongju' && city !== 'jeju';
/** 같은 도시 안 이동: 가까우면 걷고, 아니면 취향(대중교통 먼저 · 택시 · 걷기)대로 */
export function cityLeg(a: [number, number] | undefined, b: [number, number] | undefined, move: PlanTaste['move'], city?: string): Leg {
  const d = km(a, b);
  const walkMax = move === 'walk' ? 1.5 : 0.9;
  if (d != null && d <= walkMax) return { mode: 'walk', minutes: walkMin(d * 1000) };
  if (move === 'taxi') return { mode: 'taxi', minutes: d != null ? Math.round(6 + d * 2.5) : 15 };
  if (d != null) {
    const mins = Math.round(8 + d * 3.5);
    return { mode: d > 4 && hasSubway(city) ? 'subway' : 'bus', minutes: Math.min(mins, 60) };
  }
  return { mode: 'bus', minutes: 25 };
}
const interLeg = (a: string, b: string): Leg => ({ mode: 'train', minutes: interMin(a, b), art: 'train' });

/* ---------- 고르기 ---------- */
type Cat = 'eat' | 'cafe' | 'shop' | 'see';
const CAT: Record<string, Cat> = { eat: 'eat', cafe: 'cafe', shop: 'shop', must: 'see' };
const CAT_LIKES: Record<Cat, string[]> = {
  eat: ['food', 'market'],
  cafe: ['cafe'],
  shop: ['shop'],
  see: ['sight', 'night', 'nature', 'kpop'],
};
const EXPECT_CATS: Record<string, Cat[]> = { sight: ['see'], food: ['eat'], shop: ['shop'], local: ['eat', 'cafe'] };
const STAY: Record<string, number> = { must: 70, eat: 60, cafe: 40, shop: 50 };
const PACE = [3, 5, 7];
/** 하루 꽉 찬 시간 (09:50~21:20 쯤) */
const FULL_DAY = 690;

function score(p: CityPlace, t: PlanTaste, rawCurators: number, pick: boolean) {
  const c = CAT[p.kind];
  if (!c) return -1;
  const ex = t.expect && EXPECT_CATS[t.expect]?.includes(c) ? 4 : 0;
  const lk = CAT_LIKES[c].filter((l) => t.likes.includes(l)).length * 2;
  return ex + lk + (c === 'see' ? 1.5 : 0) + Math.min(3, rawCurators / 10) + (pick ? 1.5 : 0);
}

const L = (ja: string, ko: string): Localized => ({ ja, ko });
const ll = (h?: PlanHotel | null): [number, number] | undefined =>
  h?.lat != null && h?.lng != null ? [h.lng, h.lat] : undefined;

/** 열려 있는지: 도착 at, 머무는 stay */
function fits(h: OpeningHours | undefined, at: Minutes, stay: number) {
  if (!h) return true;
  if (h.open != null && at < h.open - 20) return false;
  if (h.lastEntry != null && at > h.lastEntry) return false;
  if (h.close != null && at + Math.min(stay, 40) > h.close) return false;
  return true;
}

export function buildCityPlans(inp: CityPlanInput): CityPlanOut {
  const { days, taste } = inp;
  const n = days.length;
  const content: Record<string, StopContent> = {};
  const geo: Record<string, [number, number]> = {};
  const used = new Set<string>();
  const move = taste.move ?? 'transit';
  const perDay = PACE[Math.max(0, Math.min(2, taste.pace))];
  const hoursOn = inp.hoursOn ?? ((text?: string) => ({ hours: parseHours(text), closed: false }));
  const cn = (c: string) => inp.cityName?.(c) ?? CITY_NAME[c] ?? { ja: c, ko: c };

  const inAp = inp.fin?.airport ?? CITY_AIRPORT[days[0]?.[0] ?? ''] ?? 'TAE';
  const outAp = inp.fout?.airport ?? CITY_AIRPORT[days[n - 1]?.[days[n - 1].length - 1] ?? ''] ?? inAp;
  const apInfo = (code: string) =>
    AIRPORT[code] ?? { city: days[0]?.[0] ?? '', name: L(`${code}空港`, `${code} 공항`), geo: undefined };
  /** 밤 k 숙소가 있는 도시 = 그날 마지막 도시 */
  const nightCity = (k: number) => days[k][days[k].length - 1];
  const hotelOf = (k: number) => inp.hotels?.[k] ?? null;
  const hotelName = (k: number): Localized => {
    const h = hotelOf(k);
    if (h?.name) return { ja: h.name, ko: h.name };
    const c = cn(nightCity(k));
    return L(`${c.ja}の宿`, `${c.ko} 숙소`);
  };
  const nightId = (k: number) => `h${k + 1}`;
  const coId = (k: number) => (k === 1 ? 'co' : `co${k}`);

  const plans: DayPlan[] = [];
  for (let d = 0; d < n; d++) {
    const last = d === n - 1;
    const chosen = days[d].length ? days[d] : [d > 0 ? nightCity(d - 1) : apInfo(inAp).city];
    const stops: PlanStop[] = [];
    let t: Minutes;
    let here: string; // 지금 있는 도시
    let pos: [number, number] | undefined;
    let startAt: Minutes;

    // 하루 시작
    if (d === 0) {
      const a = apInfo(inAp);
      const at = inp.fin?.at ?? hm('11:05');
      startAt = at;
      stops.push({ id: 'ap', kind: 'fixed', stayMin: 105, fixedStart: at });
      const no = inp.fin?.no ? `${inp.fin.no} ` : '';
      content.ap = {
        name: { ja: `${a.name.ja} 到着 (${no}${fmt(at)}着)`, ko: `${a.name.ko} 도착 (${no}${fmt(at)} 착)` },
        note: L('入国審査・荷物・SIM/両替', '입국 심사 · 짐 · 유심/환전'),
        stamp: L('入国！', '입국!'),
        stampColor: '#2f6f9f',
      };
      if (a.geo) geo.ap = a.geo;
      t = at + 105;
      here = a.city;
      pos = a.geo;
    } else {
      const h = hotelOf(d - 1);
      // 오늘 밤도 같은 숙소면 체크아웃 대신 "숙소에서 출발"
      const same = !last && !!h?.name && hotelOf(d)?.name === h.name;
      const id = coId(d);
      startAt = hm('09:40');
      stops.push({ id, kind: 'stay', stayMin: 10 });
      const nm = hotelName(d - 1);
      const co = h?.checkOut ?? hm('11:00');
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
      const g = ll(h);
      if (g) geo[id] = g;
      t = startAt + 10;
      here = nightCity(d - 1);
      pos = g;
    }

    // 하루 끝 (마지막 날은 공항, 아니면 오늘 밤 숙소)
    const endCity = last ? apInfo(outAp).city : nightCity(d);
    const lastChosen = chosen[chosen.length - 1];
    const toEnd = last
      ? (lastChosen !== endCity ? interMin(lastChosen, endCity) : 0) + (AIRPORT_IN[outAp] ?? 40)
      : 20;
    const arriveBy = last ? (inp.fout ? inp.fout.at - 120 : hm('16:30')) : undefined;
    const tEnd = last ? arriveBy! - toEnd : hm('21:00');

    // 오늘 갈 도시 순서 (지금 도시와 같으면 이동 없이)
    const route = chosen;
    // 도시 사이 이동 시간을 먼저 빼고, 남는 시간으로 장소 수를 정해요
    let interTotal = 0;
    let prev = here;
    for (const c of route) {
      interTotal += interMin(prev, c);
      prev = c;
    }
    const avail = Math.max(0, tEnd - t - interTotal);
    const total = avail < 80 ? 0 : Math.max(1, Math.round((perDay * avail) / FULL_DAY));
    const quota = route.map((_, i) => Math.floor(total / route.length) + (i < total % route.length ? 1 : 0));

    // 첫날: 숙소가 내린 도시에 있으면 짐부터 맡겨요
    let lunch = false;
    let dinner = false;

    const pushLeg = (leg: Leg) => {
      const s0 = stops[stops.length - 1];
      const had = s0.legToNext;
      // 장소 없이 이동이 이어지면 한 줄로 합쳐요 (긴 쪽 수단)
      s0.legToNext = had
        ? { ...(had.minutes >= leg.minutes ? had : leg), minutes: had.minutes + leg.minutes }
        : leg;
      t += leg.minutes;
    };
    if (d === 0 && nightCity(0) === here && n > 1) {
      const h = hotelOf(0);
      const g = ll(h) ?? pos;
      pushLeg({ mode: move === 'taxi' ? 'taxi' : 'bus', minutes: AIRPORT_IN[inAp] ?? 30 });
      stops.push({ id: 'lug', kind: 'stay', stayMin: 10 });
      const nm = hotelName(0);
      content.lug = {
        name: { ja: `${nm.ja}に荷物を預ける`, ko: `${nm.ko}에 짐 맡기기` },
        note: L(
          `チェックイン${fmt(h?.checkIn ?? hm('15:00'))}・荷物だけ先に`,
          `체크인 ${fmt(h?.checkIn ?? hm('15:00'))} · 짐 먼저`,
        ),
        stamp: L('チェックイン', '체크인'),
        stampColor: '#0b6e69',
      };
      if (ll(h)) geo.lug = ll(h)!;
      t += 10;
      pos = g;
    }

    for (let ci = 0; ci < route.length; ci++) {
      const city = route[ci];
      if (city !== here) {
        const leg =
          d === 0 && stops.length === 1
            ? { mode: 'train' as const, minutes: interMin(here, city) + (AIRPORT_IN[inAp] ?? 30) - 15, art: 'train' }
            : interLeg(here, city);
        pushLeg(leg);
        here = city;
        pos = undefined;
        // 도착한 도시는 장소 줄 앞에 이동만 보여요: 다음 장소에 바로 붙어요
      } else if (d === 0 && stops.length === 1) {
        pushLeg({ mode: move === 'taxi' ? 'taxi' : 'bus', minutes: AIRPORT_IN[inAp] ?? 30 });
      }
      const pool = inp
        .places(city)
        .filter((p) => CAT[p.kind] && !used.has(p.id))
        .map((p) => ({ p, dh: hoursOn(p.info?.hours?.ko ?? p.info?.hours?.ja, d) }))
        .filter((x) => !x.dh.closed)
        .map(({ p, dh }) => ({
          p,
          s:
            score(p, taste, p.content?.evidence?.curators ?? 0, !!p.content?.evidence?.editorPick) +
            areaBonus(city, inp.areas?.[city], p.geo),
          h: dh.hours,
        }));
      let cafeToday = stops.filter((x) => x.kind === 'cafe').length;
      // 남은 도시 이동을 빼고 이 도시에서 쓸 수 있는 끝 시각
      let rest = 0;
      for (let j = ci; j < route.length - 1; j++) rest += interMin(route[j], route[j + 1]);
      const cityEnd = tEnd - rest;
      for (let q = 0; q < quota[ci]; q++) {
        const wantEat =
          (!lunch && t >= hm('11:15') && t <= hm('14:00')) || (!dinner && t >= hm('17:15') && t <= hm('20:00'));
        // 하루에 카페 한 곳은 오후(14~18시)에 쉬어가도록 점수를 얹어요 (취향에 카페를 안 골라도, 민 2026-12-20)
        const wantCafe = cafeToday < 1 && t >= hm('14:00') && t <= hm('18:00');
        let best: (typeof pool)[number] | undefined;
        let bestS = -Infinity;
        let bestLeg: Leg | undefined;
        for (const c of pool) {
          if (used.has(c.p.id)) continue;
          const isEat = c.p.kind === 'eat';
          if (isEat && !wantEat) continue;
          if (c.p.kind === 'cafe' && cafeToday >= 1) continue;
          const leg = stops.length && stops[stops.length - 1].legToNext ? undefined : cityLeg(pos, c.p.geo, move, here);
          const at = t + (leg?.minutes ?? 0);
          const stay = STAY[c.p.kind] ?? 50;
          if (at + stay > cityEnd) continue;
          if (!fits(c.h, at, stay)) continue;
          const dist = km(pos, c.p.geo) ?? 3;
          const s = c.s + (wantEat && isEat ? 20 : 0) + (wantCafe && c.p.kind === 'cafe' ? 8 : 0) - dist * 0.4;
          if (s > bestS) {
            bestS = s;
            best = c;
            bestLeg = leg;
          }
        }
        if (!best) break;
        if (bestLeg) pushLeg(bestLeg);
        const p = best.p;
        const stay = STAY[p.kind] ?? 50;
        stops.push({ id: p.id, kind: p.kind as StopKind, stayMin: stay, ...(best.h ? { hours: best.h } : {}) });
        used.add(p.id);
        if (!p.content) {
          content[p.id] = {
            name: p.name,
            note: p.info?.desc ?? L('', ''),
            stamp: L('行った！', '다녀옴!'),
            stampColor: '#d0461e',
          };
        }
        if (p.kind === 'eat') {
          if (t < hm('16:00')) lunch = true;
          else dinner = true;
        }
        if (p.kind === 'cafe') cafeToday++;
        t += stay;
        pos = p.geo;
      }
    }

    // 하루 끝
    if (last) {
      const a = apInfo(outAp);
      const lastHotel = d > 0 ? hotelOf(d - 1) : null;
      if (d > 0 && here === nightCity(d - 1)) {
        // 숙소 도시에서 마무리: 맡긴 짐 찾고 공항으로
        const g = ll(lastHotel);
        pushLeg(cityLeg(pos, g, move, here));
        stops.push({ id: 'bag', kind: 'stay', stayMin: 15 });
        const nm = hotelName(d - 1);
        content.bag = {
          name: { ja: `${nm.ja}で荷物を受け取る`, ko: `${nm.ko}에서 짐 찾기` },
          note: L('空港へ向かう前に', '공항 가기 전에'),
          stamp: L('荷物OK', '짐 OK'),
          stampColor: '#2f6f9f',
        };
        if (g) geo.bag = g;
        t += 15;
      }
      const leg: Leg =
        here !== a.city
          ? { mode: 'train', minutes: interMin(here, a.city) + (AIRPORT_IN[outAp] ?? 40) - 15, art: 'train' }
          : { mode: move === 'taxi' ? 'taxi' : 'subway', minutes: AIRPORT_IN[outAp] ?? 40 };
      pushLeg(leg);
      stops.push({ id: 'fly', kind: 'end', stayMin: 0, arriveBy });
      const no = inp.fout?.no ? `${inp.fout.no} ` : '';
      content.fly = {
        name: { ja: `${a.name.ja}から出国`, ko: `${a.name.ko} 출국` },
        note: inp.fout
          ? {
              ja: `${no}${fmt(inp.fout.at)}発・${fmt(arriveBy!)}までに空港へ`,
              ko: `${no}${fmt(inp.fout.at)} 출발 · ${fmt(arriveBy!)}까지 공항 도착`,
            }
          : L(`${fmt(arriveBy!)}までに空港へ`, `${fmt(arriveBy!)}까지 공항 도착`),
        stamp: L('出国！', '출국!'),
        stampColor: '#6d5bb8',
      };
      if (a.geo) geo.fly = a.geo;
    } else {
      const id = nightId(d);
      const h = hotelOf(d);
      const g = ll(h);
      pushLeg(cityLeg(pos, g, move, here));
      stops.push({ id, kind: 'stay', stayMin: 0 });
      const nm = hotelName(d);
      content[id] = {
        name: { ja: `${nm.ja}に到着`, ko: `${nm.ko} 도착` },
        note: L('おつかれさま', '오늘도 수고했어요'),
        stamp: L('おやすみ', '굿밤'),
        stampColor: '#2f6f9f',
      };
      if (g) geo[id] = g;
    }
    plans.push({ day: d + 1, startAt, stops });
  }
  return { plans, content, geo };
}
