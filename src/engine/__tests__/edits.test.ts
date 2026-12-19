/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hm, type DayPlan } from '..';
import { applyEdits, checkMove, editKey, editScope, mergeOrder, movedIds, noEdits, reorder, restId } from '../../trip/edits';

const leg = (minutes: number) => ({ mode: 'walk' as const, minutes });
// 숙소 → 카페 → 전망대(18시 닫음) → 식당 → 숙소
const day: DayPlan = {
  day: 0,
  startAt: hm('10:00'),
  stops: [
    { id: 'h1', kind: 'stay', stayMin: 0, legToNext: leg(10) },
    { id: 'cafe', kind: 'cafe', stayMin: 60, legToNext: leg(20) },
    { id: 'view', kind: 'must', stayMin: 90, hours: { close: hm('18:00') }, legToNext: leg(15) },
    { id: 'eat', kind: 'eat', stayMin: 60, legToNext: leg(10) },
    { id: 'h2', kind: 'stay', stayMin: 0 },
  ],
};
const ids = (p: DayPlan) => p.stops.map((x) => x.id);

test('순서를 바꿔도 이동 구간은 자리를 따라가요', () => {
  const q = reorder(day, ['h1', 'view', 'cafe', 'eat', 'h2']);
  assert.deepEqual(ids(q), ['h1', 'view', 'cafe', 'eat', 'h2']);
  assert.deepEqual(q.stops.map((x) => x.legToNext?.minutes), [10, 20, 15, 10, undefined]);
  assert.equal(reorder(day, ids(day)), day);
});

test('저장된 순서: 쉬기 자리는 원래 id 로, 새 일정은 앞 일정 뒤로', () => {
  const p: DayPlan = { ...day, stops: [day.stops[0], { ...day.stops[1], id: restId('cafe') }, { ...day.stops[1], id: 'new' }, ...day.stops.slice(2)] };
  const out = mergeOrder(p, ['h1', 'view', 'rest-cafe', 'eat', 'h2', 'gone']);
  assert.deepEqual(out, ['h1', 'view', 'cafe', 'new', 'eat', 'h2'].map((x) => (x === 'cafe' ? 'rest-cafe' : x)).filter((x) => x !== 'cafe'));
});

test('지우기 · 쉬기 · 순서가 그날에만 적용돼요', () => {
  const e = noEdits();
  e.removed[editKey(0, 'eat')] = true;
  e.rested[editKey(0, 'cafe')] = true;
  e.order['0'] = ['h1', 'view', 'cafe', 'eat', 'h2'];
  const [a, b] = applyEdits([day, { ...day, day: 1 }], e);
  assert.deepEqual(ids(a), ['h1', 'view', 'rest-cafe', 'h2']);
  assert.deepEqual(ids(b), ids(day));
});

test('옮기기 검사: 잠긴 자리 · 문 닫는 시간 · 밀리는 일정 수', () => {
  assert.equal(checkMove(day, undefined, undefined, 'h1', 2).why, 'locked');
  assert.equal(checkMove(day, undefined, undefined, 'cafe', 4).why, 'locked'); // 숙소 뒤로 밀어내면 안 돼요
  const ok = checkMove(day, undefined, undefined, 'eat', 1);
  assert.equal(ok.ok, true);
  assert.ok(ok.shifted > 0);
  // 전망대를 늦게 보내면 입장 마감(16시)이 지나서 못 옮겨요
  const late: DayPlan = { ...day, startAt: hm('14:00'), stops: day.stops.map((x) => (x.id === 'view' ? { ...x, hours: { close: hm('18:00'), lastEntry: hm('16:00') } } : x)) };
  const bad = checkMove(late, undefined, undefined, 'view', 3);
  assert.equal(bad.ok, false);
  assert.equal(bad.why, 'time');
  assert.equal(bad.bad?.id, 'view');
});

test('이미 다녀온 자리 앞으로는 못 옮겨요', () => {
  const a = { h1: { arrivedAt: hm('10:00'), leftAt: hm('10:00') }, cafe: { arrivedAt: hm('10:10') } };
  assert.equal(checkMove(day, a, hm('10:30'), 'eat', 1).why, 'past');
  assert.equal(checkMove(day, a, hm('10:30'), 'eat', 2).ok, true);
});

test('다시 짤 범위: 그날, 처음 달라진 자리부터', () => {
  assert.equal(editScope(day, day), -1);
  assert.equal(editScope(day, reorder(day, movedIds(day, 'eat', 2))), 2);
  assert.equal(editScope(day, { ...day, stops: day.stops.filter((x) => x.id !== 'view') }), 2);
});
