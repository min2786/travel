import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cmpVer,
  isFaq,
  kst,
  mergeCities,
  noticeLive,
  refresh,
  validate,
  type RcClient,
  type Stored,
} from '../../lib/rcCore';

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

test('도시 목록 검사', () => {
  const ok = [{ id: 'daegu', ja: '大邱', ko: '대구', d1: { ja: 'a', ko: 'b' }, soon: false, hide: false, img: '' }];
  assert.equal(validate({ 'region.cities': ok }), null);
  assert.equal(validate({ 'region.cities': [] }), 'bad region.cities');
  assert.equal(validate({ 'region.cities': [...ok, ...ok] }), 'bad region.cities'); // 같은 코드 두 번
  assert.equal(validate({ 'region.cities': [{ ...ok[0], id: 'Bad Id' }] }), 'bad region.cities');
  assert.equal(validate({ 'region.cities': [{ ...ok[0], img: 'http://x.jp/a.jpg' }] }), 'bad region.cities');
  assert.equal(validate({ 'region.cities': [{ ...ok[0], img: 'https://x.supabase.co/a.jpg' }] }), null);
  assert.equal(validate({ 'region.head': { title: { ja: 't' } } }), null);
});

test('도시 목록 합치기', () => {
  type B = { id: string; n: string; soon?: boolean };
  const base: B[] = [
    { id: 'seoul', n: 's' },
    { id: 'daegu', n: 'd' },
    { id: 'daejeon', n: 'j', soon: true },
  ];
  const mk = (c: { id: string; ja: string; soon?: boolean }, b?: B): B => ({
    id: c.id,
    n: c.ja,
    soon: !!c.soon || b?.soon,
  });
  // 순서 바꾸기 · 숨기기 · 새 도시는 곧 추가 · 빠진 기본 도시는 뒤에
  const out = mergeCities(
    base,
    [
      { id: 'daegu', ja: '大邱' },
      { id: 'jeonju', ja: '全州' },
      { id: 'seoul', ja: 'ソウル', hide: true },
    ],
    mk,
  );
  assert.deepEqual(
    out.map((x) => [x.id, !!x.soon]),
    [
      ['daegu', false],
      ['jeonju', true],
      ['daejeon', true],
    ],
  );
  // 고를 수 있는 도시가 없으면 앱 기본 목록
  assert.equal(
    mergeCities(
      base,
      [
        { id: 'seoul', ja: 's', hide: true },
        { id: 'daegu', ja: 'd', hide: true },
      ],
      mk,
    ),
    base,
  );
  // 이상한 값이면 앱 기본 목록
  assert.equal(mergeCities(base, 'x', mk), base);
});

test('isFaq: 자주 묻는 질문 목록 검사', () => {
  const ok = { id: 'login', q: { ja: 'Q', ko: '질문' }, a: { ja: 'A' } };
  assert.equal(isFaq([ok]), true);
  assert.equal(isFaq([]), true);
  // 같은 id 두 번
  assert.equal(isFaq([ok, ok]), false);
  // 답이 너무 김
  assert.equal(isFaq([{ ...ok, a: { ja: 'x'.repeat(2001) } }]), false);
  // id 형식
  assert.equal(isFaq([{ ...ok, id: 'Bad Id' }]), false);
  // 일본어 질문 없음
  assert.equal(isFaq([{ ...ok, q: { ko: '질문' } }]), false);
  assert.equal(isFaq('x'), false);
});
