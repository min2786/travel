/**
 * AI 추천 준비 (민 2026-12-17: 제안 5가지 중 3번 '의외의 한 곳'만 빼고 적용).
 *
 * 1. 행동 기억: 오래 머문 곳 · 금방 나온 곳 · 건너뛴 곳 · 뺀 곳 · 쉬기로 바꾼 곳 · 바꾼 곳 · 옮긴 곳을 짧게 모아 AI 요청에 같이 넣어요.
 * 2. 이유가 그 행동을 짚기: 요청에 behavior 를 넣고, ai-fill 이 이유 한 줄에서 그중 하나를 짚어요 (설정 언어 한 줄 그대로).
 * 4. 그 순간에 맞추기: 많이 걸은 오후 · 비 · 해 질 무렵 · 밤. AI 가 없는 지금은 이 규칙으로 추천 순서를 바꿔요.
 * 5. 장소 태그: 분위기 · 조용함 · 현지인 · 실내 · 앉을 곳 · 노을 같은 태그를 장소 자료에서 읽어요.
 *
 * 모두 계산만 해요 (화면 · 저장은 useTrip). 다시 짜는 범위는 그대로 "바뀐 날, 바뀐 자리부터"예요.
 */
import type { Actuals, DayPlan, StopKind, Timeline } from '../engine';
import { pickText, type Lang, type Localized } from '../i18n/lookup';

// ── 5. 장소 태그 ─────────────────────────────────────────────
export const PLACE_TAGS = [
  'indoor', // 실내
  'outdoor', // 야외
  'seated', // 앉아 쉴 수 있음
  'quiet', // 조용함
  'lively', // 북적이고 활기참
  'locals', // 현지인이 많음
  'view', // 전망
  'sunset', // 노을 보기 좋음
  'window', // 창가 자리
  'night', // 밤에 좋음
] as const;
export type PlaceTag = (typeof PLACE_TAGS)[number];

/** 서버 자료의 tags 를 읽어요. 모르는 값은 버려요 */
export function parseTags(x: unknown): PlaceTag[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const out = [...new Set(x.filter((t): t is PlaceTag => PLACE_TAGS.includes(t as PlaceTag)))];
  return out.length ? out : undefined;
}

/** 태그가 없는 장소는 종류로 짐작해요 (카페는 실내 · 앉을 곳) */
export function tagsOf(p: { cat: string; tags?: PlaceTag[] }): PlaceTag[] {
  if (p.tags?.length) return p.tags;
  if (p.cat === 'cafe') return ['indoor', 'seated'];
  if (p.cat === 'eat') return ['indoor', 'seated'];
  if (p.cat === 'shop') return ['indoor'];
  return [];
}

/** 태그 짧은 말 (추천 줄에 보여 줘요) */
const TAG_WORD: Record<PlaceTag, Localized & { en: string }> = {
  indoor: { ja: '屋内', ko: '실내', en: 'Indoors' },
  outdoor: { ja: '屋外', ko: '야외', en: 'Outdoors' },
  seated: { ja: '座って休める', ko: '앉아 쉬기 좋음', en: 'Seats to rest' },
  quiet: { ja: '静か', ko: '조용함', en: 'Quiet' },
  lively: { ja: 'にぎやか', ko: '활기참', en: 'Lively' },
  locals: { ja: '地元の人が多い', ko: '현지인 많음', en: 'Popular with locals' },
  view: { ja: '眺めがいい', ko: '전망 좋음', en: 'Great view' },
  sunset: { ja: '夕日が見える', ko: '노을 보임', en: 'Sunset view' },
  window: { ja: '窓際の席', ko: '창가 자리', en: 'Window seats' },
  night: { ja: '夜がきれい', ko: '밤에 좋음', en: 'Nice at night' },
};
/** 지금 때에 먼저 말할 태그 */
const MOMENT_FIRST: Record<MomentTag, PlaceTag[]> = {
  tired: ['seated', 'quiet'],
  rain: ['indoor'],
  golden: ['sunset', 'view'],
  night: ['night', 'view'],
};

/**
 * 추천 줄의 짧은 이유: 장소에 실제 태그가 있을 때만 (짐작한 태그는 말하지 않아요).
 * 지금 때에 맞는 태그를 먼저, 많아야 max 개. 예: "창가 자리 · 현지인 많음"
 */
