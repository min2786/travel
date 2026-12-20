import assert from 'node:assert/strict';
import { test } from 'node:test';

import { crowdLevel } from '../../lib/crowdCore';
import { matchName, normName } from '../../../supabase/functions/_shared/crowdMatch';

test('붐빔 단계', () => {
  assert.deepEqual([0, 44.9, 45, 64, 65, 79, 80, 100].map(crowdLevel), [1, 1, 2, 2, 3, 3, 4, 4]);
});

test('이름 맞추기: 같은 이름·띄어쓰기·괄호는 맞고, 짧은 이름 오매칭은 막아요', () => {
  assert.equal(normName('경복궁 (서울)'), '경복궁');
  const pool = ['경복궁', '남산서울타워', '서울숲', '북촌한옥마을'];
  assert.equal(matchName('경복궁', pool), '경복궁');
  assert.equal(matchName('N서울타워(남산서울타워)', pool), '남산서울타워');
  assert.equal(matchName('북촌 한옥마을', pool), '북촌한옥마을');
  assert.equal(matchName('숲', pool), undefined); // 3글자 미만
  assert.equal(matchName('명동교자', pool), undefined);
  assert.equal(matchName('', pool), undefined);
});
