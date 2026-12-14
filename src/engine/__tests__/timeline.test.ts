/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PLANS } from '../../data/gyeongju';
import { computeTimeline, dwellMinutes, fmt, hm, insertAfter, mustLeaveBy, removeStop } from '..';

const day1 = PLANS[0];
const day2 = PLANS[1];
const at = (tl: ReturnType<typeof computeTimeline>, id: string) => tl.stops.find((s) => s.stop.id === id)!;

test('hm / fmt', () => {
  assert.equal(hm('14:30'), 870);
  assert.equal(fmt(870), '14:30');
  assert.equal(fmt(hm('23:50') + 20), '00:10');
});

test('경주 1일차 예정 시각 계산', () => {
  const tl = computeTimeline(day1);
  assert.equal(fmt(at(tl, 'lug').arrive), '14:00');
  assert.equal(fmt(at(tl, 'bgs').start), '15:30');
  // 불국사는 17:00 마감에 딱 맞게 끝나서 "빠듯"
  assert.equal(at(tl, 'bgs').feasibility, 'tight');
  assert.equal(at(tl, 'cst').feasibility, 'ok');
  assert.ok(tl.stops.every((s) => s.deltaVsPlan === 0));
});

test('점심을 오래 먹으면 불국사가 마감 중에 걸리고, 뒤 일정이 밀려요', () => {
  const actuals = { ap: { arrivedAt: hm('12:00'), leftAt: hm('13:00') }, lug: { arrivedAt: hm('14:00'), leftAt: hm('14:10') }, lunch1: { arrivedAt: hm('14:15') } };
  const tl = computeTimeline(day1, actuals, { now: hm('15:30') });
  assert.equal(at(tl, 'lunch1').status, 'current');
  assert.equal(fmt(at(tl, 'bgs').arrive), '15:55');
  assert.equal(at(tl, 'bgs').deltaVsPlan, 25);
  assert.equal(at(tl, 'bgs').feasibility, 'tight');
  assert.deepEqual(at(tl, 'bgs').issues.map((i) => i.code), ['closes_during_stay']);
});

test('너무 늦으면 "무리" (문 닫음)', () => {
  const tl = computeTimeline(day1, { lunch1: { arrivedAt: hm('14:15') } }, { now: hm('16:40') });
  assert.equal(at(tl, 'bgs').feasibility, 'impossible');
  assert.equal(at(tl, 'bgs').issues[0].code, 'closed_on_arrival');
});

test('일찍 떠나면 앞당겨져요 (예정보다 빨라요)', () => {
  const tl = computeTimeline(day1, { lunch1: { arrivedAt: hm('14:15'), leftAt: hm('14:45') } });
  assert.equal(at(tl, 'bgs').deltaVsPlan, -20);
});

test('2일차: 버스까지 여유와 늦어도 떠나야 하는 시각', () => {
  const tl = computeTimeline(day2, { sh2: { arrivedAt: hm('10:00') } }, { now: hm('10:30') });
  // sh2 → 10 → lunch2 50 → 5 → bread 20 → 8 → bag 15 → 10 → bus 16:20
  assert.equal(fmt(mustLeaveBy(tl)!), fmt(hm('16:20') - (10 + 50 + 5 + 20 + 8 + 15 + 10)));
  assert.equal(tl.slackToNextFixed, hm('16:20') - at(tl, 'bus').arrive);
  // 공항 도착 17:20, 마감 17:30 → 빠듯
  assert.equal(at(tl, 'fly').feasibility, 'tight');
});

test('버스를 놓치면 "무리"', () => {
  const tl = computeTimeline(day2, { bag: { arrivedAt: hm('16:00') } }, { now: hm('16:15') });
  assert.equal(at(tl, 'bus').feasibility, 'impossible');
  assert.equal(at(tl, 'bus').issues[0].code, 'missed_fixed');
});

test('건너뛰기·들르기·삭제', () => {
  const skipped = computeTimeline(day1, { cst: { skipped: true } });
  assert.equal(at(skipped, 'cst').status, 'skipped');
  assert.ok(at(skipped, 'dinner').deltaVsPlan < 0);

  const withCafe = insertAfter(day1, 'bgs', { id: 'cafe', kind: 'eat', stayMin: 40 }, { mode: 'taxi', minutes: 15 });
  assert.deepEqual(withCafe.stops.map((s) => s.id).slice(3, 6), ['bgs', 'cafe', 'cst']);
  assert.equal(withCafe.stops[4].legToNext?.minutes, 25);
  assert.equal(day1.stops.length, 8, '원본은 그대로');

  const removed = removeStop(day1, 'cst');
  assert.equal(removed.stops.length, 7);
  assert.equal(removed.stops[3].legToNext?.mode, 'walk');
});

test('머문 시간', () => {
  assert.equal(dwellMinutes({ arrivedAt: hm('15:30') }, hm('16:05')), 35);
  assert.equal(dwellMinutes(undefined, hm('16:05')), 0);
});

test('지금 머무는 곳 다음 블록을 건너뛰어도 "지금" 기준으로 계산', () => {
  const tl = computeTimeline(day1, { bgs: { arrivedAt: hm('15:30'), leftAt: hm('16:00') }, cst: { skipped: true } }, { now: hm('17:00') });
  assert.equal(fmt(at(tl, 'dinner').arrive), '17:00');
});
