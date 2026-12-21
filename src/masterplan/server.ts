/**
 * 서버 함수(supabase/functions/masterplan)용 묶음 진입점 (민 2026-12-21: 네이티브 앱은 일정 생성을 서버에서).
 * 앱(useTrip)과 같은 엔진·같은 입력을 쓰되, 장소는 서버 표에서 읽은 행을 그대로 받아요.
 * scripts/build-masterplan.sh 가 supabase/functions/masterplan/engine.js 로 묶어요 (엔진을 고치면 다시 묶어 올려요).
 */
import { parsePlace, type CityPlace } from '../lib/cityCore';
import { buildMasterPlans, type MasterInput, type MasterOut } from './index';
import { relatedRank } from './related';

/** 요청 본문: MasterInput 에서 함수(places·cityName·related)를 뺀 것 */
export type MasterRequest = Omit<MasterInput, 'places' | 'cityName' | 'related'> & { trace?: boolean };

export interface MasterResponse {
  plans: MasterOut['plans'];
  content: MasterOut['content'];
  geo: MasterOut['geo'];
  fallback?: string;
  trace?: MasterOut['trace'];
  /** 도시마다 쓴 장소 수 (0 이면 그 도시 자료가 없어요) */
  counts: Record<string, number>;
}

/** 요청에 나온 도시 (중복 없이, 이상한 이름은 버려요) */
export function citiesOf(req: { days?: unknown }): string[] {
  const out = new Set<string>();
  if (Array.isArray(req.days))
    for (const d of req.days)
      if (Array.isArray(d)) for (const c of d) if (typeof c === 'string' && /^[a-z0-9_-]{1,40}$/.test(c)) out.add(c);
  return [...out];
}

/**
 * rows: 도시 id → places 표 행 (id,kind,name,lat,lng,curators,editor_pick,detail).
 * live: 관리자 사이트에서 공개한 규칙 값 (engine_config_live). 요청에 config 가 있어도 서버 값이 우선이에요.
 */
export function runMasterplan(req: MasterRequest, rows: Record<string, unknown[]>, live?: unknown): MasterResponse {
  const packs: Record<string, CityPlace[]> = {};
  for (const [city, list] of Object.entries(rows))
    packs[city] = (Array.isArray(list) ? list : []).map(parsePlace).filter((p): p is CityPlace => !!p);
  const { trace, ...input } = req;
  const out = buildMasterPlans({
    ...input,
    config: (live && typeof live === 'object' ? (live as MasterInput['config']) : undefined) ?? undefined,
    places: (city) => packs[city] ?? [],
    related: relatedRank,
  });
  // 앱은 받아 둔 도시 자료에서 카드 글·좌표를 찾지만, 서버 응답은 그것만으로 그릴 수 있게 일정에 나온 장소 것을 같이 실어요
  const byId = new Map<string, CityPlace>();
  for (const list of Object.values(packs)) for (const p of list) byId.set(p.id, p);
  const content = { ...out.content };
  const geo = { ...out.geo };
  for (const plan of out.plans)
    for (const s of plan.stops) {
      const p = byId.get(s.id);
      if (!p) continue;
      if (!content[s.id])
        content[s.id] = p.content ?? { name: p.name, note: { ja: '', ko: '' }, stamp: { ja: '', ko: '' }, stampColor: '#0b6e69' };
      if (!geo[s.id] && p.geo) geo[s.id] = p.geo;
    }
  return {
    plans: out.plans,
    content,
    geo,
    ...(out.fallback ? { fallback: out.fallback } : {}),
    ...(trace ? { trace: out.trace } : {}),
    counts: Object.fromEntries(Object.entries(packs).map(([c, p]) => [c, p.length])),
  };
}
