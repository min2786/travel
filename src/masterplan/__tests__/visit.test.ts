import assert from 'node:assert/strict';
import test from 'node:test';
import type { CityPlace } from '../../lib/cityCore';
import { buildMasterPlans } from '../index';

const P = (id: string, ko: string, kind: string, k: number): CityPlace => ({ id, kind, name: { ja: ko, ko }, geo: [126.97 + (k % 7) * 0.006, 37.56 + Math.floor(k / 7) * 0.006], mtags: [] });
const places = [
  P('se-gyeongbokgung', '경복궁', 'must', 1), P('se-bukchon', '북촌한옥마을', 'must', 2), P('sk-264311', '명동', 'shop', 3), P('kto-1059479', '여의도한강공원', 'must', 40),
  P('nf-033', '명동난타극장', 'must', 4), P('nf-035', '페인터즈', 'must', 5), P('nf-034', '점프 전용극장', 'must', 6),
  ...Array.from({ length: 14 }, (_, k) => P(`g${k}`, `골목${k}`, 'must', k + 7)),
  ...Array.from({ length: 24 }, (_, k) => P(`e${k}`, `밥집${k}`, 'eat', k)),
  ...Array.from({ length: 8 }, (_, k) => P(`c${k}`, `찻집${k}`, 'cafe', k * 3)),
];
const go = (picks: string[], n = 3) => {
  const out = buildMasterPlans({
    days: Array.from({ length: n }, () => ['seoul']), dates: ['04.06', '04.07', '04.08', '04.09'].slice(0, n), areas: {}, hotels: Array.from({ length: n - 1 }, () => ({ name: '숙소', lat: 37.565, lng: 126.98, checkIn: 900, checkOut: 660 })),
    taste: { who: 'friends', expect: null, likes: [], pace: 1, avoid: [], budget: 1, move: 'transit', picks }, places: () => places, seed: 'x',
  } as never);
  return { ids: out.plans.flatMap((p) => p.stops.map((s) => s.id)), plans: out.plans };
};
const shows = ['nf-033', 'nf-034', 'nf-035'];

test('이미 가 본 곳은 넣지 않고, 꼭 가고 싶은 곳은 넣는다', () => {
  const got = go(['visit_few', 'been:se-gyeongbokgung', 'wish:kto-1059479']).ids;
  assert.ok(!got.includes('se-gyeongbokgung'));
  assert.ok(got.includes('kto-1059479'));
});

test('공연은 여행에 한 번만, 오후부터 넣는다', () => {
  for (const n of [2, 3, 4]) {
    const { plans } = go(['try_show'], n);
    const at = plans.flatMap((p) => {
      let t = p.startAt;
      return p.stops.map((s) => { const st = t; t += s.stayMin + (s.legToNext?.minutes ?? 0); return { id: s.id, st }; });
    }).filter((x) => shows.includes(x.id));
    assert.equal(at.length, 1, `${n}일`);
    assert.ok(at[0].st >= 835, String(at[0].st));
  }
});

test('답이 없으면 처음 온 사람과 똑같이 짠다', () => {
  assert.deepEqual(go([]).ids, go(['visit_first']).ids);
});

test('앱이 읽을 수 있게 머무는 분과 이동 분은 정수다', () => {
  for (const picks of [[], ['visit_many'], ['wake_late', 'night_late'], ['wake_early', 'night_early']])
    for (const p of go(picks).plans)
      for (const s of p.stops) assert.ok(Number.isInteger(s.stayMin) && Number.isInteger(s.legToNext?.minutes ?? 0), `${s.id} ${s.stayMin}`);
});