export function tagLine(tags: PlaceTag[] | undefined, moment: MomentTag[], lang: Lang, max = 2): string {
  if (!tags?.length) return '';
  const first = moment.flatMap((m) => MOMENT_FIRST[m]).filter((t) => tags.includes(t));
  const order = [...new Set([...first, ...tags])].slice(0, max);
  return order.map((t) => pickText(TAG_WORD[t], lang)).join(' · ');
}

// ── 1. 행동 기억 ─────────────────────────────────────────────
/** 손보기 기록 (useTrip 이 남겨요) */
export interface Act {
  day: number;
  act: 'removed' | 'rested' | 'swapped' | 'moved';
  name: Localized;
  kind: StopKind;
  /** 바꾼 곳 이름 */
  to?: Localized;
}
export const MAX_ACTS = 30;

export type BehaviorAct = Act['act'] | 'long_stay' | 'short_stay' | 'skipped';
/** AI 에 넘기는 한 줄: 설정 언어 이름 하나만 */
export interface BehaviorNote {
  day: number;
  act: BehaviorAct;
  name: string;
  kind: StopKind;
  /** 머문 시간 (분): 오래 머문 곳 · 금방 나온 곳 */
  stayed?: number;
  /** 원래 계획한 시간 (분) */
  planned?: number;
  to?: string;
}

const nm = (l: Localized | undefined, lang: Lang) => (l ? pickText(l, lang) || l.ja : '');
/** 공항 · 숙소 · 고정 일정은 취향이 아니라서 빼요 */
const isTasteKind = (k: StopKind) => k === 'must' || k === 'eat' || k === 'cafe' || k === 'shop';

/**
 * 오래 머묾: 계획보다 20분 이상, 그리고 1.3배 이상 · 금방 나옴: 계획의 절반도 안 돼서 나옴.
 * 최근 날 · 뒤쪽 기록부터 많아야 max 줄.
 */
export function behaviorNotes(a: {
  plans: DayPlan[];
  actuals: Actuals[];
  acts: Act[];
  skipped: Record<string, true>;
  nameOf: (id: string) => Localized | undefined;
  lang: Lang;
  max?: number;
}): BehaviorNote[] {
  const out: BehaviorNote[] = [];
  a.plans.forEach((p, d) => {
    const ac = a.actuals[d] ?? {};
    for (const st of p.stops) {
      if (!isTasteKind(st.kind)) continue;
      const name = nm(a.nameOf(st.id), a.lang);
      if (!name) continue;
      if (a.skipped[`${d}-${st.id}`]) {
        out.push({ day: d, act: 'skipped', name, kind: st.kind });
        continue;
      }
      const x = ac[st.id];
      if (x?.arrivedAt === undefined || x.leftAt === undefined || st.stayMin <= 0) continue;
      const stayed = x.leftAt - x.arrivedAt;
      if (stayed >= st.stayMin + 20 && stayed >= st.stayMin * 1.3) out.push({ day: d, act: 'long_stay', name, kind: st.kind, stayed, planned: st.stayMin });
      else if (stayed < st.stayMin / 2) out.push({ day: d, act: 'short_stay', name, kind: st.kind, stayed, planned: st.stayMin });
    }
  });
  for (const x of a.acts) {
    out.push({ day: x.day, act: x.act, name: nm(x.name, a.lang), kind: x.kind, ...(x.to ? { to: nm(x.to, a.lang) } : {}) });
  }
  // 최근 날 먼저, 같은 날은 나중 기록 먼저 (손보기 기록은 이미 뒤쪽에 있어요)
  return out
    .map((x, i) => ({ x, i }))
    .sort((p, q) => q.x.day - p.x.day || q.i - p.i)
    .map((o) => o.x)
    .slice(0, a.max ?? 8);
}

// ── 4. 그 순간 ───────────────────────────────────────────────
export type MomentTag = 'tired' | 'rain' | 'golden' | 'night';

/** 오늘 지금까지 걸은 시간 (분): 지나간 구간의 걷기 */
export function walkedToday(tl: Timeline): number {
  let m = 0;
  for (const s of tl.stops) {
    if (s.status === 'done' && s.stop.legToNext?.mode === 'walk') m += s.stop.legToNext.minutes;
  }
  return m;
}

