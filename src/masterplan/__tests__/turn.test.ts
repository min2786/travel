import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Busy, costOf, makeTurns } from '../../../supabase/functions/masterplan/turn';

/** 시계를 손으로 돌려요: 일마다 ms 만큼 써요 */
const setup = (spent = 0) => {
  let t = 0;
  const turns = makeTurns({ base: spent, each: 0, rest: 1000, soft: 1600, hard: 1850 }, () => t);
  const log: string[] = [];
  const job = (name: string, ms: number, o: { pass?: 'no' | 'fail'; back?: boolean } = {}) =>
    turns.run({
      cost: ms,
      work: () => ((t += ms), log.push(`여기 ${name}`), name),
      pass: o.pass === 'no' ? undefined : async () => { if (o.pass === 'fail') throw new Error('끊김'); log.push(`넘김 ${name}`); return `${name}→`; },
      back: o.back,
    });
  return { turns, log, job, rest: (ms: number) => void (t += ms) };
};

test('짧은 여행 몇 개 뒤에 14일 여행 셋이 와도 한 대가 다 떠안지 않아요', async () => {
  const { turns, job } = setup(170);
  for (const n of ['가', '나', '다']) assert.equal(await job(n, 120), n);
  // 아직 1초를 안 썼으면 넘겨도 되돌아오니 여기서 하고, 넘은 뒤부터 넘겨요
  const r = await Promise.all([job('긴1', 728), job('긴2', 728), job('긴3', 728)]);
  assert.deepEqual(r, ['긴1', '긴2→', '긴3→']);
  assert.ok(turns.spent() < 1850);
});

test('1초를 넘게 썼어도 작은 일은 넘기지 않고 끝내요', async () => {
  const { job } = setup(0);
  await job('큰 것', 1100);
  assert.equal(await job('작은 것', 150), '작은 것');
  assert.equal(await job('긴 것', 728), '긴 것→');
});

test('처음 온 요청은 아무리 커도 여기서 해요', async () => {
  const { job } = setup(500);
  assert.equal(await job('큰 것', 2000, { pass: 'no' }), '큰 것');
});

test('되돌아온 요청은 자리가 있으면 여기서 해요', async () => {
  const { job } = setup(0);
  await job('가', 1050);
  assert.equal(await job('나', 700, { back: true }), '나');
  assert.equal(await job('다', 700, { back: true }), '다→');
});

test('더 넘길 수 없고 자리도 없으면 바쁘다고 해요 (끊겨서 모두 잃지 않게)', async () => {
  const { turns, job } = setup(0);
  await job('가', 1500);
  await assert.rejects(job('나', 700, { pass: 'no' }), Busy);
  await assert.rejects(job('다', 700, { pass: 'fail' }), Busy);
  assert.equal(turns.spent(), 1500);
});

test('넘기지 못했어도 자리가 있으면 여기서 하고, 일이 실패해도 다음 차례는 돌아요', async () => {
  const { job } = setup(0);
  await job('가', 1100);
  assert.equal(await job('나', 700, { pass: 'fail' }), '나');
  const other = makeTurns({ base: 0, each: 0, rest: 1000, soft: 1600, hard: 1850 }, () => 0);
  await assert.rejects(other.run({ cost: 1, work: () => { throw new Error('고장'); } }), /고장/);
  assert.equal(await other.run({ cost: 1, work: () => 'ok' }), 'ok');
});

test('한가한 대에 되돌아온 요청은 셈을 1초로 맞추고 여기서 해요 (같은 대로 맴돌지 않게)', async () => {
  const { turns, job, rest } = setup(0);
  await job('가', 1500);
  // 방금 끝났으면 아직 몰라요
  assert.equal(await job('나', 700, { back: true }), '나→');
  rest(300);
  assert.equal(await job('다', 700, { back: true }), '다');
  assert.equal(turns.spent(), 1700);
});

test('되돌아온 요청이 한꺼번에 와도 하나만 맡아요', async () => {
  const { turns, job, rest } = setup(0);
  await job('가', 1500);
  rest(1000);
  const r = await Promise.all([job('나', 700, { back: true }), job('다', 700, { back: true }), job('라', 700, { back: true })]);
  assert.deepEqual(r, ['나', '다→', '라→']);
  assert.ok(turns.spent() < 1850);
});

test('처음 온 요청으로는 셈을 내리지 않아요', async () => {
  const { turns, job, rest } = setup(0);
  await job('가', 1500);
  rest(5000);
  assert.equal(await job('나', 700), '나→');
  assert.equal(turns.spent(), 1500);
});

test('첫 여행을 마친 대는 3일 여행을 가볍게 보고 맡지 않아요 (2026-12-27 의 546)', async () => {
  const { turns, job } = setup(300);
  await job('첫 여행', 1000);
  assert.equal(await job('3일', costOf(3)), '3일→');
  assert.ok(turns.spent() < 1850);
});

test('되돌아온 아주 긴 여행도 쉬는 대에서는 맡아요 (끝없이 맴돌지 않게)', async () => {
  const { job, rest } = setup(0);
  await job('가', 1500);
  rest(300);
  assert.equal(await job('14일', costOf(14), { back: true }), '14일');
});

test('꼭 갈 곳이 많은 여행은 더 무겁게 봐요', () => {
  assert.equal(costOf(3, 2), costOf(3));
  assert.ok(costOf(3, 4) > costOf(3) && costOf(3, 10) > costOf(3, 4));
});
