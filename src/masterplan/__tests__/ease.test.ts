import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_CONFIG } from '../config';
import { feltBetween, legBetween, planDay, type Cand } from '../day';
import { parseHoursFor } from '../hours';
import { DEFAULT_TRANSPORT, movesOf } from '../transport';
import { closeness, zonesOf } from '../zones';

type LL = [number, number];
const P: Record<string, LL> = { 명동: [126.9838, 37.5636], 홍대: [126.9236, 37.5563], 강남역: [127.0276, 37.4979], 경복궁: [126.977, 37.5788], 이태원: [126.994, 37.534], 잠실: [127.1, 37.513], 석촌: [127.1069, 37.5054] };
const day = (wd: number) => ({ wd, date: new Date(Date.UTC(2027, 2, 7 + wd)) });
const felt = (a: LL, b: LL, kind: number, h: number) => feltBetween(DEFAULT_CONFIG, a, b, 'transit', movesOf(DEFAULT_TRANSPORT, 'seoul', kind, 18.6), h * 60);

test('여는 요일만 적은 곳은 나머지 요일에 쉰다', () => {
  for (const t of ['월~토 11:30~21:00', '월요일~금요일 11:30~15:00 / 17:00~22:00 토요일 11:30~21:00', '평일 11:00~21:00 / 토요일 11:00~20:00']) assert.equal(parseHoursFor(t, day(0)).closed, true, t);
  assert.equal(parseHoursFor('화~일 11:00~22:00', day(1)).closed, true);
  // 주말을 안 적었거나, 매일 연다고 적힌 곳은 그대로
  assert.ok(!parseHoursFor('평일 10:30~18:30', day(0)).closed);
  assert.ok(!parseHoursFor('월~토 11:00~22:00 / 연중무휴', day(0)).closed);
  assert.ok(!parseHoursFor('월~금 11:00~22:00 (15:00~17:00 브레이크타임) 토~일 12:00~21:00', day(0)).closed);
});

test('점심과 저녁 사이에 닫는 시간을 읽는다', () => {
  assert.deepEqual(parseHoursFor('11:30~15:00 / 17:00~21:30', day(3)).hours, { open: 690, close: 1290, gap: [900, 1020] });
  assert.deepEqual(parseHoursFor('11:00~22:00 (15:00~17:00 브레이크타임)', day(3)).hours, { open: 660, close: 1320, gap: [900, 1020] });
  assert.deepEqual(parseHoursFor('월~금 11:00~15:00, 17:00~21:00 / 토 11:00~20:00', day(6)).hours, { open: 660, close: 1200 });
  // 요일이 다른 두 시간은 한 날의 점심·저녁이 아니에요
  assert.equal(parseHoursFor('평일 10:00~15:00 / 주말 17:00~21:00', day(3)).hours?.close, 900);
});

test('갈아타거나 붐비는 길은 더 길게 느낀다', () => {
  // 가깝지만 갈아타는 길(명동→이태원)이 멀어도 한 번에 가는 길(홍대→성수)보다 불편해요
  assert.ok(felt(P.명동, P.이태원, 0, 13) > felt(P.홍대, [127.0559, 37.5446], 0, 13) + 6);
  // 같은 길이라도 퇴근 시간이 낮보다 불편해요 (8호선)
  assert.ok(felt(P.잠실, [127.1278, 37.4786], 0, 18.5) > felt(P.잠실, [127.1278, 37.4786], 0, 13));
  assert.equal(feltBetween(DEFAULT_CONFIG, P.명동, P.강남역, 'taxi', movesOf(DEFAULT_TRANSPORT, 'seoul', 0), 780), 0);
});

test('택시는 막히는 동네와 시간에 더 걸린다', () => {
  const t = (a: LL, b: LL, kind: number, h: number) => legBetween(DEFAULT_CONFIG, a, b, 'taxi', movesOf(DEFAULT_TRANSPORT, 'seoul', kind, 18.6), h * 60).minutes;
  assert.ok(t(P.명동, P.강남역, 0, 18) > t(P.명동, P.강남역, 0, 11));
  assert.ok(t(P.명동, P.강남역, 0, 11) > t(P.명동, P.강남역, 0, 21));
  assert.ok(t(P.명동, P.강남역, 1, 18) >= t(P.명동, P.강남역, 0, 18));
  // 표 밖(수원)은 거리로 어림해요
  assert.ok(Number.isFinite(t(P.명동, [127.0286, 37.2636], 0, 11)));
});

test('동네는 거리보다 걸리는 시간으로 묶는다', () => {
  assert.equal(closeness(10), 1);
  assert.equal(closeness(60), 0);
  assert.ok(closeness(20) > 0 && closeness(20) < 1);
  const c = (id: string, geo: LL, base: number) => ({ cat: 'must', base, p: { id, name: { ko: id }, kind: 'must', geo } }) as never;
  const all = [c('a1', [127, 37.5], 9), c('a2', [127.001, 37.5], 9), c('b1', [127.02, 37.5], 9), c('b2', [127.021, 37.5], 9)];
  const at = zonesOf(all, [0, 1].map((k) => ({ day: day(k + 1), hotel: [127, 37.5] as LL, room: 2 })), (a, b) => Math.abs(a[0] - b[0]) * 2000);
  assert.ok(at[0] && at[1] && Math.abs(at[0]![0] - at[1]![0]) > 0.015, '이틀이 서로 다른 동네');
});

test('브레이크타임에는 식당에 가지 않고 다시 열 때 간다', () => {
  const eat = (id: string, hours: object): Cand => ({ p: { id, name: { ko: id }, kind: 'eat', geo: [126.98, 37.56] } as never, cat: 'eat', base: 5, parts: [], stay: 60, hours });
const taste = { likes: [], pace: 1, move: 'transit' } as never;
  const r = planDay([eat('밥집', { open: 690, close: 1290, gap: [900, 1050] })], { start: 1030, startPos: [126.98, 37.56], deadline: 1290, finish: () => ({ minutes: 5 }), taste, weekday: 3, had: { lunch: true, dinner: false, cafes: 0, cats: 0, stops: 0 } }, DEFAULT_CONFIG);
  assert.equal(r.picks.length, 1);
  assert.ok(r.picks[0].start >= 1050, String(r.picks[0].start));
});
