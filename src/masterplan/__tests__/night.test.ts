import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { NIGHTS, NIGHT_SPOTS, NOT_NIGHT, WAKE } from '../facts';

test('아침·밤 답은 관리페이지의 질문과 이름이 같아요', () => {
  const html = readFileSync(new URL('../../../admin/public/index.html', import.meta.url), 'utf8');
  for (const id of [...Object.keys(WAKE), ...Object.keys(NIGHTS)]) assert.ok(html.includes(`"id":"${id}"`), id);
});

test('늦게까지 놀수록 늦게 돌아오고 밤에 더 들러요', () => {
  const { night_early: a, night_mid: b, night_late: c } = NIGHTS;
  assert.ok(a.end < b.end && b.end < c.end && a.add === 0 && b.add < c.add);
  assert.ok(WAKE.wake_early < WAKE.wake_mid && WAKE.wake_mid < WAKE.wake_late);
});

test('술집은 심야까지 노는 사람에게만, 가족에게는 안 넣어요', () => {
  for (const id of ['sv-50161', 'sv-11053', 'sv-40935', 'sv-34998', 'sv-46095', 'sv-48779']) {
    const s = NIGHT_SPOTS.seoul[id];
    if (s) assert.ok(s.late && !s.who?.includes('family'), id);
  }
  assert.ok(NOT_NIGHT.test('동네 빵집이에요') && !NOT_NIGHT.test('한옥 카페예요'));
});
