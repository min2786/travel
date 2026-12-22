/**
 * 선택값별 행동 (민 2026-12-20): 기본 규칙 위에 "여행자 지역"과 "사용자가 고른 선택"의 효과를 겹쳐요.
 * 점수는 더하고, 머무는 시간 배수는 곱하고, 뺄 장소는 합쳐요. 어떤 선택이 얼마나 반영됐는지는 이유(why)로 남겨요.
 */
import type { Effect, MasterConfig } from './config';

export interface Source {
  key: string;
  fx: Effect;
}

export interface Layered {
  sources: Source[];
  stayMul: number;
  stopsDelta: number;
  exclude: RegExp[];
}

export interface PickInput {
  /** 여행자 지역 (jp · tw · en · zh). 없으면 지역 효과 없음 */
  region?: string | null;
  who?: string | null;
  expect?: string | null;
  likes?: string[];
  pace?: number;
  avoid?: string[];
  /** 직접 만든 선택지 id (앱에서 고른 것) */
  picks?: string[];
}

/** 이 여행에서 고른 선택 열쇠 (지역 → 누구와 → 기대 → 좋아함 → 속도 → 못 먹는 것 → 직접 만든 선택지) */
export function choiceKeys(t: PickInput): string[] {
  const keys: string[] = [];
  if (t.region) keys.push(`region:${t.region}`);
  if (t.who) keys.push(`who:${t.who}`);
  if (t.expect) keys.push(`expect:${t.expect}`);
  for (const l of t.likes ?? []) keys.push(`like:${l}`);
  if (t.pace != null) keys.push(`pace:${t.pace}`);
  for (const a of t.avoid ?? []) keys.push(`avoid:${a}`);
  for (const p of t.picks ?? []) keys.push(p);
  return keys;
}

/** 고른 선택들의 태그 조건을 합쳐요 (꼭·빼기는 합집합, 좋아함도 합집합) */
export interface TagRule {
  must: string[];
  no: string[];
  like: string[];
  /** 태그 → 그 조건을 넣은 선택 열쇠 (이유 표시용) */
  from: Record<string, string>;
}
export function tagRule(cfg: MasterConfig, t: PickInput): TagRule {
  const must = new Set<string>();
  const no = new Set<string>();
  const like = new Set<string>();
  const from: Record<string, string> = {};
  for (const k of choiceKeys(t)) {
    const c = cfg.cond?.[k];
    if (!c) continue;
    for (const x of c.must ?? []) (must.add(x), (from[x] ??= k));
    for (const x of c.no ?? []) (no.add(x), (from[x] ??= k));
    for (const x of c.like ?? []) (like.add(x), (from[x] ??= k));
  }
  return { must: [...must], no: [...no], like: [...like].filter((x) => !no.has(x)), from };
}

/** 이 여행에 적용되는 효과 목록 (지역 → 선택 순서) */
export function activeSources(cfg: MasterConfig, t: PickInput): Source[] {
  const out: Source[] = [];
  const reg = t.region ? cfg.profiles.regions[t.region] : undefined;
  if (reg) out.push({ key: `region:${t.region}`, fx: reg });
  const keys: string[] = [];
  if (t.who) keys.push(`who:${t.who}`);
  if (t.expect) keys.push(`expect:${t.expect}`);
  for (const l of t.likes ?? []) keys.push(`like:${l}`);
  if (t.pace != null) keys.push(`pace:${t.pace}`);
  for (const a of t.avoid ?? []) keys.push(`avoid:${a}`);
  for (const p of t.picks ?? []) keys.push(p);
  for (const k of keys) {
    const fx = cfg.profiles.choices[k];
    if (fx) out.push({ key: k, fx });
  }
  return out;
}

/** 규칙의 글 무늬를 한 번만 만들어 다시 써요 (장소마다 새로 만들면 장소가 많을 때 느려요) */
const rxCache = new Map<string, RegExp>();
export function rx(pattern: string): RegExp {
  let r = rxCache.get(pattern);
  if (!r) rxCache.set(pattern, (r = new RegExp(pattern)));
  return r;
}

export function layer(cfg: MasterConfig, t: PickInput): Layered {
  const sources = activeSources(cfg, t);
  let stayMul = 1;
  let stopsDelta = 0;
  const exclude: RegExp[] = [];
  for (const s of sources) {
    if (s.fx.stayMul) stayMul *= s.fx.stayMul;
    if (s.fx.stopsDelta) stopsDelta += s.fx.stopsDelta;
    for (const e of s.fx.exclude ?? []) exclude.push(new RegExp(e));
  }
  return { sources, stayMul, stopsDelta, exclude };
}

export const nameOf = (s: Source) => s.fx.label ?? s.key;

/** 선택값별 점수 합 (왜 그런지 이유와 함께) */
export function scoreFor(l: Layered, cat: string, name: string): { score: number; parts: string[] } {
  let score = 0;
  const parts: string[] = [];
  for (const s of l.sources) {
    const c = s.fx.cat?.[cat as 'see' | 'eat' | 'shop' | 'cafe'];
    if (c) {
      score += c;
      parts.push(`${nameOf(s)} ${c > 0 ? '+' : ''}${c}`);
    }
    for (const r of s.fx.rules ?? []) {
      if (rx(r.pattern).test(name)) {
        score += r.score;
        parts.push(`${nameOf(s)}: ${r.note ?? r.pattern} ${r.score > 0 ? '+' : ''}${r.score}`);
      }
    }
  }
  return { score, parts };
}
