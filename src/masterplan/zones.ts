/**
 * 여행 전체를 먼저 동네로 나눠요 (민 2026-12-25 "2.3번도 진행").
 * 하루씩 차례로 짜면 첫날이 좋은 곳을 다 쓰고 뒷날은 남은 곳을 멀리 돌아다녀요.
 * 그래서 짜기 전에 날마다 갈 동네를 하나씩 정하고, 뒷날에 갈 동네는 그날까지 아껴 둬요.
 * 동네는 반경이 아니라 가는 데 걸리는 시간으로 묶어요 (민 2026-12-25 "반경이 가까워도 교통이 불편하면 좋지않고 반경이 좀 멀어도 교통이 편리하면 좋아").
 */
import type { Scored } from './day';
import { parseHoursFor } from './hours';
import type { PlanDay } from './hours';

export interface ZoneDay {
  day: PlanDay;
  hotel?: [number, number];
  /** 볼거리·가게를 몇 곳쯤 넣을 수 있는지 (도착일·돌아가는 날은 적어요) */
  room: number;
  /** 비 오는 날 빼는 점수 [실내, 안팎이 섞임, 밖] */
  wet?: number[];
}
/** min: 이 시간 안이면 같은 동네, max: 이보다 멀면 다른 동네 (그 사이는 멀수록 조금만 쳐요. 불편한 길은 분을 더해서 셈) · pool: 하루에 살펴볼 후보 수 · perMin: 숙소에서 1분 멀 때마다 빼는 점수 */
export const ZONE = { min: 14, max: 28, pool: 12, perMin: 0.12 };
/** 같은 동네인 정도 (1 = 같은 동네, 0 = 다른 동네) */
export const closeness = (t: number, min = ZONE.min, max = ZONE.max) => (t <= min ? 1 : t >= max ? 0 : (max - t) / (max - min));

/** 날마다 갈 동네의 가운데 자리 (정할 것이 없으면 undefined) */
export function zonesOf(all: Scored[], days: ZoneDay[], far: (a: [number, number], b: [number, number]) => number, min = ZONE.min, max = ZONE.max): ([number, number] | undefined)[] {
  const top = all
    .filter((c) => c.cat !== 'eat' && c.p.geo)
    .sort((a, b) => b.base - a.base)
    .slice(0, ZONE.pool * Math.max(2, days.length));
  if (!top.length) return days.map(() => undefined);
  const g = top.map((c) => c.p.geo!);
  // 가는 길과 오는 길은 비슷해서 한쪽만 재요
  const how = g.map(() => new Float64Array(g.length));
  for (let i = 0; i < g.length; i++) for (let j = i; j < g.length; j++) how[i][j] = how[j][i] = i === j ? 1 : closeness(far(g[i], g[j]), min, max);
  // 동네마다 점수를 많이 보태는 곳부터
  const near = how.map((h) => top.map((c, j) => [j, h[j] * Math.max(0, c.base)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map((x) => x[0]));
  const shut = days.map((d) => top.map((c) => !!parseHoursFor(c.p.info?.hours?.ko ?? c.p.info?.hours?.ja, d.day).closed));
  const bed = days.map((d) => g.map((a) => (d.hotel ? far(d.hotel, a) : 0)));
  // 동네 값 = 그날 넣을 수 있는 만큼의 좋은 곳 점수 합 − 숙소에서 멀수록 빼는 점수
  const worth = (i: number, d: number, taken: Set<number>) => {
    let v = 0;
    let k = 0;
    for (const j of near[i]) {
      if (k >= days[d].room) break;
      if (taken.has(j) || shut[d][j]) continue;
      v += how[i][j] * Math.max(0, top[j].base - ((top[j].air && days[d].wet?.[top[j].air!]) || 0));
      k++;
    }
    return v - bed[d][i] * ZONE.perMin;
  };
  const plan = (order: number[]) => {
    const taken = new Set<number>();
    const at: (number | undefined)[] = days.map(() => undefined);
    let sum = 0;
    for (const d of order) {
      if (days[d].room <= 0) continue;
      let best = -1;
      let bv = 0;
      for (let i = 0; i < g.length; i++) {
        const v = worth(i, d, taken);
        if (v > bv) [best, bv] = [i, v];
      }
      if (best < 0) continue;
      at[d] = best;
      sum += bv;
      for (const j of near[best]) if (how[best][j] >= 0.5) taken.add(j);
    }
    return { at, sum };
  };
  // 시간이 많은 날부터 고르는 순서와, 앞에서부터 · 뒤에서부터 고르는 순서 가운데 가장 좋은 것
  const idx = days.map((_, i) => i);
  const orders = [[...idx].sort((a, b) => days[b].room - days[a].room || a - b), idx, [...idx].reverse()];
  const best = orders.map(plan).reduce((a, b) => (b.sum > a.sum + 0.01 ? b : a));
  return best.at.map((i) => (i === undefined ? undefined : g[i]));
}
