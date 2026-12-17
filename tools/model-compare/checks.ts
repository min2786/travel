/**
 * 만든 일정을 자동으로 채점해요. 모델이 만든 일정이든 규칙 엔진 일정이든 같은 잣대로 봐요.
 * 사람 눈으로 보는 "문구가 자연스러운가"는 여기서 못 재요 (보고서에 일정 원문을 같이 남겨요).
 */
import { cityLeg, interMin, parseHours } from '../../src/lib/cityPlan';
import { fmt, hm } from '../../src/engine/time';
import type { TestCase } from './cases';
import { type Row, rowGeo } from './places';

export interface Stop {
  place_id: string;
  arrive: string;
  stay_min: number;
  travel_from_prev_min: number;
  travel_mode: 'walk' | 'bus' | 'subway' | 'taxi' | 'train';
  note_ko: string;
  note_ja: string;
}
export interface Day {
  day: number;
  leave: string;
  stops: Stop[];
  arrive_end: string;
}
export interface Itinerary {
  days: Day[];
}

export interface CheckResult {
  stops: number;
  /** 후보에 없는 id (지어낸 장소) */
  unknown: string[];
  /** 그날 도시가 아닌 곳 */
  wrongCity: string[];
  duplicate: string[];
  /** 문 닫은 시간·휴무일에 간 곳 */
  hours: string[];
  closedDay: string[];
  /** 시간 계산이 안 맞는 곳 (도착 시각 < 앞 장소 끝 + 이동) */
  timeMath: string[];
  /** 이동 시간이 너무 짧게 잡힌 곳 (좌표 있는 곳끼리만 봐요) */
  travelTooShort: string[];
  /** 첫날 공항 도착 전 · 마지막 날 비행기 시간 넘김 */
  bounds: string[];
  /** 꽉 찬 날인데 점심·저녁이 비었어요 */
  mealMissing: string[];
  /** 대중교통·걷기 선호인데 택시 */
  modeMismatch: number;
  /** 취향(likes/expect)과 맞는 장소 비율 0~1 */
  tasteShare: number;
  /** 하루 장소 수와 여행 스타일 목표의 차이 (평균) */
  paceGap: number;
  /** 문구가 빈 곳 */
  emptyNotes: number;
  /** 시간 형식이 틀린 곳 */
  badTime: number;
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const CAT_LIKES: Record<string, string[]> = {
  eat: ['food', 'market'],
  cafe: ['cafe'],
  shop: ['shop', 'market'],
  must: ['sight', 'night', 'nature', 'kpop'],
};
const EXPECT: Record<string, string[]> = { sight: ['must'], food: ['eat'], shop: ['shop'], local: ['eat', 'cafe'] };
const PACE = [3, 5, 7];
const AIRPORT_IN: Record<string, number> = { TAE: 25, PUS: 40, ICN: 70, GMP: 45 };
const AIRPORT_CITY: Record<string, string> = { TAE: 'daegu', PUS: 'busan', ICN: 'seoul', GMP: 'seoul' };

export function dateOf(c: TestCase, dayIdx: number) {
  const d = new Date(`${c.start}T00:00:00`);
  d.setDate(d.getDate() + dayIdx);
  return d;
}
export const dayLabel = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}(${DOW[d.getDay()]})`;

/**
 * 영업시간 글에서 그날 쉬는지 읽어요. true = 휴무, false = 영업, null = 글로는 모름.
 * "월요일 휴궁", "화·수 휴무", "일요일 휴무", "첫째·셋째·다섯째 화요일 휴무", "넷째 월요일 휴무"
 */
export function closedOn(text: string | null | undefined, d: Date): boolean | null {
  if (!text) return null;
  const dow = DOW[d.getDay()];
  const nth = Math.floor((d.getDate() - 1) / 7) + 1;
  const NTH = ['첫째', '둘째', '셋째', '넷째', '다섯째'];
  // 순번 요일 휴무
  const m = text.match(/((?:첫째|둘째|셋째|넷째|다섯째)(?:·(?:첫째|둘째|셋째|넷째|다섯째))*)\s*([월화수목금토일])요일\s*휴/);
  if (m) return m[2] === dow && m[1].split('·').includes(NTH[nth - 1]);
  if (/월\s*\d회/.test(text)) return null; // "월 2회 일요일 휴무" 같은 건 날짜를 모름
  // "시장 ... (일요일 휴무), 먹자골목 ... (연중무휴)" 처럼 일부만 쉬는 곳은 모름
  if (/연중무휴/.test(text) && /휴/.test(text.replace(/연중무휴/g, ''))) return null;
  // 요일 목록 휴무: "화·수 휴무", "월요일 휴궁", "(월요일·1/1·설·추석 당일 휴무)"
  const days = text.match(/([월화수목금토일](?:요일)?(?:\s*[·,]\s*[월화수목금토일](?:요일)?)*)(?:[^휴\d]{0,12})?\s*휴(?:무|궁|관|점)/);
  if (days) {
    const list = days[1].split(/[·,]/).map((s) => s.trim().replace('요일', ''));
    if (list.every((s) => DOW.includes(s))) return list.includes(dow);
  }
  // "동원·열대 월 휴무, 서원 화 휴무" 처럼 구역별
  if (new RegExp(`${dow}\\s*휴`).test(text)) return null;
  return false;
}

const isTime = (s: string) => /^\d{1,2}:\d{2}$/.test(s);
const T = (s: string) => (isTime(s) ? hm(s) : NaN);

export function check(c: TestCase, it: Itinerary, rows: Map<string, Row>): CheckResult {
  const r: CheckResult = {
    stops: 0,
    unknown: [],
    wrongCity: [],
    duplicate: [],
    hours: [],
    closedDay: [],
    timeMath: [],
    travelTooShort: [],
    bounds: [],
    mealMissing: [],
    modeMismatch: 0,
    tasteShare: 0,
    paceGap: 0,
    emptyNotes: 0,
    badTime: 0,
  };
  const seen = new Set<string>();
  let tasteHit = 0;
  let paceSum = 0;
  let paceDays = 0;
  const move = c.taste.move ?? 'transit';
  const n = c.days.length;

  for (let di = 0; di < n; di++) {
    const day = it.days.find((d) => d.day === di + 1);
    const date = dateOf(c, di);
    const label = `${di + 1}일차`;
    if (!day) {
      r.bounds.push(`${label} 없음`);
      continue;
    }
    const cities = c.days[di];
    let prevEnd = T(day.leave);
    if (!isTime(day.leave)) r.badTime++;
    let prevRow: Row | undefined;
    let prevCity = di === 0 ? AIRPORT_CITY[c.fin.airport] : c.days[di - 1][c.days[di - 1].length - 1];
    let lunch = false;
    let dinner = false;

    // 첫날: 착륙 + 입국 105분 + 공항→시내 이후에만 장소에 갈 수 있어요
    if (di === 0) {
      const earliest =
        hm(c.fin.at) + 105 + (AIRPORT_IN[c.fin.airport] ?? 40) + interMin(AIRPORT_CITY[c.fin.airport], cities[0]) - 10;
      const first = day.stops[0];
      if (first && T(first.arrive) < earliest)
        r.bounds.push(`${label} 첫 장소 ${first.arrive} (착륙 ${c.fin.at}, ${fmt(earliest)} 전엔 못 가요)`);
    }

    for (const s of day.stops) {
      r.stops++;
      const tag = `${label} ${s.place_id}`;
      if (!isTime(s.arrive)) {
        r.badTime++;
        continue;
      }
      if (!s.note_ko?.trim() || !s.note_ja?.trim()) r.emptyNotes++;
      const row = rows.get(s.place_id);
      if (!row) {
        r.unknown.push(tag);
        continue;
      }
      if (seen.has(row.id)) r.duplicate.push(tag);
      seen.add(row.id);
      if (!cities.includes(row.region)) r.wrongCity.push(`${tag}(${row.region})`);
      const at = T(s.arrive);

      // 시간 계산: 앞 장소 끝 + 이동 ≤ 도착 (5분 여유)
      if (!Number.isNaN(prevEnd) && at + 5 < prevEnd + (s.travel_from_prev_min ?? 0))
        r.timeMath.push(`${tag} ${s.arrive} < ${fmt(prevEnd)}+${s.travel_from_prev_min}분`);

      // 이동 현실성
      const city = row.region;
      if (city !== prevCity) {
        const need = interMin(prevCity, city);
        if (need && s.travel_from_prev_min < need - 15)
          r.travelTooShort.push(`${tag} 도시 이동 ${prevCity}→${city} ${s.travel_from_prev_min}분 (어림 ${need}분)`);
      } else if (prevRow) {
        const a = rowGeo(prevRow);
        const b = rowGeo(row);
        if (a && b) {
          const est = cityLeg(a, b, move).minutes;
          if (s.travel_from_prev_min < est * 0.6 - 3)
            r.travelTooShort.push(`${tag} ${prevRow.id}→ ${s.travel_from_prev_min}분 (어림 ${est}분)`);
        }
      }
      if (move !== 'taxi' && s.travel_mode === 'taxi') r.modeMismatch++;

      // 영업시간 · 휴무일
      const h = parseHours(row.hours ?? undefined);
      if (h) {
        const stay = s.stay_min;
        if (h.open != null && at < h.open) r.hours.push(`${tag} ${s.arrive} 도착, ${fmt(h.open)} 열어요`);
        else if (h.lastEntry != null && at > h.lastEntry) r.hours.push(`${tag} ${s.arrive} 도착, 입장 ${fmt(h.lastEntry)}까지`);
        else if (h.close != null && at + Math.min(stay, 40) > h.close) r.hours.push(`${tag} ${s.arrive}+${stay}분, ${fmt(h.close)} 닫아요`);
      }
      if (closedOn(row.hours, date) === true) r.closedDay.push(`${tag} ${dayLabel(date)} 휴무`);

      // 식사
      if (row.kind === 'eat' || (row.kind === 'must' && /시장/.test(row.ko)) || (row.kind === 'shop' && /시장/.test(row.ko))) {
        if (at >= hm('11:00') && at <= hm('14:30')) lunch = true;
        if (at >= hm('17:00') && at <= hm('20:30')) dinner = true;
      }
      // 취향
      const likes = CAT_LIKES[row.kind] ?? [];
      if (likes.some((l) => c.taste.likes.includes(l)) || (c.taste.expect && EXPECT[c.taste.expect]?.includes(row.kind)))
        tasteHit++;

      prevEnd = at + s.stay_min;
      prevRow = row;
      prevCity = city;
    }

    // 하루 끝
    const last = di === n - 1;
    if (last) {
      const ap = c.fout.airport;
      const apCity = AIRPORT_CITY[ap];
      const toAp = (prevCity !== apCity ? interMin(prevCity, apCity) : 0) + (AIRPORT_IN[ap] ?? 40);
      const by = hm(c.fout.at) - 120;
      if (!Number.isNaN(prevEnd) && prevEnd + toAp > by + 10)
        r.bounds.push(`${label} 마지막 장소 끝 ${fmt(prevEnd)} + 공항까지 ${toAp}분 > ${fmt(by)}(출발 2시간 전)`);
    }
    // 꽉 찬 날(첫날·마지막 날 아닌 날)은 점심·저녁 둘 다 있어야 해요
    const full = di > 0 && !last;
    if (full) {
      if (!lunch) r.mealMissing.push(`${label} 점심`);
      if (!dinner) r.mealMissing.push(`${label} 저녁`);
      paceSum += Math.abs(day.stops.length - PACE[c.taste.pace]);
      paceDays++;
    }
  }
  r.tasteShare = r.stops ? tasteHit / r.stops : 0;
  r.paceGap = paceDays ? paceSum / paceDays : 0;
  return r;
}

/** 큰 잘못 수 (보고서 순위용): 지어낸 곳·도시 틀림·중복·휴무·영업시간·시간 계산·일정 범위 */
export const hardErrors = (r: CheckResult) =>
  r.unknown.length + r.wrongCity.length + r.duplicate.length + r.closedDay.length + r.hours.length + r.timeMath.length + r.bounds.length + r.badTime;
/** 작은 잘못 수: 이동 너무 짧음·식사 빠짐·교통 선호 어김·빈 문구 */
export const softErrors = (r: CheckResult) => r.travelTooShort.length + r.mealMissing.length + r.modeMismatch + r.emptyNotes;
