/**
 * 여행정산 장부 서버 연결 (표: supabase/migrations/20261219050000_ledger.sql).
 * 서버 표가 아직 없거나(적용 전) 함께 쓰는 여행이 아니면 null 을 돌려주고, 화면은 기기 안 장부로 돌아가요.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from './supabase';
import { currentUserId } from './auth';
import type {
  Category,
  EntryKind,
  LedgerCurrency,
  LedgerEntry,
  LedgerMode,
  LedgerPerson,
  PairMethod,
  SplitKind,
  Transfer,
} from '../engine/ledger';

export type LedgerStatus = 'open' | 'closed' | 'done';

export interface LedgerResult {
  id: string;
  version: number;
  currency: LedgerCurrency;
  balances: Record<string, number>;
  rounded: Record<string, number>;
  transfers: Transfer[];
  unit: number;
  maxDiff: number;
  at: string;
}

export interface Mark {
  sent?: string | null;
  received?: string | null;
}

export interface LedgerDoc {
  started: boolean;
  mode: LedgerMode;
  currency: LedgerCurrency;
  /** 총무 (사람 id) */
  treasurer: string | null;
  pairMethod: PairMethod;
  status: LedgerStatus;
  people: LedgerPerson[];
  entries: LedgerEntry[];
  results: LedgerResult[];
  /** 마지막 결과의 주고받기 체크: "from>to" */
  marks: Record<string, Mark>;
}

export const markKey = (t: Pick<Transfer, 'from' | 'to'>) => `${t.from}>${t.to}`;

/** 서버 표가 없을 때 (적용 전) */
const missing = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message ?? ''));

async function db() {
  return supabase && (await currentUserId()) ? supabase : null;
}

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** 서버 장부 읽기. null = 서버를 쓸 수 없음 (표 없음 · 로그인 전) → 기기 안 장부 */
export async function loadLedger(tripId: string): Promise<LedgerDoc | 'none' | null> {
  const s = await db();
  if (!s) return null;
  const { data: l, error } = await s.from('ledgers').select('*').eq('trip_id', tripId).maybeSingle();
  if (missing(error)) return null;
  if (error) throw error;
  if (!l) return 'none';
  const [pp, ee, rr] = await Promise.all([
    s.from('ledger_people').select('*').eq('trip_id', tripId).order('created_at'),
    s.from('ledger_entries').select('*, ledger_shares(*)').eq('trip_id', tripId).order('seq'),
    s.from('ledger_results').select('*').eq('trip_id', tripId).order('version'),
  ]);
  const people: LedgerPerson[] = (pp.data ?? []).map((p: Row) => ({
    id: p.id,
    name: p.name,
    userId: p.user_id,
    from: p.from_date,
    to: p.to_date,
    team: p.team,
  }));
  const entries: LedgerEntry[] = (ee.data ?? []).map((e: Row) => ({
    id: e.id,
    seq: Number(e.seq),
    kind: e.kind as EntryKind,
    paidBy: e.paid_by,
    fromPool: e.from_pool,
    amount: Number(e.amount),
    currency: e.currency,
    fx: e.fx,
    settleOverride: e.settle_override ? Number(e.settle_amount) : null,
    split: e.split as SplitKind,
    shares: (e.ledger_shares ?? []).map((x: Row) => ({
      personId: x.person_id,
      weight: Number(x.weight),
      exact: x.exact_amount == null ? undefined : Number(x.exact_amount),
    })),
    refundOf: e.refund_of,
    category: e.category as Category | null,
    title: e.title,
    memo: e.memo,
    spentAt: e.spent_at,
    visibility: e.visibility,
    createdBy: e.created_by,
    deleted: !!e.deleted_at,
  }));
  const results: LedgerResult[] = (rr.data ?? []).map((r: Row) => ({
    id: r.id,
    version: r.version,
    currency: r.currency,
    balances: r.balances,
    rounded: r.rounded,
    transfers: r.transfers,
    unit: r.rounding?.unit ?? 1,
    maxDiff: r.rounding?.max_diff ?? 0,
    at: r.created_at,
  }));
  const marks: Record<string, Mark> = {};
  const last = results[results.length - 1];
  if (last) {
    const { data: mm } = await s.from('ledger_marks').select('*').eq('result_id', last.id);
    for (const m of mm ?? []) marks[`${m.from_person}>${m.to_person}`] = { sent: m.sent_at, received: m.received_at };
  }
  const tre = people.find((p) => p.userId && p.userId === l.treasurer);
  return {
    started: true,
    mode: l.mode,
    currency: l.currency,
    treasurer: tre?.id ?? null,
    pairMethod: l.pair_method,
    status: l.status,
    people,
    entries,
    results,
    marks,
  };
}

const ok = <T extends { error: { message: string } | null }>(r: T) => {
  if (r.error) throw r.error;
  return r;
};

