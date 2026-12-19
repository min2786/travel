/**
 * 여행정산 장부 상태. 서버 표가 있으면 서버(실시간), 없으면 기기 안(AsyncStorage 'ledger:<여행>')에 둬요.
 * 계산은 모두 src/engine/ledger.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  allocate,
  computeLedger,
  settle as settleLedger,
  toSettle,
  type LedgerCurrency,
  type LedgerEntry,
  type LedgerMode,
  type LedgerPerson,
  type PairMethod,
  type Transfer,
} from '../engine/ledger';
import { currentUserId } from '../lib/auth';
import * as S from '../lib/ledgerSync';
import type { LedgerDoc } from '../lib/ledgerSync';
import type { Member } from '../lib/sync';

export const newId = () => randomUUID();

const EMPTY: LedgerDoc = {
  started: false,
  mode: 'after',
  currency: 'KRW',
  treasurer: null,
  pairMethod: 'min',
  status: 'open',
  people: [],
  entries: [],
  results: [],
  marks: {},
};

/** 기록 하나의 사람별 몫 (정산 통화, +로). 환불은 원래 지출의 몫 비율 */
export function shareAmountsOf(e: LedgerEntry, doc: LedgerDoc): { settle: number | null; shares: Record<string, number> } {
  const settle = toSettle(e, doc.currency);
  if (settle == null) return { settle: null, shares: {} };
  if (e.kind === 'contribution') return { settle, shares: {} };
  if (e.kind === 'refund') {
    const orig = doc.entries.find((x) => x.id === e.refundOf);
    if (!orig) return { settle, shares: {} };
    const oc = computeLedger({ ...doc, entries: doc.entries.filter((x) => !x.deleted) }).entries[orig.id];
    const ids = Object.keys(oc?.shares ?? {});
    const amts = allocate(settle, ids.map((id) => Math.abs(oc!.shares[id])), e.seq);
    return { settle, shares: Object.fromEntries(ids.map((id, i) => [id, amts[i]])) };
  }
  const ids = e.shares.map((s) => s.personId);
  const w = e.split === 'weight' ? e.shares.map((s) => s.weight ?? 1) : ids.map(() => 1);
  const amts = e.split === 'exact' ? e.shares.map((s) => s.exact ?? 0) : allocate(settle, w, e.seq);
  return { settle, shares: Object.fromEntries(ids.map((id, i) => [id, amts[i]])) };
}

