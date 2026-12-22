/**
 * 연관 관광지 순위 (한국관광공사 · 티맵 내비 이동 데이터).
 * "경복궁 다음에 북촌한옥마을로 가는 사람이 많다" 같은 한국인이 실제로 이어서 가는 순서를 일정 점수에 써요.
 * 장소 이름으로 맞춰요 (이름이 다르면 점수를 못 받을 뿐 일정은 그대로 나와요).
 */
import { RELATED_GRAPH, RELATED_NAMES } from '../data/relatedSpots';

/** 두 장소 이름을 받아 연관 순위(1이 가장 강함)를 돌려줘요. 연관이 없으면 undefined */
export type RelatedRank = (a: string, b: string) => number | undefined;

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
      for (const [k, i] of idx) {
        if (k.length >= 4 && edges.has(i) && (k.includes(n) || n.includes(k))) {
          r = i;
          break;
        }
      }
    }
    cache.set(n, r);
    return r;
  };
  return (a, b) => {
    const x = find(a);
    const y = find(b);
    if (x === undefined || y === undefined || x === y) return undefined;
    return edges.get(x)?.get(y);
  };
}

/** 기본 연관 순위 (처음 쓸 때 만들어요) */
let shared: RelatedRank | undefined;
export const relatedRank: RelatedRank = (a, b) => (shared ??= makeRelatedRank())(a, b);
