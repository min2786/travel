/**
 * 짧은 여행은 하루씩 차례로 짜면, 앞날에 빠뜨린 것을 뒷날이 메울 수 없어요 (민 2026-12-26 "짧은여행에 점수가 낮은 문제점").
 * 그래서 다 짠 여행을 통째로 재 보고, 모자란 것(고른 취향 · 대표 명소 · 전망)을 어느 날에 밀어 넣어 다시 짠 뒤 더 나은 쪽을 써요.
 */
import { LIKE_GOAL, SAME_PLACE, STAND_IN, TRIP, VIEW, WISH } from './facts';

/** 이 날(day) 이 곳들(ids)에 x 점을 더해요 */
export interface Push {
  ids: Set<string>;
  day: number;
  x: number;
}
export interface TripSeen {
  /** 날마다 간 곳 (순서대로) */
  days: { ids: string[]; start: number[]; end: number[]; meal: number[]; move: number; from: number; to: number; free: number; score: number }[];
  /** 취향 → 채운 곳 수 (야경은 해 진 뒤에 본 것만) */
  tally: Record<string, number>;
  /** 취향 → 이 취향을 채우는 곳 */
  hits: Record<string, string[]>;
  likes: string[];
  city: string;
  /** 대표 명소를 얼마나 챙길지 (여러 번 온 사람은 0) */
  fame: number;
  /** 꼭 가고 싶다고 고른 곳 */
  wishes: string[];
  /** 이 묶음마다 한 곳은 가요 (사고 싶은 것 · 해 보고 싶은 것) */
  asks: string[][];
  /** 이 날 다니는 시간에 들어갈 수 있는 곳인지 */
  open: (id: string, day: number) => boolean;
}
interface Lack {
  key: string;
  cut: number;
  ids: string[];
  /** 넣어 볼 날 (시간이 많은 날부터) */
  days: number[];
}

const twins = (id: string) => SAME_PLACE.find((g) => g.includes(id)) ?? [id];

/** 여행 전체에서 모자란 것과 점수. 높을수록 좋아요 */
export function tripCheck(t: TripSeen, short = true): { score: number; lacks: Lack[] } {
  const all = new Set(t.days.flatMap((d) => d.ids));
  const has = (id: string) => twins(id).some((x) => all.has(x));
  const memo = new Map<string, number[]>();
  /** 갈 수 있는 날 */
  const daysOf = (id: string) => {
    let v = memo.get(id);
    if (!v) memo.set(id, (v = t.days.flatMap((d, i) => (d.free >= TRIP.dayLeast && t.open(id, i) ? [i] : []))));
    return v;
  };
  const lacks: Lack[] = [];
  const miss = (key: string, cut: number, ids: string[], only?: number) => {
    const days = [...new Set(ids.flatMap(daysOf))].filter((d) => only === undefined || d === only);
    if (days.length) lacks.push({ key, cut, ids, days: days.sort((a, b) => t.days[b].free - t.days[a].free) });
  };
  for (const ids of t.asks) if (!ids.some(has)) miss(`ask ${ids[0]}`, WISH.ask[0], ids);
  // 바로 옆(케이블카 · 같은 건물 백화점)만 가면 고른 곳에 간 것이 아니에요. 고른 곳이 여행 내내 닫을 때만 옆으로 채워요
  for (const id of t.wishes) {
    if (all.has(id)) continue;
    if (daysOf(id).length) miss(`wish ${id}`, WISH.cut, [id]);
    else if (!has(id)) miss(`wish ${id}`, WISH.cut, twins(id));
  }
  for (const [id, [full, like]] of Object.entries((short && TRIP.must[t.city]) || {})) {
    const cut = full * (!t.likes.length || t.likes.includes(like) ? 1 : TRIP.other) * t.fame;
    if (!cut) continue;
    if (has(id)) continue;
    if (daysOf(id).length) miss(id, cut, twins(id));
    else for (const to of Object.keys(STAND_IN[id] ?? {}).slice(0, 1)) if (!has(to)) miss(to, cut * TRIP.standIn, [to]);
  }
  const views = (short && VIEW.at[t.city]) || [];
  if (views.length && !views.some(has) && (t.fame || t.likes.includes('night'))) miss('view', t.likes.includes('night') ? TRIP.viewNight : TRIP.view * t.fame, views);
  for (const l of short ? t.likes : []) {
    const got = t.tally[l] ?? 0;
    if (got >= (LIKE_GOAL.goal[l]?.[t.days.length <= 2 ? 0 : 1] ?? 0)) continue;
    miss(`${l}${got}`, got ? TRIP.likeMore : TRIP.likeNone, (t.hits[l] ?? []).filter((id) => !has(id)));
  }
  // 붙어 있는 두 곳이 다른 날로 갈리면 같은 동네를 두 번 가요
  const dayOf = (id: string) => t.days.findIndex((d) => d.ids.includes(id));
  for (const [a, b] of (short && TRIP.together[t.city]) || []) {
    const [i, j] = [dayOf(a), dayOf(b)];
    if (i < 0 || j < 0 || i === j) continue;
    if (t.days[i].free >= t.days[j].free) miss(`${b}+`, TRIP.split, [b], i);
    else miss(`${a}+`, TRIP.split, [a], j);
  }
  let score = -lacks.reduce((a, l) => a + l.cut, 0);
  for (const d of t.days) {
    score += TRIP.dayScore * d.score - TRIP.movePer * d.move;
    // 시간은 있는데 한두 곳만 보는 날
    if (d.free >= TRIP.thin.free && d.ids.length <= TRIP.thin.stops) score -= TRIP.thin.cut;
  }
  return { score, lacks: lacks.sort((a, b) => b.cut - a.cut) };
}

