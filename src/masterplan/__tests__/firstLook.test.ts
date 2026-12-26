import assert from 'node:assert/strict';
import test from 'node:test';
import type { CityPlace } from '../../lib/cityCore';
import { DEFAULT_CONFIG } from '../config';
import { addTheme, makeCands, planDay, type Cand, type DayRequest } from '../day';
import { THEMES } from '../facts';

const HOME: [number, number] = [126.98, 37.56];
const P = (id: string, kind: string, mtags: string[] = []): CityPlace => ({ id, kind, name: { ja: id, ko: id }, geo: HOME, mtags });
const base = (places: CityPlace[], likes: string[]) => Object.fromEntries(makeCands(places, new Set(), { likes, pace: 1 }, DEFAULT_CONFIG, 3, () => 0).map((c) => [c.p.id, c.base]));

test('K-POP 을 고르면 K-POP 장소만 오르고 아무 볼거리나 오르지 않는다', () => {
  const at = [P('광야', 'must', ['kpop']), P('성벽', 'must'), P('촬영지', 'must', ['celeb'])];
  const [no, yes] = [base(at, []), base(at, ['kpop'])];
  assert.ok(yes['광야'] > no['광야']);
  assert.equal(yes['성벽'], no['성벽']);
  assert.equal(yes['촬영지'], no['촬영지']);
});

test('K-POP 장소가 없는 도시는 촬영지로 대신한다', () => {
  const at = [P('성벽', 'must'), P('촬영지', 'must', ['celeb'])];
  assert.ok(base(at, ['kpop'])['촬영지'] > base(at, [])['촬영지']);
});

const c = (id: string, cat: 'eat' | 'see', o: Partial<Cand> = {}): Cand =>
  ({ p: { id, name: { ko: id }, kind: cat === 'eat' ? 'eat' : 'must', geo: HOME } as never, cat, base: 5, parts: [], stay: 60, ...o }) as Cand;
const plan = (cands: Cand[], o: Partial<DayRequest> = {}) =>
  planDay(cands, { start: 960, startPos: HOME, deadline: 1320, finish: () => ({ minutes: 5 }), taste: { likes: [], pace: 1, move: 'transit' } as never, weekday: 3, ...o }, DEFAULT_CONFIG);

test('저녁을 기다리며 앞 장소에 머무는 시간에는 한도가 있다', () => {
  const r = plan([c('돌담길', 'see', { stay: 40, base: 9 }), c('밥집', 'eat')], { start: 990 });
  const see = r.picks.find((x) => x.c.cat === 'see')!;
  assert.ok(see.c.stay <= 64, String(see.c.stay));
  assert.ok(r.picks.some((x) => x.c.cat === 'eat'), '저녁은 먹어요');
});

test('궁궐을 여러 곳 봤으면 다음 궁궐보다 다른 곳을 고른다', () => {
  const no = THEMES.findIndex((t) => t.ko === '궁궐') + 1;
  const pick = (themes: number) => plan([c('궁', 'see', { theme: no, base: 8 }), c('골목', 'see', { base: 6 })], { themes, maxStops: 1, had: { lunch: true, dinner: true, cafes: 0, cats: 0, stops: 0 } }).picks[0].c.p.id;
  assert.equal(pick(0), '궁');
  assert.equal(pick(addTheme(addTheme(0, no), no)), '골목');
});
