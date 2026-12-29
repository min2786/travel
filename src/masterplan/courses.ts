/**
 * 하루의 주제와 동네를 먼저 정해요 (민 2026-12-26 "더 고친뒤에").
 * 전에는 하루씩 점수가 높은 곳을 골라 붙여서, 경복궁 옆 북촌만 가거나 서울을 가로지르는 날이 있었어요.
 * 여행을 짜기 전에 날마다 코스를 하나씩 나눠 주고, 다른 날 코스의 대표 장소는 그날까지 아껴 둬요.
 */
import { LIKE_HITS } from './facts';
import { parseHoursFor } from './hours';
import { kmBetween, type Scored } from './day';
import type { ZoneDay } from './zones';

export interface Course {
  ko: string;
  /** 장소 id → 이 코스에서 얼마나 중심인지 */
  core: Record<string, number>;
  /** 고른 취향이면 이 코스에 더하는 점수 */
  like?: Record<string, number>;
  /** 이 일행이면 더하는 점수 */
  who?: Record<string, number>;
  /** 가족 여행이면 이 코스의 중심에 더 넣는 곳 */
  kin?: Record<string, number>;
  /** 오전만 있는 날(돌아가는 날)에는 빼는 점수: 가게가 늦게 열거나 밤이 좋은 동네 */
  morning?: number;
  /** 추운 철(12~2월)에 빼는 점수 */
  cold?: number;
  /** 하루를 다 쓰는 곳 (놀이공원): 이 코스 날에는 꼭 넣고, 다른 코스 날에는 안 넣어요 */
  whole?: string;
  /** 공항 길목이라 도착하는 날과 돌아가는 날에 더하는 점수 */
  gate?: number;
}
export const COURSES: Record<string, Course[]> = {
  seoul: [
    { ko: '궁궐과 북촌', core: { 'se-gyeongbokgung': 9, 'se-bukchon': 7, 'kto-264353': 4, 'kto-2650046': 4, 'se-changdeokgung': 4, 'kto-1590323': 2, 'sw-8': 1 }, like: { sight: 5 } },
    { ko: '명동과 남산', core: { 'sk-264311': 8, 'se-seoultower': 8, 'se-oliveyoung-myeongdong': 3, 'kto-132180': 4, 'kto-126509': 3, 'kto-126747': 2, 'sk-2834048': 2 }, like: { shop: 3, night: 4, market: 2, kpop: 1 }, morning: 3 },
    { ko: '홍대와 연남', core: { 'kto-781031': 8, 'st-028': 4, 'kto-2499807': 3, 'sv-50154': 1 }, like: { kpop: 6, shop: 3, cafe: 3, market: 2 }, morning: 7 },
    { ko: '성수와 서울숲', core: { 'sk-2930901': 7, 'kto-128611': 5, 'sk-2988778': 1 }, like: { cafe: 6, nature: 7, kpop: 3, shop: 4 }, morning: 4, cold: 1 },
    { ko: '종로와 동대문', core: { 'se-gwangjangmarket': 7, 'se-changdeokgung': 5, 'kto-126510': 2, 'sv-24679': 4, 'kto-129501': 3, 'kto-2650046': 3, 'sw-8': 2 }, like: { market: 4, sight: 3, food: 2 } },
    { ko: '잠실', core: { 'kto-2492348': 6, 'kto-754052': 5 }, kin: { 'kto-2476731': 9, 'kto-126498': 6 }, like: { night: 3, nature: 1 }, who: { family: 3 }, cold: 1 },
    { ko: '강남', core: { 'sv-26558': 5, 'kto-126504': 4, 'sk-3074805': 2, 'kto-987720': 2, 'kto-2763875': 2 }, like: { kpop: 4, shop: 2 }, morning: 2, cold: 1 },
    { ko: '여의도와 한강', core: { 'se-thehyundai-seoul': 5, 'kto-1059479': 5, 'sk-126701': 2 }, like: { nature: 4, shop: 3, night: 2 }, cold: 6 },
    { ko: '용산과 이태원', core: { 'sv-433': 5, 'kto-130525': 3, 'sk-2761544': 2, 'kto-130431': 2 }, like: { sight: 4 } },
  ],
  // 경기는 넓어서 하루에 한 고장만 (민 2026-12-27 "경기부터": 거의 모든 날이 수원 화성 → 화성행궁 → 민속촌이었어요)
  gyeonggi: [
    { ko: '수원 화성', core: { 'kg-125555': 8, 'kg-129437': 6, 'kg-3033047': 4, 'kg-2613658': 3, 'kg-2752971': 2, 'kg-2752650': 2, 'kg-1921150': 1 }, like: { sight: 4, market: 5, cafe: 4, food: 4, night: 2 } },
    { ko: '용인 민속촌', core: { 'kg-125578': 9, 'kg-130136': 2, 'kg-631003': 2, 'kg-562857': 2 }, like: { sight: 3, shop: 1 }, who: { family: 3 } },
    { ko: '에버랜드', core: { 'kg-127797': 19 }, like: { nature: 1 }, who: { family: 5, friends: 3, couple: 1 }, cold: 4, whole: 'kg-127797' },
    { ko: '파주 임진각과 헤이리', core: { 'kg-127548': 7, 'kg-dmz-half': 6, 'kg-2724661': 5, 'kg-128168': 5, 'kg-125583': 3, 'kg-2738515': 2 }, like: { sight: 5, cafe: 1 } },
    { ko: '파주 헤이리와 아울렛', core: { 'kg-128168': 7, 'kg-1238580': 5, 'hot-paju-062': 4, 'kg-129196': 3, 'kg-560481': 2, 'kg-2354323': 2 }, like: { shop: 6, cafe: 6 }, who: { couple: 1 } },
    { ko: '가평 정원과 프랑스마을', core: { 'kg-126668': 8, 'kg-604009': 7, 'kg-2721583': 3 }, like: { nature: 6 }, who: { couple: 5, family: 2 } },
    { ko: '양평 두물머리', core: { 'kg-128918': 7, 'kg-407051': 6, 'kg-2602619': 3, 'kg-129516': 3 }, like: { nature: 7, cafe: 3 }, who: { couple: 2 }, cold: 5 },
    { ko: '이천과 여주', core: { 'kg-2763775': 7, 'kg-2470361': 4, 'kg-690557': 4, 'kg-128870': 3, 'kg-125573': 3 }, like: { shop: 5, sight: 2, food: 2 } },
    { ko: '남한산성', core: { 'kg-1624958': 7, 'kg-2751248': 6 }, like: { nature: 5, sight: 3 }, cold: 3 },
    // 공항 가는 길목이라 일산에 묵다가 돌아가는 날에 좋아요
    { ko: '고양 일산', core: { 'kg-127197': 4, 'kg-1917066': 3, 'kg-3111794': 2, 'kg-3018574': 2, 'kg-125562': 2 }, like: { kpop: 4, nature: 1 }, who: { family: 1 }, gate: 5 },
  ],
};
/** 하루를 다 쓰는 놀이공원: 느긋한 여행이라도 머무는 시간을 더 늘리지 않아요 */
export const WHOLE = Object.values(COURSES).flatMap((l) => l.flatMap((c) => (c.whole ? [c.whole] : [])));
/** 하루만 들러도 코스를 정하는 곳: 볼거리가 고장마다 멀리 떨어져 있어요 */
export const COURSE_ONE_DAY = ['gyeonggi'];
/** 표를 사야 들어가는 곳 안의 식당 → 그곳에 가는 날에만 */
export const INSIDE: Record<string, string> = { 'hot-yongin-032': 'kg-127797' };
/** bed: 숙소에서 1분 멀 때마다 (bedFar: 고장이 먼 COURSE_ONE_DAY 도시) · wholeFood: 하루를 보내는 놀이공원 날의 식당 거리(km) · own: 오늘 코스의 중심 장소 (1점마다) · hold: 뒷날 코스의 중심 장소를 오늘 가면 · out: 오늘 코스에서 먼 볼거리에서 · night: 저녁 먹고 한 곳 더 갈 때 오늘 코스의 야경 명소(NIGHT_ONLY)에 · bed: 숙소에서 1분 멀 때마다 · like: 고른 취향을 채우는 곳마다 */
/** wholeMeal: 놀이공원 날에 끼니를 챙기는 정도(배) · leave: 돌아가는 날 공항 길목 코스에 더하는 점수 · back: 숙소에서 이만큼(분, 대중교통과 택시) 멀면 다른 날 가는 고장을 비워 둬요 · reach: 코스가 없는 날에 숙소에서 갈 수 있는 거리(분) · town: 그 고장이라고 보는 거리(km) */
/** near · nearFood: 고장이 멀리 떨어진 곳(COURSE_ONE_DAY)에서 오늘 코스의 가운데로부터 볼거리와 식당을 찾는 거리(km) */
export const COURSE = { own: 0.9, out: 8, hold: 12, night: 10, bed: 0.14, bedFar: 0.2, like: 2, near: 18, nearFood: 25, wholeFood: 3, wholeMeal: 3, whole: 60, leave: 40, back: [40, 28], town: 6, reach: [75, 60] };

