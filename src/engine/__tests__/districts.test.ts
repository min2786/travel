import { test } from 'node:test';
import assert from 'node:assert/strict';

import { areaBonus, cityMap, districtAt, visibleMarks } from '../../lib/districts';
import { DISTRICTS, LANDMARKS } from '../../data/districts';
import { SHAPES } from '../../data/districtShapes';

test('every district has a shape and every shape has a name', () => {
  for (const city of Object.keys(DISTRICTS)) {
    const ids = DISTRICTS[city].map((d) => d.id).sort();
    assert.deepEqual(Object.keys(SHAPES[city].d).sort(), ids, city);
    for (const d of DISTRICTS[city]) for (const k of ['ja', 'ko', 'en', 'zh-Hans', 'zh-Hant'] as const) assert.ok(d.name[k], `${city} ${d.id} ${k}`);
  }
});

test('landmarks fall in the right district', () => {
  assert.equal(districtAt('seoul', 37.5796, 126.977), '11110'); // 경복궁 → 종로구
  assert.equal(districtAt('seoul', 37.5172, 127.0473), '11680'); // 강남구청 → 강남구
  assert.equal(districtAt('daegu', 35.8687, 128.5806), '27110'); // 서문시장 → 중구
  assert.equal(districtAt('daegu', 35.8793, 128.6286), '27140'); // 동대구역 → 동구
  assert.equal(districtAt('busan', 35.1587, 129.1604), '26350'); // 해운대 → 해운대구
  assert.equal(districtAt('gyeongju', 35.79, 129.332), 'gj-bulguk'); // 불국사
  assert.equal(districtAt('gyeongju', 35.8384, 129.2097), 'gj-center'); // 황리단길
  assert.equal(districtAt('daegu', 37.5, 127), undefined);
});

test('every landmark is inside its city map', () => {
  for (const [city, ms] of Object.entries(LANDMARKS))
    for (const m of ms) assert.ok(districtAt(city, m.lat, m.lng), `${city} ${m.id}`);
});

test('overlapping sights are hidden, stations and airports stay', () => {
  const m = cityMap('seoul')!;
  const v = visibleMarks(m.marks, 400);
  assert.ok(v.some((x) => x.id === 'seoul-st') && v.some((x) => x.id === 'gmp'));
  assert.ok(v.length < m.marks.length);
});

test('area bonus only for picked districts', () => {
  assert.equal(areaBonus('daegu', ['27110'], [128.5806, 35.8687]), 8);
  assert.equal(areaBonus('daegu', ['27260'], [128.5806, 35.8687]), 0);
  assert.equal(areaBonus('daegu', [], [128.5806, 35.8687]), 0);
  assert.equal(areaBonus('daegu', ['27110'], undefined), 0);
});

// ── 검색 · 추천 순서: ① 고른 구+취향 ② 고른 구 나머지 ③ 구 밖 취향 ④ 나머지 (민 2026-12-19)
import { inPickedArea, rankByArea } from '../../lib/districts';

test('rankByArea: 구 안 취향 → 구 안 나머지 → 구 밖 취향 → 나머지, 구 밖도 남아요', () => {
  const items = [
    { id: 'outRest', inA: false, s: 0 },
    { id: 'outTaste', inA: false, s: 3 },
    { id: 'inRest', inA: true, s: 0 },
    { id: 'inTaste', inA: true, s: 1 },
    { id: 'inTasteBig', inA: true, s: 11 },
  ];
  const r = rankByArea(items, (x) => x.s, (x) => x.inA, true).map((x) => x.id);
  assert.deepEqual(r, ['inTasteBig', 'inTaste', 'inRest', 'outTaste', 'outRest']);
});

test('rankByArea: 구를 안 골랐으면 취향 순서 그대로 (지금 동작)', () => {
  const items = [
    { id: 'a', inA: true, s: 0 },
    { id: 'b', inA: false, s: 2 },
    { id: 'c', inA: true, s: 1 },
  ];
  assert.deepEqual(rankByArea(items, (x) => x.s, (x) => x.inA, false).map((x) => x.id), ['b', 'c', 'a']);
});

test('rankByArea: byScore=false 면 묶음 안에서 들어온 순서(가까운순 등)를 지켜요', () => {
  const items = [
    { id: 'n1', inA: false, s: 5 },
    { id: 'i1', inA: true, s: 0 },
    { id: 'i2', inA: true, s: 4 },
    { id: 'n2', inA: false, s: 0 },
  ];
  assert.deepEqual(rankByArea(items, (x) => x.s, (x) => x.inA, true, false).map((x) => x.id), ['i2', 'i1', 'n1', 'n2']);
});

test('inPickedArea: 고른 구 안/밖/좌표 없음', () => {
  assert.equal(inPickedArea([128.5806, 35.8687], { daegu: ['27110'] }), true);
  assert.equal(inPickedArea([128.5806, 35.8687], { daegu: ['27260'] }), false);
  assert.equal(inPickedArea(undefined, { daegu: ['27110'] }), false);
  assert.equal(inPickedArea([128.5806, 35.8687], {}), false);
});
