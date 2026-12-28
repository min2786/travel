/** 역사 취향의 국립박물관 · 장날만 여는 오일장 · 우도와 DMZ 반나절 (민 2026-12-28) */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tripDay, parseHoursFor } from '../hours.ts';

const FAIR = '장날(끝자리 5일·0일)만 08:00~14:00';
test('오일장은 장날에만 열어요', () => {
  assert.equal(parseHoursFor(FAIR, tripDay('01.14')!).closed, true);
  for (const d of ['01.05', '01.10', '01.20', '01.25', '01.30']) {
    const h = parseHoursFor(FAIR, tripDay(d)!);
    assert.ok(!h.closed, d);
    assert.equal(h.hours?.open, 480, d);
    assert.equal(h.hours?.close, 840, d);
  }
  assert.equal(parseHoursFor(FAIR, tripDay('01.31')!).closed, true);
  assert.equal(parseHoursFor('장날(끝자리 2일·7일)만 08:00~18:00', tripDay('01.27')!).hours?.close, 1080);
  assert.equal(parseHoursFor('장날(끝자리 2일·7일)만 08:00~18:00', tripDay('01.25')!).closed, true);
});
test('날짜를 모르면 장날인지 알 수 없어 넣지 않아요', () => assert.equal(parseHoursFor(FAIR, 3).closed, true));
test('다른 영업시간 글은 그대로 읽어요', () => assert.equal(parseHoursFor('08:00~20:00', tripDay('01.14')!).hours?.open, 480));
test('DMZ 평화관광은 월요일과 공휴일에 쉬어요', () => {
  const t = '09:20~17:40 (입장 마감 14:30) / 매주 월요일 휴무, 공휴일 휴무, 1월 1일 휴무, 설·추석 당일 휴무';
  assert.equal(parseHoursFor(t, tripDay('01.11')!).closed, true);
  assert.equal(parseHoursFor(t, tripDay('03.01')!).closed, true);
  const h = parseHoursFor(t, tripDay('01.13')!);
  assert.ok(!h.closed);
  assert.equal(h.hours?.lastEntry, 870);
});
