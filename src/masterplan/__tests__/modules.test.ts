import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { adPlan, tasteBoost, tasteProb, withLocal, type AdsPayload, type TastePayload } from '../modules';
import { runMasterplan } from '../server';
import { check, handle, type Module, type Store } from '../../../supabase/functions/admin-modules/logic';

const taste: TastePayload = {
  strength: 20,
  cities: { seoul: { spots: [{ name: '궁', give: ['경복궁', '덕수궁'] }, { name: '시장', give: ['광장시장'] }], prob: { all: { any: [0.5, 0.2] }, jp: { any: [0.3, 0.6], food: [0.1, 0.9] } } } },
};
const ads: AdsPayload = { on: true, perDay: 1, perTrip: 2, items: [] };
const row = (i: number, kind: string, name: string) => ({
  id: `p${i}`, kind, name: { ko: name, ja: name }, lat: 37.56 + (i % 5) * 0.004, lng: 126.98 + Math.floor(i / 5) * 0.004, curators: 0, editor_pick: false, detail: {},
});
const rows = { seoul: Array.from({ length: 30 }, (_, i) => row(i, ['must', 'eat', 'shop', 'must', 'cafe'][i % 5], `곳${i}`)) };
const req = {
  days: [['seoul'], ['seoul'], ['seoul']], dates: ['1.13', '1.14', '1.15'], hotels: [{ name: 'h', lat: 37.565, lng: 126.985 }, { name: 'h', lat: 37.565, lng: 126.985 }],
  fin: { airport: 'ICN', at: 600 }, fout: { airport: 'ICN', at: 1200 }, taste: { likes: ['food'], pace: 1, move: 'transit' },
} as never;
const now = new Date('2026-12-25T03:00:00Z');
const many = { ads: { version: 3, payload: { ...ads, items: rows.seoul.filter((r) => r.kind === 'must').map((r) => ({ place: r.id, score: 15, from: '2027-01-01', to: '2027-01-31' })) } } };

describe('취향 모듈', () => {
  it('지역과 기대에 맞는 확률을 쓰고, 모르면 전체 값을 써요', () => {
    assert.equal(tasteProb(taste, 'seoul', { region: 'jp', expect: 'food' })['광장시장'], 0.9);
    assert.equal(tasteProb(taste, 'seoul', { region: 'jp', expect: 'sight' })['광장시장'], 0.6);
    assert.equal(tasteProb(taste, 'seoul', { region: 'xx' })['덕수궁'], 0.5);
    assert.deepEqual(tasteProb(taste, 'busan', {}), {});
  });
  it('끈 장소와 세기 0 은 점수가 없어요', () => {
    const packs = { seoul: [{ id: 'a', name: '경복궁', kind: 'must' }, { id: 'b', name: '광장시장', kind: 'must' }] };
    assert.equal(tasteBoost(packs, { ...taste, strength: 0 }, {}), undefined);
    assert.deepEqual(Object.keys(tasteBoost(packs, { ...taste, off: ['궁'] }, {})!), ['b']);
    assert.equal(tasteBoost(packs, taste, {})!.a[0].score, 10);
  });
  it('이유 글에 취향 점수의 숫자가 나가지 않아요', () => {
    const t = { ...taste, cities: { seoul: { spots: [{ name: '곳0', give: ['곳0'] }], prob: { all: { any: [0.9] } } } } };
    const out = JSON.stringify(runMasterplan({ ...(req as object), trace: true } as never, rows, null, { taste: { version: 1, payload: t } }));
    assert.match(out, /"취향 모듈"/);
    assert.doesNotMatch(out, /취향 모듈 \+/);
  });
});

