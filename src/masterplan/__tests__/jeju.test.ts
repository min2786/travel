/** 제주·경기: 제주는 비행기로만 오가고, 서울과 경기도는 역을 거치지 않고 가요 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acrossMin, flyFromAirport, flyRide, FLY } from '../transport.ts';

const near = () => 20;
test('제주와 육지 사이는 비행기', () => {
  const r = flyRide('busan', 'jeju', undefined, undefined, near)!;
  assert.equal(r.leg.art, 'plane');
  assert.equal(r.leg.minutes, 20 + FLY.wait + FLY.air + FLY.out);
  assert.equal(r.after, 20);
  assert.equal(flyRide('seoul', 'busan', undefined, undefined, near), undefined);
  assert.equal(flyRide('jeju', 'jeju', undefined, undefined, near), undefined);
});
test('인천으로 와서 제주로 가면 김포로 옮겨 가는 시간이 들어가요', () => {
  const icn = flyFromAirport('ICN', 'jeju', undefined, near)!;
  const pus = flyFromAirport('PUS', 'jeju', undefined, near)!;
  assert.ok(icn.leg.minutes > pus.leg.minutes + 40);
  assert.equal(flyFromAirport('CJU', 'jeju', undefined, near), undefined);
  assert.equal(flyFromAirport('ICN', 'seoul', undefined, near), undefined);
});
test('서울 한가운데에서 수원까지 한 시간쯤', () => {
  const m = acrossMin([126.9780, 37.5665], [127.0002, 37.2659]);
  assert.ok(m >= 60 && m <= 80, String(m));
});
