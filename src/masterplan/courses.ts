/**
 * 하루의 주제와 동네를 먼저 정해요 (민 2026-12-26 "더 고친뒤에").
 * 전에는 하루씩 점수가 높은 곳을 골라 붙여서, 경복궁 옆 북촌만 가거나 서울을 가로지르는 날이 있었어요.
 * 여행을 짜기 전에 날마다 코스를 하나씩 나눠 주고, 다른 날 코스의 대표 장소는 그날까지 아껴 둬요.
 */
import { LIKE_HITS } from './facts';
import { parseHoursFor } from './hours';
import type { Scored } from './day';
import type { ZoneDay } from './zones';

export interface Course {
  ko: string;
  /** 장소 id → 이 코스에서 얼마나 중심인지 */
  core: Record<string, number>;
  /** 고른 취향이면 이 코스에 더하는 점수 */
  like?: Record<string, number>;
  /** 이 일행이면 더하는 점수 */
  who?: Record<string, number>;
  /** 오전만 있는 날(돌아가는 날)에는 빼는 점수: 가게가 늦게 열거나 밤이 좋은 동네 */
  morning?: number;
  /** 추운 철(12~2월)에 빼는 점수 */
  cold?: number;
}
export const COURSES: Record<string, Course[]> = {
  seoul: [
    { ko: '궁궐과 북촌', core: { 'se-gyeongbokgung': 9, 'se-bukchon': 7, 'kto-264353': 4, 'kto-2650046': 4, 'se-changdeokgung': 4, 'kto-1590323': 2, 'sw-8': 1 }, like: { sight: 5 } },
    { ko: '명동과 남산', core: { 'sk-264311': 8, 'se-seoultower': 8, 'se-oliveyoung-myeongdong': 3, 'kto-132180': 4, 'kto-126509': 3, 'kto-126747': 2, 'sk-2834048': 2 }, like: { shop: 3, night: 4, market: 2, kpop: 1 }, morning: 3 },
    { ko: '홍대와 연남', core: { 'kto-781031': 8, 'st-028': 4, 'kto-2499807': 3, 'sv-50154': 1 }, like: { kpop: 6, shop: 3, cafe: 3, market: 2 }, morning: 7 },
    { ko: '성수와 서울숲', core: { 'sk-2930901': 7, 'kto-128611': 5, 'sk-2988778': 1 }, like: { cafe: 6, nature: 7, kpop: 3, shop: 4 }, morning: 4, cold: 1 },
    { ko: '종로와 동대문', core: { 'se-gwangjangmarket': 7, 'se-changdeokgung': 5, 'kto-126510': 2, 'sv-24679': 4, 'kto-129501': 3, 'kto-2650046': 3, 'sw-8': 2 }, like: { market: 4, sight: 3, food: 2 } },
    { ko: '잠실', core: { 'kto-2492348': 6, 'kto-754052': 5 }, like: { night: 3, nature: 1 }, who: { family: 3 }, cold: 1 },
    { ko: '강남', core: { 'sv-26558': 5, 'kto-126504': 4, 'sk-3074805': 2, 'kto-987720': 2, 'kto-2763875': 2 }, like: { kpop: 4, shop: 2 }, morning: 2, cold: 1 },
    { ko: '여의도와 한강', core: { 'se-thehyundai-seoul': 5, 'kto-1059479': 5, 'sk-126701': 2 }, like: { nature: 4, shop: 3, night: 2 }, cold: 6 },
    { ko: '용산과 이태원', core: { 'sv-433': 5, 'kto-130525': 3, 'sk-2761544': 2, 'kto-130431': 2 }, like: { sight: 4 } },
  ],
};
/** own: 오늘 코스의 중심 장소 (1점마다) · hold: 뒷날 코스의 중심 장소를 오늘 가면 · out: 오늘 코스에서 먼 볼거리에서 · night: 저녁 먹고 한 곳 더 갈 때 오늘 코스의 야경 명소(NIGHT_ONLY)에 · bed: 숙소에서 1분 멀 때마다 · like: 고른 취향을 채우는 곳마다 */
export const COURSE = { own: 0.9, out: 8, hold: 12, night: 10, bed: 0.14, like: 2 };

export interface CourseDay extends ZoneDay {
  /** 돌아가는 날이 이른 비행기라 오전만 있어요 */
  early?: boolean;
}

/** 날마다 갈 코스 (맞는 것이 없으면 undefined). 모두 합쳐 가장 좋은 짝을 골라요 */
export function coursesOf(city: string, all: Scored[], days: CourseDay[], taste: { likes: string[]; who?: string | null }, far: (a: [number, number], b: [number, number]) => number, dim?: (id: string) => number): (Course | undefined)[] | undefined {
  const base = COURSES[city];
  const list = dim ? base?.map((c) => ({ ...c, core: Object.fromEntries(Object.entries(c.core).map(([id, x]) => [id, x * dim(id)])) })) : base;
  if (!list) return undefined;
  const by = new Map(all.map((c) => [c.p.id, c]));
  const hits = LIKE_HITS[city] ?? {};
  const worth = list.map((c) =>
    days.map((d) => {
      if (d.room <= 0) return -Infinity;
      const xs: number[] = [];
      let bed = Infinity;
      for (const [id, x] of Object.entries(c.core)) {
        const s = by.get(id);
        if (!s?.p.geo) continue;
        if (d.hotel) bed = Math.min(bed, far(d.hotel, s.p.geo));
        if (parseHoursFor(s.p.info?.hours?.ko ?? s.p.info?.hours?.ja, d.day).closed) continue;
        const wet = s.air ? (d.wet?.[s.air] ?? 0) : 0;
        xs.push(x + taste.likes.filter((l) => hits[l]?.includes(id)).length * COURSE.like - wet);
      }
      if (!xs.length) return -Infinity;
      const month = d.day.date ? d.day.date.getUTCMonth() + 1 : 0;
      const sum = xs.sort((a, b) => b - a).slice(0, d.room).reduce((a, x) => a + Math.max(0, x), 0);
      const fit = taste.likes.reduce((a, l) => a + (c.like?.[l] ?? 0), 0) + (c.who?.[taste.who ?? ''] ?? 0);
      return sum + (fit * Math.min(4, d.room)) / 4 - (d.early ? (c.morning ?? 0) : 0) - ([12, 1, 2].includes(month) ? (c.cold ?? 0) : 0) - (Number.isFinite(bed) ? bed * COURSE.bed : 0);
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
