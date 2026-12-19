/**
 * 경비 간단입력 팝업 (민 2026-12-19): 일정 설정 패널의 "경비"를 누르면 떠요.
 * 금액 + 무엇에 썼는지만 빠르게 적고, 이 장소에서 쓴 총액 · 여행 전체 총액 한 줄만 보여 줘요.
 * 나만의 일정이면 나만 보기(정산 제외), 같이 간 일정이면 함께 나누기로 여행정산 장부에 들어가요.
 * 나누는 법 · 분류 · 메모 등은 "자세히 입력"으로 기존 지출 창을 열어요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Tap as Pressable } from '../ui/Tap';

import {
  defaultSharers,
  fmtMoney,
  parseMoney,
  rateBetween,
  toSettle,
  type LedgerCurrency,
  type LedgerEntry,
} from '../engine/ledger';
import { useI18n } from '../i18n';
import { useRates } from '../lib/fx';
import type { Member } from '../lib/sync';
import { colors } from '../ui/theme';
import { defaultCurrency, isoOf, todayIso } from './Settle';
import { newId, useLedger } from './useLedger';

const haptic = (f: () => Promise<void>) => {
  if (Platform.OS !== 'web') void f().catch(() => {});
};

export function QuickExpense({
  place,
  date,
  isPrivate,
  tripId,
  members,
  myName,
  dates,
  onMore,
  onClose,
  note,
}: {
  /** 일정(장소) 이름: 기록의 메모에 넣어 이 장소 총액을 셀 때 써요 */
  place: string;
  /** 그 일정 날짜 ('12.21') */
  date?: string;
  /** 나만의 일정 */
  isPrivate: boolean;
  tripId: string | null;
  members: Member[];
  myName: string | null;
  dates: string[];
  /** 자세히 입력 (기존 지출 창) */
  onMore: () => void;
  onClose: () => void;
  note: (ja: string, ko: string, en?: string) => void;
}) {
  const { tx, lang } = useI18n();
  const L = useLedger({ tripId, members, myName: myName ?? tx('わたし', '나', 'Me') });
  const { doc } = L;
  const rates = useRates();
  const settleCur: LedgerCurrency = doc.started ? doc.currency : defaultCurrency(lang);
  // 한국에서 쓴 돈이라 원이 먼저. 정산 통화가 다르면 그것도 고를 수 있어요
  const curs: LedgerCurrency[] = settleCur === 'KRW' ? ['KRW'] : ['KRW', settleCur];
  const [cur, setCur] = useState<LedgerCurrency>('KRW');
  const [digits, setDigits] = useState('');
  const [what, setWhat] = useState('');
  const [busy, setBusy] = useState(false);
  // 나만 / 같이: 일정 종류로 먼저 골라 두고 눌러서 바꿔요. 나만의 일정은 나만으로 고정 (민 2026-12-19)
  const [solo, setSolo] = useState(isPrivate);
  const amount = parseMoney(digits, cur);
  const rate = cur === settleCur ? 1 : rateBetween(cur, settleCur, (rates?.rates ?? {}) as Partial<Record<LedgerCurrency, number>>);
  const day = useMemo(() => {
    const iso = date ? isoOf(date) : todayIso();
    return iso;
  }, [date]);

  // 이 장소 총액 · 여행 전체 총액 (지운 기록 · 환불 · 입금 빼고, 정산 통화로)
  const totals = useMemo(() => {
    let here = 0;
    let all = 0;
    for (const e of doc.entries) {
      if (e.deleted || e.kind !== 'expense') continue;
      if (e.visibility === 'private' && L.me && e.paidBy !== L.me && e.createdBy !== L.me) continue;
      const v = toSettle(e, doc.currency) ?? 0;
      all += v;
      if (e.memo === place) here += v;
    }
    return { here, all };
  }, [doc.entries, doc.currency, place, L.me]);

  // 저장 중에 장부를 막 시작하면 그다음 화면 값(나 · 사람)을 써야 해서 ref 로 들고 있어요
  const live = useRef(L);
  live.current = L;
  const canStart = !doc.started && L.isOwner;
  const blocked = !L.loading && ((!doc.started && !L.isOwner) || doc.status !== 'open');
  const ready = amount > 0 && !!rate && !busy && !blocked && (doc.started || canStart);

  // 팝업 등장 + 저장 버튼 눌림
  const pop = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, stiffness: 300, damping: 22, mass: 0.8, useNativeDriver: true }).start();
  }, [pop]);
  const squeeze = (v: number) => Animated.spring(press, { toValue: v, stiffness: 420, damping: 18, useNativeDriver: true }).start();

  const save = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      if (!doc.started) {
        await L.start('after', settleCur, L.me, []);
        await new Promise((r) => setTimeout(r, 60));
      }
      const me = live.current.me;
      const people = live.current.doc.people.length ? live.current.doc.people : live.current.people;
      if (!me) throw new Error('no_me');
      const sharers = solo || !people.length ? (me ? [me] : []) : defaultSharers(people, day);
      const pool = live.current.doc.mode === 'pool' && !solo;
      const e: LedgerEntry = {
        id: newId(),
        seq: Date.now(),
        kind: 'expense',
        paidBy: pool ? null : me,
        fromPool: pool,
        amount,
        currency: cur,
        fx: cur === live.current.doc.currency ? null : { rate: rate!, at: rates?.updated ?? todayIso(), manual: false },
        settleOverride: null,
        split: 'equal',
        shares: sharers.map((personId) => ({ personId })),
        refundOf: null,
        category: null,
        title: what.trim() || place,
        memo: place,
        spentAt: dates.map(isoOf).includes(day) ? day : todayIso(),
        visibility: solo ? 'private' : 'shared',
      };
      await live.current.saveEntry(e, true);
      haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      note(
        solo ? `${fmtMoney(amount, cur)} 自分だけの記録に保存しました` : `${fmtMoney(amount, cur)} 記録しました`,
        solo ? `${fmtMoney(amount, cur)} 나만 보기로 기록했어요` : `${fmtMoney(amount, cur)} 기록했어요`,
        solo ? `${fmtMoney(amount, cur)} saved for you only` : `${fmtMoney(amount, cur)} saved`,
      );
      onClose();
    } catch (err) {
      setBusy(false);
      console.warn('[quick-expense]', err);
      note('保存できませんでした・もう一度お試しください', '저장하지 못했어요 · 다시 해 주세요');
    }
  };

  return (
    <View style={StyleSheet.absoluteFill} testID="quick-expense">
      <Animated.View style={[StyleSheet.absoluteFill, s.backdrop, { opacity: pop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tx('閉じる', '닫기', 'Close')} />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.center} pointerEvents="box-none">
        <Animated.View
          style={[
            s.card,
            {
              opacity: pop,
              transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
            },
          ]}
        >
          <View style={s.head}>
            <View style={s.coin}>
              <Text style={s.coinT}>{lang === 'ko' ? '₩' : lang === 'en' ? '$' : '¥'}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.title}>{tx('経費を記録', '경비 기록', 'Log an expense')}</Text>
              <Text style={s.sub} numberOfLines={1}>
                {place}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={s.x} accessibilityLabel={tx('閉じる', '닫기', 'Close')}>
              <Ionicons name="close" size={18} color={colors.sub} />
            </Pressable>
          </View>

          {L.loading ? (
            <ActivityIndicator style={{ marginVertical: 28 }} color={colors.coral} />
          ) : blocked ? (
            <Text style={s.blocked}>
              {doc.started
                ? tx('精算が締め切られています・幹事が再開すると記録できます', '정산이 마감됐어요 · 총무가 마감을 풀면 기록할 수 있어요', 'Settlement is closed · the organizer can reopen it')
                : tx('リーダーが割り勘を始めると記録できます', '방장이 여행정산을 시작하면 기록할 수 있어요', 'You can log once the trip owner starts Trip Settle-up')}
            </Text>
          ) : (
            <>
              <View style={s.amountRow}>
                {curs.length > 1 ? (
                  <View style={s.curs}>
                    {curs.map((c) => (
                      <Pressable
                        key={c}
                        onPress={() => {
                          setCur(c);
                          haptic(() => Haptics.selectionAsync());
                        }}
                        style={[s.cur, cur === c && s.curOn]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: cur === c }}
                      >
                        <Text style={[s.curT, cur === c && s.curTOn]}>{c === 'KRW' ? '₩' : c === 'JPY' ? '¥' : c}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <Text style={s.curFixed}>₩</Text>
                )}
                <TextInput
                  value={digits ? Number(digits).toLocaleString('en-US') : ''}
                  onChangeText={(t) => setDigits(t.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '').slice(0, 10))}
                  placeholder="0"
                  placeholderTextColor="#c3c9cf"
                  keyboardType="number-pad"
                  autoFocus
                  style={s.amount}
                  testID="qe-amount"
                />
              </View>
              {digits && cur !== settleCur && !rate ? (
                <Text style={s.warn}>{tx('為替レートを読み込めませんでした', '환율을 불러오지 못했어요', "Couldn't load the exchange rate")}</Text>
              ) : null}
              <TextInput
                value={what}
                onChangeText={setWhat}
                placeholder={tx('何に使いましたか？（例：チムカルビ2人前）', '뭐에 썼나요? (예: 찜갈비 2인분)', 'What was it for? (e.g. braised ribs for 2)')}
                placeholderTextColor="#9aa3ad"
                style={s.what}
                maxLength={40}
                returnKeyType="done"
                onSubmitEditing={save}
                testID="qe-what"
              />
              <View style={s.who}>
                {([true, false] as const).map((v) => {
                  const on = solo === v;
                  const off = !v && isPrivate;
                  return (
                    <Pressable
                      key={String(v)}
                      disabled={off}
                      onPress={() => {
                        setSolo(v);
                        haptic(() => Haptics.selectionAsync());
                      }}
                      style={({ pressed }) => [s.whoBtn, on && s.whoOn, pressed && !on && { backgroundColor: '#eceff2' }]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on, disabled: off }}
                      testID={v ? 'qe-solo' : 'qe-together'}
                    >
                      <Ionicons name={v ? 'person-outline' : 'people-outline'} size={16} color={off ? '#c3c9cf' : on ? colors.coral : colors.sub} />
                      <Text style={[s.whoT, on && s.whoTOn, off && { color: '#c3c9cf' }]}>
                        {v ? tx('自分だけ', '나만', 'Just me') : tx('みんなで', '같이', 'Together')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={s.whoHint}>
                {isPrivate
                  ? tx('自分だけの予定なので、自分だけの記録になります', '나만의 일정이라 나만 보는 기록이에요', "It's your own plan, so it's just for you")
                  : solo
                    ? tx('割り勘に入りません', '정산에 안 들어가요', "Won't be split")
                    : tx('一緒の人と割り勘します', '함께 간 사람과 나눠요', 'Split with the people you went with')}
              </Text>
              <Text style={s.total} numberOfLines={1}>
                {tx('ここで合計', '여기서 총', 'Here')} <Text style={s.totalB}>{fmtMoney(totals.here, doc.started ? doc.currency : settleCur)}</Text>
                {'  ·  '}
                {tx('旅全体', '여행 전체', 'Whole trip')} <Text style={s.totalB}>{fmtMoney(totals.all, doc.started ? doc.currency : settleCur)}</Text>
              </Text>
              <Animated.View style={{ transform: [{ scale: press }] }}>
                <Pressable
                  disabled={!ready}
                  onPressIn={() => {
                    squeeze(0.96);
                    haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
                  }}
                  onPressOut={() => squeeze(1)}
                  onPress={save}
                  style={({ pressed }) => [s.save, !ready && s.saveOff, pressed && ready && { backgroundColor: colors.coralDark }]}
                  testID="qe-save"
                >
                  {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.saveT}>{tx('記録する', '기록하기', 'Save')}</Text>}
                </Pressable>
              </Animated.View>
            </>
          )}
          <Pressable onPress={onMore} hitSlop={6} style={({ pressed }) => [s.more, pressed && { opacity: 0.6 }]} testID="qe-more">
            <Text style={s.moreT}>{tx('くわしく入力', '자세히 입력', 'More details')}</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.sub} />
          </Pressable>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(20, 28, 40, 0.45)' },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: 20 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 18,
    gap: 12,
    shadowColor: '#1f2d3d',
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  coin: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fdeeea', alignItems: 'center', justifyContent: 'center' },
  coinT: { fontSize: 19, fontWeight: '900', color: colors.coral },
  title: { fontSize: 17, fontWeight: '900', color: colors.navy },
  sub: { fontSize: 12.5, color: colors.sub, marginTop: 2 },
  x: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#f1f3f5', alignItems: 'center', justifyContent: 'center' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 2, borderBottomColor: colors.coral, paddingBottom: 4 },
  curs: { flexDirection: 'row', backgroundColor: '#f1f3f5', borderRadius: 10, padding: 3 },
  cur: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  curOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  curT: { fontSize: 16, fontWeight: '800', color: colors.sub },
  curTOn: { color: colors.coral },
  curFixed: { fontSize: 26, fontWeight: '900', color: colors.coral },
  amount: { flex: 1, minWidth: 0, fontSize: 32, fontWeight: '900', color: colors.navy, paddingVertical: 4, textAlign: 'right' },
  warn: { fontSize: 12, color: '#a12a1e', marginTop: -6 },
  what: {
    fontSize: 15,
    color: colors.navy,
    backgroundColor: '#f6f7f9',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  who: { flexDirection: 'row', backgroundColor: '#f1f3f5', borderRadius: 12, padding: 3, gap: 3 },
  whoBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 10 },
  whoOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  whoT: { fontSize: 14, fontWeight: '800', color: colors.sub },
  whoTOn: { color: colors.coral },
  whoHint: { fontSize: 12, color: colors.sub, marginTop: -6 },
  total: { fontSize: 12.5, color: colors.sub },
  totalB: { fontWeight: '900', color: colors.navy },
  save: { backgroundColor: colors.coral, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  saveOff: { backgroundColor: '#e3c2b8' },
  saveT: { color: '#fff', fontSize: 16, fontWeight: '900' },
  blocked: { fontSize: 14, color: colors.sub, lineHeight: 20, paddingVertical: 10 },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 2 },
  moreT: { fontSize: 13, fontWeight: '700', color: colors.sub },
});
