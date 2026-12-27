import assert from 'node:assert/strict';
import test from 'node:test';
import { DARK_NATURE } from '../facts';

const wild = (ko: string) => DARK_NATURE.re.test(ko) && !DARK_NATURE.lit.test(ko);

test('불빛 없는 바닷가와 오름과 숲은 해가 지면 안 가요', () => {
  for (const ko of ['중문색달해수욕장', '한라수목원', '이호테우해변', '종달리해변', '새별오름', '도두봉', '송악산', '신비의도로']) assert.ok(wild(ko), ko);
});

test('밤에 여는 곳과 시내는 막지 않아요', () => {
  for (const ko of ['천지연폭포', '수목원길 야시장', '새연교', '새섬공원', '용연구름다리', '동문재래시장', '누웨마루거리', '이중섭거리', '아르떼뮤지엄 제주']) assert.ok(!wild(ko), ko);
  assert.deepEqual(DARK_NATURE.cities, ['jeju']);
});