export function useLedger({
  tripId,
  members,
  myName,
}: {
  tripId: string | null;
  members: Member[];
  myName: string | null;
}) {
  const key = `ledger:${tripId ?? 'local'}`;
  const [doc, setDoc] = useState<LedgerDoc>(EMPTY);
  const [server, setServer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uid, setUid] = useState<string | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;

  useEffect(() => {
    currentUserId().then(setUid).catch(() => {});
  }, []);

  const reload = useCallback(async () => {
    if (tripId) {
      try {
        const r = await S.loadLedger(tripId);
        if (r === 'none') {
          setServer(true);
          setDoc(EMPTY);
          return;
        }
        if (r) {
          setServer(true);
          setDoc(r);
          return;
        }
      } catch (e) {
        console.warn('[ledger] load', e);
      }
    }
    setServer(false);
    const v = await AsyncStorage.getItem(key).catch(() => null);
    if (v) {
      try {
        setDoc({ ...EMPTY, ...JSON.parse(v) });
        return;
      } catch {
        /* 깨진 값은 새로 */
      }
    }
    setDoc(EMPTY);
  }, [tripId, key]);

  useEffect(() => {
    setLoading(true);
    reload().finally(() => setLoading(false));
  }, [reload]);

  // 실시간: 다른 사람이 기록하면 다시 읽어요 (조금 모아서)
  useEffect(() => {
    if (!server || !tripId) return;
    let tm: ReturnType<typeof setTimeout> | null = null;
    const stop = S.watchLedger(tripId, () => {
      if (tm) clearTimeout(tm);
      tm = setTimeout(() => reload(), 400);
    });
    return () => {
      if (tm) clearTimeout(tm);
      stop();
    };
  }, [server, tripId, reload]);

  /** 기기 안 장부 저장 */
  const put = useCallback(
    (next: LedgerDoc) => {
      setDoc(next);
      AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
    },
    [key],
  );

  // 기기 안 장부: 여행 멤버를 사람으로 자동 등록 (서버는 트리거가 해요)
  const localPeople = useMemo<LedgerPerson[]>(() => {
    if (members.length) return members.map((m) => ({ id: `u:${m.id}`, name: m.name ?? '?', userId: m.id }));
    return [{ id: 'me', name: myName ?? '?', userId: uid ?? 'me' }];
  }, [members, myName, uid]);
  useEffect(() => {
    if (server || !doc.started) return;
    const have = new Set(doc.people.map((p) => p.userId).filter(Boolean));
    const add = localPeople.filter((p) => !have.has(p.userId));
    if (add.length) put({ ...doc, people: [...doc.people, ...add] });
  }, [server, doc, localPeople, put]);

  const people = doc.started ? doc.people : server ? [] : localPeople;
  const me =
    people.find((p) => uid && p.userId === uid)?.id ?? (server ? null : (people.find((p) => p.userId === 'me')?.id ?? people[0]?.id ?? null));
  const myMember = members.find((m) => m.me);
  const isOwner = server ? myMember?.role === 'owner' : !members.length || myMember?.role === 'owner';
  const isTreasurer = !!me && doc.treasurer === me;

  const result = useMemo(
    () => settleLedger({ ...doc, people: doc.people }, doc.pairMethod),
    [doc],
  );

  /* ── 동작 ── */
  const start = useCallback(
    async (mode: LedgerMode, currency: LedgerCurrency, treasurer: string | null, extra: string[]) => {
      if (server && tripId) {
        await S.startLedger(tripId, mode, currency);
        for (const name of extra) await S.addPersonServer(tripId, { id: newId(), name });
        const r = await S.loadLedger(tripId);
        const tre = r && r !== 'none' ? r.people.find((p) => p.id === treasurer) : null;
        if (tre?.userId && tre.userId !== uid) await S.updateLedgerMeta(tripId, { treasurerUser: tre.userId });
        await reload();
        return;
      }
      const ps = [...localPeople, ...extra.map((name) => ({ id: newId(), name }))];
      put({ ...EMPTY, started: true, mode, currency, treasurer: treasurer ?? me, people: ps });
    },
    [server, tripId, reload, localPeople, put, me, uid],
  );

  const setMeta = useCallback(
    async (patch: { mode?: LedgerMode; currency?: LedgerCurrency; treasurer?: string; pairMethod?: PairMethod }) => {
      const d = docRef.current;
      if (server && tripId) {
        const tu = patch.treasurer ? d.people.find((p) => p.id === patch.treasurer)?.userId : undefined;
        if (patch.treasurer && !tu) throw new Error('treasurer must use the app');
        await S.updateLedgerMeta(tripId, { mode: patch.mode, currency: patch.currency, pairMethod: patch.pairMethod, treasurerUser: tu ?? undefined });
        return reload();
      }
      put({ ...d, ...patch });
    },
    [server, tripId, reload, put],
  );

  const addPerson = useCallback(
    async (name: string) => {
      const p: LedgerPerson = { id: newId(), name: name.trim().slice(0, 40) };
      if (!p.name) return;
      if (server && tripId) {
        await S.addPersonServer(tripId, p);
        return reload();
      }
      const d = docRef.current;
      put({ ...d, people: [...d.people, p] });
    },
    [server, tripId, reload, put],
  );

  const updatePerson = useCallback(
    async (p: LedgerPerson) => {
      if (server) {
        await S.updatePersonServer(p);
        return reload();
      }
      const d = docRef.current;
      put({ ...d, people: d.people.map((x) => (x.id === p.id ? p : x)) });
    },
    [server, reload, put],
  );

  const claim = useCallback(
    async (personId: string) => {
      if (!server) return;
      await S.claimPersonServer(personId);
      await reload();
    },
    [server, reload],
  );

  const saveEntry = useCallback(
    async (e: LedgerEntry, isNew: boolean) => {
      const d = docRef.current;
      const { settle, shares } = shareAmountsOf(e, d);
      if (settle == null) throw new Error('no_rate');
      const withMe = { ...e, createdBy: e.createdBy ?? uid ?? me };
      if (server && tripId) {
        await S.saveEntryServer(tripId, withMe, settle, shares, isNew);
        return reload();
      }
      put({ ...d, entries: isNew ? [...d.entries, withMe] : d.entries.map((x) => (x.id === e.id ? withMe : x)) });
    },
    [server, tripId, reload, put, uid, me],
  );

  const deleteEntry = useCallback(
    async (id: string, restore = false) => {
      if (server) {
        await S.deleteEntryServer(id, restore);
        return reload();
      }
      const d = docRef.current;
      put({ ...d, entries: d.entries.map((x) => (x.id === id ? { ...x, deleted: !restore } : x)) });
    },
    [server, reload, put],
  );

  const close = useCallback(async () => {
    const d = docRef.current;
    const s = settleLedger(d, d.pairMethod);
    if (!s.ok) throw new Error('not_ok');
    if (server && tripId) {
      await S.closeServer(tripId, s.calc.balances, s.rounded.balances, s.transfers);
      return reload();
    }
    const version = (d.results[d.results.length - 1]?.version ?? 0) + 1;
    put({
      ...d,
      status: s.transfers.length ? 'closed' : 'done',
      marks: {},
      results: [
        ...d.results,
        {
          id: newId(),
          version,
          currency: d.currency,
          balances: s.calc.balances,
          rounded: s.rounded.balances,
          transfers: s.transfers,
          unit: s.unit,
          maxDiff: s.rounded.maxDiff,
          at: new Date().toISOString(),
        },
      ],
    });
  }, [server, tripId, reload, put]);

  const reopen = useCallback(async () => {
    if (server && tripId) {
      await S.reopenServer(tripId);
      return reload();
    }
    const d = docRef.current;
    put({ ...d, status: 'open' });
  }, [server, tripId, reload, put]);

  const mark = useCallback(
    async (t: Transfer, what: 'sent' | 'received', on: boolean) => {
      const d = docRef.current;
      const last = d.results[d.results.length - 1];
      if (!last) return;
      if (server) {
        await S.markServer(last.id, t, what, on);
        return reload();
      }
      const k = S.markKey(t);
      const marks = { ...d.marks, [k]: { ...d.marks[k], [what]: on ? new Date().toISOString() : null } };
      const allIn = last.transfers.every((x) => marks[S.markKey(x)]?.received);
      put({ ...d, marks, status: allIn ? 'done' : 'closed' });
    },
    [server, reload, put],
  );

  return {
    doc,
    people,
    loading,
    server,
    uid,
    me,
    isOwner,
    isTreasurer,
    result,
    reload,
    start,
    setMeta,
    addPerson,
    updatePerson,
    claim,
    saveEntry,
    deleteEntry,
    close,
    reopen,
    mark,
  };
}

export type LedgerApi = ReturnType<typeof useLedger>;
