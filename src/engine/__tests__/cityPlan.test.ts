import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { CityPlace } from '../../lib/cityCore';
import { buildCityPlans, interMin, parseHours } from '../../lib/cityPlan';
import { computeTimeline } from '../timeline';
import { hm } from '../time';

const P = (id: string, kind: string, hours?: string, geo?: [number, number], curators = 10): CityPlace => ({
  id,
  kind,
  name: { ja: id, ko: id },
  geo,
  info: { desc: { ja: '', ko: '' }, reviews: [], ...(hours ? { hours: { ja: hours, ko: hours } } : {}) },
  content: {
    name: { ja: id, ko: id },
    note: { ja: '', ko: '' },
    stamp: { ja: '', ko: '' },
    stampColor: '#000',
    evidence: { curators, editorPick: false, media: [] },
  },
});

const BUSAN: CityPlace[] = [
  P('b_must1', 'must', '상시 개방 · 연중무휴', undefined, 30),
  P('b_must2', 'must', '09:00~18:00 (입장 17:30까지)'),
  P('b_must3', 'must', '24시간'),
  P('b_eat1', 'eat', '11:00~21:00 (라스트오더 20:30)'),
  P('b_eat2', 'eat', '10:00~22:00'),
  P('b_eat3', 'eat', '17:00~02:00'),
  P('b_cafe1', 'cafe', '10:00~22:00'),
  P('b_shop1', 'shop', '10:30~22:00'),
];
const GJ: CityPlace[] = [
  P('g_must1', 'must', '09:00~22:00 (발권 21:30까지)', [129.2247, 35.8347], 40),
  P('g_must2', 'must', '09:00~18:00', [129.3319, 35.7898]),
  P('g_must3', 'must', '상시 개방', [129.2194, 35.8389]),
  P('g_eat1', 'eat', '10:00~21:00', [129.2128, 35.8382]),
  P('g_cafe1', 'cafe', '10:00~22:00', [129.2117, 35.8366]),
];
const places = (c: string) => (c === 'busan' ? BUSAN : c === 'gyeongju' ? GJ : []);
const cityName = (c: string) => ({ ja: c, ko: c });
const taste = { expect: null, likes: ['food', 'sight'], pace: 1, move: 'transit' as const };

test('영업시간 글을 읽어요', () => {
  assert.deepEqual(parseHours('10:00~22:00 (발권 21:30까지) · 연중무휴'), {
    open: hm('10:00'),
    close: hm('22:00'),
    lastEntry: hm('21:30'),
  });
  assert.equal(parseHours('상시 개방 · 연중무휴'), undefined);
  assert.equal(parseHours('24시간'), undefined);
  assert.deepEqual(parseHours('17:00~02:00'), { open: hm('17:00'), close: hm('26:00') });
  assert.equal(interMin('gyeongju', 'busan'), 70);
});

