import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CityPlace } from '../../lib/cityCore';
import { areaTier, neighbors } from '../../lib/districts';
import { mergeConfig } from '../config';
import { makeCands } from '../day';
import { tagFunnel } from '../funnel';
import { tagRule } from '../profiles';

const P = (id: string, kind: string, mtags: string[], lng = 127.1, lat = 37.51): CityPlace => ({ id, kind, name: { ja: id, ko: id }, geo: [lng, lat], mtags });
const places = [
  P('a', 'must', ['kids', 'play', 'group']),
  P('b', 'eat', ['kids', 'spicy', 'group']),
  P('c', 'eat', ['group', 'famous']),
  P('d', 'cafe', ['nokids', 'mood']),
  P('e', 'must', ['kids', 'group', 'park', 'play']),
];
const cfg = mergeConfig({
  cond: { 'who:family': { must: ['group'], no: ['nokids', 'spicy'], like: ['play', 'park'] }, 'who:couple': {}, 'expect:food': {} },
});
const taste = { who: 'family', expect: null, likes: [], pace: 1 };

describe('태그 조건 (꼭 · 빼기 · 좋아함)', () => {
  it('선택 열쇠의 조건을 합쳐요', () => {
    const r = tagRule(cfg, taste);
    assert.deepEqual(r.must, ['group']);
    assert.deepEqual(r.no.sort(), ['nokids', 'spicy']);
    assert.deepEqual(r.like.sort(), ['park', 'play']);
  });
  it('꼭 없는 곳 · 빼기 있는 곳은 후보에서 빠지고 좋아함은 점수가 돼요', () => {
    const c = makeCands(places, new Set(), taste, cfg, 3, () => 0);
    assert.deepEqual(c.map((x) => x.p.id).sort(), ['a', 'c', 'e']);
    const e = c.find((x) => x.p.id === 'e')!;
    const a = c.find((x) => x.p.id === 'a')!;
    assert.equal(e.base - a.base, cfg.weights.likeTag);
  });
  it('단계별 남은 수', () => {
    const f = tagFunnel(cfg, taste, places, 'seoul', ['11710']);
    assert.equal(f.all, 5);
    assert.equal(f.afterMust, 4);
    assert.equal(f.afterNo, 3);
    assert.equal(f.ranked[0].p.id, 'e');
  });
});

describe('고른 지역구 → 옆 구', () => {
  it('송파 옆에 강남·강동·광진', () => {
    const nb = neighbors('seoul')['11710'];
    for (const x of ['11680', '11740', '11215']) assert.ok(nb.includes(x));
  });
  it('잠실은 송파 안, 코엑스는 옆 구, 종로는 아님', () => {
    assert.equal(areaTier('seoul', ['11710'], [127.1001, 37.5133]), 'in');
    assert.equal(areaTier('seoul', ['11710'], [127.0588, 37.5116]), 'near');
    assert.equal(areaTier('seoul', ['11710'], [126.9876, 37.5704]), undefined);
  });
});