/** 여러 벌 짜 보고 가장 나은 여행을 골라요. build 는 밀어 넣을 것을 받아 여행을 하나 짜요 */
export function bestTrip<T>(build: (push: Push[], hope?: Push[]) => { out: T; seen: TripSeen } | undefined, tries: number, more: () => boolean = () => true, short = true, first: Push[] = []): T {
  let push: Push[] = first;
  let now = build(push)!;
  let best = tripCheck(now.seen, short);
  const tried = new Set<string>();
  /** 하나를 넣었더니 다른 것이 밀려났으면 둘을 함께 넣어 봐요 */
  const both: { add: Push[]; key: string }[] = [];
  const pushOf = (l: Lack, day: number): Push => ({ ids: new Set(l.ids), day, x: l.key.startsWith('wish') ? WISH.push : l.key.startsWith('ask') ? WISH.ask[1] : TRIP.push });
  while (tries > 0 && more()) {
    let next = both.shift();
    const one = next
      ? undefined
      : best.lacks
          .flatMap((l) => l.days.map((day, k) => ({ l, day, w: l.cut - k * TRIP.nextDay, key: `${l.key} ${day}` })))
          .sort((a, b) => b.w - a.w)
          .find((x) => !tried.has(x.key));
    if (one) next = { add: [pushOf(one.l, one.day)], key: one.key };
    if (!next) break;
    tried.add(next.key);
    tries--;
    const got = build([...push, ...next.add], next.add);
    if (!got) continue;
    const c = tripCheck(got.seen, short);
    if (c.score > best.score + TRIP.gain) {
      push = [...push, ...next.add];
      now = got;
      best = c;
      both.length = 0;
      continue;
    }
    if (!one || c.lacks.some((l) => l.key === one.l.key)) continue;
    const lost = c.lacks.find((l) => l.cut >= TRIP.lost && !best.lacks.some((b) => b.key === l.key));
    if (!lost) continue;
    for (const day of lost.days.slice(0, 2)) both.push({ add: [...next.add, pushOf(lost, day)], key: `${one.key}+${lost.key} ${day}` });
  }
  return now.out;
}