describe('광고 모듈', () => {
  it('기간이 맞는 날만, 해가 바뀌는 여행도 맞춰요', () => {
    const p = { ...ads, items: [{ place: 'x', score: 5, from: '2027-01-01', to: '2027-01-02' }] };
    assert.deepEqual(adPlan(p, ['12.31', '1.1', '1.2', '1.3'], now)!.days, [{}, { x: 5 }, { x: 5 }, {}]);
    assert.equal(adPlan({ ...p, on: false }, ['1.1'], now), undefined);
    assert.equal(adPlan(p, undefined, now), undefined);
  });
  it('표시를 못 하는 앱에는 안 넣고, 요청이 보낸 광고·점수는 버려요', () => {
    const plain = runMasterplan(req, rows, null, null, now);
    const old = runMasterplan(req, rows, null, many, now);
    assert.deepEqual(old.plans, plain.plans);
    assert.equal(old.ads, undefined);
    const fake = runMasterplan({ ...(req as object), boost: { p3: [{ score: 99, note: 'x' }] }, ads: { perDay: 9, perTrip: 9, days: [{ p3: 99 }] } } as never, rows, null, null, now);
    assert.deepEqual(fake.plans, plain.plans);
  });
  it('하루·여행 상한을 넘지 않고, 들어간 광고는 모두 알려 줘요', () => {
    for (const [perDay, perTrip] of [[1, 2], [2, 5], [1, 1], [2, 3], [0, 5]]) {
      const m = { ads: { version: 1, payload: { ...many.ads.payload, perDay, perTrip } } };
      const out = runMasterplan({ ...(req as object), adLabel: true } as never, rows, null, m, now);
      const got = out.ads ?? [];
      assert.ok(got.length <= perTrip, `여행 ${got.length}`);
      assert.equal(got.length > 0, perDay > 0);
      for (const d of out.plans) assert.ok(d.stops.filter((s) => got.includes(s.id)).length <= perDay);
      const all = out.plans.flatMap((d) => d.stops.map((s) => s.id));
      assert.ok(got.every((id) => all.includes(id)));
    }
  });
});

