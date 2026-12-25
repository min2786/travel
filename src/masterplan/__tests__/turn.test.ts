import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeTurns } from '../../../supabase/functions/masterplan/turn';

/** 시계를 손으로 돌려요: 일마다 ms 만큼 써요 */
const setup = (budget: number) => {
  let t = 0;
  const turns = makeTurns(budget, () => t);
  const log: string[] = [];
  const job = (name: string, ms: number, pass = true) =>
    turns.run(ms, () => ((t += ms), log.push(`여기 ${name}`), name), pass ? async () => (log.push(`넘김 ${name}`), `${name}→`) : undefined);
  return { turns, log, job };
};

test('한 대가 정한 만큼 쓰면 나머지는 다른 대로 넘겨요', async () => {
  const { turns, job } = setup(900);
  const r = await Promise.all([job('가', 300), job('나', 300), job('다', 300), job('라', 300), job('마', 100)]);
  assert.deepEqual(r, ['가', '나', '다', '라→', '마→']);
  assert.equal(turns.used(), 900);
});

test('처음 온 요청은 아무리 커도 여기서 해요', async () => {
  const { job } = setup(500);
  assert.equal(await job('큰 것', 2000), '큰 것');
  assert.equal(await job('다음', 10), '다음→');
});

test('여러 번 넘어온 요청(pass 없음)은 여기서 끝내요', async () => {
  const { job } = setup(100);
  await job('가', 100);
  assert.equal(await job('나', 100, false), '나');
});

test('넘기지 못하면 여기서 하고, 일이 실패해도 다음 차례는 돌아요', async () => {
  let t = 0;
  const turns = makeTurns(100, () => t);
  await turns.run(100, () => (t += 100));
  assert.equal(await turns.run(50, () => '여기', () => Promise.reject(new Error('끊김'))), '여기');
  const other = makeTurns(100, () => t);
  await assert.rejects(other.run(1, () => { throw new Error('고장'); }));
  assert.equal(await other.run(1, () => 'ok'), 'ok');
});
