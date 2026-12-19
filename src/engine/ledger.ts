/**
 * 여행정산 (割り勘 · Trip Settle-up) 계산 엔진 (민 기획안 2026-12-17, 1차 2026-12-19).
 * React·서버 없이 도는 순수 계산. 서버 함수 ledger_close 가 같은 규칙으로 다시 검산해요.
 *
 * 규칙
 * - 금액은 모두 통화 최소 단위 정수 (원 1원, 엔 1엔, 달러 1센트). 소수는 환율을 곱하는 순간 한 번만 반올림.
 * - 사람별 잔액 = 낸 회비 + 자기 돈으로 낸 공동 지출 − 내 몫의 합 (+ 받을 돈, − 낼 돈).
 * - 회비 잔고 = 모인 회비 − 회비에서 낸 지출. 총무가 들고 있으니 총무 잔액에서 빼요.
 * - 모든 잔액 합은 0. 아니면 문제 기록을 돌려주고 마감을 막아요.
 * - 몫이 낸 사람 한 명뿐인 지출(내 기념품)과 "나만 보기" 기록은 정산에서 빠지고 내 가계부에만.
 * - 환불은 원래 지출과 같은 낸 사람·대상·비율로 빼요. 건넨 돈 = 준 사람 +, 받은 사람 −.
 * - 똑같이 나누고 남는 몇 원은 1원씩, 기록마다 시작하는 사람을 바꿔 가며 나눠요.
 * - 송금: 잔액을 정산 단위(원 10원, 엔 1엔)로 먼저 반올림하되 합 0 유지(나머지 큰 순서),
 *   10명까지 정확한 최소 횟수, 11명부터 큰 금액끼리 차례로, 또는 모두 총무와 주고받기.
 */

export type LedgerCurrency = 'KRW' | 'JPY' | 'USD' | 'CNY' | 'HKD' | 'TWD' | 'EUR';
export const LEDGER_CURRENCIES: LedgerCurrency[] = ['KRW', 'JPY', 'USD', 'CNY', 'HKD', 'TWD', 'EUR'];

/** 통화마다 소수 자리 (최소 단위 = 10^-digits) */
export const MINOR_DIGITS: Record<LedgerCurrency, number> = {
  KRW: 0,
  JPY: 0,
  USD: 2,
  CNY: 2,
  HKD: 2,
  TWD: 0,
  EUR: 2,
};

/** 송금 반올림 단위 (최소 단위 개수): 원 10원, 그 밖은 1단위 */
export const ROUND_UNIT: Record<LedgerCurrency, number> = {
  KRW: 10,
  JPY: 1,
  USD: 1,
  CNY: 1,
  HKD: 1,
  TWD: 1,
  EUR: 1,
};

export type LedgerMode = 'pool' | 'after';
export type EntryKind = 'contribution' | 'expense' | 'refund' | 'transfer';
export type SplitKind = 'equal' | 'weight' | 'exact';
export type Category = 'meal' | 'cafe' | 'move' | 'stay' | 'ticket' | 'shop';
export const CATEGORIES: Category[] = ['meal', 'cafe', 'move', 'stay', 'ticket', 'shop'];

export interface LedgerPerson {
  id: string;
  name: string;
  /** 앱 사용자면 연결 (이름만이면 없음) */
  userId?: string | null;
  /** 중간 합류 · 먼저 떠남 (YYYY-MM-DD, 그날 포함) */
  from?: string | null;
  to?: string | null;
  team?: string | null;
}

export interface Share {
  personId: string;
  weight?: number;
  /** split 'exact' 일 때 정산 통화 최소 단위 금액 */
  exact?: number;
}

export interface Fx {
  /** 원래 통화 1 = 정산 통화 rate (큰 단위끼리) */
  rate: number;
  /** 환율 날짜 (fx_rates.updated_at) */
  at?: string | null;
  /** 직접 넣은 환율 */
  manual?: boolean;
}

