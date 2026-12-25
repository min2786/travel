import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { handle, infoSync, type Module, type Store } from '../../../supabase/functions/admin-modules/logic';
import { askGov, AUTO, changes, checkTraffic, collect, due, isAuto, measure, merge, PLACES, Refused, SETTINGS, type Ask, type Check, type Settings, type Traffic } from '../../../supabase/functions/admin-modules/traffic';
import { checkTransport, DEFAULT_TRANSPORT, STOPS } from '../transport';

const T = DEFAULT_TRANSPORT as unknown as Traffic;
const wrap = (item: unknown) => ({ response: { header: { resultCode: '00', resultMsg: 'NORMAL SERVICE.' }, body: { items: item === '' ? '' : { item } } } });
const at = (m: number) => `20261228${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}00`;
/** 가짜 시간표 서버: 지금 값과 같은 시간이 나오게 편을 만들고, add 만큼 늦춰요 */
function gov(add: (from: string, to: string, train: boolean) => number | null = () => 0) {
  const calls: string[] = [];
  const codes = [{ citycode: 11, cityname: '서울특별시' }, { citycode: 21, cityname: '부산광역시' }, { citycode: 22, cityname: '대구광역시' }, { citycode: 37, cityname: '경상북도' }];
  const st: Record<string, string[]> = { 11: ['서울', '수서', '청량리'], 21: ['부산', '구포'], 22: ['동대구', '서대구'], 37: ['경주', '서경주', '김천(구미)'] };
  const ask: Ask = async (path, p) => {
    calls.push(path);
    if (path.endsWith('GetCtyCodeList')) return wrap(codes);
    if (path.endsWith('GetCtyAcctoTrainSttnList')) return wrap(st[p.cityCode].map((n) => ({ nodeid: 'T' + n, nodename: n })));
    if (path.endsWith('GetSuberbsBusTrminlList')) {
      const all = ['경주시외버스터미널', '동대구터미널', '부산종합버스터미널', '부산서부버스터미널', '해운대시외버스정류소', '김해공항', '외동(경주)'];
      return wrap(all.filter((n) => n.includes(p.terminalNm)).map((n) => ({ terminalId: 'B' + n, terminalNm: n })));
    }
    const train = path.startsWith('TrainInfo');
    const [a, b] = train ? [p.depPlaceId, p.arrPlaceId] : [p.depTerminalId, p.arrTerminalId];
    const who = Object.entries(PLACES).filter(([, v]) => v[1] && !!v[2] === train);
    const id = (x: string) => who.find(([, v]) => v[1]!.includes(x.slice(1)))?.[0] ?? '';
    const [from, to] = [id(a), id(b)];
    const h = T.hops.find((x) => x.from === from && x.to === to && (x.by === 'train') === train) ?? T.air.find((x) => x.to === to && isAuto(x))!;
    const more = add(from, to, train);
    if (more == null) return wrap('');
    const every = h.every ?? 60;
    const runs = [];
    for (let t = 360; t < 1320; t += every) runs.push(train ? { depplandtime: at(t), arrplandtime: at(t + h.ride + more), traingradename: 'KTX' } : { depPlandTime: at(t), arrPlandTime: at(t + h.ride + more), gradeNm: '일반' });
    if (train) runs.push({ depplandtime: at(500), arrplandtime: at(500 + h.ride + 180), traingradename: '무궁화호' });
    return wrap(runs);
  };
  return { ask, calls };
}
function box(ask: Ask | null, first: Traffic | null = T) {
  const rel: { module: Module; version: number; payload: Record<string, unknown>; note: string | null; created_by: string; created_at: string }[] = [];
  const app: { module: Module; version: number; kind: string; applied_by: string; applied_at: string }[] = [];
  const dr = new Map<string, { payload: Record<string, unknown>; updated_by: string; updated_at: string }>();
  const checks: Check[] = [];
  let set: Settings | null = null;
  let clock = Date.parse('2026-12-28T00:00:00Z');
  const s: Store = {
    draft: async (m) => dr.get(m) ?? null,
    saveDraft: async (m, p, by) => void dr.set(m, { payload: p as never, updated_by: by, updated_at: '' }),
    release: async (m, v) => rel.find((r) => r.module === m && r.version === v) ?? null,
    releases: async (m) => rel.filter((r) => r.module === m).sort((a, b) => b.version - a.version),
    addRelease: async (r) => void rel.push({ ...r, payload: r.payload as never, created_at: '' }),
    applied: async (m) => app.filter((a) => a.module === m).reverse(),
    apply: async (r) => void app.push({ ...r, applied_at: '' }),
    infoSettings: async () => set,
    saveInfoSettings: async (x) => void (set = x),
    infoChecks: async () => [...checks].reverse(),
    addInfoCheck: async (c) => void checks.push({ at: new Date(clock).toISOString(), ...c }),
    ask,
  } as Store;
  if (first) {
    rel.push({ module: 'info', version: 1, payload: first as never, note: null, created_by: 'x', created_at: '' });
    app.push({ module: 'info', version: 1, kind: 'update', applied_by: 'x', applied_at: '' });
    dr.set('info', { payload: first as never, updated_by: 'x', updated_at: '' });
  }
  return { s, rel, app, dr, checks, go: (by: string, days = 0) => ((clock += days * 864e5), infoSync(s, by, new Date(clock))), pick: (x: Settings) => (set = x) };
}

