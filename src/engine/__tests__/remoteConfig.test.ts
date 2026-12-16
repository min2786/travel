import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cmpVer, kst, noticeLive, refresh, validate, type RcClient, type Stored } from '../../lib/rcCore';

const fake = (v: unknown, rows: unknown[] | null, err?: string): RcClient => ({
  rpc: () => Promise.resolve({ data: v, error: null }),
  from: () => ({ select: () => Promise.resolve({ data: rows, error: err ? { message: err } : null }) }),
});
const base: Stored = { version: 1, values: { 'login.intro': { ja: '前', ko: '전' } } };

test('버전 비교', () => {
  assert.equal(cmpVer('1.0.0', '1.0.1'), -1);
  assert.equal(cmpVer('1.10', '1.9.9'), 1);
  assert.equal(cmpVer('2', '2.0.0'), 0);
});

test('한국 시간으로 읽기', () => {
  assert.equal(Date.parse(kst('2026-12-24T09:00')), Date.parse('2026-12-24T00:00:00Z'));
});

test('공지는 켜짐 + 기간 안 + 글자 있을 때만', () => {
  const n = { on: true, ja: 'お知らせ', ko: '공지', from: '2026-12-20T00:00', to: '2026-12-25T00:00' };
  assert.equal(noticeLive(n, 'ko', Date.parse('2026-12-21T00:00:00+09:00')), '공지');
  assert.equal(noticeLive(n, 'en', Date.parse('2026-12-21T00:00:00+09:00')), 'お知らせ');
  assert.equal(noticeLive(n, 'ko', Date.parse('2026-12-26T00:00:00+09:00')), null);
  assert.equal(noticeLive({ ...n, on: false }, 'ko', Date.parse('2026-12-21T00:00:00+09:00')), null);
});

test('모양 검사', () => {
  assert.equal(validate({ 'global.version': { latest: '1.2.0', min: '', msg: { ja: '', ko: '' } } }), null);
  assert.match(validate({ 'global.version': { latest: 'abc', min: '1.0' } })!, /global.version/);
  assert.match(validate({ 'login.hide': { google: 'yes' } })!, /login.hide/);
  assert.equal(validate({ 'region.copy': 'whatever' }), null);
});

test('같은 버전이면 안 받아요', async () => {
  assert.equal(await refresh(fake(1, []), base, () => {}), null);
});

test('새 버전: 받아서 바꾸고 이전 것을 남겨요', async () => {
  const logs: string[] = [];
  const r = await refresh(
    fake(2, [{ screen: 'login', item: 'intro', value: { ja: '新', ko: '새' }, version: 2 }]),
    base,
    (e) => logs.push(e.kind),
  );
  assert.equal(r!.version, 2);
  assert.deepEqual(r!.values['login.intro'], { ja: '新', ko: '새' });
  assert.equal(r!.prev!.version, 1);
  assert.deepEqual(logs, ['applied']);
});

test('검사에 걸리면 이전 게시본 그대로', async () => {
  const logs: string[] = [];
  const r = await refresh(
    fake(3, [{ screen: 'global', item: 'version', value: { latest: 'x' }, version: 3 }]),
    base,
    (e) => logs.push(e.kind),
  );
  assert.equal(r!.version, 1);
  assert.deepEqual(r!.values, base.values);
  assert.deepEqual(logs, ['invalid']);
});

test('받기 실패면 이전 게시본 그대로', async () => {
  const r = await refresh(fake(4, null, 'offline'), base, () => {});
  assert.equal(r!.version, 1);
  assert.equal(r!.log!.at(-1)!.kind, 'fetch_failed');
});

test('되돌린 나쁜 버전은 다시 안 받아요', async () => {
  assert.equal(await refresh(fake(5, []), { ...base, bad: [5] }, () => {}), null);
});