export interface LedgerEntry {
  id: string;
  /** 1원 나눠 주기 시작 위치를 바꾸는 번호 (기록 순서) */
  seq: number;
  kind: EntryKind;
  /** 낸 사람 (회비에서 냈으면 null). 회비 입금은 입금한 사람, 건넨 돈은 준 사람 */
  paidBy: string | null;
  fromPool?: boolean;
  /** 원래 금액 (원래 통화 최소 단위) */
  amount: number;
  currency: LedgerCurrency;
  fx?: Fx | null;
  /** 정산 통화 금액을 직접 고친 값 (카드 명세서) — 있으면 우선 */
  settleOverride?: number | null;
  split: SplitKind;
  /** 몫 대상. 건넨 돈은 받은 사람 한 명 */
  shares: Share[];
  /** 돌려받음: 원래 지출 id */
  refundOf?: string | null;
  category?: Category | null;
  title?: string;
  memo?: string;
  /** YYYY-MM-DD */
  spentAt: string;
  visibility: 'shared' | 'private';
  createdBy?: string | null;
  deleted?: boolean;
}

export interface Ledger {
  mode: LedgerMode;
  currency: LedgerCurrency;
  /** 총무 (사람 id) */
  treasurer: string | null;
  people: LedgerPerson[];
  entries: LedgerEntry[];
}

export type ProblemCode =
  | 'no_rate'
  | 'no_shares'
  | 'unknown_person'
  | 'bad_amount'
  | 'exact_mismatch'
  | 'refund_missing'
  | 'pool_without_treasurer'
  | 'sum_not_zero';

export interface Problem {
  code: ProblemCode;
  entryId?: string;
}

export interface EntryCalc {
  id: string;
  /** 정산 통화 금액 (환불은 −) */
  settle: number;
  /** 사람별 몫 (정산 통화, 환불은 −) */
  shares: Record<string, number>;
  /** 정산에 들어감 */
  included: boolean;
  /** 나만 쓴 돈 (몫이 낸 사람 하나) */
  personal: boolean;
}

export interface LedgerCalc {
  /** 사람별 잔액 (총무는 회비 잔고를 뺀 값) */
  balances: Record<string, number>;
  contributed: Record<string, number>;
  /** 자기 돈으로 낸 공동 지출 (환불·건넨 돈 반영) */
  paid: Record<string, number>;
  /** 몫 합 */
  share: Record<string, number>;
  pool: { collected: number; spent: number; balance: number };
  /** 공동으로 쓴 돈 합 (지출 − 환불, 건넨 돈·회비 제외) */
  totalSpent: number;
  sum: number;
  problems: Problem[];
  entries: Record<string, EntryCalc>;
}

const sumOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** 환율 표(원 1 = 그 통화 per_krw)로 from → to 환율 (큰 단위끼리). 없으면 null — 지어내지 않아요 */
export function rateBetween(
  from: LedgerCurrency,
  to: LedgerCurrency,
  perKrw: Partial<Record<LedgerCurrency, number>>,
): number | null {
  if (from === to) return 1;
  const pk = (c: LedgerCurrency) => (c === 'KRW' ? 1 : perKrw[c]);
  const a = pk(from);
  const b = pk(to);
  if (!a || !b || !(a > 0) || !(b > 0)) return null;
  return b / a;
}

/** 원래 금액 → 정산 통화 최소 단위. 환율이 없으면 null */
export function toSettle(e: Pick<LedgerEntry, 'amount' | 'currency' | 'fx' | 'settleOverride'>, cur: LedgerCurrency): number | null {
  if (e.settleOverride != null && Number.isFinite(e.settleOverride)) return Math.round(e.settleOverride);
  if (e.currency === cur) return e.amount;
  if (!e.fx || !(e.fx.rate > 0)) return null;
  const major = e.amount / 10 ** MINOR_DIGITS[e.currency];
  return Math.round(major * e.fx.rate * 10 ** MINOR_DIGITS[cur]);
}

/**
 * total 을 가중치대로 정수로 나눠요 (나머지 큰 순서, 같으면 seq 로 돌아가며).
 * 똑같이 나누기 = 모두 가중치 1 → 남는 몇 원은 seq mod n 번째 사람부터 1원씩.
 */
