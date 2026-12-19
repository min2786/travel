/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PLANS } from '../../data/daegu';
import { computeTimeline, dwellMinutes, fmt, hm, insertAfter, mustLeaveBy, removeStop } from '..';

const day1 = PLANS[0];
const day2 = PLANS[1];
const at = (tl: ReturnType<typeof computeTimeline>, id: string) => tl.stops.find((s) => s.stop.id === id)!;
const morning = { ap: { arrivedAt: hm('12:00'), leftAt: hm('12:50') }, lug: { arrivedAt: hm('13:10'), leftAt: hm('13:20') } };

test('hm / fmt', () => {
  assert.equal(hm('14:30'), 870);
  assert.equal(fmt(870), '14:30');
  assert.equal(fmt(hm('23:50') + 20), '00:10');
});

test('대구 1일차 예정 시각 계산', () => {
  const tl = computeTimeline(day1);
  assert.equal(fmt(at(tl, 'lug').arrive), '13:10');
  assert.equal(fmt(at(tl, 'apsan').start), '16:55');
  assert.equal(at(tl, 'apsan').feasibility, 'ok');
  assert.equal(fmt(at(tl, 'h1').arrive), '20:55');
  assert.ok(tl.stops.every((s) => s.deltaVsPlan === 0));
});

test('점심을 오래 먹으면 뒤 일정이 밀리고 케이블카가 빠듯해져요', () => {
  const tl = computeTimeline(day1, { ...morning, lunch1: { arrivedAt: hm('13:30') } }, { now: hm('15:30') });
  assert.equal(at(tl, 'lunch1').status, 'current');
  assert.equal(at(tl, 'kundae').deltaVsPlan, 60);
  assert.equal(fmt(at(tl, 'apsan').arrive), '17:55');
  assert.equal(at(tl, 'apsan').feasibility, 'tight');
  assert.deepEqual(at(tl, 'apsan').issues.map((i) => i.code), ['closes_during_stay']);
});

test('너무 늦으면 "무리" (문 닫음 + 매표 마감)', () => {
  const tl = computeTimeline(day1, { ...morning, lunch1: { arrivedAt: hm('13:30') } }, { now: hm('16:40') });
  assert.equal(at(tl, 'apsan').feasibility, 'impossible');
  assert.deepEqual(at(tl, 'apsan').issues.map((i) => i.code), ['closed_on_arrival', 'last_entry_passed']);
});

test('일찍 떠나면 앞당겨져요 (예정보다 빨라요)', () => {
  const tl = computeTimeline(day1, { ...morning, lunch1: { arrivedAt: hm('13:30'), leftAt: hm('14:00') } });
  assert.equal(at(tl, 'kundae').deltaVsPlan, -30);
});

test('2일차: 늦어도 떠나야 하는 시각과 공항 도착 여유', () => {
  const tl = computeTimeline(day2, { seomun: { arrivedAt: hm('10:00') } }, { now: hm('10:30') });
  // 공항 16:30 까지 ← 이동·체류 합계 240분
  assert.equal(fmt(mustLeaveBy(tl)!), '12:30');
  assert.equal(tl.slackToNextFixed, 90);
  assert.equal(at(tl, 'fly').feasibility, 'ok');
});

test('공항에 늦으면 빠듯 → 무리', () => {
  const tight = computeTimeline(day2, { bag: { arrivedAt: hm('15:50') } }, { now: hm('15:55') });
  assert.equal(at(tight, 'fly').feasibility, 'tight');
  const late = computeTimeline(day2, { bag: { arrivedAt: hm('16:00') } }, { now: hm('16:20') });
  assert.equal(at(late, 'fly').feasibility, 'impossible');
  assert.equal(at(late, 'fly').issues[0].code, 'late_for_deadline');
});

test('건너뛰기·들르기·삭제', () => {
  const skipped = computeTimeline(day1, { kgs: { skipped: true } });
  assert.equal(at(skipped, 'kgs').status, 'skipped');
  assert.ok(at(skipped, 'apsan').deltaVsPlan < 0);

  const withCafe = insertAfter(day1, 'kundae', { id: 'tea', kind: 'cafe', stayMin: 40 }, { mode: 'walk', minutes: 5 });
  assert.deepEqual(withCafe.stops.map((s) => s.id).slice(3, 6), ['kundae', 'tea', 'kgs']);
  assert.equal(withCafe.stops[4].legToNext?.minutes, 10);
  assert.equal(day1.stops.length, 9, '원본은 그대로');

  const removed = removeStop(day1, 'kgs');
  assert.equal(removed.stops.length, 8);
  assert.equal(removed.stops[3].legToNext?.mode, 'taxi');
});

test('지금 있던 곳 다음 블록을 건너뛰어도 "지금" 기준으로 계산', () => {
  const tl = computeTimeline(
    day1,
    { kundae: { arrivedAt: hm('14:45'), leftAt: hm('15:00') }, kgs: { skipped: true } },
    { now: hm('17:00') },
  );
  assert.equal(fmt(at(tl, 'apsan').arrive), '17:00');
});

test('머문 시간', () => {
  assert.equal(dwellMinutes({ arrivedAt: hm('15:30') }, hm('16:05')), 35);
  assert.equal(dwellMinutes(undefined, hm('16:05')), 0);
});
