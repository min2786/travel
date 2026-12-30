/** 밤새 여는 곳 (평화시장 "22:00 - 18:00"): 전날 밤에 연 영업이 다음 날 낮까지 이어져요 (민 2026-12-30) */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CityPlace } from '../../lib/cityCore';
import { hoursAt, parseHoursFor, tripDay } from '../hours';
import { buildMasterPlans } from '../index';

const hm = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3);
const on = (t: string, d: string | number) => parseHoursFor(t, typeof d === 'number' ? d : tripDay(d));
/** at 에 가서 min 분 있을 수 있는지 (엔진이 재는 것과 같게) */
const ok = (t: string, d: string | number, at: string, min = 60) => {
  const h = on(t, d);
  if (h.closed) return false;
  const p = hoursAt(h.hours, hm(at));
  return hm(at) >= (p?.open ?? 0) && hm(at) + min <= (p?.close ?? Infinity) && hm(at) <= (p?.lastEntry ?? Infinity);
};
const MARKET = '22:00 - 18:00';

test('전날 밤에 연 시장은 다음 날 낮에도 열려 있어요', () => {
  for (const d of [3, '01.13', '01.01']) {
    assert.ok(ok(MARKET, d, '10:00'), String(d));
    assert.ok(ok(MARKET, d, '17:00'), String(d));
    assert.ok(!ok(MARKET, d, '17:30'), '18시에 닫아요');
    assert.ok(!ok(MARKET, d, '19:00'), '저녁에는 쉬어요');
    assert.ok(!ok(MARKET, d, '21:00'));
    assert.ok(ok(MARKET, d, '22:00'), '밤에 다시 열어요');
  }
  assert.deepEqual(on(MARKET, 3).hours, { close: 1440 + hm('18:00'), gap: [hm('18:00'), hm('22:00')] });
  assert.deepEqual(hoursAt(on(MARKET, 3).hours, 600), { close: hm('18:00') });
  assert.deepEqual(hoursAt(on(MARKET, 3).hours, 1330), { open: hm('22:00'), close: 1440 + hm('18:00') });
});

test('쉬는 날 다음 날은 이어지지 않고, 쉬는 날에는 전날 것이 낮까지 이어져요', () => {
  const t = `${MARKET} / 매주 일요일 휴무`;
  // 2027-01-09 토 · 10 일 · 11 월 · 12 화
  assert.ok(ok(t, '01.09', '11:00'));
  assert.ok(ok(t, '01.10', '11:00'), '토요일 밤에 연 것');
  assert.ok(!ok(t, '01.10', '22:30'), '일요일 밤에는 안 열어요');
  assert.deepEqual(on(t, '01.10').hours, { close: hm('18:00') });
  assert.ok(!ok(t, '01.11', '11:00'), '일요일 밤에 안 열어서 월요일 낮은 닫혀 있어요');
  assert.ok(ok(t, '01.11', '22:30'));
  assert.ok(ok(t, '01.12', '11:00'));
  // 요일만 알 때도 같아요
  assert.ok(ok(t, 0, '11:00') && !ok(t, 1, '11:00') && ok(t, 2, '11:00'));
  // 이틀 내리 쉬면 둘째 날은 하루 내내 닫아요
  const two = `${MARKET} / 매주 토요일~일요일 휴무`;
  assert.ok(!on(two, '01.09').closed && on(two, '01.10').closed);
  assert.ok(!ok(two, '01.11', '11:00') && ok(two, '01.11', '22:00'));
});

test('명절에 쉬면 그 다음 날 낮에는 닫혀 있어요', () => {
  const t = `${MARKET} / 설·추석 당일 휴무`;
  assert.ok(ok(t, '02.07', '11:00'), '설날 낮은 전날 밤에 연 것');
  assert.ok(!ok(t, '02.07', '22:00') && !ok(t, '02.08', '11:00') && ok(t, '02.08', '22:00') && ok(t, '02.09', '11:00'));
});

test('요일마다 시간이 다르면 전날의 시간으로 이어져요', () => {
  const t = '월~금 22:00~18:00 / 토~일 22:00~12:00';
  assert.ok(ok(t, '01.09', '16:00'), '토요일 낮은 금요일 밤 것');
  assert.ok(ok(t, '01.10', '10:00') && !ok(t, '01.10', '12:30'), '일요일 낮은 토요일 밤 것');
  assert.ok(!ok(t, '01.11', '12:30') && ok(t, '01.12', '16:00'));
});