export function allocate(total: number, weights: number[], seq: number): number[] {
  const n = weights.length;
  if (!n) return [];
  if (total < 0) return allocate(-total, weights, seq).map((x) => -x || 0);
  const W = sumOf(weights);
  if (!(W > 0)) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / W);
  const out = exact.map((x) => Math.floor(x + 1e-9));
  let left = total - sumOf(out);
  const start = ((seq % n) + n) % n;
  const order = weights
    .map((_, i) => i)
    .sort((a, b) => {
      const ra = exact[a] - out[a];
      const rb = exact[b] - out[b];
      if (Math.abs(ra - rb) > 1e-9) return rb - ra;
      // 같은 나머지: seq 에서 시작해 돌아가며
      return ((a - start + n) % n) - ((b - start + n) % n);
    });
  for (let k = 0; left > 0; k = (k + 1) % n, left--) out[order[k]] += 1;
  return out;
}

/** 그날 여행에 있던 사람인지 (중간 합류 · 먼저 떠남) */
export function activeOn(p: LedgerPerson, day: string): boolean {
  if (p.from && day < p.from) return false;
  if (p.to && day > p.to) return false;
  return true;
}

/** 새 지출의 기본 몫 대상: 그날 있던 사람, 팀 여행이면 내 팀 */
export function defaultSharers(people: LedgerPerson[], day: string, myTeam?: string | null): string[] {
  return people.filter((p) => activeOn(p, day) && (!myTeam || p.team === myTeam)).map((p) => p.id);
}

function splitShares(e: LedgerEntry, settle: number, problems: Problem[]): Record<string, number> | null {
  const ids = e.shares.map((s) => s.personId);
  if (!ids.length) {
    problems.push({ code: 'no_shares', entryId: e.id });
    return null;
  }
  let amounts: number[];
  if (e.split === 'exact') {
    amounts = e.shares.map((s) => Math.round(s.exact ?? 0));
    if (sumOf(amounts) !== settle) {
      problems.push({ code: 'exact_mismatch', entryId: e.id });
      return null;
    }
  } else {
    const w = e.split === 'weight' ? e.shares.map((s) => Math.max(0, s.weight ?? 1)) : e.shares.map(() => 1);
    amounts = allocate(settle, w, e.seq);
  }
  const out: Record<string, number> = {};
  ids.forEach((id, i) => (out[id] = (out[id] ?? 0) + amounts[i]));
  return out;
}

