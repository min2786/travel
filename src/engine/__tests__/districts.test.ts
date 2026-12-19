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