export interface CourseDay extends ZoneDay {
  /** 돌아가는 날이 이른 비행기라 오전만 있어요 */
  early?: boolean;
  /** 공항에서 오거나 공항으로 가는 날 */
  gate?: boolean;
  /** 돌아가는 날 */
  out?: boolean;
  /** 아침에 떠나는 숙소 (고장이 먼 곳만): 숙소를 옮기는 날 아침부터 반대쪽 끝으로 가지 않게 */
  from?: [number, number];
}

/** 날마다 갈 코스 (맞는 것이 없으면 undefined). 모두 합쳐 가장 좋은 짝을 골라요 */
export function coursesOf(city: string, all: Scored[], days: CourseDay[], taste: { likes: string[]; who?: string | null }, far: (a: [number, number], b: [number, number]) => number, dim?: (id: string) => number): (Course | undefined)[] | undefined {
  const base = taste.who === 'family' ? COURSES[city]?.map((c) => (c.kin ? { ...c, core: { ...c.core, ...c.kin } } : c)) : COURSES[city];
  const list = dim ? base?.map((c) => ({ ...c, core: Object.fromEntries(Object.entries(c.core).map(([id, x]) => [id, x * dim(id)])) })) : base;
  if (!list) return undefined;
  const by = new Map(all.map((c) => [c.p.id, c]));
  const hits = LIKE_HITS[city] ?? {};
  const worth = list.map((c) =>
    days.map((d) => {
      if (d.room <= 0 || (c.whole && d.room < 4)) return -Infinity;
      const xs: number[] = [];
      let bed = Infinity;
      for (const [id, x] of Object.entries(c.core)) {
        const s = by.get(id);
        if (!s?.p.geo) continue;
        if (d.hotel) bed = Math.min(bed, d.from ? (far(d.hotel, s.p.geo) + far(d.from, s.p.geo)) / 2 : far(d.hotel, s.p.geo));
        if (parseHoursFor(s.p.info?.hours?.ko ?? s.p.info?.hours?.ja, d.day).closed) continue;
        const wet = s.air ? (d.wet?.[s.air] ?? 0) : 0;
        xs.push(x + taste.likes.filter((l) => hits[l]?.includes(id)).length * COURSE.like - wet);
      }
      if (!xs.length) return -Infinity;
      // 공항 길목 코스는 거기 묵을 때(일산)만. 서울에 묵으면 수원 화성이 더 나아요 (가린 채점)
      const stays = c.gate && d.hotel && Object.keys(c.core).some((id) => (kmBetween(by.get(id)?.p.geo, d.hotel) ?? 99) <= COURSE.town);
      if (c.gate && !stays) return -Infinity;
      const month = d.day.date ? d.day.date.getUTCMonth() + 1 : 0;
      const sum = xs.sort((a, b) => b - a).slice(0, d.room).reduce((a, x) => a + Math.max(0, x), 0);
      const fit = taste.likes.reduce((a, l) => a + (c.like?.[l] ?? 0), 0) + (c.who?.[taste.who ?? ''] ?? 0);
      return sum + (c.gate && d.gate ? c.gate + (d.out ? COURSE.leave : 0) : 0) + (fit * Math.min(4, d.room)) / 4 - (d.early ? (c.morning ?? 0) : 0) - ([12, 1, 2].includes(month) ? (c.cold ?? 0) : 0) - (Number.isFinite(bed) ? bed * (COURSE_ONE_DAY.includes(city) ? COURSE.bedFar : COURSE.bed) * (COURSE_ONE_DAY.includes(city) && d.room < 4 ? 2 : 1) : 0);
    }),
  );
  // 코스마다 한 번씩만: 쓴 코스 묶음(비트)마다 가장 좋은 합
  let best = new Map<number, { v: number; at: number[] }>([[0, { v: 0, at: [] }]]);
  for (let d = 0; d < days.length; d++) {
    const next = new Map<number, { v: number; at: number[] }>();
    const put = (k: number, v: number, at: number[]) => {
      const o = next.get(k);
      if (!o || v > o.v + 1e-9) next.set(k, { v, at });
    };
    for (const [k, o] of best) {
      put(k, o.v, [...o.at, -1]);
      list.forEach((_, i) => {
        if (!(k & (1 << i)) && worth[i][d] > 0) put(k | (1 << i), o.v + worth[i][d], [...o.at, i]);
      });
    }
    best = next;
  }
  const top = [...best.values()].reduce((a, b) => (b.v > a.v + 1e-9 ? b : a));
  return top.at.map((i) => list[i]);
}
