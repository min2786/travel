/**
 * 취향 모듈 · 개인화 모듈 · 우리가 고른 곳을 장소마다의 점수 하나로 합쳐요 (민 2026-12-25 기본 가닥).
 * 값은 바깥에서 받아요. 여기에는 조사 숫자나 가게 목록을 적지 않아요.
 * 아무것도 안 넘기면 빈 표라서 일정은 지금과 같아요.
 */
export interface Boost {
  score: number;
  note: string;
}
export type BoostMap = Record<string, Boost[]>;

export interface ModulePlace {
  id: string;
  name: string;
  kind: string;
  minor?: boolean;
}
/** 취향 모듈: 이런 여행자가 보통 갈 확률 (장소 이름 → 0~1) */
export interface TasteModule {
  version: string;
  prob: Record<string, number>;
}
/** 개인화 모듈: 설문으로 안 이 사람의 사정 (행동 기록은 나중에) */
export interface PersonModule {
  /** 한국에 여러 번 온 사람인지. 모르면 처음 온 사람으로 봐요 */
  repeat?: boolean;
}
/** 우리가 고른 곳: 장소 id → 한국인이 가는 근거의 세기 (0~1) */
export interface LocalModule {
  version: string;
  picks: Record<string, number>;
  /** 여행마다 다른 글(여행 id 등). 같은 여행이면 늘 같은 일정이 나와요 */
  seed?: string;
}
export interface ModuleWeights {
  taste: [first: number, repeat: number];
  /** 종류마다 따로: 식당·카페는 바꿔도 아쉬움이 적고, 볼거리는 유명한 곳도 남겨야 해요 */
  local: Record<string, [first: number, repeat: number]>;
  /** "덜 알려진 곳" 감점(weights.minor)을 우리가 고른 곳에서는 이만큼 되돌려요 */
  minorBack: Record<string, [first: number, repeat: number]>;
  /** 우리가 고른 곳끼리 여행마다 순서를 섞는 폭. 몇 집만 되풀이해 나오지 않게 해요 */
  spread?: number;
}

/** 글 → 0~1 (같은 글이면 늘 같은 값) */
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function combineModules(
  places: ModulePlace[],
  m: { taste?: TasteModule; person?: PersonModule; local?: LocalModule },
  w: ModuleWeights,
): BoostMap {
  const k = m.person?.repeat ? 1 : 0;
  const out: BoostMap = {};
  for (const p of places) {
    const b: Boost[] = [];
    const pr = m.taste?.prob[p.name];
    if (pr) b.push({ score: w.taste[k] * pr, note: '취향 모듈' });
    const v = m.local?.picks[p.id];
    const mix = m.local?.seed && w.spread ? w.spread * (hash01(`${m.local.seed}:${p.id}`) * 2 - 1) : 0;
    if (v != null) b.push({ score: mix + (w.local[p.kind]?.[k] ?? 0) * v + (p.minor ? (w.minorBack[p.kind]?.[k] ?? 0) : 0), note: '우리가 고른 곳' });
    if (b.length) out[p.id] = b;
  }
  return out;
}
