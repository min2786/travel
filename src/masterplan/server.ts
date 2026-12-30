/**
 * 서버 함수(supabase/functions/masterplan)용 묶음 진입점 (민 2026-12-21: 네이티브 앱은 일정 생성을 서버에서).
 * 앱(useTrip)과 같은 엔진·같은 입력을 쓰되, 장소는 서버 표에서 읽은 행을 그대로 받아요.
 * scripts/build-masterplan.sh 가 supabase/functions/masterplan/engine.js 로 묶어요 (엔진을 고치면 다시 묶어 올려요).
 */
import { parsePlace, type CityPlace } from '../lib/cityCore';
import { buildMasterPlans, type MasterInput, type MasterOut } from './index';
import { adPlan, tasteBoost, withLocal, type AdsPayload, type LocalPayload, type TastePayload } from './modules';
import { FOOD_MORE } from './day';
import { SNACK_NAME, MEAL_PLACE, SNACK_PLACE } from './facts';
import { rainSwap, type SwapOut, type SwapReq } from './rainSwap';
import { relatedRank } from './related';
import type { TagInfo } from './placeTags';
import { checkTransport, type TransportInfo } from './transport';

/** 요청 본문: MasterInput 에서 함수(places·cityName·related)를 뺀 것 */
export type MasterRequest = Omit<MasterInput, 'places' | 'cityName' | 'related' | 'boost' | 'ads' | 'transport' | 'keep' | 'tags'> & {
  trace?: boolean;
  /** 앱이 "광고" 표시를 보여 줄 수 있어요. 이 값이 없는(옛) 앱에는 광고를 넣지 않아요 */
  adLabel?: boolean;
  /** 비 오는 날 바꾸기: 일정을 새로 짜지 않고, 보낸 하루에서 밖에서 보는 곳만 실내로 바꿔 줘요 (days 와 dates 는 그날 하나만) */
  swap?: SwapReq;
};
/** 서버만 읽는 모듈 (engine_modules_live). 개인화·엔진 규칙은 live 로 따로 와요 */
export interface LiveModules {
  taste?: { version: number; payload: TastePayload };
  ads?: { version: number; payload: AdsPayload };
  /** 정보 모듈: 교통정보 */
  info?: { version: number; payload: TransportInfo };
  /** K-Pick 모듈: 한국인이 많이 가는 근거가 있는 집 (장소 id → 0~1) */
  local?: { version: number; payload: LocalPayload };
  /** 장소 태그에서 일정에 쓰는 것 (메뉴 묶음, 대표 음식이 걸리는 못 먹는 것) */
  tags?: { version: number; payload: TagInfo };
  person?: { version: number };
  engine?: { version: number };
}

export interface MasterResponse {
  plans: MasterOut['plans'];
  content: MasterOut['content'];
  geo: MasterOut['geo'];
  fallback?: string;
  trace?: MasterOut['trace'];
  /** 살아보기마다 하루를 썼는지, 한 곳만 넣었는지, 못 넣었는지 */
  lives?: MasterOut['lives'];
  /** 도시마다 쓴 장소 수 (0 이면 그 도시 자료가 없어요) */
  counts: Record<string, number>;
  /** 꼭 갈 곳(wants)을 보냈을 때만: 넣은 것과 못 넣은 것 (앱이 보낸 key) */
  wants?: MasterOut['wants'];
  /** 광고로 들어간 장소 id (앱이 "광고"라고 보여 줘요) */
  ads?: string[];
  /** 이 일정에 쓴 모듈 버전 */
  modules?: Record<string, number>;
  /** 비 오는 날 바꾸기의 답 (swap 을 보냈을 때만. 이때 plans 는 비어 있어요) */
  swap?: SwapOut;
}

const NO_ROWS: unknown[] = [];
/** 식당으로 적힌 카페·빵집은 카페로 봐요 (점심·저녁 자리에 들어가지 않게) */
function asSnack(p: CityPlace): CityPlace {
  if (p.kind !== 'eat') return p;
  if (SNACK_NAME.test(p.name.ko)) return { ...p, kind: 'cafe' };
  const t = (p.info?.desc?.ko ?? '').split(/(?<=요)\. ?/)[0];
  return SNACK_PLACE.test(t) && !MEAL_PLACE.test(t.replace(/식당가/g, '')) ? { ...p, kind: 'cafe' } : p;
}
const contentOf = (p: CityPlace) => p.content ?? { name: p.name, note: { ja: '', ko: '' }, stamp: { ja: '', ko: '' }, stampColor: '#0b6e69' };
const PARSED = new WeakMap<unknown[], CityPlace[]>();
const WITH_SAMPLES = new WeakMap<unknown[], CityPlace[]>();
type SampleRow = { detail?: { sample?: unknown; hidden?: unknown } };
/**
 * 광고를 시험하는 예시 가게 (detail.sample + detail.hidden). 실제로 없는 가게라 숨겨 두고, 광고가 켜져 있을 때만 후보에 더해요.
 * 오늘의 광고로 뽑힌 날이 아니면 엔진이 빼요 (MasterInput.samples)
 */
