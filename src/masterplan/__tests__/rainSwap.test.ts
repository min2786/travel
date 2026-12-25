import assert from 'node:assert/strict';
import test from 'node:test';
import type { CityPlace } from '../../lib/cityCore';
import { rainSwap, type SwapStop } from '../rainSwap';
import { runMasterplan, type MasterRequest } from '../server';

const at = (dx: number): [number, number] => [126.98 + dx * 0.0113, 37.57];
const place = (id: string, kind: string, dx: number, hours?: string, name = id): CityPlace =>
  ({ id, kind, name: { ko: name, ja: name }, geo: at(dx), curators: 1, info: hours ? { hours: { ko: hours, ja: hours }, desc: { ko: '', ja: '' } } : undefined }) as unknown as CityPlace;
const places = [
  place('park', 'must', 0.5, undefined, '큰공원'),
  place('street', 'must', 1.2, undefined, '걷는거리'),
  place('museum', 'must', 0.6, '10:00~18:00', '첫박물관'),
  place('gallery', 'must', 1.1, '10:00~18:00', '둘미술관'),
  place('far', 'must', 30, '10:00~18:00', '먼박물관'),
  place('shut', 'must', 0.5, '19:00~22:00', '저녁만전시관'),
  place('lunch', 'eat', 0.8, '11:00~21:00', '점심집'),
];
const air = { park: 2, street: 2, museum: 0, gallery: 0, far: 0, shut: 0 };
const taste = { who: 'friends', expect: 'sight', likes: [], pace: 1, budget: 1, move: 'transit' } as never;
const day = (over: Partial<Record<string, Partial<SwapStop>>> = {}): SwapStop[] =>
  [
    { id: 'h0', kind: 'stay', at: 600, end: 600, geo: at(0), leg: { mode: 'walk', minutes: 9 } },
    { id: 'park', kind: 'must', at: 609, end: 690, leg: { mode: 'walk', minutes: 6 } },
    { id: 'lunch', kind: 'eat', at: 696, end: 756, leg: { mode: 'walk', minutes: 8 } },
    { id: 'street', kind: 'must', at: 764, end: 840, leg: { mode: 'walk', minutes: 20 } },
    { id: 'h1', kind: 'stay', at: 860, end: 860, geo: at(0) },
  ].map((s) => ({ ...s, ...over[s.id] })) as SwapStop[];
const run = (stops: SwapStop[], used: string[] = [], tags: { air?: Record<string, number> } = { air }) =>
  rainSwap({ packs: { seoul: places }, date: '03.31', taste, tags }, { stops, used });

test('비 오는 날: 밖에서 보는 곳만 가까운 실내로 바꾸고 밥집은 그대로', () => {
  const r = run(day());
  assert.deepEqual(r.outside, ['park', 'street']);
  assert.deepEqual(r.swaps.map((s) => s.from), ['park', 'street']);
  assert.deepEqual(new Set(r.swaps.map((s) => s.to)), new Set(['museum', 'gallery']));
  for (const s of r.swaps) assert.ok(s.stay >= 20 && s.hours?.close === 1080);
});

test('비 오는 날: 뒤 일정에 늦지 않아요', () => {
  const stops = day();
  const r = run(stops);
  const s = r.swaps.find((x) => x.from === 'park')!;
  const start = Math.max(600 + (r.legs[0]?.minutes ?? 9), s.hours?.open ?? 0);
  assert.ok(start + s.stay + (r.legs[1]?.minutes ?? 6) <= 697);
});

test('비 오는 날: 직접 넣은 곳 · 다녀온 곳은 안 바꿔요', () => {
  const r = run(day({ park: { keep: true } }));
  assert.deepEqual(r.outside, ['park', 'street']);
  assert.deepEqual(r.swaps.map((s) => s.from), ['street']);
});

test('비 오는 날: 다른 날에 있는 곳은 안 골라요, 알맞은 곳이 없으면 그대로', () => {
  const r = run(day(), ['museum', 'gallery']);
  assert.deepEqual(r.swaps, []);
  assert.equal(r.outside.length, 2);
});

test('비 오는 날: 오래 걷는 길은 탈것으로', () => {
  const r = run(day({ park: { keep: true }, street: { keep: true } }));
  assert.equal(r.swaps.length, 0);
  assert.equal(r.legs[0], null);
  const long = r.legs[3];
  if (long) assert.ok(long.mode !== 'walk' && long.minutes <= 20);
  assert.equal(r.walk[0], 43);
  assert.equal(r.walk[1], long ? 23 : 43);
});

test('비 오는 날: 실내·밖 태그가 없으면 아무것도 안 바꿔요', () => {
  const r = run(day(), [], {});
  assert.deepEqual([r.outside, r.swaps], [[], []]);
});

test('비 오는 날: 하루에 도시가 두 곳이면 있는 도시 안에서 바꾸고, 보낸 곳의 실내·밖을 알려 줘요', () => {
  const daegu = [
    { ...place('dpark', 'must', 0, undefined, '대구공원'), geo: [128.595, 35.87] },
    { ...place('dmuseum', 'must', 0, '10:00~20:00', '대구박물관'), geo: [128.597, 35.871] },
  ] as unknown as CityPlace[];
  const stops: SwapStop[] = [
    { id: 'park', kind: 'must', at: 600, end: 690, leg: { mode: 'train', minutes: 180 } },
    { id: 'dpark', kind: 'must', at: 870, end: 960 },
  ];
  const r = rainSwap({ packs: { seoul: places, daegu }, date: '03.31', taste, tags: { air: { ...air, dpark: 2, dmuseum: 0 } } }, { stops });
  assert.equal(r.swaps.find((s) => s.from === 'dpark')?.to, 'dmuseum');
  const seoul = r.swaps.find((s) => s.from === 'park');
  assert.ok(!seoul || ['museum', 'gallery'].includes(seoul.to));
  assert.deepEqual(r.air, { park: 2, dpark: 2 });
});

test('비 오는 날: 서버 요청으로 부르면 일정은 비우고 바꿀 곳만 줘요', () => {
  const rows = places.map((p) => ({ id: p.id, kind: p.kind, name: p.name, lat: p.geo![1], lng: p.geo![0], curators: 1, editor_pick: false, detail: { info: p.info } }));
  const req = { days: [['seoul']], dates: ['03.31'], taste, swap: { stops: day(), used: [] } } as unknown as MasterRequest;
  const r = runMasterplan(req, { seoul: rows }, null, { tags: { version: 2, payload: { air } } });
  assert.deepEqual(r.plans, []);
  assert.equal(r.swap?.swaps.length, 2);
  for (const s of r.swap!.swaps) assert.ok(r.content[s.to] && r.geo[s.to]);
  // 이상한 값이 와도 멈추지 않아요
  for (const swap of [{}, { stops: null }, { stops: [] }]) assert.deepEqual(runMasterplan({ ...req, swap } as unknown as MasterRequest, { seoul: rows }, null, { tags: { version: 2, payload: { air } } }).swap?.swaps, []);
});
