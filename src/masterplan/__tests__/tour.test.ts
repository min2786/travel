import assert from 'node:assert/strict';
import test from 'node:test';
import type { CityPlace } from '../../lib/cityCore';
import { DEFAULT_CONFIG, mergeConfig } from '../config';
import { makeCands, planDay, type Cand, type DayRequest, type DayTaste } from '../day';
import { tripDay } from '../hours';

const HOME: [number, number] = [126.98, 37.56];
const north = (km: number): [number, number] => [HOME[0], HOME[1] + km / 111];
const T: DayTaste = { who: null, expect: null, likes: [], pace: 1 };
const cfg = mergeConfig();
const P = (id: string, kind: string, name = id) => ({ id, kind, name: { ko: name, ja: name }, geo: HOME, mtags: [] }) as unknown as CityPlace;
const score = (p: CityPlace, md: string) => makeCands([p], new Set(), T, cfg, tripDay(md, new Date('2026-12-25')), () => 0)[0].base;
const c = (id: string, cat: 'eat' | 'see', o: Partial<Cand> & { at?: [number, number] } = {}): Cand =>
  ({ p: { id, name: { ko: id }, kind: cat === 'eat' ? 'eat' : 'must', geo: o.at ?? HOME } as never, cat, base: 9, parts: [], stay: 60, ...o }) as Cand;
const plan = (cands: Cand[], o: Partial<DayRequest> = {}, search = {}) =>
  planDay(cands, { start: 600, startPos: HOME, deadline: 1260, finish: () => ({ minutes: 5 }), taste: { ...T, move: 'transit' } as never, weekday: 3, ...o }, { ...DEFAULT_CONFIG, search: { ...DEFAULT_CONFIG.search, ...search } });

test('처음 온 여행자가 어려워하는 음식과 겨울 냉면은 뒤로', () => {
  assert.ok(score(P('a', 'eat', '할매추어탕'), '05.10') < score(P('b', 'eat', '이모네집'), '05.10'));
  assert.ok(score(P('a', 'eat', '평양면옥'), '01.10') < score(P('a', 'eat', '평양면옥'), '07.10'));
});

test('겨울 공원은 뒤로, 자연을 골랐으면 그대로', () => {
  assert.ok(score(P('p', 'must', '한강공원'), '01.10') < score(P('p', 'must', '한강공원'), '05.10'));
});

test('왔던 동네로 멀리 되돌아가지 않는다', () => {
  // 앞 · 먼 곳 · 앞 옆: 가까운 둘을 이어서 가요
  const cs = [c('앞', 'see', { at: north(0.2), hours: { open: 600, close: 700 } }), c('먼 곳', 'see', { at: north(7), base: 12 }), c('앞 옆', 'see', { at: north(0.8) })];
  const ids = plan(cs, { deadline: 960 }).picks.map((p) => p.c.p.id);
  assert.ok(ids.indexOf('앞 옆') < 0 || Math.abs(ids.indexOf('앞') - ids.indexOf('앞 옆')) === 1, ids.join());
});

test('먹는 시장 바로 뒤에는 식사를 붙이지 않는다', () => {
  const r = plan([c('광장시장', 'see', { bites: true }), c('궁', 'see'), c('점심집', 'eat')], { deadline: 900 });
  const i = r.picks.findIndex((p) => p.c.cat === 'eat');
  assert.ok(i >= 0 && !r.picks[i - 1]?.c.bites && !r.picks[i + 1]?.c.bites, r.picks.map((p) => p.c.p.id).join());
});

test('밤에 도착한 첫날은 구경보다 저녁부터', () => {
  const late = { ...DEFAULT_CONFIG, meals: { ...DEFAULT_CONFIG.meals, dinner: [1050, 1290] as [number, number] } };
  const first = (dinnerFirst: boolean) =>
    planDay([c('야경', 'see', { base: 32, stay: 70 }), c('밥집', 'eat')], { start: 1230, startPos: HOME, deadline: 1360, finish: () => ({ minutes: 5 }), taste: { ...T, move: 'transit' } as never, weekday: 3, maxStops: 1, dinnerFirst }, late).picks.map((p) => p.c.p.id).join();
  assert.equal(first(false), '야경');
  assert.equal(first(true), '밥집');
});
