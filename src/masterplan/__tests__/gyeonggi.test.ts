import assert from 'node:assert/strict';
import test from 'node:test';
import { COURSE_ONE_DAY, COURSES } from '../courses';

test('경기 코스는 모두 중심이 있고 이름이 겹치지 않아요', () => {
  assert.deepEqual(COURSE_ONE_DAY, ['gyeonggi']);
  const list = COURSES.gyeonggi;
  assert.equal(new Set(list.map((c) => c.ko)).size, list.length);
  for (const c of list) assert.ok(Object.values(c.core).some((x) => x >= 7), c.ko);
});

test('하루를 다 쓰는 곳은 그 코스 안에 있어요', () => {
  for (const c of Object.values(COURSES).flat()) if (c.whole) assert.ok(c.core[c.whole], c.ko);
});