export async function startLedger(tripId: string, mode: LedgerMode, currency: LedgerCurrency) {
  const s = (await db())!;
  ok(await s.rpc('ledger_start', { t: tripId, p_mode: mode, p_currency: currency }));
}

export async function updateLedgerMeta(
  tripId: string,
  patch: { mode?: LedgerMode; currency?: LedgerCurrency; treasurerUser?: string; pairMethod?: PairMethod },
) {
  const s = (await db())!;
  const row: Row = { updated_at: new Date().toISOString() };
  if (patch.mode) row.mode = patch.mode;
  if (patch.currency) {
    row.currency = patch.currency;
    row.round_unit = patch.currency === 'KRW' ? 10 : 1;
  }
  if (patch.treasurerUser) row.treasurer = patch.treasurerUser;
  if (patch.pairMethod) row.pair_method = patch.pairMethod;
  ok(await s.from('ledgers').update(row).eq('trip_id', tripId));
}

export async function addPersonServer(tripId: string, p: LedgerPerson) {
  const s = (await db())!;
  ok(await s.from('ledger_people').insert({ id: p.id, trip_id: tripId, name: p.name }));
}

export async function updatePersonServer(p: LedgerPerson) {
  const s = (await db())!;
  ok(await s.from('ledger_people').update({ name: p.name, from_date: p.from ?? null, to_date: p.to ?? null }).eq('id', p.id));
}

export async function claimPersonServer(personId: string) {
  const s = (await db())!;
  ok(await s.rpc('ledger_claim_person', { p: personId }));
}

/** 기록 저장 (새로 · 고치기). shareAmounts = 사람별 계산된 몫 (정산 통화, +) */
export async function saveEntryServer(
  tripId: string,
  e: LedgerEntry,
  settleAmount: number,
  shareAmounts: Record<string, number>,
  isNew: boolean,
) {
  const s = (await db())!;
  const row: Row = {
    id: e.id,
    trip_id: tripId,
    seq: e.seq,
    kind: e.kind,
    paid_by: e.fromPool ? null : e.paidBy,
    from_pool: !!e.fromPool,
    amount: e.amount,
    currency: e.currency,
    fx: e.fx ?? null,
    settle_amount: Math.abs(settleAmount),
    settle_override: e.settleOverride != null,
    split: e.split,
    refund_of: e.refundOf ?? null,
    category: e.category ?? null,
    title: e.title ?? '',
    memo: e.memo ?? '',
    spent_at: e.spentAt,
    visibility: e.visibility,
  };
  if (isNew) ok(await s.from('ledger_entries').insert(row));
  else ok(await s.from('ledger_entries').update(row).eq('id', e.id));
  ok(await s.from('ledger_shares').delete().eq('entry_id', e.id));
  const shares = e.shares.map((x) => ({
    entry_id: e.id,
    person_id: x.personId,
    weight: x.weight ?? 1,
    exact_amount: x.exact ?? null,
    share_amount: Math.abs(shareAmounts[x.personId] ?? 0),
  }));
  if (shares.length) ok(await s.from('ledger_shares').insert(shares));
}

export async function deleteEntryServer(id: string, restore = false) {
  const s = (await db())!;
  ok(await s.from('ledger_entries').update({ deleted_at: restore ? null : new Date().toISOString() }).eq('id', id));
}

export async function closeServer(
  tripId: string,
  balances: Record<string, number>,
  rounded: Record<string, number>,
  transfers: Transfer[],
): Promise<number> {
  const s = (await db())!;
  const r = ok(await s.rpc('ledger_close', { t: tripId, p_balances: balances, p_rounded: rounded, p_transfers: transfers }));
  return r.data as number;
}

export async function reopenServer(tripId: string) {
  const s = (await db())!;
  ok(await s.rpc('ledger_reopen', { t: tripId }));
}

export async function markServer(resultId: string, t: Transfer, what: 'sent' | 'received', on: boolean) {
  const s = (await db())!;
  ok(await s.rpc('ledger_mark', { p_result: resultId, p_from: t.from, p_to: t.to, p_what: what, p_on: on }));
}

/** 다른 사람이 기록 · 마감 · 체크하면 다시 읽어요 */
export function watchLedger(tripId: string, onChange: (table: string) => void): () => void {
  if (!supabase) return () => {};
  let ch: RealtimeChannel = supabase.channel(`ledger:${tripId}`);
  for (const table of ['ledgers', 'ledger_people', 'ledger_entries', 'ledger_results']) {
    ch = ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `trip_id=eq.${tripId}` }, () =>
      onChange(table),
    );
  }
  // 몫 · 체크는 trip_id 칸이 없어요 (볼 수 있는 것만 와요)
  for (const table of ['ledger_shares', 'ledger_marks']) {
    ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange(table));
  }
  ch.subscribe();
  return () => {
    supabase!.removeChannel(ch);
  };
}