describe('정보 모듈: 시간표 받기', () => {
  it('서버와 엔진이 같은 이름표와 검사 규칙을 써요', () => {
    assert.deepEqual(Object.keys(PLACES).sort(), Object.keys(STOPS).sort());
    assert.equal(checkTraffic(T), null);
    for (const f of [(x: Traffic) => (x.hops[0].total = 0), (x: Traffic) => (x.hops[0].from = '없음'), (x: Traffic) => (x.air[0].ride = NaN), (x: Traffic) => (x.asOf = '어제'), (x: Traffic) => (x.air = []), (x: Traffic) => (x.local.seoul.taxi = [10]), (x: Traffic) => (x.local.daegu.busy[2][3] = 9)]) {
      const x = structuredClone(T);
      f(x);
      assert.ok(checkTraffic(x) && checkTransport(x), JSON.stringify(x).slice(0, 80));
    }
  });
  it('걸리는 시간: 낮에 아무 때나 와서 10분 준비하고 먼저 내리는 편', () => {
    const m = measure(Array.from({ length: 48 }, (_, i): [number, number] => [360 + i * 20, 60]))!;
    assert.deepEqual([m.ride, m.every, m.runs], [60, 19, 48]);
    assert.ok(m.total >= 75 && m.total <= 90, String(m.total));
    assert.equal(measure([]), null);
    assert.equal(measure([[1300, 60]]), null, '밤 편만 있으면 못 재요');
  });
  it('이름으로 역과 터미널을 찾고, 느린 열차는 빼고 계산해요', async () => {
    const g = gov();
    const got = await collect(g.ask, T, '2026-12-28');
    assert.deepEqual(got.fails, []);
    assert.equal(Object.keys(got.rows).length, [...T.hops, ...T.air].filter(isAuto).length);
    for (const h of T.hops) assert.equal(got.rows[`${h.from}>${h.to}:${h.by}`].ride, h.ride, h.from + h.to);
    assert.ok(g.calls.length < 60, `부른 수 ${g.calls.length}`);
    assert.deepEqual(merge(T, got).local, T.local, '시간표를 새로 받아도 도시 안 택시 시간은 그대로예요');
  });
  it('활용신청이 안 된 키는 이유를 알려 줘요. 키는 기록에 남지 않아요', async () => {
    for (const r of [new Response('<OpenAPI_ServiceResponse><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></OpenAPI_ServiceResponse>'), new Response('Forbidden', { status: 403 })]) {
      const ask = askGov('비밀열쇠', (async () => r.clone()) as typeof fetch);
      await assert.rejects(ask('TrainInfo/GetCtyCodeList', {}), Refused);
      const got = await collect(ask, T, '2026-12-28');
      assert.equal(Object.keys(got.rows).length, 0);
      assert.match(got.fails[0].why, /활용신청/);
      assert.ok(!JSON.stringify(got).includes('비밀열쇠'));
    }
  });
  it('연결 오류 글에 섞인 키도 기록에 안 남아요', async () => {
    const ask = askGov('비밀열쇠', (async (u: string) => {
      throw new TypeError(`error sending request for url (${decodeURIComponent(String(u))})`);
    }) as unknown as typeof fetch);
    await assert.rejects(ask('TrainInfo/GetCtyCodeList', {}), (e: Error) => !e.message.includes('비밀열쇠') && /답하지/.test(e.message));
  });
});