test('전날 접수 마감이 지나면 못 들어가요', () => {
  const t = '22:00~18:00 (입장 마감 17:00)';
  assert.ok(ok(t, 3, '16:00') && !ok(t, 3, '17:10', 30) && ok(t, 3, '22:00'));
});

test('24시간 · 자정에 딱 닫는 곳 · 새벽에 닫는 곳은 전과 같아요', () => {
  assert.deepEqual(on('24시간 / 연중무휴', 3), { hours: undefined });
  assert.deepEqual(on('00:00~24:00', 3).hours, { open: 0, close: 1440 });
  assert.deepEqual(on('10:00~24:00', 3).hours, { open: 600, close: 1440 });
  assert.deepEqual(on('18:00~00:00', 3).hours, { open: 1080, close: 1440 });
  assert.deepEqual(on('18:00~02:00', 3).hours, { open: 1080, close: 1560 });
  assert.equal(on('18:00~02:00 / 매주 월요일 휴무', '01.11').closed, true);
  assert.deepEqual(on('20:00~05:00', 3).hours, { open: 1200, close: 1740 });
  // 저녁에 열어 같은 시각까지면 하루 내내
  assert.ok(ok('22:00~22:00', 3, '10:00') && ok('22:00~22:00', 3, '21:30'));
});

test('낮에 열어 다음 날 아침에 닫는다고 적힌 식당은 잘못 적힌 글로 보고 전과 같게 읽어요', () => {
  for (const [t, open, close] of [['매일 11:00 - 10:40 (Last Order 21:50)', 660, 2080], ['11:30~09:00 / 설·추석 연휴 휴무', 690, 1980], ['매일 11:00 ~ 06:00', 660, 1800]] as const) {
    assert.equal(on(t, 3).hours?.open, open, t);
    assert.equal(on(t, 3).hours?.close, close, t);
    assert.equal(on(t, 3).hours?.gap, undefined, t);
  }
});

test('점심과 저녁 사이에 닫는 곳은 그대로예요', () => {
  const h = on('11:30~15:00 / 17:00~21:00', 3).hours!;
  assert.deepEqual(h.gap, [900, 1020]);
  assert.equal(hoursAt(h, 700), h);
});

test('일정에 낮으로 들어가고, 앱에는 그 시각의 닫는 시각만 줘요', () => {
  const P = (id: string, kind: string, ko: string, lng: number, lat: number, hours: string): CityPlace => ({ id, kind, name: { ja: ko, ko }, geo: [lng, lat], info: { desc: { ja: '', ko: '' }, reviews: [], hours: { ja: hours, ko: hours } } });
  const places = [
    P('night', 'shop', '밤샘 옷상가', 127.008, 37.5694, MARKET),
    P('eat1', 'eat', '동대문 한식당', 127.0085, 37.5701, '11:00~21:00'),
    P('eat2', 'eat', '종로 고깃집', 127.001, 37.5705, '11:00~22:00'),
    P('hall', 'must', '동대문 전시관', 127.0095, 37.5671, '10:00~20:00'),
  ];
  const hotel = { name: '종로 숙소', lat: 37.5704, lng: 126.9876, checkIn: hm('15:00'), checkOut: hm('09:00') };
  const out = buildMasterPlans({
    days: [['seoul'], ['seoul'], ['seoul']],
    hotels: [hotel, hotel, hotel],
    dates: ['01.12', '01.13', '01.14'],
    fin: { airport: 'ICN', at: hm('11:05') },
    fout: { airport: 'ICN', at: hm('19:00') },
    taste: { who: 'couple', expect: null, likes: ['shop'], pace: 1, move: 'transit' },
    places: () => places,
    areas: {},
  });
  const stop = out.plans.flatMap((p) => p.stops).find((s) => s.id === 'night');
  assert.ok(stop, '밤새 여는 시장이 일정에 없어요');
  assert.deepEqual(stop.hours, { close: hm('18:00') });
  assert.deepEqual(out.trace.flatMap((t) => t.issues).filter((x) => /night|closed/.test(x)), []);
});