test('부산 도착 → 2일차 경주 당일치기 → 부산 출국 (2박 3일)', () => {
  const hotel = { name: '해운대 호텔', lat: 35.16, lng: 129.16, checkIn: hm('15:00'), checkOut: hm('11:00') };
  const out = buildCityPlans({
    days: [['busan'], ['gyeongju', 'busan'], ['busan']],
    hotels: [hotel, hotel],
    fin: { airport: 'PUS', at: hm('10:30'), no: 'TW201' },
    fout: { airport: 'PUS', at: hm('19:00') },
    taste,
    places,
    cityName,
  });
  assert.equal(out.plans.length, 3);
  const [d1, d2, d3] = out.plans;
  // 1일차: 공항 → 짐 맡기기 → 장소 → 숙소
  assert.equal(d1.stops[0].id, 'ap');
  assert.equal(d1.stops[1].id, 'lug');
  assert.equal(d1.stops[d1.stops.length - 1].id, 'h1');
  // 2일차 (경주·부산 칩): 같은 숙소에서 출발 → 경주로 기차 → 경주 장소 → 기차로 부산 → 숙소
  assert.equal(d2.stops[0].id, 'co');
  assert.match(out.content.co.name.ko, /출발/);
  assert.equal(d2.stops[0].legToNext?.mode, 'train');
  assert.ok(d2.stops[1].id.startsWith('g_'));
  const gs = d2.stops.filter((x) => x.id.startsWith('g_'));
  assert.equal(gs[gs.length - 1].legToNext?.mode, 'train');
  assert.equal(d2.stops[d2.stops.length - 1].id, 'h2');
  // 3일차: 체크아웃 → 짐 찾기 → 출국 17:00까지
  assert.equal(d3.stops[0].id, 'co2');
  assert.match(out.content.co2.name.ko, /체크아웃/);
  assert.equal(d3.stops[d3.stops.length - 2].id, 'bag');
  const fly = d3.stops[d3.stops.length - 1];
  assert.equal(fly.id, 'fly');
  assert.equal(fly.arriveBy, hm('17:00'));
  // 같은 장소는 두 번 안 나와요
  const ids = out.plans.flatMap((p) => p.stops.map((x) => x.id));
  assert.equal(new Set(ids).size, ids.length);
  // 모든 날이 시간 안에 끝나요
  for (const p of out.plans) {
    const tl = computeTimeline(p, {}, {});
    assert.notEqual(tl.stops[tl.stops.length - 1].feasibility, 'impossible', `day ${p.day}`);
  }
  // 점심 시간에 식당이 있어요
  const tl1 = computeTimeline(d1, {}, {});
  assert.ok(tl1.stops.some((x) => x.stop.kind === 'eat'));
});

test('당일치기: 부산 도착 → 경주 → 부산 출국', () => {
  const out = buildCityPlans({
    days: [['busan', 'gyeongju']],
    fin: { airport: 'PUS', at: hm('08:30') },
    fout: { airport: 'PUS', at: hm('21:00') },
    taste,
    places,
    cityName,
  });
  const d = out.plans[0];
  assert.equal(d.stops[0].id, 'ap');
  assert.equal(d.stops[d.stops.length - 1].id, 'fly');
  assert.ok(d.stops.some((x) => x.id.startsWith('g_')));
  // 경주에서 공항까지 기차 이동
  assert.equal(d.stops[d.stops.length - 2].legToNext?.mode, 'train');
  const tl = computeTimeline(d, {}, {});
  assert.notEqual(tl.stops[tl.stops.length - 1].feasibility, 'impossible');
});

test('온보딩에서 고른 구 장소를 먼저 넣어요 (민 2026-12-19)', () => {
  // 같은 점수의 볼거리 6곳: 3곳은 해운대구, 3곳은 중구
  const ps: CityPlace[] = [
    P('j1', 'must', '상시 개방', [129.0305, 35.0967]),
    P('j2', 'must', '상시 개방', [129.0324, 35.1012]),
    P('j3', 'must', '상시 개방', [129.033, 35.099]),
    P('h1x', 'must', '상시 개방', [129.1604, 35.1587]),
    P('h2x', 'must', '상시 개방', [129.158, 35.163]),
    P('h3x', 'must', '상시 개방', [129.165, 35.16]),
  ];
  const run = (areas?: Record<string, string[]>) =>
    buildCityPlans({
      days: [['busan']],
      taste: { expect: 'sight', likes: ['sight'], pace: 0, move: 'transit' },
      places: () => ps,
      cityName,
      areas,
    }).plans[0].stops.map((x) => x.id);
  const picked = run({ busan: ['26350'] }).filter((id) => ps.some((p) => p.id === id));
  // 공항에서 더 가까운 중구보다 고른 구(해운대구)가 먼저
  assert.equal(picked[0]?.[0], 'h', picked.join(','));
  const none = run().filter((id) => ps.some((p) => p.id === id));
  assert.equal(none[0][0], 'j', none.join(','));
});