describe('정보 모듈: 자동 · 수동 업데이트', () => {
  /** 가짜 서버의 첫 값을 지금 버전으로 */
  const base = async () => {
    const b = box(gov().ask);
    const c = (await b.go('min'))!;
    const p = c.version ? (b.rel.find((r) => r.version === c.version)!.payload as unknown as Traffic) : T;
    return structuredClone(p);
  };
  it('그대로면 확인한 기록만 남기고 버전은 안 늘어요', async () => {
    const b = box(gov().ask, await base());
    const c = (await b.go(AUTO))!;
    assert.equal(c.result, 'same');
    assert.deepEqual([b.rel.length, b.app.length, b.checks.length], [1, 1, 1]);
  });
  it('조금 바뀌면 새 버전을 만들어 바로 넣고, 공항철도처럼 못 받는 값은 그대로 둬요', async () => {
    const first = await base();
    const b = box(gov((f, t) => (f === 'seoul' && t === 'busan' ? 12 : 0)).ask, first);
    const c = (await b.go(AUTO))!;
    assert.deepEqual([c.result, c.version, c.diff.length], ['applied', 2, 1]);
    assert.match(c.diff[0].name, /서울역 → 부산역/);
    assert.equal(b.app.at(-1)!.version, 2);
    const p = b.rel[1].payload as unknown as Traffic;
    assert.deepEqual(p.air.filter((x) => !isAuto(x)), first.air.filter((x) => !isAuto(x)));
    assert.equal(checkTransport(p), null, '엔진이 쓸 수 있는 모양');
    assert.deepEqual(b.dr.get('info')!.payload, p);
  });
  it('크게 바뀌거나, 못 받은 길이 있거나, 늘 묻기로 했거나, 손으로 눌렀으면 앱에 바로 안 넣어요', async () => {
    const first = await base();
    const far = (f: string, t: string) => (f === 'seoul' && t === 'busan' ? 45 : 0);
    const near = (f: string, t: string) => (f === 'seoul' && t === 'busan' ? 12 : 0);
    const a = box(gov(far).ask, first);
    assert.equal((await a.go(AUTO))!.result, 'new');
    const b = box(gov((f, t) => (t === 'gyeongju' && f === 'busan' ? null : near(f, t))).ask, first);
    const c = (await b.go(AUTO))!;
    assert.deepEqual([c.result, c.fails.length], ['new', 1]);
    const d = box(gov(near).ask, first);
    d.pick({ every: 'week', apply: 'ask' });
    assert.equal((await d.go(AUTO))!.result, 'new');
    const e = box(gov(near).ask, first);
    assert.equal((await e.go('min'))!.result, 'new');
    for (const x of [a, b, d, e]) assert.equal(x.app.length, 1);
  });
  it('같은 새 값을 또 받아도 버전이 늘지 않고, 고치던 임시본은 안 건드려요', async () => {
    const first = await base();
    const b = box(gov((f, t) => (f === 'seoul' && t === 'busan' ? 45 : 0)).ask, first);
    const mine = structuredClone(first);
    mine.air[0].total += 3;
    b.dr.set('info', { payload: mine as never, updated_by: 'min', updated_at: '' });
    await b.go('min');
    await b.go('min');
    assert.deepEqual(b.rel.map((r) => r.version), [1, 2]);
    assert.deepEqual(b.dr.get('info')!.payload, mine);
  });
  it('정한 때만 받아요: 매주 · 매달 · 끄기, 실패하면 다음 날 다시', async () => {
    const b = box(gov().ask, await base());
    assert.ok(await b.go(AUTO));
    assert.equal(await b.go(AUTO, 0.01), null, '바로 또 불러도 안 받아요');
    assert.equal(await b.go(AUTO, 3), null);
    assert.ok(await b.go(AUTO, 4));
    b.pick({ every: 'month', apply: 'small' });
    assert.equal(await b.go(AUTO, 7), null);
    assert.ok(await b.go(AUTO, 21));
    b.pick({ every: 'off', apply: 'small' });
    assert.equal(await b.go(AUTO, 60), null);
    assert.ok(await b.go('min'), '끄더라도 손으로는 받아요');
    const bad = { result: 'fail', at: '2026-12-27T00:00:00Z' } as Check;
    assert.equal(due(SETTINGS, [bad], new Date('2026-12-27T06:00:00Z')), false);
    assert.equal(due(SETTINGS, [bad], new Date('2026-12-28T00:00:00Z')), true);
  });
  it('키가 없거나 넣은 버전이 없으면 실패로 적고 아무것도 안 바꿔요', async () => {
    for (const b of [box(null), box(gov().ask, null)]) {
      const c = (await b.go('min'))!;
      assert.equal(c.result, 'fail');
      assert.ok(c.fails[0].why);
      assert.ok(b.rel.length <= 1 && b.app.length <= 1);
    }
  });
  it('관리자 화면 동작: 설정 저장, 이상한 값 거절, 지금 받기', async () => {
    const b = box(gov().ask, await base());
    await assert.rejects(handle(b.s, 'info_set', { every: '날마다', apply: 'small' }, 'min'));
    await handle(b.s, 'info_set', { every: 'month', apply: 'ask' }, 'min');
    await handle(b.s, 'info_sync', {}, 'min');
    const j = (await handle(b.s, 'mod_get', {}, 'min')) as { modules: Record<string, unknown>; info: { settings: Settings; checks: Check[] } };
    assert.ok(j.modules.info);
    assert.deepEqual(j.info.settings, { every: 'month', apply: 'ask' });
    assert.equal(j.info.checks[0].by, 'min');
    assert.deepEqual(changes(T, T), []);
  });
});
