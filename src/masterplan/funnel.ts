/**
 * 관리자 "이 손님이라면 어떻게 걸러질까요?" 칸 (민 2026-12-20).
 * 엔진과 같은 규칙(꼭 · 빼기 · 좋아함 · 고른 지역구)으로 장소가 몇 곳 남는지 단계별로 세요.
 */
import type { CityPlace } from '../lib/cityCore';
import { areaTier } from '../lib/districts';
import type { MasterConfig } from './config';
import { mtagsOf } from './day';
import { tagRule, type PickInput, type TagRule } from './profiles';

export interface FunnelRow {
  p: CityPlace;
  liked: string[];
  tier?: 'in' | 'near';
}
export interface Funnel {
  rule: TagRule;
  all: number;
  afterMust: number;
  afterNo: number;
  inArea: number;
  nearArea: number;
  /** 좋아함이 많이 맞는 순 (같으면 고른 구 → 옆 구 → 나머지) */
  ranked: FunnelRow[];
  /** 빠진 곳과 이유 */
  cut: { p: CityPlace; why: string }[];
}

export function tagFunnel(cfg: MasterConfig, t: PickInput, places: CityPlace[], city: string, areas?: string[]): Funnel {
  const rule = tagRule(cfg, t);
  const pool = places.filter((p) => ['must', 'eat', 'cafe', 'shop'].includes(p.kind));
  const cut: Funnel['cut'] = [];
  const m1 = pool.filter((p) => {
    const mt = mtagsOf(p);
    const miss = rule.must.filter((x) => !mt.includes(x));
    if (miss.length) cut.push({ p, why: `꼭: ${miss.join(',')} 없음` });
    return !miss.length;
  });
  const m2 = m1.filter((p) => {
    const mt = mtagsOf(p);
    const hit = rule.no.filter((x) => mt.includes(x));
    if (hit.length) cut.push({ p, why: `빼기: ${hit.join(',')}` });
    return !hit.length;
  });
  const rows: FunnelRow[] = m2.map((p) => ({
    p,
    liked: rule.like.filter((x) => mtagsOf(p).includes(x)),
    tier: areaTier(city, areas, p.geo),
  }));
  const tv = (r: FunnelRow) => (r.tier === 'in' ? 0 : r.tier === 'near' ? 1 : 2);
  rows.sort((a, b) => b.liked.length - a.liked.length || tv(a) - tv(b));
  return {
    rule,
    all: pool.length,
    afterMust: m1.length,
    afterNo: m2.length,
    inArea: rows.filter((r) => r.tier === 'in').length,
    nearArea: rows.filter((r) => r.tier === 'near').length,
    ranked: rows,
    cut,
  };
}

/** 태그마다 붙은 장소 수 */
export function tagCounts(places: CityPlace[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of places) for (const t of mtagsOf(p)) out[t] = (out[t] ?? 0) + 1;
  return out;
}
