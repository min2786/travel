import assert from 'node:assert/strict';
import test from 'node:test';
import { LIKE_GOAL, LIKE_HITS, LIKE_PLACES, ODD_SHOP } from '../facts';

test('취향마다 채울 곳 수는 여행이 길수록 줄지 않고, 목록에 그만큼의 곳이 있어요', () => {
  for (const [like, ids] of Object.entries(LIKE_HITS.seoul)) {
    const g = LIKE_GOAL.goal[like];
    assert.ok(g, like);
    assert.ok(g[0] <= g[1] && g[1] <= g[2], like);
    assert.ok(new Set(ids).size === ids.length && ids.length >= g[2], like);
  }
});

test('고른 취향에 점수를 더하는 K-POP·시장은 채울 곳 목록에도 있어요', () => {
  for (const l of ['kpop', 'market', 'shop']) for (const id of Object.keys(LIKE_PLACES.seoul[l])) assert.ok(LIKE_HITS.seoul[l].includes(id), `${l} ${id}`);
});

test('약국은 들를 가게가 아니고 올리브영은 맞아요', () => {
  assert.ok(ODD_SHOP.test('옵티마 웰니스 뮤지엄 약국 이태원점'));
  assert.ok(!ODD_SHOP.test('올리브영 명동 플래그십'));
});
