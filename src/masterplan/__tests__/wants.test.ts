import assert from 'node:assert/strict';
import test from 'node:test';
import { runMasterplan, type MasterRequest } from '../server';
import { avoidOf } from '../answers';
import { computeTimeline } from '../../engine/timeline';

const row = (id: string, kind: string, lat: number, lng: number) => ({ id, kind, name: { ko: id, ja: id }, lat, lng, curators: 1, detail: { info: { desc: { ko: '국수를 파는 곳이에요', ja: 'x' } } } });
const rows = { seoul: Array.from({ length: 60 }, (_, i) => row(`p${i}`, i % 3 === 0 ? 'eat' : i % 7 === 0 ? 'cafe' : 'must', 37.55 + (i % 8) * 0.004, 126.97 + (i % 9) * 0.004)) };
const base = { days: [['seoul'], ['seoul'], ['seoul']], dates: ['04.10', '04.11', '04.12'], hotels: [null, null], areas: {}, taste: { likes: [], pace: 1, budget: 1, move: 'transit', picks: [] }, seed: 'a' } as unknown as MasterRequest;
const run = (more: object) => runMasterplan({ ...base, ...more } as MasterRequest, rows);

test('wants 가 없으면 답에도 없어요', () => assert.equal(run({}).wants, undefined));

test('정해진 시각의 공연은 그날 그 시각에 들어가고 늦지 않아요', () => {
  const r = run({ wants: [{ key: 'c', name: '공연', city: 'seoul', lat: 37.52, lng: 127.12, day: 1, at: 1140, dur: 150 }] });
  assert.deepEqual(r.wants, { placed: ['c'], missed: [] });
  const s = r.plans[1].stops.find((x) => x.id === 'c')!;
  assert.equal(s.kind, 'fixed');
  assert.equal(s.fixedStart, 1140);
  assert.equal(s.stayMin, 150);
  assert.ok(r.content.c && r.geo.c);
  assert.ok(!JSON.stringify(computeTimeline(r.plans[1])).includes('missed_fixed'));
});

test('날을 정한 곳은 그날에, 겹치는 공연은 까닭과 함께 빼요', () => {
  const r = run({
    wants: [
      { key: 'd', id: 'p1', name: 'p1', city: 'seoul', day: 2 },
      { key: 'a', name: '하나', city: 'seoul', lat: 37.52, lng: 127.1, day: 1, at: 1140, dur: 120 },
      { key: 'b', name: '둘', city: 'seoul', lat: 37.55, lng: 126.9, day: 1, at: 1200, dur: 60 },
      { key: 'e', name: '어디', city: 'seoul' },
    ],
  });
  assert.ok(r.plans[2].stops.some((s) => s.id === 'p1'));
  assert.deepEqual(r.wants!.missed, [{ key: 'b', why: 'clash' }, { key: 'e', why: 'place' }]);
});

test('돼지고기만 못 먹으면 고기 전체 대신 돼지고기만 걸러요', () => {
  assert.deepEqual(avoidOf(['no:돼지고기'], ['meat'])!.avoid, ['pork']);
  assert.deepEqual(avoidOf(['no:돼지고기', 'diet:할랄'], ['meat', 'offal'])!.avoid.sort(), ['meat', 'offal', 'pork']);
  assert.equal(avoidOf(['visit_first'], ['meat']), undefined);
});

test('마지막 날 다른 도시의 공연 뒤에도 공항 마감은 그날 안이에요', () => {
  const H = { name: 'h', lat: 37.56, lng: 126.98, checkIn: 900, checkOut: 660 };
  const all = { ...rows, busan: Array.from({ length: 30 }, (_, i) => row(`b${i}`, i % 3 ? 'must' : 'eat', 35.15 + (i % 6) * 0.004, 129.1 + (i % 5) * 0.004)) };
  const go = (w: object, fout: object | null) =>
    runMasterplan({ ...base, days: [['seoul'], ['seoul'], ['busan']], hotels: [H, H], fout, wants: [{ key: 'w', name: 'w', city: 'busan', lat: 35.169, lng: 129.136, day: 2, ...w }] } as unknown as MasterRequest, all);
  for (const w of [{ at: 840, dur: 120 }, {}])
    for (const fout of [null, { airport: 'ICN' }]) {
      const r = go(w, fout);
      assert.deepEqual(r.wants!.placed, ['w']);
      assert.ok(r.plans[2].stops.at(-1)!.arriveBy! <= 1440);
    }
});

test('guess 가 붙은 비행기 시간은 모르는 것으로 봐서 마지막 날 저녁 공연을 빼지 않아요', () => {
  const show = [{ key: 'c', name: '공연', city: 'seoul', lat: 37.52, lng: 127.12, day: 2, at: 1140, dur: 120 }];
  const at = { airport: 'GMP', at: 1110 };
  assert.deepEqual(run({ wants: show, fout: at }).wants!.missed, [{ key: 'c', why: 'flight' }]);
  const r = run({ wants: show, fout: { ...at, guess: true } });
  assert.deepEqual(r.wants, { placed: ['c'], missed: [] });
  assert.ok(!JSON.stringify(r).includes('NaN') && !r.content.fly.note.ko.includes('18:30'));
  // 꼭 갈 곳이 없으면 guess 가 있어도 결과가 같아요
  assert.deepEqual(run({ fout: { ...at, guess: true } }).plans, run({ fout: at }).plans);
});
