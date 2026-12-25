/**
 * 서버 함수(supabase/functions/masterplan)용 묶음 진입점 (민 2026-12-21: 네이티브 앱은 일정 생성을 서버에서).
 * 앱(useTrip)과 같은 엔진·같은 입력을 쓰되, 장소는 서버 표에서 읽은 행을 그대로 받아요.
 * scripts/build-masterplan.sh 가 supabase/functions/masterplan/engine.js 로 묶어요 (엔진을 고치면 다시 묶어 올려요).
 */
import { parsePlace, type CityPlace } from '../lib/cityCore';
import { buildMasterPlans, type MasterInput, type MasterOut } from './index';
import { adPlan, tasteBoost, type AdsPayload, type BoostMap, type ModulePlace, type TastePayload } from './modules';
import { MEAL_PLACE, SNACK_PLACE } from './facts';
import { relatedRank } from './related';
import { checkTransport, type TransportInfo } from './transport';

/** 요청 본문: MasterInput 에서 함수(places·cityName·related)를 뺀 것 */
export type MasterRequest = Omit<MasterInput, 'places' | 'cityName' | 'related' | 'boost' | 'ads' | 'transport' | 'keep'> & {
  trace?: boolean;
  /** 앱이 "광고" 표시를 보여 줄 수 있어요. 이 값이 없는(옛) 앱에는 광고를 넣지 않아요 */
  adLabel?: boolean;
};
/** 서버만 읽는 모듈 (engine_modules_live). 개인화·엔진 규칙은 live 로 따로 와요 */
export interface LiveModules {
  taste?: { version: number; payload: TastePayload };
  ads?: { version: number; payload: AdsPayload };
  /** 정보 모듈: 교통정보 */
  info?: { version: number; payload: TransportInfo };
  /** 우리가 고른 곳: 한국인이 많이 가는 근거가 있는 집 (장소 id → 0~1) */
  local?: { version: number; payload: { picks: Record<string, number>; score: number; back: number } };
  person?: { version: number };
  engine?: { version: number };
}

export interface MasterResponse {
  plans: MasterOut['plans'];
  content: MasterOut['content'];
  geo: MasterOut['geo'];
  fallback?: string;
  trace?: MasterOut['trace'];
  /** 도시마다 쓴 장소 수 (0 이면 그 도시 자료가 없어요) */
  counts: Record<string, number>;
  /** 광고로 들어간 장소 id (앱이 "광고"라고 보여 줘요) */
  ads?: string[];
  /** 이 일정에 쓴 모듈 버전 */
  modules?: Record<string, number>;
}

/** 우리가 고른 곳의 점수를 취향 모듈 점수 옆에 더해요. "덜 알려진 곳" 감점은 되돌려요 */
function withLocal(b: BoostMap | undefined, flat: Record<string, ModulePlace[]>, m?: { picks: Record<string, number>; score: number; back: number }): BoostMap | undefined {
  if (!m) return b;
  const out: BoostMap = { ...b };
  for (const list of Object.values(flat))
    for (const p of list) {
      const v = m.picks[p.id];
      if (v) out[p.id] = [...(out[p.id] ?? []), { score: m.score * v + (p.minor ? m.back : 0), note: '우리가 고른 곳', ours: true }];
    }
  return out;
}

const NO_ROWS: unknown[] = [];
/** 식당으로 적힌 카페·빵집은 카페로 봐요 (점심·저녁 자리에 들어가지 않게) */
function asSnack(p: CityPlace): CityPlace {
  if (p.kind !== 'eat') return p;
  const t = (p.info?.desc?.ko ?? '').split(/(?<=요)\. ?/)[0];
  return SNACK_PLACE.test(t) && !MEAL_PLACE.test(t.replace(/식당가/g, '')) ? { ...p, kind: 'cafe' } : p;
}
const PARSED = new WeakMap<unknown[], CityPlace[]>();
/** 서버는 장소를 5분 동안 같은 목록으로 들고 있어서, 한 번 읽은 것을 다음 요청에서도 써요 */
function parsed(rows: unknown[]): CityPlace[] {
  let v = PARSED.get(rows);
  if (!v) PARSED.set(rows, (v = rows.map(parsePlace).filter((p): p is CityPlace => !!p).map(asSnack)));
  return v;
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
export function runMasterplan(req: MasterRequest, rows: Record<string, unknown[]>, live?: unknown, modules?: LiveModules | null, now = new Date()): MasterResponse {
  const packs: Record<string, CityPlace[]> = {};
  for (const [city, list] of Object.entries(rows)) packs[city] = parsed(Array.isArray(list) ? list : NO_ROWS);
  // 요청에 실려 온 점수·광고는 버려요 (서버 값만 써요)
  const { trace, adLabel, boost: _b, ads: _a, transport: _t, keep: _k, ...input } = req as MasterRequest & { boost?: unknown; ads?: unknown; transport?: unknown; keep?: unknown };
  // 모양이 이상한 교통정보는 안 쓰고 엔진에 든 값으로 짜요
  const transport = modules?.info && !checkTransport(modules.info.payload) ? modules.info.payload : undefined;
  const flat = Object.fromEntries(
    Object.entries(packs).map(([c, list]) => [c, list.map((p) => ({ id: p.id, name: p.name.ko, kind: p.kind, minor: p.minor }))]),
  );
  const out = buildMasterPlans({
    ...input,
    config: (live && typeof live === 'object' ? (live as MasterInput['config']) : undefined) ?? undefined,
    places: (city) => packs[city] ?? [],
    related: relatedRank,
    keep: true,
    transport,
    boost: withLocal(tasteBoost(flat, modules?.taste?.payload, input.taste), flat, modules?.local?.payload),
    ads: adLabel === true ? adPlan(modules?.ads?.payload, input.dates, now) : undefined,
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
    // 취향·광고 점수는 회사 안에서만 보는 값이라 이유 글에서 숫자를 빼요
    ...(trace ? { trace: out.trace.map((d) => ({ ...d, rows: d.rows.map((r) => ({ ...r, why: r.why.map((w) => w.replace(/^(취향 모듈|광고) .*$/, '$1')) })) })) } : {}),
    ...(out.ads?.length ? { ads: out.ads } : {}),
    ...(modules && Object.keys(modules).length ? { modules: Object.fromEntries(Object.entries(modules).map(([k, v]) => [k, v.version])) } : {}),
    counts: Object.fromEntries(Object.entries(packs).map(([c, p]) => [c, p.length])),
  };
}