/** 장부 계산: 사람별 잔액 · 회비 잔고 · 문제 기록 */
export function computeLedger(l: Ledger): LedgerCalc {
  const ids = new Set(l.people.map((p) => p.id));
  const zero = () => Object.fromEntries(l.people.map((p) => [p.id, 0])) as Record<string, number>;
  const contributed = zero();
  const paid = zero();
  const share = zero();
  const problems: Problem[] = [];
  const entries: Record<string, EntryCalc> = {};
  const pool = { collected: 0, spent: 0, balance: 0 };
  let totalSpent = 0;
  const live = l.entries.filter((e) => !e.deleted);
  const byId = new Map(live.map((e) => [e.id, e]));

  for (const e of live) {
    const calc: EntryCalc = { id: e.id, settle: 0, shares: {}, included: false, personal: false };
    entries[e.id] = calc;
    if (e.visibility === 'private') {
      // 나만 보기: 정산 밖. 내 가계부용 금액만 (환율 없으면 0)
      calc.settle = toSettle(e, l.currency) ?? 0;
      calc.personal = true;
      continue;
    }
    if (!(e.amount > 0) || !Number.isInteger(e.amount)) {
      problems.push({ code: 'bad_amount', entryId: e.id });
      continue;
    }
    const settle = toSettle(e, l.currency);
    if (settle == null) {
      problems.push({ code: 'no_rate', entryId: e.id });
      continue;
    }

    if (e.kind === 'contribution') {
      if (!e.paidBy || !ids.has(e.paidBy)) {
        problems.push({ code: 'unknown_person', entryId: e.id });
        continue;
      }
      calc.settle = settle;
      calc.included = true;
      contributed[e.paidBy] += settle;
      pool.collected += settle;
      continue;
    }

    // 환불은 원래 지출의 낸 사람 · 대상 · 비율을 그대로 써요
    let src: LedgerEntry = e;
    let sign = 1;
    if (e.kind === 'refund') {
      const orig = e.refundOf ? byId.get(e.refundOf) : undefined;
      const oc = orig ? entries[orig.id] : undefined;
      if (!orig || !oc || !oc.included) {
        problems.push({ code: 'refund_missing', entryId: e.id });
        continue;
      }
      src = {
        ...e,
        paidBy: orig.paidBy,
        fromPool: orig.fromPool,
        split: 'weight',
        shares: Object.entries(oc.shares).map(([personId, v]) => ({ personId, weight: Math.abs(v) })),
      };
      sign = -1;
    }
    const pool$ = !!src.fromPool;
    if (!pool$ && (!src.paidBy || !ids.has(src.paidBy))) {
      problems.push({ code: 'unknown_person', entryId: e.id });
      continue;
    }
    if (src.shares.some((s) => !ids.has(s.personId))) {
      problems.push({ code: 'unknown_person', entryId: e.id });
      continue;
    }
    const sh = splitShares(src, settle, problems);
    if (!sh) continue;
    const signed: Record<string, number> = {};
    for (const [k, v] of Object.entries(sh)) signed[k] = sign * v || 0;
    calc.settle = sign * settle;
    calc.shares = signed;
    const sharers = Object.keys(signed);
    // 몫이 낸 사람 하나뿐 = 나만 쓴 돈 (정산 영향 없음 → 내 가계부만)
    if (!pool$ && e.kind === 'expense' && sharers.length === 1 && sharers[0] === src.paidBy) {
      calc.personal = true;
      continue;
    }
    calc.included = true;
    if (pool$) pool.spent += sign * settle;
    else paid[src.paidBy!] += sign * settle;
    for (const [k, v] of Object.entries(signed)) share[k] += v;
    if (e.kind !== 'transfer') totalSpent += sign * settle;
  }

  pool.balance = pool.collected - pool.spent;
  const balances = zero();
  for (const p of l.people) balances[p.id] = contributed[p.id] + paid[p.id] - share[p.id];
  if (pool.balance !== 0) {
    if (l.treasurer && ids.has(l.treasurer)) balances[l.treasurer] -= pool.balance;
    else problems.push({ code: 'pool_without_treasurer' });
  }
  const sum = sumOf(Object.values(balances));
  if (sum !== 0) problems.push({ code: 'sum_not_zero' });
  return { balances, contributed, paid, share, pool, totalSpent, sum, problems, entries };
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

export interface Rounded {
  balances: Record<string, number>;
  /** 실제로 생긴 사람별 최대 차이 (최소 단위) */
  maxDiff: number;
}

/** 잔액을 unit 단위로 반올림하되 합이 0으로 남게 (나머지 큰 순서로 올림) */
export function roundBalances(bal: Record<string, number>, unit: number): Rounded {
  const ids = Object.keys(bal);
  if (unit <= 1) return { balances: { ...bal }, maxDiff: 0 };
  const floor = ids.map((id) => Math.floor(bal[id] / unit) * unit);
  const rem = ids.map((id, i) => bal[id] - floor[i]);
  const total = sumOf(ids.map((id) => bal[id]));
  // 합이 0이 아닌 장부에는 쓰지 않아요 (마감 전에 막힘). 그래도 들어오면 가능한 만큼만
  let ups = Math.round((total - sumOf(floor)) / unit);
  const order = ids.map((_, i) => i).sort((a, b) => rem[b] - rem[a] || a - b);
  const out: Record<string, number> = {};
  ids.forEach((id, i) => (out[id] = floor[i]));
  for (const i of order) {
    if (ups <= 0) break;
    out[ids[i]] += unit;
    ups--;
  }
  const maxDiff = Math.max(0, ...ids.map((id) => Math.abs(out[id] - bal[id])));
  return { balances: out, maxDiff };
}

/** 한 묶음 안: 작은 빚부터, 받을 돈이 가장 큰 사람에게 */
function settleGroup(items: { id: string; v: number }[], out: Transfer[]) {
  const debt = items.filter((x) => x.v < 0).map((x) => ({ ...x, v: -x.v }));
  const cred = items.filter((x) => x.v > 0).map((x) => ({ ...x }));
  debt.sort((a, b) => a.v - b.v);
  for (const d of debt) {
    while (d.v > 0) {
      cred.sort((a, b) => b.v - a.v);
      const c = cred[0];
      if (!c || c.v <= 0) return;
      const amt = Math.min(d.v, c.v);
      out.push({ from: d.id, to: c.id, amount: amt });
      d.v -= amt;
      c.v -= amt;
    }
  }
}

/** 11명부터: 낼 돈이 가장 큰 사람과 받을 돈이 가장 큰 사람을 차례로 */
function greedyBig(items: { id: string; v: number }[]): Transfer[] {
  const out: Transfer[] = [];
  const debt = items.filter((x) => x.v < 0).map((x) => ({ ...x, v: -x.v }));
  const cred = items.filter((x) => x.v > 0).map((x) => ({ ...x }));
  for (;;) {
    debt.sort((a, b) => b.v - a.v);
    cred.sort((a, b) => b.v - a.v);
    const d = debt[0];
    const c = cred[0];
    if (!d || !c || d.v <= 0 || c.v <= 0) break;
    const amt = Math.min(d.v, c.v);
    out.push({ from: d.id, to: c.id, amount: amt });
    d.v -= amt;
    c.v -= amt;
  }
  return out;
}

/** 정확한 최소 송금: 합 0 묶음으로 최대한 많이 나누고 (횟수 = 사람 수 − 묶음 수), 묶음마다 정리 */
function exactMin(items: { id: string; v: number }[]): Transfer[] {
  const n = items.length;
  const full = (1 << n) - 1;
  const sums = new Array<number>(full + 1).fill(0);
  const dp = new Array<number>(full + 1).fill(0);
  for (let m = 1; m <= full; m++) {
    const low = m & -m;
    const i = 31 - Math.clz32(low);
    sums[m] = sums[m ^ low] + items[i].v;
    let best = 0;
    for (let j = 0; j < n; j++) if (m & (1 << j)) best = Math.max(best, dp[m ^ (1 << j)]);
    dp[m] = best + (sums[m] === 0 ? 1 : 0);
  }
  // 되짚어 묶음 찾기
  const groups: number[][] = [];
  let cur: number[] = [];
  let m = full;
  while (m) {
    const need = dp[m] - (sums[m] === 0 ? 1 : 0);
    let pick = -1;
    for (let j = 0; j < n; j++) {
      if (m & (1 << j) && dp[m ^ (1 << j)] === need) {
        pick = j;
        break;
      }
    }
    cur.push(pick);
    m ^= 1 << pick;
    if (sums[m] === 0) {
      groups.push(cur);
      cur = [];
    }
  }
  const out: Transfer[] = [];
  for (const g of groups) settleGroup(g.map((i) => items[i]), out);
  return out;
}

export type PairMethod = 'min' | 'treasurer';

/** 송금 목록 (반올림한 잔액으로) */
export function planTransfers(bal: Record<string, number>, method: PairMethod = 'min', treasurer?: string | null): Transfer[] {
  // 사람 순서를 지켜요 (장부에 넣은 순서 = 결과가 매번 같게)
  const items = Object.entries(bal)
    .map(([id, v]) => ({ id, v }))
    .filter((x) => x.v !== 0);
  if (!items.length) return [];
  if (method === 'treasurer' && treasurer && treasurer in bal) {
    return items
      .filter((x) => x.id !== treasurer)
      .map((x) => (x.v < 0 ? { from: x.id, to: treasurer, amount: -x.v } : { from: treasurer, to: x.id, amount: x.v }));
  }
  if (items.length <= 10) return exactMin(items);
  return greedyBig(items);
}

export interface Settlement {
  calc: LedgerCalc;
  rounded: Rounded;
  transfers: Transfer[];
  unit: number;
  /** 마감할 수 있는지 (문제 없음 · 합 0) */
  ok: boolean;
}

/** 장부 → 계산 + 반올림 + 송금 */
export function settle(l: Ledger, method: PairMethod = 'min', unit = ROUND_UNIT[l.currency]): Settlement {
  const calc = computeLedger(l);
  const ok = calc.problems.length === 0 && calc.sum === 0;
  const rounded = ok ? roundBalances(calc.balances, unit) : { balances: { ...calc.balances }, maxDiff: 0 };
  const transfers = ok ? planTransfers(rounded.balances, method, l.treasurer) : [];
  return { calc, rounded, transfers, unit, ok };
}

/** 내 가계부: 내가 낸 돈, 내 몫, 나만 쓴 돈, 아직 공유 안 한 기록 수 */
export function myBook(l: Ledger, calc: LedgerCalc, me: string) {
  let paidByMe = 0;
  let myShare = 0;
  let personal = 0;
  let unshared = 0;
  for (const e of l.entries) {
    if (e.deleted) continue;
    const c = calc.entries[e.id];
    if (!c) continue;
    if (e.visibility === 'private') {
      if (e.paidBy === me || e.createdBy === me) {
        unshared++;
        personal += c.settle;
      }
      continue;
    }
    if (c.personal) {
      if (e.paidBy === me) personal += c.settle;
      continue;
    }
    if (!c.included || e.kind === 'contribution' || e.kind === 'transfer') continue;
    if (!e.fromPool && e.paidBy === me && e.kind === 'expense') paidByMe += c.settle;
    if (e.kind === 'refund') {
      const o = e.refundOf ? l.entries.find((x) => x.id === e.refundOf) : undefined;
      if (o && !o.fromPool && o.paidBy === me) paidByMe += c.settle;
    }
    myShare += c.shares[me] ?? 0;
  }
  return { paidByMe, myShare, personal, unshared, total: myShare + personal };
}

/** 회비 게이지 색: 넉넉 · 빠듯 · 부족 */
export function poolLevel(pool: LedgerCalc['pool']): 'ok' | 'tight' | 'impossible' {
  if (pool.collected <= 0) return pool.balance < 0 ? 'impossible' : 'ok';
  const r = pool.balance / pool.collected;
  return r >= 0.5 ? 'ok' : r >= 0.2 ? 'tight' : 'impossible';
}

/**
 * 회비가 모자랄 때 1인당 더 걷을 금액 제안 (정산 통화 최소 단위). 넉넉하면 0.
 * 남은 회비가 20% 아래면: 1인당 낸 회비의 30%와 지금 모자란 돈 중 큰 쪽을, 원은 1만 원 · 엔은 1,000엔 단위로 올림.
 */
export function topUpSuggestion(calc: LedgerCalc, people: number, cur: LedgerCurrency): number {
  if (people <= 0 || poolLevel(calc.pool) !== 'impossible' || calc.pool.collected <= 0) return 0;
  const step = cur === 'KRW' ? 10000 : cur === 'JPY' ? 1000 : 10 * 10 ** MINOR_DIGITS[cur];
  const per = calc.pool.collected / people;
  const short = Math.max(0, -calc.pool.balance) / people;
  return Math.max(step, Math.ceil(Math.max(per * 0.3, short) / step) * step);
}

/** 최소 단위 정수 → 화면 숫자 (₩12,340 / ¥1,234 / $12.30) */
export function fmtMoney(v: number, cur: LedgerCurrency, opts: { sign?: boolean } = {}): string {
  const d = MINOR_DIGITS[cur];
  const abs = Math.abs(v) / 10 ** d;
  const n = abs.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sym: Record<LedgerCurrency, string> = { KRW: '₩', JPY: '¥', USD: '$', CNY: 'CN¥', HKD: 'HK$', TWD: 'NT$', EUR: '€' };
  const s = v < 0 ? '−' : opts.sign && v > 0 ? '+' : '';
  return `${s}${sym[cur]}${n}`;
}

/** 화면 숫자 → 최소 단위 정수 (키패드 입력) */
export function parseMoney(text: string, cur: LedgerCurrency): number {
  const d = MINOR_DIGITS[cur];
  const n = Number(text.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10 ** d);
}
