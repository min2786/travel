import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CityPlace } from '../../lib/cityCore';
import { mergeConfig } from '../config';
import { makeCands, planDay, type DayTaste } from '../day';
import { parseHoursFor, sunset, tripDay } from '../hours';

const P = (id: string, kind: string, mtags: string[] = [], i = 0) =>
  ({ id, kind, name: { ko: id, ja: id }, geo: [126.98 + i / 300, 37.56], mtags }) as unknown as CityPlace;
const T: DayTaste = { who: null, expect: null, likes: [], pace: 1 };
const cfg = mergeConfig();
const score = (likes: string[], id: string, all: CityPlace[]) => makeCands(all, new Set(), { ...T, likes }, cfg, 3, () => 0).find((c) => c.p.id === id)!.base;

test('야경 · 자연 · K-POP · 시장은 서로 다른 곳을 먼저 골라요', () => {
  const all = [P('탑', 'must', ['night']), P('숲', 'must', ['nature']), P('촬영지', 'must', ['celeb']), P('장터', 'shop', ['market'])];
  for (const [like, id] of [['night', '탑'], ['nature', '숲'], ['kpop', '촬영지'], ['market', '장터']] as const)
    for (const o of all) if (o.id !== id && o.kind === 'must') assert.ok(score([like], id, all) > score([like], o.id, all) || like === 'market', `${like} ${o.id}`);
  assert.equal(score(['market'], '장터', all) - score([], '장터', all), cfg.weights.likeTag);
});

test('해 지는 시각은 철마다 달라요', () => {
  const at = (md: string) => sunset(tripDay(md, new Date('2026-12-25')));
  assert.ok(Math.abs(at('01.15') - 1056) <= 1 && Math.abs(at('07.01') - 1194) <= 1 && Math.abs(at('12.31') - 1047) <= 2);
  const jul = tripDay('07.01', new Date('2026-12-25'));
  assert.ok(sunset(jul) - sunset(jul, [129.06, 35.16]) >= 12, '부산은 여름에 더 빨리 져요');
  assert.ok(sunset(jul, [129.22, 35.84]) < sunset(jul, [128.6, 35.87]) + 1);
  assert.equal(sunset(3), 1110);
});

test('야경 장소는 해가 진 뒤에, 자연은 밝을 때 가요', () => {
  const all = [P('탑', 'must', ['night'], 1), P('숲', 'must', ['nature'], 2), ...Array.from({ length: 6 }, (_, i) => P(`곳${i}`, 'must', [], i + 3)), P('밥1', 'eat', [], 9), P('밥2', 'eat', [], 10)];
  const taste = { ...T, likes: ['night', 'nature'] };
  const day = tripDay('01.13');
  const r = planDay(makeCands(all, new Set(), taste, cfg, day, () => 0), { start: 780, startPos: [126.98, 37.56], deadline: 1260, finish: () => ({ minutes: 5 }), taste, weekday: day.wd }, cfg);
  const at = (id: string) => r.picks.find((p) => p.c.p.id === id);
  assert.ok(at('탑') && at('탑')!.end >= sunset(day) + 40, r.picks.map((p) => `${p.c.p.id} ${p.start}`).join());
  assert.ok(at('숲') && at('숲')!.start <= sunset(day) - 40);
});

test("'꼭 있어야' 태그가 있는 곳이 모자라면 거르지 않고 먼저 고르기만 해요", () => {
  const few = [P('분위기', 'eat', ['mood']), ...Array.from({ length: 20 }, (_, i) => P(`밥${i}`, 'eat'))];
  const c = mergeConfig({ cond: { 'who:solo': { must: ['mood'] } } });
  const run = (all: CityPlace[]) => makeCands(all, new Set(), { ...T, who: 'solo' }, c, 3, () => 0);
  assert.equal(run(few).length, 21);
  assert.equal(run(few).sort((a, b) => b.base - a.base)[0].p.id, '분위기');
  const many = [...few, ...Array.from({ length: 12 }, (_, i) => P(`멋${i}`, 'eat', ['mood']))];
  assert.equal(run(many).length, 13);
});

test('2027년 노동절·제헌절과 대체공휴일도 쉬는 날로 봐요', () => {
  for (const md of ['05.01', '05.03', '07.17', '07.19']) assert.ok(parseHoursFor('10:00~18:00 / 공휴일 휴무', tripDay(md, new Date('2026-12-25'))).closed, md);
  assert.ok(!parseHoursFor('10:00~18:00 / 공휴일 휴무', tripDay('05.04', new Date('2026-12-25'))).closed);
});