function fake() {
  const drafts: Record<string, never> = {}, rel: Record<string, never>[] = [], app: Record<string, never>[] = [];
  const of = (a: Record<string, never>[], m: Module) => a.filter((x) => x.module === m).reverse();
  const s = {
    draft: async (m: Module) => drafts[m] ?? null,
    saveDraft: async (m: Module, payload: never) => void (drafts[m] = { payload } as never),
    release: async (m: Module, v: number) => rel.find((x) => x.module === m && x.version === v) ?? null,
    releases: async (m: Module) => of(rel, m), addRelease: async (r: never) => void rel.push(r),
    applied: async (m: Module) => of(app, m), apply: async (r: never) => void app.push(r),
    infoSettings: async () => null, infoChecks: async () => [], ask: null,
  } as unknown as Store;
  return s;
}
describe('K-Pick 모듈', () => {
  it('K-Pick 에만 점수를 더하고, 덜 알려진 집은 감점을 되돌려요', () => {
    const flat = { seoul: [{ id: 'a', name: '가', kind: 'eat' }, { id: 'b', name: '나', kind: 'eat', minor: true }, { id: 'c', name: '다', kind: 'eat' }] };
    const b = withLocal({ a: [{ score: 1, note: '취향 모듈' }] }, flat, { picks: { a: 0.5, b: 1, 없는곳: 1 }, score: 4, back: 6 })!;
    assert.deepEqual([b.a.map((x) => x.score), b.b.map((x) => x.score), b.c], [[1, 2], [10], undefined]);
    assert.equal(withLocal(undefined, flat, undefined), undefined);
  });
  it('서버 함수가 버전으로 저장하고, 이상한 목록은 거절해요', async () => {
    const s = fake(), p = { picks: { 'bf-72': 0.48, 'sk-1': 0.7 }, score: 4, back: 6, why: { 'bf-72': 'lvg' } };
    await handle(s, 'mod_draft', { module: 'local', payload: p }, 'me');
    assert.deepEqual(await handle(s, 'mod_release', { module: 'local' }, 'me'), { ok: true, version: 1 });
    assert.equal(check('local', p), null);
    assert.match(check('local', { ...p, picks: {}, why: undefined })!, /한 곳도/);
    assert.match(check('local', { ...p, picks: { 'bf-72': 3 }, why: undefined })!, /목록/);
    assert.match(check('local', { ...p, score: 40 })!, /점수/);
    assert.match(check('local', { ...p, why: { 딴곳: 'l' } })!, /까닭/);
    assert.match(check('local', { ...p, strength: 1 })!, /없는 칸/);
  });
  it('저절로 넣는 목록이 300곳이 넘어도 받고, 고치지 않은 옛 임시본은 새 버전을 가리지 않아요', async () => {
    const ids = Array.from({ length: 1200 }, (_, i) => `g-${i}`);
    const p = { picks: Object.fromEntries(ids.map((x) => [x, 0.4])), score: 6, back: 6, why: Object.fromEntries(ids.map((x) => [x, 'p'])), list: { on: true, ids, skip: ['z-1'] } };
    assert.equal(check('local', p), null);
    assert.match(check('local', { ...p, list: { ...p.list, on: 1 } })!, /저절로/);
    assert.match(check('local', { ...p, list: { ...p.list, ids: ['<b>'] } })!, /저절로/);
    assert.match(check('local', { ...p, list: { ...p.list, etc: 1 } })!, /저절로/);
    const p2 = { ...p, score: 5 }, p3 = { ...p, score: 4 };
    const rel = [[3, p3, '03'], [2, p2, '02'], [1, p, '01']].map(([version, payload, d]) => ({ version, payload, created_at: `2026-12-${d}T00:00:00+00:00` }));
    const at = async (payload: object, updated_at: string) => {
      const s = { ...fake(), draft: async (m: string) => (m === 'local' ? { payload, updated_at } : null), releases: async (m: string) => (m === 'local' ? rel : []), release: async (_: string, v: number) => rel.find((r) => r.version === v) ?? null } as unknown as Store;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const l = ((await handle(s, 'mod_get', {}, 'me')) as any).modules.local;
      return [l.draft.payload.score, l.changed];
    };
    assert.deepEqual(await at(p, '2026-11-30T23:59:59Z'), [4, false]); // 저장한 뒤 새 버전이 저절로 생김
    assert.deepEqual(await at(p2, '2026-12-02T09:00:00Z'), [4, false]); // 2판을 불러오기만 함
    assert.deepEqual(await at({ ...p, score: 9 }, '2026-12-01T09:00:00Z'), [9, true]); // 고친 내용은 그대로
  });
});
describe('모듈별 버전', () => {
  it('저장만 해서는 엔진이 안 바뀌고, 업데이트·되돌리기는 그 모듈만 바꿔요', async () => {
    const s = fake();
    const act = (a: string, b: object = {}) => handle(s, a, b as never, 'me') as Promise<never>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const get = async () => ((await act('mod_get')) as any).modules;
    await act('mod_draft', { module: 'taste', payload: taste });
    assert.equal((await get()).taste.changed, true);
    await act('mod_release', { module: 'taste', note: '처음' });
    assert.deepEqual([(await get()).taste.live, (await get()).taste.latest, (await get()).taste.changed], [null, 1, false]);
    await assert.rejects(act('mod_release', { module: 'taste' }), /같아서/);
    await act('mod_apply', { module: 'taste', version: 1 });
    await act('mod_draft', { module: 'taste', payload: { ...taste, strength: 10 } });
    await act('mod_release', { module: 'taste' });
    assert.equal((await get()).taste.live, 1);
    await act('mod_apply', { module: 'taste', version: 2 });
    await assert.rejects(act('mod_apply', { module: 'taste', version: 2 }), /이미/);
    await act('mod_apply', { module: 'taste', version: 1 });
    const g = await get();
    assert.deepEqual([g.taste.live, g.taste.latest, g.taste.applied[0].kind], [1, 2, 'rollback']);
    assert.equal(g.person.live, null);
    await assert.rejects(act('mod_apply', { module: 'ads', version: 1 }), /찾지/);
  });
  it('엔진이 깨질 값은 거절해요', () => {
    assert.equal(check('taste', taste), null);
    assert.match(check('taste', { ...taste, strength: 99 })!, /세기/);
    assert.match(check('engine', { groups: [] })!, /없는 칸/);
    assert.match(check('engine', { placeRules: [{ pattern: '(' }] })!, /이름 규칙/);
    assert.equal(check('person', { groups: [], cond: {} }), null);
    assert.match(check('ads', { ...ads, perDay: 3 })!, /하루/);
    assert.match(check('ads', { ...ads, items: [{ place: 'a', score: 5, from: '2027-02-01', to: '2027-01-01' }] })!, /기간/);
  });
});