/**
 * 해 지는 시각 (분, 한국 시간). 날짜와 위경도로 근사해요 (몇 분 차이).
 * 기본 위치는 한국 가운데쯤: 서울 · 부산 · 대구 차이는 10분 안쪽이에요.
 */
export function sunsetMin(date: Date, lat = 36.3, lng = 127.8): number {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const n = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 864e5);
  const g = ((2 * Math.PI) / 365) * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const rad = (lat * Math.PI) / 180;
  const ha = Math.acos(Math.cos((90.833 * Math.PI) / 180) / (Math.cos(rad) * Math.cos(decl)) - Math.tan(rad) * Math.tan(decl));
  const utc = 720 - 4 * (lng - (ha * 180) / Math.PI) - eq;
  return Math.round(utc + 9 * 60);
}

/**
 * 지금 어떤 때인지:
 * - tired: 오후(13시 뒤)이고 오늘 90분 넘게 걸었어요 → 앉아 쉬는 곳
 * - rain: 비 (날씨는 아직 연결 전이라 값을 받을 때만)
 * - golden: 해 지기 60분 전부터 15분 뒤까지 → 노을 보이는 곳
 * - night: 해 지고 30분 뒤부터 → 밤에 좋은 곳
 */
export function momentOf(a: { now: number; walkedMin: number; sunset: number; rain?: boolean }): MomentTag[] {
  const t: MomentTag[] = [];
  if (a.now >= 13 * 60 && a.walkedMin >= 90) t.push('tired');
  if (a.rain) t.push('rain');
  if (a.now >= a.sunset - 60 && a.now <= a.sunset + 15) t.push('golden');
  else if (a.now > a.sunset + 30) t.push('night');
  return t;
}

/** 지금 때에 맞는 정도 (클수록 먼저) */
export function momentScore(p: { cat: string; tags?: PlaceTag[] }, m: MomentTag[]): number {
  const tg = new Set(tagsOf(p));
  let s = 0;
  if (m.includes('tired')) s += (tg.has('seated') ? 2 : 0) + (tg.has('quiet') ? 1 : 0);
  if (m.includes('rain')) s += tg.has('indoor') ? 3 : tg.has('outdoor') ? -3 : 0;
  if (m.includes('golden')) s += (tg.has('sunset') ? 3 : 0) + (tg.has('view') ? 1 : 0);
  if (m.includes('night')) s += (tg.has('night') ? 2 : 0) + (tg.has('view') ? 1 : 0);
  return s;
}

/** 취향 순서를 지키면서, 지금 때에 맞는 곳을 앞으로 (같은 점수는 원래 순서) */
export function byMoment<T extends { cat: string; tags?: PlaceTag[] }>(list: T[], m: MomentTag[]): T[] {
  if (!m.length) return list;
  return list
    .map((x, i) => ({ x, i, s: momentScore(x, m) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((o) => o.x);
}

// ── AI 요청 만들기 (ai-fill 입력) ────────────────────────────
export interface FillCandidate {
  id: string;
  name: Localized;
  kind: string;
  hours?: unknown;
  walkMin?: number;
  tags?: PlaceTag[];
}

/**
 * ai-fill 에 보낼 내용. 이름은 설정 언어 하나만 보내요 (글자 수 줄이기).
 * 다시 짜는 범위는 바뀐 날의 바뀐 자리부터라서, gap 도 그 안쪽 빈 시간만 넣어요.
 */
export function buildFillRequest(a: {
  lang: Lang;
  taste: unknown;
  gap: { day: number; fromName: string; toName: string; startMin: number; endMin: number };
  candidates: FillCandidate[];
  behavior: BehaviorNote[];
  moment: MomentTag[];
}) {
  return {
    lang: a.lang,
    taste: a.taste,
    gap: a.gap,
    moment: a.moment,
    behavior: a.behavior,
    candidates: a.candidates.map((c) => ({
      id: c.id,
      name: nm(c.name, a.lang),
      kind: c.kind,
      ...(c.hours ? { hours: c.hours } : {}),
      ...(c.walkMin !== undefined ? { walkMin: c.walkMin } : {}),
      tags: tagsOf({ cat: c.kind, tags: c.tags }),
    })),
  };
}
