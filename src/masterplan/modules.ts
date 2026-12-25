/**
 * 취향 모듈 · 개인화 모듈 · K-Pick 모듈(우리가 고른 곳)을 장소마다의 점수 하나로 합쳐요 (민 2026-12-25 기본 가닥).
 * 값은 바깥에서 받아요. 여기에는 조사 숫자나 가게 목록을 적지 않아요.
 * 아무것도 안 넘기면 빈 표라서 일정은 지금과 같아요.
 */
export interface Boost {
  score: number;
  note: string;
  /** K-Pick (저녁 때까지 구경했고 가까우면 바로 가요) */
  ours?: boolean;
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
/** K-Pick 모듈: 장소 id → 한국인이 가는 근거의 세기 (0~1) */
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
  /** "덜 알려진 곳" 감점(weights.minor)을 K-Pick 에서는 이만큼 되돌려요 */
  minorBack: Record<string, [first: number, repeat: number]>;
  /** K-Pick 끼리 여행마다 순서를 섞는 폭. 몇 집만 되풀이해 나오지 않게 해요 */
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
    if (v != null) b.push({ score: mix + (w.local[p.kind]?.[k] ?? 0) * v + (p.minor ? (w.minorBack[p.kind]?.[k] ?? 0) : 0), note: 'K-Pick 모듈' });
    if (b.length) out[p.id] = b;
  }
  return out;
}

/** 취향 모듈에 담기는 내용 (engine_module_releases, module = 'taste') */
export interface TastePayload {
  /** 갈 확률 1 이 몇 점인지 */
  strength: number;
  /** 점수를 주지 않을 장소 (조사 장소 이름) */
  off?: string[];
  cities: Record<
    string,
    {
      /** 조사 장소 이름 → 점수를 받을 앱 장소 이름들 */
      spots: { name: string; give: string[] }[];
      /** 여행자 지역(all · jp · tw · zh · en) → 가장 기대하는 것(any · food · shop …) → 장소 순서대로 갈 확률 */
      prob: Record<string, Record<string, number[]>>;
    }
  >;
}
export interface TravelerHint {
  region?: string | null;
  expect?: string | null;
}

/** 이 여행자가 장소마다 갈 확률. 모르는 지역·선택이면 전체 값을 써요 */
export function tasteProb(p: TastePayload, city: string, t: TravelerHint): Record<string, number> {
  const c = p.cities?.[city];
  const by = c?.prob?.[t.region ?? 'all'] ?? c?.prob?.all;
  const row = by?.[t.expect ?? 'any'] ?? by?.any;
  const out: Record<string, number> = {};
  if (!c || !row) return out;
  const off = new Set(p.off ?? []);
  c.spots.forEach((s, i) => {
    if (off.has(s.name)) return;
    for (const n of s.give) out[n] = Math.max(out[n] ?? 0, row[i] ?? 0);
  });
  return out;
}

/** 취향 모듈의 점수를 도시마다 만들어요 */
export function tasteBoost(packs: Record<string, ModulePlace[]>, p: TastePayload | undefined, t: TravelerHint): BoostMap | undefined {
  if (!p?.strength) return undefined;
  const w: ModuleWeights = { taste: [p.strength, p.strength], local: {}, minorBack: {} };
  const out: BoostMap = {};
  for (const [city, places] of Object.entries(packs)) Object.assign(out, combineModules(places, { taste: { version: '', prob: tasteProb(p, city, t) } }, w));
  return out;
}

/** K-Pick 모듈에 담기는 내용 (module = 'local'): 장소 id → 0~1 */
export interface LocalPayload {
  picks: Record<string, number>;
  /** 1 이 몇 점인지 */
  score: number;
  /** "덜 알려진 곳" 감점을 되돌리는 점수 */
  back: number;
}

/** K-Pick 의 점수를 취향 모듈 점수 옆에 더해요. "덜 알려진 곳" 감점은 되돌려요 */
export function withLocal(b: BoostMap | undefined, flat: Record<string, ModulePlace[]>, m?: LocalPayload): BoostMap | undefined {
  if (!m) return b;
  const out: BoostMap = { ...b };
  for (const list of Object.values(flat))
    for (const p of list) {
      const v = m.picks[p.id];
      if (v) out[p.id] = [...(out[p.id] ?? []), { score: m.score * v + (p.minor ? m.back : 0), note: 'K-Pick 모듈', ours: true }];
    }
  return out;
}

/** 광고 모듈에 담기는 내용 (module = 'ads') */
export interface AdsPayload {
  on: boolean;
  perDay: number;
  perTrip: number;
  items: { place: string; name?: string; score: number; from: string; to: string; off?: boolean }[];
}
/** 날짜별로 점수를 받는 광고 장소. 하루·여행 전체 상한은 엔진이 지켜요 */
export interface AdPlan {
  perDay: number;
  perTrip: number;
  days: Record<string, number>[];
}

/** 여행 날짜('MM.DD')에 기간이 맞는 광고만 골라요. 해가 없어서 오늘 뒤로 가장 가까운 날로 봐요 */
export function adPlan(p: AdsPayload | undefined, dates: string[] | undefined, now: Date): AdPlan | undefined {
  if (!p?.on || !dates?.length || !p.perDay || !p.perTrip) return undefined;
  const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  const days = dates.map((d) => {
    const m = /^(\d{1,2})\.(\d{1,2})$/.exec(d ?? '');
    if (!m) return {};
    const md = `${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    const y = +today.slice(0, 4);
    // 이미 시작한 여행은 어제·그제 날짜일 수 있어요 (두 달 안쪽의 지난 날은 올해로 봐요)
    const iso = Date.parse(`${y}-${md}`) < Date.parse(today) - 60 * 864e5 ? `${y + 1}-${md}` : `${y}-${md}`;
    return Object.fromEntries(p.items.filter((x) => !x.off && x.from <= iso && iso <= x.to).map((x) => [x.place, x.score]));
  });
  return days.some((d) => Object.keys(d).length) ? { perDay: p.perDay, perTrip: p.perTrip, days } : undefined;
}
