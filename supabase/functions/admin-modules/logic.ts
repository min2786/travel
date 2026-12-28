/** 모듈별 버전: 고치기 → 새 버전으로 저장 → 엔진에 업데이트 · 되돌리기 (민 2026-12-25). DB 만 밖에서 받아서 따로 시험할 수 있어요 */
import { AUTO, checkTraffic, SETTINGS, sync, type Ask, type Check, type Settings, type Traffic } from './traffic.ts';

export const MODULES = ['person', 'taste', 'local', 'ads', 'info', 'engine'] as const;
export type Module = (typeof MODULES)[number];
const KEYS: Record<'person' | 'engine', string[]> = {
  person: ['groups', 'designs', 'cond', 'tags', 'profiles'],
  engine: ['weights', 'stay', 'stayRules', 'whoRules', 'placeRules', 'avoidRules', 'meals', 'pace', 'travel', 'airportMin', 'day', 'bags', 'search'],
};
// deno-lint-ignore no-explicit-any
type Any = any;
const isObj = (x: unknown): x is Record<string, Any> => !!x && typeof x === 'object' && !Array.isArray(x);
const regexOk = (x: unknown) => {
  try {
    new RegExp(String(x));
    return typeof x === 'string' && x.length <= 300;
  } catch {
    return false;
  }
};
const shapeOk = (o: unknown, depth = 0): boolean => {
  if (depth > 9) return false;
  if (typeof o === 'number') return Number.isFinite(o);
  if (Array.isArray(o)) return o.length <= 300 && o.every((x) => shapeOk(x, depth + 1));
  if (isObj(o)) return Object.values(o).every((x) => shapeOk(x, depth + 1));
  return true;
};
const between = (x: unknown, a: number, b: number) => typeof x === 'number' && x >= a && x <= b;
const day = (x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x));

/** 엔진이 깨지지 않게 모양을 검사해요. 괜찮으면 null */
export function check(module: Module, p: Any): string | null {
  if (!isObj(p)) return '내용의 모양이 올바르지 않아요';
  if (JSON.stringify(p).length > 200_000) return '내용이 너무 커요';
  // K-Pick 의 저절로 든 곳 목록은 300개가 넘어서 아래에서 따로 봐요
  if (!shapeOk(module === 'local' ? { ...p, list: null } : p)) return '숫자나 목록이 올바르지 않아요';
  if (module === 'info') return checkTraffic(p);
  if (module === 'taste') {
    if (!between(p.strength, 0, 40)) return '세기는 0에서 40 사이여야 해요';
    if (p.off !== undefined && !(Array.isArray(p.off) && p.off.every((x: unknown) => typeof x === 'string'))) return '끈 장소 목록이 올바르지 않아요';
    if (!isObj(p.cities)) return '도시별 취향 자료가 없어요';
    for (const c of Object.values(p.cities)) {
      if (!Array.isArray(c?.spots) || !c.spots.length || !isObj(c.prob?.all) || !Array.isArray(c.prob.all.any)) return '취향 자료의 모양이 올바르지 않아요';
      if (!c.spots.every((s: Any) => typeof s?.name === 'string' && Array.isArray(s.give))) return '취향 장소의 모양이 올바르지 않아요';
      for (const by of Object.values(c.prob) as Any[])
        for (const v of Object.values(by ?? {}) as Any[])
          if (!Array.isArray(v) || v.length !== c.spots.length || !v.every((x) => between(x, 0, 1))) return '취향 확률이 올바르지 않아요';
    }
    return null;
  }
  if (module === 'local') {
    for (const k of Object.keys(p)) if (!['picks', 'score', 'back', 'why', 'list'].includes(k)) return `이 모듈에 없는 칸이에요: ${k}`;
    if (!isObj(p.picks) || !Object.keys(p.picks).length) return 'K-Pick이 한 곳도 없어요';
    if (Object.keys(p.picks).length > 3000) return 'K-Pick은 3,000곳까지예요';
    if (!Object.entries(p.picks).every(([id, v]) => /^[\w-]{1,80}$/.test(id) && between(v, 0.01, 1))) return 'K-Pick 목록이 올바르지 않아요';
    if (!between(p.score, 0, 10) || !between(p.back, 0, 10)) return 'K-Pick 점수는 0에서 10 사이여야 해요';
    // 왜 뽑았는지 (화면에만 보여요). l 현지인 검색 · v 외지인 검색 · g 공무원 · m 국회의원 · p 여러 사람이 추천 · h 직접 넣음
    if (p.why !== undefined && !(isObj(p.why) && Object.entries(p.why).every(([id, w]) => id in p.picks && typeof w === 'string' && /^[lvgmph]{1,6}$/.test(w)))) return '뽑은 까닭이 올바르지 않아요';
    // 우리 리스트에서 저절로 넣기 (DB 의 engine_local_sync 가 읽고 써요): on 켜짐 · ids 저절로 든 곳 · skip 저절로 넣지 않을 곳
    const ids = (x: unknown) => Array.isArray(x) && x.length <= 6000 && x.every((id) => typeof id === 'string' && /^[\w-]{1,80}$/.test(id));
    if (p.list !== undefined && !(isObj(p.list) && Object.keys(p.list).every((k) => ['on', 'ids', 'skip'].includes(k)) && typeof p.list.on === 'boolean' && ids(p.list.ids) && ids(p.list.skip))) return '저절로 넣는 목록이 올바르지 않아요';
    return null;
  }
  if (module === 'ads') {
    if (typeof p.on !== 'boolean') return '광고 켜기 값이 없어요';
    if (!Number.isInteger(p.perDay) || !between(p.perDay, 0, 2)) return '하루 광고는 0에서 2곳까지예요';
    if (!Number.isInteger(p.perTrip) || !between(p.perTrip, 0, 5)) return '여행 전체 광고는 0에서 5곳까지예요';
    if (!Array.isArray(p.items)) return '광고 목록이 올바르지 않아요';
    const seen = new Set<string>();
    for (const x of p.items) {
      if (typeof x?.place !== 'string' || !x.place) return '광고할 장소를 골라 주세요';
      if (seen.has(x.place)) return `같은 장소가 두 번 있어요: ${x.name ?? x.place}`;
      seen.add(x.place);
      if (!between(x.score, 0, 15)) return '광고 세기는 0에서 15 사이여야 해요';
      if (!day(x.from) || !day(x.to) || x.from > x.to) return `광고 기간을 확인해 주세요: ${x.name ?? x.place}`;
    }
    return null;
  }
  for (const k of Object.keys(p)) if (!KEYS[module].includes(k)) return `이 모듈에 없는 칸이에요: ${k}`;
  if (p.bags !== undefined && !['hotel', 'carry', 'auto'].includes(p.bags)) return '짐 처리 값이 올바르지 않아요';
  for (const k of ['stayRules', 'placeRules', 'whoRules'])
    if (p[k] !== undefined && !(Array.isArray(p[k]) && p[k].every((r: Any) => regexOk(r?.pattern)))) return '이름 규칙의 글이 올바르지 않아요';
  if (p.avoidRules !== undefined && !Object.values(p.avoidRules ?? {}).every(regexOk)) return '못 먹는 것 글이 올바르지 않아요';
  for (const g of ['regions', 'choices']) {
    const m = p.profiles?.[g];
    if (m === undefined) continue;
    if (!isObj(m)) return '지역·선택 효과 모양이 올바르지 않아요';
    for (const fx of Object.values(m)) if (![...(fx?.rules ?? []).map((r: Any) => r?.pattern), ...(fx?.exclude ?? [])].every(regexOk)) return '선택 효과의 이름 규칙이 올바르지 않아요';
  }
  if (p.groups !== undefined && !(Array.isArray(p.groups) && p.groups.length <= 40)) return '질문 목록이 올바르지 않아요';
  return null;
}

