/// <reference types="node" />
/**
 * 여행정산 계산 검증 (민 기획안 예시 숫자 2026-12-17).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  allocate,
  computeLedger,
  defaultSharers,
  fmtMoney,
  myBook,
  planTransfers,
  poolLevel,
  rateBetween,
  roundBalances,
  settle,
  toSettle,
  topUpSuggestion,
  type Ledger,
  type LedgerEntry,
  type LedgerMode,
} from '../ledger';

const people = [
  { id: 'min', name: '민' },
  { id: 'yui', name: '유이' },
  { id: 'miki', name: '미키' },
  { id: 'hana', name: '하나' },
];
const all = people.map((p) => ({ personId: p.id }));
let seq = 0;
const ex = (o: Partial<LedgerEntry> & Pick<LedgerEntry, 'amount'>): LedgerEntry => ({
  id: `e${++seq}`,
  seq,
  kind: 'expense',
  paidBy: 'min',
  currency: 'KRW',
  split: 'equal',
  shares: all,
  spentAt: '2026-12-21',
  visibility: 'shared',
  ...o,
});

function example(mode: LedgerMode): Ledger {
  seq = 0;
  const entries: LedgerEntry[] = [];
  if (mode === 'pool') {
    for (const p of people) entries.push(ex({ kind: 'contribution', paidBy: p.id, amount: 100000, shares: [] }));
  }
  entries.push(
    ex({ amount: 320000, title: '갈비·카페·교통', ...(mode === 'pool' ? { paidBy: null, fromPool: true } : { paidBy: 'min' }) }),
    ex({ amount: 60000, title: '저녁', paidBy: 'min' }),
    ex({ amount: 30000, title: '한복', paidBy: 'yui', shares: [{ personId: 'yui' }, { personId: 'miki' }] }),
    ex({ amount: 20000, title: '미키 기념품', paidBy: 'miki', shares: [{ personId: 'miki' }] }),
  );
  return { mode, currency: 'KRW', treasurer: 'min', people, entries };
}

test('example: shares per person', () => {
  for (const mode of ['pool', 'after'] as const) {
    const c = computeLedger(example(mode));
    assert.deepEqual(c.share, { min: 95000, yui: 110000, miki: 110000, hana: 95000 });
    assert.equal(c.sum, 0);
    assert.deepEqual(c.problems, []);
  }
});

test('example: pre-paid (pool 100,000 each)', () => {
  const s = settle(example('pool'));
  assert.equal(s.calc.pool.balance, 80000);
  assert.deepEqual(s.calc.balances, { min: -15000, yui: 20000, miki: -10000, hana: 5000 });
  assert.deepEqual(s.transfers, [
    { from: 'miki', to: 'yui', amount: 10000 },
    { from: 'min', to: 'yui', amount: 10000 },
    { from: 'min', to: 'hana', amount: 5000 },
  ]);
  assert.ok(s.ok);
});

test('example: pay later', () => {
  const s = settle(example('after'));
  assert.deepEqual(s.calc.balances, { min: 285000, yui: -80000, miki: -110000, hana: -95000 });
  assert.deepEqual(
    [...s.transfers].sort((a, b) => a.from.localeCompare(b.from)),
    [
      { from: 'hana', to: 'min', amount: 95000 },
      { from: 'miki', to: 'min', amount: 110000 },
      { from: 'yui', to: 'min', amount: 80000 },
    ],
  );
  assert.equal(s.calc.totalSpent, 410000);
});

test('personal souvenir stays out of settlement, shows in my book', () => {
  const l = example('after');
  const c = computeLedger(l);
  const souv = l.entries.find((e) => e.title === '미키 기념품')!;
  assert.equal(c.entries[souv.id].personal, true);
  assert.equal(c.entries[souv.id].included, false);
  const b = myBook(l, c, 'miki');
  assert.equal(b.personal, 20000);
  assert.equal(b.myShare, 110000);
});

test('private entry is excluded until shared', () => {
  const l = example('after');
  l.entries.push(ex({ amount: 40000, paidBy: 'hana', visibility: 'private', createdBy: 'hana' }));
  const c = computeLedger(l);
  assert.deepEqual(c.balances, { min: 285000, yui: -80000, miki: -110000, hana: -95000 });
  assert.equal(myBook(l, c, 'hana').unshared, 1);
  l.entries[l.entries.length - 1].visibility = 'shared';
  const c2 = computeLedger(l);
  assert.equal(c2.balances.hana, -95000 + 30000);
});

test('equal split: leftover won rotates by record', () => {
  assert.deepEqual(allocate(10, [1, 1, 1], 0), [4, 3, 3]);
  assert.deepEqual(allocate(10, [1, 1, 1], 1), [3, 4, 3]);
  assert.deepEqual(allocate(10, [1, 1, 1], 2), [3, 3, 4]);
  assert.deepEqual(allocate(-10, [1, 1, 1], 0), [-4, -3, -3]);
  assert.deepEqual(allocate(100, [1, 0.5], 0), [67, 33]);
  // 세 번 나누면 세 사람에게 1원씩 고르게
  const tot = [0, 1, 2].map((s) => allocate(10000, [1, 1, 1], s)).reduce((a, b) => a.map((x, i) => x + b[i]));
  assert.deepEqual(tot, [10000, 10000, 10000]);
});

test('refund uses the same payer, people and ratio', () => {
  seq = 0;
  const e1 = ex({ amount: 90000, paidBy: 'yui', shares: [{ personId: 'yui' }, { personId: 'miki' }, { personId: 'hana' }] });
  const r = ex({ kind: 'refund', amount: 30000, refundOf: e1.id, paidBy: null, shares: [] });
  const c = computeLedger({ mode: 'after', currency: 'KRW', treasurer: 'min', people, entries: [e1, r] });
  assert.deepEqual(c.balances, { min: 0, yui: 40000, miki: -20000, hana: -20000 });
  assert.equal(c.totalSpent, 60000);
});

test('transfer (handed money): giver +, receiver −', () => {
  seq = 0;
  const t = ex({ kind: 'transfer', amount: 50000, paidBy: 'yui', shares: [{ personId: 'hana' }] });
  const c = computeLedger({ mode: 'after', currency: 'KRW', treasurer: 'min', people, entries: [t] });
  assert.deepEqual(c.balances, { min: 0, yui: 50000, miki: 0, hana: -50000 });
  assert.equal(c.totalSpent, 0);
});

test('currency: fixed rate per record, missing rate is a problem (never invented)', () => {
  seq = 0;
  const yen = ex({ amount: 3000, currency: 'JPY', fx: { rate: 9.2 } });
  assert.equal(toSettle(yen, 'KRW'), 27600);
  assert.equal(toSettle({ amount: 27600, currency: 'KRW', fx: { rate: 0.1087 } }, 'JPY'), 3000);
  assert.equal(toSettle({ amount: 100, currency: 'JPY', settleOverride: 905 }, 'KRW'), 905);
  const noRate = ex({ amount: 3000, currency: 'JPY' });
  const c = computeLedger({ mode: 'after', currency: 'KRW', treasurer: 'min', people, entries: [noRate] });
  assert.deepEqual(c.problems, [{ code: 'no_rate', entryId: noRate.id }]);
  assert.equal(settle({ mode: 'after', currency: 'KRW', treasurer: 'min', people, entries: [noRate] }).ok, false);
  assert.equal(rateBetween('KRW', 'JPY', { JPY: 0.108 }), 0.108);
  assert.ok(Math.abs(rateBetween('JPY', 'KRW', { JPY: 0.108 })! - 9.259) < 0.001);
  assert.equal(rateBetween('USD', 'KRW', { JPY: 0.108 }), null);
});

test('yen ledger: yen pool settles to the yen', () => {
  seq = 0;
  const l: Ledger = {
    mode: 'pool',
    currency: 'JPY',
    treasurer: 'yui',
    people: people.slice(1, 3),
    entries: [
      ex({ kind: 'contribution', paidBy: 'yui', amount: 10000, currency: 'JPY', shares: [] }),
      ex({ kind: 'contribution', paidBy: 'miki', amount: 10000, currency: 'JPY', shares: [] }),
      ex({ amount: 7001, currency: 'JPY', paidBy: null, fromPool: true, shares: [{ personId: 'yui' }, { personId: 'miki' }] }),
    ],
  };
  const s = settle(l);
  assert.equal(s.calc.sum, 0);
  assert.equal(s.unit, 1);
  assert.deepEqual(s.calc.balances, { yui: -6499, miki: 6499 });
  assert.deepEqual(s.transfers, [{ from: 'yui', to: 'miki', amount: 6499 }]);
});

test('rounding to 10 won keeps the sum 0', () => {
  const r = roundBalances({ a: 12344, b: -6172, c: -6172 }, 10);
  assert.equal(Object.values(r.balances).reduce((x, y) => x + y, 0), 0);
  for (const v of Object.values(r.balances)) assert.equal(Math.abs(v % 10), 0);
  assert.ok(r.maxDiff <= 10);
  assert.deepEqual(r.balances, { a: 12340, b: -6170, c: -6170 });
});

test('minimum transfers: zero-sum groups are split apart', () => {
  const t = planTransfers({ a: 100, b: -100, c: 50, d: -30, e: -20 });
  assert.equal(t.length, 3);
  assert.ok(t.some((x) => x.from === 'b' && x.to === 'a' && x.amount === 100));
});

test('11+ people: biggest with biggest, at most n−1 transfers', () => {
  const bal: Record<string, number> = {};
  const vals = [500, 300, 200, -100, -100, -100, -150, -150, -200, -100, -100, 0];
  vals.forEach((v, i) => (bal[`p${i}`] = v));
  const t = planTransfers(bal);
  assert.ok(t.length <= 10);
  const net: Record<string, number> = {};
  for (const x of t) {
    net[x.from] = (net[x.from] ?? 0) - x.amount;
    net[x.to] = (net[x.to] ?? 0) + x.amount;
  }
  for (const [k, v] of Object.entries(bal)) assert.equal(net[k] ?? 0, v);
});

test('everyone with the treasurer', () => {
  const t = planTransfers({ min: -15000, yui: 20000, miki: -10000, hana: 5000 }, 'treasurer', 'min');
  assert.deepEqual(t, [
    { from: 'min', to: 'yui', amount: 20000 },
    { from: 'miki', to: 'min', amount: 10000 },
    { from: 'min', to: 'hana', amount: 5000 },
  ]);
});

test('late join / early leave: default sharers by date, team default', () => {
  const ps = [
    { id: 'a', name: 'A', team: 'A' },
    { id: 'b', name: 'B', from: '2026-12-22', team: 'A' },
    { id: 'c', name: 'C', to: '2026-12-21', team: 'B' },
  ];
  assert.deepEqual(defaultSharers(ps, '2026-12-21'), ['a', 'c']);
  assert.deepEqual(defaultSharers(ps, '2026-12-22'), ['a', 'b']);
  assert.deepEqual(defaultSharers(ps, '2026-12-22', 'A'), ['a', 'b']);
});

test('problems block closing: unknown person, exact mismatch', () => {
  seq = 0;
  const bad = ex({ amount: 1000, shares: [{ personId: 'ghost' }] });
  const ex2 = ex({ amount: 1000, split: 'exact', shares: [{ personId: 'min', exact: 400 }, { personId: 'yui', exact: 500 }] });
  const c = computeLedger({ mode: 'after', currency: 'KRW', treasurer: 'min', people, entries: [bad, ex2] });
  assert.deepEqual(
    c.problems.map((p) => p.code),
    ['unknown_person', 'exact_mismatch'],
  );
});

test('pool gauge and top-up suggestion', () => {
  seq = 0;
  const l: Ledger = {
    mode: 'pool',
    currency: 'KRW',
    treasurer: 'min',
    people,
    entries: [
      ...people.map((p) => ex({ kind: 'contribution', paidBy: p.id, amount: 100000, shares: [] })),
      ex({ amount: 350000, paidBy: null, fromPool: true }),
    ],
  };
  const c = computeLedger(l);
  assert.equal(poolLevel(c.pool), 'impossible');
  assert.equal(topUpSuggestion(c, 4, 'KRW'), 30000);
  assert.equal(poolLevel({ collected: 400000, spent: 100000, balance: 300000 }), 'ok');
});

test('money format', () => {
  assert.equal(fmtMoney(10000, 'KRW'), '₩10,000');
  assert.equal(fmtMoney(-1234, 'JPY'), '−¥1,234');
  assert.equal(fmtMoney(1230, 'USD', { sign: true }), '+$12.30');
});
