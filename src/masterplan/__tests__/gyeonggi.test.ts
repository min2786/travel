import assert from 'node:assert/strict';
import test from 'node:test';
import { COURSE_ONE_DAY, COURSES, coursesOf } from '../courses';
import type { Scored } from '../day';
import { tripDay } from '../hours';
import { acrossMin } from '../transport';

test('경기 코스는 모두 중심이 있고 이름이 겹치지 않아요', () => {
  assert.deepEqual(COURSE_ONE_DAY, ['gyeonggi']);
  const list = COURSES.gyeonggi;
  assert.equal(new Set(list.map((c) => c.ko)).size, list.length);
  // 공항 길목 코스는 가운데 날을 밀어내지 않게 일부러 점수가 낮아요
  for (const c of list) assert.ok(c.gate ? Object.values(c.core).every((x) => x < 7) : Object.values(c.core).some((x) => x >= 7), c.ko);
});

test('공항 길목 코스: 일산에 묵으면 돌아가는 날에 가고, 서울이나 수원에 묵으면 안 가요', () => {
  const geo: Record<string, [number, number]> = { 'kg-127197': [126.764, 37.657], 'kg-125555': [127.014, 37.282], 'kg-128168': [126.698, 37.789], 'kg-1624958': [127.181, 37.479] };
  const all = Object.entries(geo).map(([id, g]) => ({ p: { id, geo: g } })) as unknown as Scored[];
  const at = (h: [number, number]) => coursesOf('gyeonggi', all, [{ day: tripDay('04.22'), hotel: h, from: h, room: 2, gate: true, out: true }], { likes: [] } as never, (a, b) => acrossMin(a, b, false))?.[0]?.ko;
  assert.equal(at([126.748, 37.669]), '고양 일산');
  assert.notEqual(at([126.986, 37.5636]), '고양 일산');
  assert.notEqual(at([126.9245, 37.557]), '고양 일산');
  assert.notEqual(at([127.0, 37.266]), '고양 일산');
});

test('하루를 다 쓰는 곳은 그 코스 안에 있어요', () => {
  for (const c of Object.values(COURSES).flat()) if (c.whole) assert.ok(c.core[c.whole], c.ko);
});
