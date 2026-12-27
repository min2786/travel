/**
 * 연관 관광지 순위 (한국관광공사 · 티맵 내비 이동 데이터).
 * "경복궁 다음에 북촌한옥마을로 가는 사람이 많다" 같은 한국인이 실제로 이어서 가는 순서를 일정 점수에 써요.
 * 장소 이름으로 맞춰요 (이름이 다르면 점수를 못 받을 뿐 일정은 그대로 나와요).
 */
import { RELATED_GRAPH, RELATED_NAMES } from '../data/relatedSpots';

/** 두 장소 이름을 받아 연관 순위(1이 가장 강함)를 돌려줘요. 연관이 없으면 undefined */
export type RelatedRank = ((a: string, b: string) => number | undefined) & {
  /** 이 이름이 자료에 있는지 (없으면 점수를 받을 일이 없어서 계산을 건너뛰어요) */
  known?: (name: string) => boolean;
  /** 이름의 번호와, 그 번호에서 이어지는 번호마다 순위. 같은 이름을 수천 번 찾지 않게 번호로 견줄 때 써요 */
  id?: (name: string) => number | undefined;
  next?: (id: number) => Map<number, number> | undefined;
};

export function normName(s: string): string {
  return s
    .replace(/\[.*?\]|\(.*?\)/g, '')
    .replace(/\s+/g, '')
    .replace(/(본점|플래그십|직영점)$/, '');
}

export function makeRelatedRank(names: string[] = RELATED_NAMES, graph: Record<string, Record<string, number[]>> = RELATED_GRAPH): RelatedRank {
  const idx = new Map<string, number>();
  names.forEach((n, i) => idx.set(n, i));
  // 도시마다 따로 있지만 이름만으로 찾아요 (같은 이름의 다른 도시 장소는 드물어요)
  const edges = new Map<number, Map<number, number>>();
  const add = (a: number, b: number, r: number) => {
    let m = edges.get(a);
    if (!m) edges.set(a, (m = new Map()));
    const old = m.get(b);
    if (old === undefined || r < old) m.set(b, r);
  };
  for (const city of Object.values(graph)) {
    for (const [k, list] of Object.entries(city)) {
      const a = Number(k);
      list.forEach((b, i) => {
        add(a, b, i + 1);
        add(b, a, i + 1);
      });
    }
  }
  // 이름 찾기용: 4글자 이상이고 연관이 있는 이름을 순서대로 한 줄 글로 이어 둬요 (장소가 많아도 목록을 매번 훑지 않게)
  let line = '';
  const starts: number[] = [];
  const nums: number[] = [];
  const order = new Map<string, number>();
  for (const [k, i] of idx) {
    if (k.length < 4 || !edges.has(i)) continue;
    order.set(k, nums.length);
    starts.push(line.length);
    nums.push(i);
    line += k + '\n';
  }
  // 네 글자씩 이어진 토막이 목록에 있는지 먼저 봐요 (없는 이름이 대부분이라 글을 훑는 일을 거의 다 건너뛰어요. 있다고 나오면 아래에서 제대로 찾아요)
  const seen = new Uint8Array(1 << 18);
  const four = (x: string, i: number) => (Math.imul(Math.imul(Math.imul(x.charCodeAt(i), 31) + x.charCodeAt(i + 1), 131) + x.charCodeAt(i + 2), 1313) + x.charCodeAt(i + 3)) & (seen.length - 1);
  for (let i = 0; i + 4 <= line.length; i++) seen[four(line, i)] = 1;
  // 앱 장소 이름 → 목록 번호 (이름이 같거나, 4글자 이상이면 한쪽이 다른 쪽을 품을 때)
  const cache = new Map<string, number | undefined>();
  // 원래 이름으로도 기억해요 (이름 다듬기는 같은 이름에 수만 번 불려요)
  const rawCache = new Map<string, number | undefined>();
  const find = (raw: string) => {
    if (rawCache.has(raw)) return rawCache.get(raw);
    const r = lookup(normName(raw));
    rawCache.set(raw, r);
    return r;
  };
  const lookup = (n: string) => {
    if (cache.has(n)) return cache.get(n);
    let r = idx.get(n);
    if (r === undefined && n.length >= 4) {
      // 목록에서 가장 앞선 것: 목록 이름이 n 을 품거나, n 이 목록 이름을 품을 때
      let first = Infinity;
      const at = seen[four(n, 0)] ? line.indexOf(n) : -1;
      if (at >= 0) {
        let lo = 0;
        let hi = starts.length - 1;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (starts[mid] <= at) lo = mid;
          else hi = mid - 1;
        }
        first = lo;
      }
      for (let a = 0; a + 4 <= n.length; a++) {
        if (!seen[four(n, a)]) continue;
        for (let b = a + 4; b <= n.length; b++) {
          const o = order.get(n.slice(a, b));
          if (o !== undefined && o < first) first = o;
        }
      }
      if (first < Infinity) r = nums[first];
    }
    cache.set(n, r);
    return r;
  };
  const rank = (a: string, b: string) => {
    const x = find(a);
    const y = find(b);
    if (x === undefined || y === undefined || x === y) return undefined;
    return edges.get(x)?.get(y);
  };
  const known = (name: string) => {
    const x = find(name);
    return x !== undefined && edges.has(x);
  };
  return Object.assign(rank, { known, id: find, next: (x: number) => edges.get(x) });
}

/** 기본 연관 순위 (처음 쓸 때 만들어요) */
let shared: RelatedRank | undefined;
export const relatedRank: RelatedRank = Object.assign((a: string, b: string) => (shared ??= makeRelatedRank())(a, b), {
  known: (name: string) => (shared ??= makeRelatedRank()).known?.(name) ?? true,
  id: (name: string) => (shared ??= makeRelatedRank()).id!(name),
  next: (x: number) => (shared ??= makeRelatedRank()).next!(x),
});