function withSamples(rows: unknown[], plain: CityPlace[], ids: Set<string>): CityPlace[] {
  let v = WITH_SAMPLES.get(rows);
  if (!v) {
    const more = rows.flatMap((row) => {
      const r = row as SampleRow;
      const p = r?.detail?.sample === true ? parsePlace({ ...r, detail: { ...r.detail, hidden: false } }) : null;
      return p ? [p] : [];
    });
    WITH_SAMPLES.set(rows, (v = more.length ? [...plain, ...more] : plain));
  }
  for (const p of v.slice(plain.length)) ids.add(p.id);
  return v;
}
/** 서버는 장소를 5분 동안 같은 목록으로 들고 있어서, 한 번 읽은 것을 다음 요청에서도 써요 */
function parsed(rows: unknown[]): CityPlace[] {
  let v = PARSED.get(rows);
  if (!v) PARSED.set(rows, (v = rows.flatMap((row) => {
    if ((row as SampleRow)?.detail?.sample === true) return [];
    const p = parsePlace(row);
    if (!p) return [];
    const q = asSnack(p);
    const info = (row as { detail?: { info?: { summary?: unknown; desc?: { ko?: unknown } } } }).detail?.info;
    if (q.kind === 'eat' && info?.summary && typeof info.desc?.ko === 'string') FOOD_MORE.set(q, info.desc.ko);
    return [q];
  })));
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
  const { trace, adLabel, swap, boost: _b, ads: _a, transport: _t, keep: _k, tags: _g, ...input } = req as MasterRequest & { boost?: unknown; ads?: unknown; transport?: unknown; keep?: unknown; tags?: unknown };
  const adsToday = adLabel === true && !swap ? adPlan(modules?.ads?.payload, input.dates, now) : undefined;
  const samples = new Set<string>();
  if (adsToday) for (const city of Object.keys(packs)) if (Array.isArray(rows[city])) packs[city] = withSamples(rows[city], packs[city], samples);
  // 모양이 이상한 교통정보는 안 쓰고 엔진에 든 값으로 짜요
  const transport = modules?.info && !checkTransport(modules.info.payload) ? modules.info.payload : undefined;
  const flat = Object.fromEntries(
    Object.entries(packs).map(([c, list]) => [c, list.map((p) => ({ id: p.id, name: p.name.ko, kind: p.kind, minor: p.minor }))]),
  );
  const config = (live && typeof live === 'object' ? (live as MasterInput['config']) : undefined) ?? undefined;
  const tags = modules?.tags?.payload;
  const boost = withLocal(tasteBoost(flat, modules?.taste?.payload, input.taste), flat, modules?.local?.payload);
  const versions = modules && Object.keys(modules).length ? { modules: Object.fromEntries(Object.entries(modules).map(([k, v]) => [k, v.version])) } : {};
  const counts = Object.fromEntries(Object.entries(packs).map(([c, p]) => [c, p.length]));
  if (swap && typeof swap === 'object') {
    const places = Object.values(packs).flat();
    const done = rainSwap({ taste: input.taste, areas: input.areas, seed: input.seed, packs, date: input.dates?.[0], config, transport, tags, boost }, swap);
    const got = done.swaps.map((s) => places.find((p) => p.id === s.to)!);
    return {
      plans: [],
      content: Object.fromEntries(got.map((p) => [p.id, contentOf(p)])),
      geo: Object.fromEntries(got.filter((p) => p.geo).map((p) => [p.id, p.geo!])),
      swap: done,
      ...versions,
      counts,
    };
  }
  const out = buildMasterPlans({
    ...input,
    config,
    places: (city) => packs[city] ?? [],
    related: relatedRank,
    keep: true,
    transport,
    tags,
    boost,
    ads: adsToday,
    samples: samples.size ? samples : undefined,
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
        content[s.id] = contentOf(p);
      if (!geo[s.id] && p.geo) geo[s.id] = p.geo;
    }
  return {
    plans: out.plans,
    content,
    geo,
    ...(out.fallback ? { fallback: out.fallback } : {}),
    // 취향·K-Pick·광고 점수는 회사 안에서만 보는 값이라 이유 글에서 숫자를 빼요
    ...(trace ? { trace: out.trace.map((d) => ({ ...d, rows: d.rows.map((r) => ({ ...r, why: r.why.map((w) => w.replace(/^(취향 모듈|K-Pick 모듈|광고) .*$/, '$1')) })) })) } : {}),
    ...(out.ads?.length ? { ads: out.ads } : {}),
    ...(out.wishes ? { wishes: out.wishes } : {}),
    ...(out.wants ? { wants: out.wants } : {}),
    ...(out.lives ? { lives: out.lives } : {}),
    ...versions,
    counts,
  };
}