/** jsonb 는 칸 순서를 바꿔 저장해서, 순서와 상관없이 같은지 봐요 */
export const canon = (x: Any): string =>
  Array.isArray(x) ? `[${x.map(canon).join()}]` : isObj(x) ? `{${Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + canon(x[k])).join()}}` : JSON.stringify(x) ?? 'null';

export interface Store {
  draft(m: Module): Promise<{ payload: Any; updated_by: string; updated_at: string } | null>;
  saveDraft(m: Module, payload: Any, by: string): Promise<void>;
  release(m: Module, version: number): Promise<{ payload: Any } | null>;
  releases(m: Module): Promise<{ version: number; note: string | null; created_by: string; created_at: string }[]>;
  addRelease(r: { module: Module; version: number; payload: Any; note: string | null; created_by: string }): Promise<void>;
  applied(m: Module): Promise<{ version: number; kind: string; applied_by: string; applied_at: string }[]>;
  apply(r: { module: Module; version: number; kind: 'update' | 'rollback'; applied_by: string }): Promise<void>;
  /** 정보 모듈: 얼마나 자주 받을지, 받은 기록 */
  infoSettings(): Promise<Settings | null>;
  saveInfoSettings(x: Settings, by: string): Promise<void>;
  infoChecks(): Promise<Check[]>;
  addInfoCheck(c: Omit<Check, 'at'>): Promise<void>;
  /** 정부 시간표에 묻는 함수. 키가 없으면 null */
  ask: Ask | null;
}
export class Bad extends Error {}

/** 교통정보를 새로 받아 지금 버전과 견줘요. 고치던 임시본이 따로 있으면 그대로 두고, 없으면 새 버전에 맞춰요 */
export const infoSync = (s: Store, by: string, now?: Date) =>
  sync(
    {
      settings: async () => (await s.infoSettings()) ?? SETTINGS,
      checks: () => s.infoChecks(),
      addCheck: (c) => s.addInfoCheck(c),
      live: async () => {
        const v = (await s.applied('info'))[0]?.version;
        const r = v ? await s.release('info', v) : null;
        return v && r ? { version: v, payload: r.payload as Traffic } : null;
      },
      release: async (payload, note, created_by) => {
        const top = (await s.releases('info'))[0]?.version ?? 0;
        const last = top ? (await s.release('info', top))?.payload : null;
        // 받을 때마다 같은 내용으로 버전이 늘지 않게, 아직 안 넣은 새 버전과 숫자가 같으면 그 버전을 써요
        if (last && canon({ ...last, asOf: '' }) === canon({ ...payload, asOf: '' })) return top;
        const d = await s.draft('info');
        await s.addRelease({ module: 'info', version: top + 1, payload, note, created_by });
        if (!d || (last && canon(d.payload) === canon(last))) await s.saveDraft('info', payload, created_by);
        return top + 1;
      },
      apply: async (version, applied_by) => {
        if ((await s.applied('info'))[0]?.version !== version) await s.apply({ module: 'info', version, kind: 'update', applied_by });
      },
      ask: s.ask,
    },
    by,
    now,
  );
