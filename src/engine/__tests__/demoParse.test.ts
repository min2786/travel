import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseDemo } from '../../lib/demoParse';

const H = 'abcd1234-travel.min-d85.workers.dev';

test('미리보기 주소에서만 켜져요', () => {
  assert.equal(parseDemo('?demo=settings', 'travel.min-d85.workers.dev'), null);
  assert.equal(parseDemo('?demo=settings', 'evil.example'), null);
  assert.deepEqual(parseDemo('?demo=settings:sources', H), { settings: 'sources' });
  assert.deepEqual(parseDemo('?demo=settings', 'localhost'), { settings: true });
});

test('장소·날·새 여행 바로가기', () => {
  const d = parseDemo('?demo=place:seoul:kto-2544497;day:2;trip:seoul,busan:12.30:3', H)!;
  assert.deepEqual(d.place, { city: 'seoul', id: 'kto-2544497' });
  assert.equal(d.day, 1);
  assert.deepEqual(d.trip!.dates, ['12.30', '12.31', '1.1']);
  assert.deepEqual(d.trip!.days, [['seoul'], ['busan'], ['busan']]);
  assert.equal(parseDemo('?demo=place:mars:x', H), null);
  assert.equal(parseDemo('?demo=place:seoul:a%20b', H), null);
});

test('붐빔 예측 샘플 바로가기', () => {
  assert.equal(parseDemo('?demo=trip:seoul:12.24:3;crowd', H)!.crowd, true);
  assert.equal(parseDemo('?demo=crowd', 'travel.min-d85.workers.dev'), null);
});

test('share 바로가기: 공유예시작동 바로 재생', () => {
  assert.deepEqual(parseDemo('?demo=share', 'localhost'), { share: true });
  assert.equal(parseDemo('?demo=share', 'travel.min-d85.workers.dev'), null);
});

test('머문 자리 바로가기 stay:n', () => {
  assert.deepEqual(parseDemo('?demo=stay:3', H), { stay: 2 });
  assert.equal(parseDemo('?demo=stay:abc', H), null);
});

test('친구 화면 바로가기', () => {
  assert.deepEqual(parseDemo('?demo=friend', H), { friend: true });
});