export { AUTO };

/** 저절로 생긴 K-Pick 새 버전이 있을 때, 고치지 않은 옛 임시본이 화면을 가리지 않게 해요.
    임시본이 저장되기 바로 앞뒤의 버전과 같으면 고친 게 없는 것이라 가장 새 버전을 보여 줘요. 고친 내용이 있으면 그대로 둬요 */
async function untouched(s: Store, m: Module, d: { payload: Any; updated_at: string }, rel: { version: number; created_at: string }[]) {
  const at = Date.parse(d.updated_at);
  const near = [rel.filter((r) => Date.parse(r.created_at) >= at).at(-1), rel.find((r) => Date.parse(r.created_at) < at)];
  for (const r of near) if (r && canon((await s.release(m, r.version))?.payload) === canon(d.payload)) return true;
  return false;
}

export async function handle(s: Store, action: string, b: Record<string, Any>, actor: string): Promise<unknown> {
  if (action === 'mod_get') {
    const one = async (m: Module) => {
      const [saved, releases, applied] = await Promise.all([s.draft(m), s.releases(m), s.applied(m)]);
      const top = releases[0]?.version ?? null;
      const live = applied[0]?.version ?? null;
      const latest = top ? (await s.release(m, top))?.payload : null;
      const old = m === 'local' && !!saved && !!top && canon(saved.payload) !== canon(latest) && (await untouched(s, m, saved, releases));
      const draft = old ? { ...saved!, payload: latest } : saved;
      const now = !live ? null : live === top ? latest : (await s.release(m, live))?.payload; // 앱에 들어간 내용 (고친 뒤와 견줘요)
      return [m, { draft, releases, applied, live, now, latest: top, changed: !!draft && canon(draft.payload) !== canon(latest) }];
    };
    const [modules, settings, checks] = await Promise.all([Promise.all(MODULES.map(one)), s.infoSettings(), s.infoChecks()]);
    return { modules: Object.fromEntries(modules), info: { settings: settings ?? SETTINGS, checks } };
  }
  if (action === 'info_set') {
    const x = { every: b.every, apply: b.apply } as Settings;
    if (!['week', 'month', 'off'].includes(x.every) || !['small', 'ask'].includes(x.apply)) throw new Bad('자동 업데이트 설정을 확인해 주세요');
    await s.saveInfoSettings(x, actor);
    return { ok: true };
  }
  if (action === 'info_sync') return { ok: true, check: await infoSync(s, actor) };
  const m = b.module as Module;
  if (!MODULES.includes(m)) throw new Bad('모듈을 확인해 주세요');
  if (action === 'mod_draft') {
    const bad = check(m, b.payload);
    if (bad) throw new Bad(bad);
    await s.saveDraft(m, b.payload, actor);
    const top = (await s.releases(m))[0]?.version;
    return { ok: true, changed: !top || canon(b.payload) !== canon((await s.release(m, top))?.payload) };
  }
  if (action === 'mod_release') {
    const d = await s.draft(m);
    if (!d) throw new Bad('저장할 내용이 없어요');
    const bad = check(m, d.payload);
    if (bad) throw new Bad(bad);
    const top = (await s.releases(m))[0]?.version ?? 0;
    if (top && canon((await s.release(m, top))?.payload) === canon(d.payload)) throw new Bad('가장 새 버전과 같아서 저장할 게 없어요');
    await s.addRelease({ module: m, version: top + 1, payload: d.payload, note: String(b.note ?? '').trim().slice(0, 500) || null, created_by: actor });
    return { ok: true, version: top + 1 };
  }
  const v = Number(b.version);
  const r = Number.isInteger(v) && v > 0 ? await s.release(m, v) : null;
  if (!r) throw new Bad('그 버전을 찾지 못했어요');
  if (action === 'mod_apply') {
    const live = (await s.applied(m))[0]?.version ?? 0;
    if (live === v) throw new Bad('이미 엔진에 들어가 있는 버전이에요');
    const bad = check(m, r.payload);
    if (bad) throw new Bad(bad);
    await s.apply({ module: m, version: v, kind: v < live ? 'rollback' : 'update', applied_by: actor });
    return { ok: true, version: v };
  }
  if (action === 'mod_load') {
    await s.saveDraft(m, r.payload, actor);
    return { ok: true, payload: r.payload };
  }
  throw new Bad('unknown action');
}
