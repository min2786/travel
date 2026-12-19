/**
 * 여행정산 (割り勘 · Trip Settle-up) 화면 (민 기획안 2026-12-17, 1차 2026-12-19).
 * 시작 화면 · 여행정산 홈 · 지출 기록 시트 · 회비 입금 시트 · 기록 목록 · 정산 결과 · 내 가계부 · 사람.
 * 앱은 금액 표시와 공유까지만 해요. 실제 송금은 하지 않아요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Dimensions, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CATEGORIES,
  defaultSharers,
  fmtMoney,
  myBook,
  parseMoney,
  poolLevel,
  rateBetween,
  toSettle,
  topUpSuggestion,
  MINOR_DIGITS,
  type Category,
  type EntryKind,
  type LedgerCurrency,
  type LedgerEntry,
  type LedgerMode,
  type LedgerPerson,
  type Problem,
  type Transfer,
} from '../engine/ledger';
import { useI18n, type Lang } from '../i18n';
import { useRates } from '../lib/fx';
import { markKey } from '../lib/ledgerSync';
import { copyText, preopenWindow, lineShareUrl } from '../lib/share';
import type { Member } from '../lib/sync';
import { Avatar } from '../ui/Avatar';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { colors, feasibilityColors, kindColors } from '../ui/theme';
import { Sheet, SheetHead } from './Sheet';
import { newId, useLedger, type LedgerApi } from './useLedger';

type IconName = ComponentProps<typeof Ionicons>['name'];
type View_ = 'home' | 'list' | 'result' | 'book' | 'people';

export const CAT: Record<Category, { icon: IconName; color: string; ja: string; ko: string; en: string }> = {
  meal: { icon: 'restaurant-outline', color: kindColors.eat, ja: '食事', ko: '식사', en: 'Meals' },
  cafe: { icon: 'cafe-outline', color: kindColors.cafe, ja: 'カフェ', ko: '카페', en: 'Cafe' },
  move: { icon: 'bus-outline', color: '#2f6fd6', ja: '交通', ko: '교통', en: 'Transport' },
  stay: { icon: 'bed-outline', color: kindColors.stay, ja: '宿', ko: '숙소', en: 'Stay' },
  ticket: { icon: 'ticket-outline', color: kindColors.end, ja: '入場', ko: '입장', en: 'Tickets' },
  shop: { icon: 'bag-handle-outline', color: kindColors.shop, ja: '買い物', ko: '쇼핑', en: 'Shopping' },
};

/** '12.21' → '2026-12-21' (여행 날짜 글자) */
export function isoOf(d: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const m = /^(\d{1,2})[./-](\d{1,2})$/.exec(d);
  const now = new Date();
  if (!m) return todayIso();
  const mo = Number(m[1]);
  const y = now.getFullYear() + (mo < now.getMonth() + 1 - 6 ? 1 : 0);
  return `${y}-${String(mo).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
}
export function todayIso() {
  const d = new Date(Date.now() + 9 * 3600 * 1000); // 한국 날짜
  return d.toISOString().slice(0, 10);
}
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

/** 정산 통화 기본값: 일본어 사용자는 엔, 그 밖은 원 */
export const defaultCurrency = (lang: Lang): LedgerCurrency => (lang === 'ja' ? 'JPY' : 'KRW');

export function SettleScreen({
  onClose,
  tripId,
  members,
  myName,
  dates,
  note,
  quick,
}: {
  onClose: () => void;
  tripId: string | null;
  members: Member[];
  myName: string | null;
  dates: string[];
  note: (ja: string, ko: string, en?: string) => void;
  /** 일정 설정 패널의 "경비"로 열면: 그 일정 이름·날짜로 지출 기록 창을 바로 띄워요 */
  quick?: { title: string; date?: string; private?: boolean } | null;
}) {
  const { tx, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const L = useLedger({ tripId, members, myName: myName ?? tx('わたし', '나', 'Me') });
  const [view, setView] = useState<View_>('home');
  const [edit, setEdit] = useState<{ e: LedgerEntry | null; kind?: EntryKind; preset?: { title: string; date?: string; private?: boolean } } | null>(null);
  const quickDone = useRef(false);
  useEffect(() => {
    if (!quick || quickDone.current || L.loading || !L.doc.started || L.doc.status !== 'open') return;
    quickDone.current = true;
    setEdit({ e: null, preset: quick });
  }, [quick, L.loading, L.doc.started, L.doc.status]);
  const [deposit, setDeposit] = useState<{ per?: number } | null>(null);
  const W = Dimensions.get('window').width;
  const x = useRef(new Animated.Value(W)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: 0, duration: 260, useNativeDriver: true }).start();
  }, [x]);
  const back = () => {
    if (view !== 'home') return setView('home');
    Animated.timing(x, { toValue: W, duration: 220, useNativeDriver: true }).start(onClose);
  };
  const emojiOf = useMemo(() => {
    const m = new Map(members.map((p) => [p.id, p.emoji]));
    return (p?: LedgerPerson | null) => (p?.userId ? (m.get(p.userId) ?? null) : null);
  }, [members]);
  const days = useMemo(() => dates.map(isoOf), [dates]);
  const fail = (e: unknown) => {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn('[split]', msg);
    if (/closed/.test(msg)) return note('精算が締め切られています・幹事が再開すると直せます', '정산이 마감됐어요 · 총무가 마감을 풀면 고칠 수 있어요', 'Settlement is closed · the organizer can reopen it');
    note('保存できませんでした・もう一度お試しください', '저장하지 못했어요 · 다시 해 주세요');
  };

  const title =
    view === 'list'
      ? tx('記録一覧', '기록 목록', 'All records')
      : view === 'result'
        ? tx('精算結果', '정산 결과', 'Settlement')
        : view === 'book'
          ? tx('わたしの家計簿', '내 가계부', 'My spending')
          : view === 'people'
            ? tx('メンバー', '사람', 'People')
            : tx('割り勘', '여행정산', 'Trip Settle-up');

  const ctx: Ctx = { L, emojiOf, days, note, fail, setView, setEdit, setDeposit };
  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.page, { transform: [{ translateX: x }] }]}>
      <View style={[s.nav, { paddingTop: insets.top + 6 }]}>
        <Pressable onPress={back} hitSlop={10} style={s.navBack} accessibilityLabel="back">
          <Ionicons name="chevron-back" size={26} color={colors.navy} />
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={s.navTitle}>{title}</Text>
        </View>
        <View style={s.navBack} />
      </View>
      {L.loading ? (
        <ActivityIndicator style={{ marginTop: 60 }} color={colors.coral} />
      ) : !L.doc.started ? (
        <StartView ctx={ctx} />
      ) : (
        <>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 110, gap: 12 }}>
            {view === 'home' ? <HomeView ctx={ctx} /> : null}
            {view === 'list' ? <ListView ctx={ctx} /> : null}
            {view === 'result' ? <ResultView ctx={ctx} /> : null}
            {view === 'book' ? <BookView ctx={ctx} /> : null}
            {view === 'people' ? <PeopleView ctx={ctx} /> : null}
          </ScrollView>
          {(view === 'home' || view === 'list') && L.doc.status === 'open' ? (
            <Pressable
              style={[s.fab, { bottom: insets.bottom + 22 }]}
              onPress={() => setEdit({ e: null })}
              accessibilityLabel={tx('支出を記録', '지출 기록', 'Add expense')}
              testID="settle-add"
            >
              <Ionicons name="add" size={32} color="#fff" />
            </Pressable>
          ) : null}
        </>
      )}
      {edit ? <EntrySheet ctx={ctx} entry={edit.e} kind={edit.kind} preset={edit.preset} onClose={() => setEdit(null)} /> : null}
      {deposit ? <DepositSheet ctx={ctx} per={deposit.per} onClose={() => setDeposit(null)} /> : null}
    </Animated.View>
  );
}

interface Ctx {
  L: LedgerApi;
  emojiOf: (p?: LedgerPerson | null) => string | null;
  days: string[];
  note: (ja: string, ko: string, en?: string) => void;
  fail: (e: unknown) => void;
  setView: (v: View_) => void;
  setEdit: (v: { e: LedgerEntry | null; kind?: EntryKind } | null) => void;
  setDeposit: (v: { per?: number } | null) => void;
}

/* ───────── 공통 조각 ───────── */

const Card = ({ children, style }: { children: ReactNode; style?: object }) => <View style={[s.card, style]}>{children}</View>;

function Face({ ctx, id, size = 28, ring }: { ctx: Ctx; id: string; size?: number; ring?: string }) {
  const p = ctx.L.people.find((x) => x.id === id);
  return (
    <View style={ring ? { borderRadius: 999, borderWidth: 2, borderColor: ring, padding: 1 } : undefined}>
      <Avatar emoji={ctx.emojiOf(p)} name={p?.name ?? '?'} size={size} />
    </View>
  );
}

function useNameOf(ctx: Ctx) {
  const { tx } = useI18n();
  return (id: string | null | undefined) => {
    if (!id) return tx('会費', '회비', 'Pool');
    const p = ctx.L.people.find((x) => x.id === id);
    if (!p) return '?';
    return id === ctx.L.me ? tx(`${p.name}(わたし)`, `${p.name}(나)`, `${p.name} (me)`) : p.name;
  };
}

function Chip({ on, label, onPress, icon, testID }: { on: boolean; label: string; onPress: () => void; icon?: IconName; testID?: string }) {
  return (
    <Pressable style={[s.chip, on && s.chipOn]} onPress={onPress} accessibilityState={{ selected: on }} testID={testID}>
      {icon ? <Ionicons name={icon} size={14} color={on ? '#fff' : colors.navy} /> : null}
      <Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function Btn({ label, onPress, kind = 'main', icon, disabled, testID }: { label: string; onPress: () => void; kind?: 'main' | 'sub' | 'line'; icon?: IconName; disabled?: boolean; testID?: string }) {
  return (
    <Pressable
      style={[s.btn, kind === 'sub' && s.btnSub, kind === 'line' && s.btnLine, disabled && { opacity: 0.4 }]}
      onPress={disabled ? undefined : onPress}
      testID={testID}
    >
      {icon ? <Ionicons name={icon} size={17} color={kind === 'main' || kind === 'line' ? '#fff' : colors.navy} /> : null}
      <Text style={[s.btnText, kind === 'sub' && { color: colors.navy }]}>{label}</Text>
    </Pressable>
  );
}

function useProblemText() {
  const { tx } = useI18n();
  return (p: Problem) => {
    switch (p.code) {
      case 'no_rate':
        return tx('為替レートがありません', '환율이 없어요', 'No exchange rate');
      case 'no_shares':
        return tx('誰の分か選ばれていません', '누구 몫인지 고르지 않았어요', 'No one is sharing this');
      case 'unknown_person':
        return tx('いないメンバーが入っています', '없는 사람이 들어 있어요', 'Includes someone not in the list');
      case 'bad_amount':
        return tx('金額が正しくありません', '금액이 올바르지 않아요', 'Invalid amount');
      case 'exact_mismatch':
        return tx('金額の合計が支出と合いません', '나눈 금액 합이 지출과 달라요', "The shares don't add up to the expense");
      case 'refund_missing':
        return tx('返金の元の支出がありません', '돌려받은 원래 지출이 없어요', 'Original expense for the refund is missing');
      case 'pool_without_treasurer':
        return tx('会費を持つ幹事がいません', '회비를 들고 있는 총무가 없어요', 'No organizer holding the pool');
      default:
        return tx('合計が0になりません', '잔액 합이 0이 아니에요', "Balances don't add up to 0");
    }
  };
}

/* ───────── 시작 화면 ───────── */

function StartView({ ctx }: { ctx: Ctx }) {
  const { tx, lang } = useI18n();
  const { L } = ctx;
  const [mode, setMode] = useState<LedgerMode>('after');
  const [cur, setCur] = useState<LedgerCurrency>(defaultCurrency(lang));
  const [tre, setTre] = useState<string | null>(L.me);
  const [extra, setExtra] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setTre((t) => t ?? L.me), [L.me]);
  if (!L.isOwner) {
    return (
      <View style={{ padding: 24, gap: 10, alignItems: 'center' }}>
        <Ionicons name="wallet-outline" size={44} color={colors.sub} />
        <Text style={s.emptyText}>
          {tx('リーダーが割り勘を始めるとここに表示されます', '방장이 여행정산을 시작하면 여기에 보여요', 'The trip owner starts Trip Settle-up; it will show up here')}
        </Text>
      </View>
    );
  }
  const MODES: { k: LedgerMode; icon: IconName; t: string; d: string }[] = [
    {
      k: 'after',
      icon: 'receipt-outline',
      t: tx('使ってからあとで精算', '쓰고 나서 걷기', 'Pay now, settle later'),
      d: tx('それぞれカードや現金で払って、最後に合わせます', '각자 카드·현금으로 내고 나중에 맞춰요', 'Everyone pays as they go and you even out at the end'),
    },
    {
      k: 'pool',
      icon: 'wallet-outline',
      t: tx('先に集めてスタート', '먼저 모으고 시작', 'Collect a pool first'),
      d: tx('1人いくらか先に集めて、幹事が持ち歩きます', '1인당 얼마씩 먼저 걷어 총무가 들고 다녀요', 'Collect a set amount each up front; the organizer carries it'),
    },
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={{ gap: 4 }}>
        <Text style={s.h1}>{tx('旅の費用を割り勘しよう', '여행 경비, 함께 정산해요', 'Share the trip costs fairly')}</Text>
        <Text style={s.sub}>
          {tx(
            '使ったお金を記録すると、誰が誰にいくら送ればいいか一番少ない回数で出します。送金はアプリでは行いません。',
            '쓴 돈을 기록하면 누가 누구에게 얼마 보내면 되는지 가장 적은 횟수로 보여 줘요. 송금은 앱에서 하지 않아요.',
            "Record what you spend and we'll show who pays whom, in the fewest transfers. The app doesn't send money.",
          )}
        </Text>
      </View>
      {MODES.map((m) => (
        <Pressable key={m.k} style={[s.card, s.modeCard, mode === m.k && s.modeOn]} onPress={() => setMode(m.k)} testID={`settle-mode-${m.k}`}>
          <View style={[s.modeIcon, mode === m.k && { backgroundColor: colors.coral }]}>
            <Ionicons name={m.icon} size={22} color={mode === m.k ? '#fff' : colors.navy} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={s.cardTitle}>
              {m.t}
              {m.k === 'after' ? <Text style={s.tag}>{`  ${tx('おすすめ', '기본', 'Default')}`}</Text> : null}
            </Text>
            <Text style={s.sub}>{m.d}</Text>
          </View>
          <Ionicons name={mode === m.k ? 'radio-button-on' : 'radio-button-off'} size={20} color={mode === m.k ? colors.coral : '#b8c0c9'} />
        </Pressable>
      ))}
      <Card>
        <Text style={s.label}>{tx('精算する通貨', '정산 통화', 'Settle in')}</Text>
        <View style={s.row}>
          <Chip on={cur === 'KRW'} label={tx('₩ ウォン', '₩ 원', '₩ Won')} onPress={() => setCur('KRW')} />
          <Chip on={cur === 'JPY'} label={tx('¥ 円', '¥ 엔', '¥ Yen')} onPress={() => setCur('JPY')} />
        </View>
        <Text style={[s.label, { marginTop: 12 }]}>{tx('幹事 (会費を持つ人)', '총무 (회비를 들고 있는 사람)', 'Organizer (holds the pool)')}</Text>
        <View style={s.rowWrap}>
          {L.people
            .filter((p) => p.userId)
            .map((p) => (
              <Chip key={p.id} on={tre === p.id} label={p.name} onPress={() => setTre(p.id)} />
            ))}
        </View>
      </Card>
      <Card>
        <Text style={s.label}>{tx('メンバー', '사람', 'People')}</Text>
        <View style={s.rowWrap}>
          {L.people.map((p) => (
            <View key={p.id} style={s.personPill}>
              <Avatar emoji={ctx.emojiOf(p)} name={p.name} size={22} />
              <Text style={s.personPillText}>{p.name}</Text>
            </View>
          ))}
          {extra.map((n, i) => (
            <Pressable key={`${n}${i}`} style={s.personPill} onPress={() => setExtra(extra.filter((_, j) => j !== i))}>
              <Avatar name={n} size={22} />
              <Text style={s.personPillText}>{n}</Text>
              <Ionicons name="close" size={13} color={colors.sub} />
            </Pressable>
          ))}
        </View>
        <View style={[s.row, { marginTop: 10 }]}>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={name}
            onChangeText={setName}
            placeholder={tx('アプリのない同行者は名前だけ追加', '앱 없는 동행은 이름만 추가', 'Add a name for someone without the app')}
            placeholderTextColor="#9aa3ad"
            maxLength={40}
          />
          <Btn
            kind="sub"
            label={tx('追加', '추가', 'Add')}
            onPress={() => {
              if (name.trim()) setExtra([...extra, name.trim()]);
              setName('');
            }}
          />
        </View>
        <Text style={s.hint}>
          {tx('あとで招待リンクから登録すると、その名前につながります', '나중에 초대 링크로 가입하면 그 이름에 연결돼요', 'If they join later with the invite link, they can link to this name')}
        </Text>
      </Card>
      <Btn
        label={busy ? '…' : tx('割り勘をはじめる', '여행정산 시작하기', 'Start Trip Settle-up')}
        testID="settle-start"
        disabled={busy}
        onPress={() => {
          setBusy(true);
          L.start(mode, cur, tre, extra)
            .catch(ctx.fail)
            .finally(() => setBusy(false));
        }}
      />
    </ScrollView>
  );
}

/* ───────── 여행정산 홈 ───────── */

function HomeView({ ctx }: { ctx: Ctx }) {
  const { tx } = useI18n();
  const { L } = ctx;
  const { doc, result } = L;
  const cur = doc.currency;
  const calc = result.calc;
  const nameOf = useNameOf(ctx);
  const probText = useProblemText();
  const mine = L.me ? (calc.balances[L.me] ?? 0) : 0;
  const book = L.me ? myBook(doc, calc, L.me) : null;
  const lvl = poolLevel(calc.pool);
  const topUp = doc.mode === 'pool' ? topUpSuggestion(calc, doc.people.length, cur) : 0;
  const max = Math.max(1, ...Object.values(calc.balances).map(Math.abs));
  const recent = [...doc.entries].filter((e) => !e.deleted).sort((a, b) => b.seq - a.seq).slice(0, 5);
  const last = doc.results[doc.results.length - 1];
  return (
    <>
      {doc.status !== 'open' ? (
        <Pressable style={[s.banner, doc.status === 'done' && { backgroundColor: colors.tealSoft }]} onPress={() => ctx.setView('result')}>
          <Ionicons name={doc.status === 'done' ? 'checkmark-circle' : 'lock-closed'} size={18} color={doc.status === 'done' ? colors.teal : colors.coral} />
          <Text style={s.bannerText}>
            {doc.status === 'done'
              ? tx('精算完了！全員の受け取りが確認できました', '정산 완료! 모두 받았어요', 'All settled! Everyone has been paid')
              : tx(`精算を締め切りました (${last?.version ?? 1}回目)・送金を確認してください`, `정산을 마감했어요 (${last?.version ?? 1}번째) · 주고받기를 확인해 주세요`, `Settlement closed (#${last?.version ?? 1}) · check off the transfers`)}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.sub} />
        </Pressable>
      ) : null}
      {doc.mode === 'pool' ? (
        <Card>
          <Text style={s.label}>{tx('会費の残り', '회비 잔액', 'Pool left')}</Text>
          <Text style={[s.big, calc.pool.balance < 0 && { color: colors.coral }]} testID="settle-big">
            {fmtMoney(calc.pool.balance, cur)}
          </Text>
          <View style={s.gauge}>
            <View
              style={[
                s.gaugeFill,
                {
                  width: `${calc.pool.collected > 0 ? Math.max(0, Math.min(100, (calc.pool.balance / calc.pool.collected) * 100)) : 0}%`,
                  backgroundColor: feasibilityColors[lvl].fg,
                },
              ]}
            />
          </View>
          <Text style={s.sub}>
            {tx(
              `集めた会費 ${fmtMoney(calc.pool.collected, cur)} · 会費から ${fmtMoney(calc.pool.spent, cur)}`,
              `모인 회비 ${fmtMoney(calc.pool.collected, cur)} · 회비에서 쓴 돈 ${fmtMoney(calc.pool.spent, cur)}`,
              `Collected ${fmtMoney(calc.pool.collected, cur)} · spent from pool ${fmtMoney(calc.pool.spent, cur)}`,
            )}
          </Text>
          {topUp > 0 ? (
            <View style={[s.suggest, { backgroundColor: feasibilityColors.impossible.bg }]}>
              <Text style={[s.suggestText, { color: feasibilityColors.impossible.fg }]}>
                {tx(`1人${fmtMoney(topUp, cur)}追加で集めますか？`, `1인당 ${fmtMoney(topUp, cur)} 더 걷을까요?`, `Collect ${fmtMoney(topUp, cur)} more each?`)}
              </Text>
              {L.isTreasurer ? (
                <Pressable onPress={() => ctx.setDeposit({ per: topUp })} hitSlop={6}>
                  <Text style={s.link}>{tx('集める ›', '걷기 ›', 'Collect ›')}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </Card>
      ) : (
        <Card>
          <Text style={s.label}>{tx('これまで使ったお金', '지금까지 쓴 돈', 'Spent so far')}</Text>
          <Text style={s.big} testID="settle-big">
            {fmtMoney(calc.totalSpent, cur)}
          </Text>
        </Card>
      )}
      {L.me ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Face ctx={ctx} id={L.me} size={34} />
          <View style={{ flex: 1 }}>
            <Text style={s.sub}>
              {mine > 0 ? tx('わたしが受け取る', '내가 받을 돈', 'You get back') : mine < 0 ? tx('わたしが払う', '내가 낼 돈', 'You owe') : tx('貸し借りなし', '주고받을 돈 없음', 'All even')}
            </Text>
            <Text style={[s.mid, { color: mine > 0 ? colors.teal : mine < 0 ? colors.coral : colors.navy }]}>{fmtMoney(Math.abs(mine), cur)}</Text>
          </View>
          <Pressable style={s.smallBtn} onPress={() => ctx.setView('result')} testID="settle-mid">
            <Text style={s.smallBtnText}>{tx('途中精算を見る', '중간 정산 보기', 'See balances')}</Text>
          </Pressable>
        </Card>
      ) : null}
      {calc.problems.length ? (
        <View style={[s.banner, { backgroundColor: feasibilityColors.impossible.bg }]}>
          <Ionicons name="alert-circle" size={18} color={colors.coral} />
          <Text style={s.bannerText}>{probText(calc.problems[0])}</Text>
        </View>
      ) : null}
      {book?.unshared ? (
        <Pressable style={[s.banner, { backgroundColor: feasibilityColors.tight.bg }]} onPress={() => ctx.setView('book')}>
          <Ionicons name="eye-off-outline" size={18} color={feasibilityColors.tight.fg} />
          <Text style={s.bannerText}>
            {tx(`まだ共有していない記録 ${book.unshared}件`, `아직 공유 안 한 기록 ${book.unshared}개`, `${book.unshared} record(s) not shared yet`)}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.sub} />
        </Pressable>
      ) : null}
      <Card>
        <View style={s.cardHead}>
          <Text style={s.cardTitle}>{tx('メンバーごと', '사람별', 'By person')}</Text>
          <Pressable onPress={() => ctx.setView('people')} hitSlop={6}>
            <Text style={s.link}>{tx('メンバー ›', '사람 ›', 'People ›')}</Text>
          </Pressable>
        </View>
        {doc.people.map((p) => {
          const b = calc.balances[p.id] ?? 0;
          return (
            <View key={p.id} style={s.balRow}>
              <Face ctx={ctx} id={p.id} size={26} />
              <Text style={s.balName} numberOfLines={1}>
                {nameOf(p.id)}
                {p.id === doc.treasurer ? <Text style={s.tag}>{`  ${tx('幹事', '총무', 'Organizer')}`}</Text> : null}
              </Text>
              <View style={s.barTrack}>
                <View style={[s.barMid]} />
                <View
                  style={[
                    s.bar,
                    b >= 0 ? { left: '50%', backgroundColor: colors.teal } : { right: '50%', backgroundColor: colors.coral },
                    { width: `${(Math.abs(b) / max) * 50}%` },
                  ]}
                />
              </View>
              <Text style={[s.balAmt, { color: b > 0 ? colors.teal : b < 0 ? colors.coral : colors.sub }]}>{fmtMoney(b, cur, { sign: true })}</Text>
            </View>
          );
        })}
      </Card>
      <View style={s.row}>
        <Tile icon="list-outline" label={tx('記録一覧', '기록 목록', 'Records')} onPress={() => ctx.setView('list')} />
        <Tile icon="person-circle-outline" label={tx('わたしの家計簿', '내 가계부', 'My spending')} onPress={() => ctx.setView('book')} />
        {doc.mode === 'pool' && L.isTreasurer && doc.status === 'open' ? (
          <Tile icon="cash-outline" label={tx('会費の入金', '회비 입금', 'Pool deposits')} onPress={() => ctx.setDeposit({})} testID="settle-deposit" />
        ) : null}
      </View>
      <Card>
        <View style={s.cardHead}>
          <Text style={s.cardTitle}>{tx('最近の記録', '최근 기록', 'Recent')}</Text>
          {recent.length ? (
            <Pressable onPress={() => ctx.setView('list')} hitSlop={6}>
              <Text style={s.link}>{tx('すべて ›', '모두 ›', 'All ›')}</Text>
            </Pressable>
          ) : null}
        </View>
        {recent.length ? (
          recent.map((e) => <EntryRow key={e.id} ctx={ctx} e={e} />)
        ) : (
          <Text style={s.emptyText}>{tx('右下の＋で最初の支出を記録しましょう', '오른쪽 아래 + 버튼으로 첫 지출을 기록해요', 'Tap + to record your first expense')}</Text>
        )}
      </Card>
      {L.isOwner ? <OwnerCard ctx={ctx} /> : null}
      {!L.server ? (
        <Text style={s.hint}>
          {tx('いまはこの端末だけに保存されます・サーバーにつながると一緒に使えます', '지금은 이 기기에만 저장돼요 · 서버에 연결되면 함께 써요', 'Saved on this device for now · it becomes shared once the server is connected')}
        </Text>
      ) : null}
    </>
  );
}

function Tile({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable style={s.tile} onPress={onPress} testID={testID}>
      <Ionicons name={icon} size={22} color={colors.navy} />
      <Text style={s.tileText}>{label}</Text>
    </Pressable>
  );
}

/** 방장: 방식 · 총무 바꾸기 (통화는 기록이 없을 때만) */
function OwnerCard({ ctx }: { ctx: Ctx }) {
  const { tx } = useI18n();
  const { L } = ctx;
  const { doc } = L;
  const hasEntries = doc.entries.some((e) => !e.deleted);
  const set = (p: Parameters<LedgerApi['setMeta']>[0]) => L.setMeta(p).catch(ctx.fail);
  if (doc.status !== 'open') return null;
  return (
    <Card>
      <Text style={s.cardTitle}>{tx('リーダー設定', '방장 설정', 'Owner settings')}</Text>
      <Text style={[s.label, { marginTop: 8 }]}>{tx('方式', '방식', 'Style')}</Text>
      <View style={s.row}>
        <Chip on={doc.mode === 'after'} label={tx('あとで精算', '쓰고 나서 걷기', 'Settle later')} onPress={() => set({ mode: 'after' })} />
        <Chip on={doc.mode === 'pool'} label={tx('先に集める', '먼저 모으기', 'Pool first')} onPress={() => set({ mode: 'pool' })} />
      </View>
      <Text style={s.hint}>{tx('途中で変えても記録はそのまま正しく計算されます', '도중에 바꿔도 기록은 그대로 맞게 계산돼요', 'Switching keeps every record correct')}</Text>
      <Text style={[s.label, { marginTop: 8 }]}>{tx('精算する通貨', '정산 통화', 'Settle in')}</Text>
      <View style={s.row}>
        {(['KRW', 'JPY'] as const).map((c) => (
          <Chip key={c} on={doc.currency === c} label={c === 'KRW' ? '₩' : '¥'} onPress={() => (hasEntries ? undefined : set({ currency: c }))} />
        ))}
      </View>
      {hasEntries ? <Text style={s.hint}>{tx('記録があると通貨は変えられません', '기록이 있으면 통화는 바꿀 수 없어요', "Can't change the currency once there are records")}</Text> : null}
      <Text style={[s.label, { marginTop: 8 }]}>{tx('幹事', '총무', 'Organizer')}</Text>
      <View style={s.rowWrap}>
        {doc.people
          .filter((p) => p.userId)
          .map((p) => (
            <Chip key={p.id} on={doc.treasurer === p.id} label={p.name} onPress={() => set({ treasurer: p.id })} />
          ))}
      </View>
    </Card>
  );
}

/* ───────── 기록 한 줄 · 목록 ───────── */

function EntryRow({ ctx, e }: { ctx: Ctx; e: LedgerEntry }) {
  const { tx, pick } = useI18n();
  const { L } = ctx;
  const cur = L.doc.currency;
  const c = L.result.calc.entries[e.id];
  const cat = e.category ? CAT[e.category] : null;
  const nameOf = useNameOf(ctx);
  const icon: IconName =
    e.kind === 'contribution' ? 'cash-outline' : e.kind === 'refund' ? 'return-down-back-outline' : e.kind === 'transfer' ? 'swap-horizontal-outline' : (cat?.icon ?? 'pricetag-outline');
  const color = e.kind === 'expense' ? (cat?.color ?? colors.sub) : e.kind === 'contribution' ? colors.teal : colors.sub;
  const kindLabel =
    e.kind === 'contribution'
      ? tx('会費の入金', '회비 입금', 'Pool deposit')
      : e.kind === 'refund'
        ? tx('返金', '돌려받음', 'Refund')
        : e.kind === 'transfer'
          ? tx('渡したお金', '건넨 돈', 'Handed over')
          : cat
            ? pick(cat)
            : tx('支出', '지출', 'Expense');
  const canEdit = L.doc.status === 'open' && (e.createdBy === L.uid || e.createdBy === L.me || (L.isTreasurer && e.visibility === 'shared'));
  const sharers = Object.keys(c?.shares ?? {}).length ? Object.keys(c!.shares) : e.shares.map((x) => x.personId);
  return (
    <Pressable style={s.entry} onPress={canEdit ? () => ctx.setEdit({ e }) : undefined} testID={`settle-entry-${e.id}`}>
      <View style={[s.entryIcon, { backgroundColor: `${color}1a` }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={s.entryTitle} numberOfLines={1}>
          {e.title || kindLabel}
          {e.visibility === 'private' ? <Text style={s.tag}>{`  ${tx('自分だけ', '나만 보기', 'Only me')}`}</Text> : null}
          {c?.personal && e.visibility === 'shared' ? <Text style={s.tag}>{`  ${tx('精算外', '정산 제외', 'Not split')}`}</Text> : null}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={s.entrySub}>{`${md(e.spentAt)} · ${e.fromPool ? tx('会費から', '회비에서', 'From pool') : nameOf(e.paidBy)}`}</Text>
          {e.kind !== 'contribution' ? <Text style={s.entrySub}>{'→'}</Text> : null}
          {e.kind !== 'contribution'
            ? sharers.slice(0, 6).map((id) => <Face key={id} ctx={ctx} id={id} size={16} />)
            : null}
          {sharers.length > 6 ? <Text style={s.entrySub}>{`+${sharers.length - 6}`}</Text> : null}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={[s.entryAmt, e.kind === 'refund' && { color: colors.teal }]}>
          {e.kind === 'refund' ? '−' : ''}
          {fmtMoney(e.amount, e.currency)}
        </Text>
        {e.currency !== cur && c ? <Text style={s.entrySub}>{`≈ ${fmtMoney(Math.abs(c.settle), cur)}`}</Text> : null}
      </View>
    </Pressable>
  );
}

function ListView({ ctx }: { ctx: Ctx }) {
  const { tx, pick } = useI18n();
  const { L } = ctx;
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [who, setWho] = useState<string | 'all'>('all');
  const [curF, setCurF] = useState<LedgerCurrency | 'all'>('all');
  const list = L.doc.entries
    .filter((e) => !e.deleted)
    .filter((e) => cat === 'all' || e.category === cat)
    .filter((e) => curF === 'all' || e.currency === curF)
    .filter((e) => who === 'all' || e.paidBy === who || e.shares.some((x) => x.personId === who))
    .sort((a, b) => (a.spentAt === b.spentAt ? b.seq - a.seq : a.spentAt < b.spentAt ? 1 : -1));
  const byDay = new Map<string, LedgerEntry[]>();
  for (const e of list) byDay.set(e.spentAt, [...(byDay.get(e.spentAt) ?? []), e]);
  const deleted = L.doc.entries.filter((e) => e.deleted);
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
        <Chip on={cat === 'all'} label={tx('すべて', '전체', 'All')} onPress={() => setCat('all')} />
        {CATEGORIES.map((c) => (
          <Chip key={c} on={cat === c} icon={CAT[c].icon} label={pick(CAT[c])} onPress={() => setCat(c)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
        <Chip on={who === 'all'} label={tx('全員', '모두', 'Everyone')} onPress={() => setWho('all')} />
        {L.doc.people.map((p) => (
          <Chip key={p.id} on={who === p.id} label={p.name} onPress={() => setWho(p.id)} />
        ))}
        <Chip on={curF === 'KRW'} label="₩" onPress={() => setCurF(curF === 'KRW' ? 'all' : 'KRW')} />
        <Chip on={curF === 'JPY'} label="¥" onPress={() => setCurF(curF === 'JPY' ? 'all' : 'JPY')} />
      </ScrollView>
      {[...byDay].map(([day, es]) => (
        <Card key={day}>
          <Text style={s.label}>{md(day)}</Text>
          {es.map((e) => (
            <EntryRow key={e.id} ctx={ctx} e={e} />
          ))}
        </Card>
      ))}
      {!list.length ? <Text style={s.emptyText}>{tx('記録がありません', '기록이 없어요', 'No records')}</Text> : null}
      {deleted.length ? (
        <Card>
          <Text style={s.label}>{tx('消した記録', '지운 기록', 'Deleted')}</Text>
          {deleted.map((e) => (
            <View key={e.id} style={[s.entry, { opacity: 0.55 }]}>
              <Text style={[s.entryTitle, { flex: 1, textDecorationLine: 'line-through' }]} numberOfLines={1}>
                {e.title || fmtMoney(e.amount, e.currency)}
              </Text>
              {L.doc.status === 'open' && (e.createdBy === L.uid || e.createdBy === L.me || L.isTreasurer) ? (
                <Pressable onPress={() => L.deleteEntry(e.id, true).catch(ctx.fail)} hitSlop={6}>
                  <Text style={s.link}>{tx('元に戻す', '되돌리기', 'Restore')}</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}
    </>
  );
}

/* ───────── 정산 결과 ───────── */

export function resultText(
  tx: (ja: string, ko: string, en?: string) => string,
  nameOf: (id: string) => string,
  transfers: Transfer[],
  cur: LedgerCurrency,
  maxDiff: number,
  version?: number,
) {
  const head = tx(
    `【割り勘】${version ? `${version}回目の精算` : '途中精算'}`,
    `[여행정산] ${version ? `${version}번째 정산` : '중간 정산'}`,
    `[Trip Settle-up] ${version ? `Settlement #${version}` : 'Balances so far'}`,
  );
  const lines = transfers.length
    ? transfers.map((t) => `${nameOf(t.from)} → ${nameOf(t.to)}  ${fmtMoney(t.amount, cur)}`)
    : [tx('送金はありません', '주고받을 돈이 없어요', 'No transfers needed')];
  const tail = maxDiff ? [tx(`端数調整: 1人あたり最大${fmtMoney(maxDiff, cur)}`, `반올림 차이: 사람마다 최대 ${fmtMoney(maxDiff, cur)}`, `Rounding: at most ${fmtMoney(maxDiff, cur)} per person`)] : [];
  return [head, ...lines, ...tail, tx('※ アプリでは送金しません', '※ 앱에서 송금하지 않아요', "※ The app doesn't send money")].join('\n');
}

function ResultView({ ctx }: { ctx: Ctx }) {
  const { tx } = useI18n();
  const { L } = ctx;
  const { doc, result } = L;
  const probText = useProblemText();
  const nameOf = useNameOf(ctx);
  const [busy, setBusy] = useState(false);
  const last = doc.results[doc.results.length - 1];
  const fixed = doc.status !== 'open' && last;
  const cur = fixed ? last.currency : doc.currency;
  const transfers = fixed ? last.transfers : result.transfers;
  const balances = fixed ? last.rounded : result.rounded.balances;
  const maxDiff = fixed ? last.maxDiff : result.rounded.maxDiff;
  const max = Math.max(1, ...Object.values(balances).map(Math.abs));
  const plainName = (id: string) => doc.people.find((p) => p.id === id)?.name ?? '?';
  const text = resultText(tx, plainName, transfers, cur, maxDiff, fixed ? last.version : undefined);
  const run = (f: () => Promise<unknown>) => {
    setBusy(true);
    f()
      .catch(ctx.fail)
      .finally(() => setBusy(false));
  };
  return (
    <>
      <Card>
        <View style={s.cardHead}>
          <Text style={s.cardTitle}>
            {fixed
              ? tx(`${last.version}回目の精算 (締め切り)`, `${last.version}번째 정산 (마감)`, `Settlement #${last.version} (closed)`)
              : tx('途中精算 (いまの時点)', '중간 정산 (지금 기준)', 'Balances so far')}
          </Text>
          {fixed ? <Ionicons name="lock-closed" size={16} color={colors.coral} /> : null}
        </View>
        {doc.people.map((p) => {
          const b = balances[p.id] ?? 0;
          return (
            <View key={p.id} style={s.balRow}>
              <Face ctx={ctx} id={p.id} size={26} />
              <Text style={s.balName} numberOfLines={1}>
                {nameOf(p.id)}
              </Text>
              <View style={s.barTrack}>
                <View style={s.barMid} />
                <View
                  style={[
                    s.bar,
                    b >= 0 ? { left: '50%', backgroundColor: colors.teal } : { right: '50%', backgroundColor: colors.coral },
                    { width: `${(Math.abs(b) / max) * 50}%` },
                  ]}
                />
              </View>
              <Text style={[s.balAmt, { color: b > 0 ? colors.teal : b < 0 ? colors.coral : colors.sub }]}>{fmtMoney(b, cur, { sign: true })}</Text>
            </View>
          );
        })}
        <Text style={s.hint}>{tx('＋は受け取る、－は払う金額です', '+는 받을 돈, −는 낼 돈이에요', '+ means you get money back, − means you pay')}</Text>
      </Card>
      {!fixed && !result.ok ? (
        <Card style={{ backgroundColor: feasibilityColors.impossible.bg }}>
          <Text style={[s.cardTitle, { color: feasibilityColors.impossible.fg }]}>
            {tx('この記録を直すと締め切れます', '이 기록을 고치면 마감할 수 있어요', 'Fix these records to close')}
          </Text>
          {result.calc.problems.map((p, i) => {
            const e = p.entryId ? doc.entries.find((x) => x.id === p.entryId) : null;
            return (
              <Pressable key={i} style={s.entry} onPress={e ? () => ctx.setEdit({ e }) : undefined}>
                <Ionicons name="alert-circle" size={18} color={colors.coral} />
                <Text style={[s.entryTitle, { flex: 1 }]}>
                  {probText(p)}
                  {e ? ` · ${e.title || fmtMoney(e.amount, e.currency)}` : ''}
                </Text>
              </Pressable>
            );
          })}
        </Card>
      ) : null}
      <Card>
        <Text style={s.cardTitle}>{tx('送金リスト', '주고받기', 'Who pays whom')}</Text>
        {transfers.length ? (
          transfers.map((t) => {
            const m = doc.marks[markKey(t)] ?? {};
            const fromMe = t.from === L.me;
            const toMe = t.to === L.me;
            return (
              <View key={markKey(t)} style={s.tr}>
                <Face ctx={ctx} id={t.from} size={30} />
                <Ionicons name="arrow-forward" size={16} color={colors.sub} />
                <Face ctx={ctx} id={t.to} size={30} />
                <View style={{ flex: 1 }}>
                  <Text style={s.trText} numberOfLines={1}>{`${nameOf(t.from)} → ${nameOf(t.to)}`}</Text>
                  <Text style={s.trAmt}>{fmtMoney(t.amount, cur)}</Text>
                </View>
                {fixed ? (
                  <View style={{ gap: 4 }}>
                    <Pressable
                      style={[s.mark, m.sent && s.markOn]}
                      onPress={fromMe && doc.status !== 'open' ? () => run(() => L.mark(t, 'sent', !m.sent)) : undefined}
                      disabled={!fromMe}
                    >
                      <Text style={[s.markText, m.sent && s.markTextOn]}>{tx('送った', '보냈어요', 'Sent')}</Text>
                    </Pressable>
                    <Pressable
                      style={[s.mark, m.received && s.markOn]}
                      onPress={toMe && doc.status !== 'open' ? () => run(() => L.mark(t, 'received', !m.received)) : undefined}
                      disabled={!toMe}
                    >
                      <Text style={[s.markText, m.received && s.markTextOn]}>{tx('受け取った', '받았어요', 'Got it')}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })
        ) : (
          <Text style={s.emptyText}>{tx('送金はありません', '주고받을 돈이 없어요', 'No transfers needed')}</Text>
        )}
        {maxDiff ? (
          <Text style={s.hint}>
            {tx(`端数調整: 1人あたり最大${fmtMoney(maxDiff, cur)}`, `반올림 차이: 사람마다 최대 ${fmtMoney(maxDiff, cur)}`, `Rounding: at most ${fmtMoney(maxDiff, cur)} per person`)}
          </Text>
        ) : null}
        {doc.mode === 'pool' && !fixed && result.calc.pool.balance ? (
          <Text style={s.hint}>
            {tx(
              `幹事が持っている会費の残り ${fmtMoney(result.calc.pool.balance, cur)} も含めて計算しています`,
              `총무가 들고 있는 남은 회비 ${fmtMoney(result.calc.pool.balance, cur)}까지 반영했어요`,
              `Includes the ${fmtMoney(result.calc.pool.balance, cur)} left in the pool with the organizer`,
            )}
          </Text>
        ) : null}
        {L.isTreasurer && !fixed ? (
          <View style={[s.row, { marginTop: 8 }]}>
            <Chip on={doc.pairMethod === 'min'} label={tx('一番少ない回数', '가장 적은 횟수', 'Fewest transfers')} onPress={() => L.setMeta({ pairMethod: 'min' }).catch(ctx.fail)} />
            <Chip on={doc.pairMethod === 'treasurer'} label={tx('みんな幹事とやりとり', '모두 총무와 주고받기', 'Everyone via organizer')} onPress={() => L.setMeta({ pairMethod: 'treasurer' }).catch(ctx.fail)} />
          </View>
        ) : null}
      </Card>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Btn
            kind="line"
            icon="chatbubble-ellipses"
            label={tx('LINEで送る', 'LINE으로 보내기', 'Send on LINE')}
            onPress={() => {
              const w = preopenWindow();
              const url = lineShareUrl(text);
              if (w) w.go(url);
              else import('expo-linking').then((m) => m.openURL(url)).catch(() => {});
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Btn
            kind="sub"
            icon="copy-outline"
            label={tx('テキストをコピー', '글 복사', 'Copy text')}
            onPress={() => copyText(text).then(() => ctx.note('コピーしました', '복사했어요', 'Copied'))}
          />
        </View>
      </View>
      {L.isTreasurer ? (
        doc.status === 'open' ? (
          <Btn
            label={busy ? '…' : tx('精算を締め切る', '정산 마감', 'Close settlement')}
            icon="lock-closed-outline"
            disabled={!result.ok || busy}
            testID="settle-close"
            onPress={() =>
              run(async () => {
                await L.close();
                ctx.note('精算を締め切りました・メンバーに知らせました', '정산을 마감했어요 · 멤버에게 알렸어요', 'Settlement closed · members were notified');
              })
            }
          />
        ) : (
          <Btn kind="sub" label={tx('締め切りを解除して直す', '마감 풀고 고치기', 'Reopen to edit')} onPress={() => run(L.reopen)} />
        )
      ) : null}
      {L.isTreasurer && doc.status === 'open' && doc.results.length ? (
        <Text style={s.hint}>{tx(`もう一度締め切ると${doc.results.length + 1}回目の結果になります`, `다시 마감하면 ${doc.results.length + 1}번째 결과가 생겨요`, `Closing again makes result #${doc.results.length + 1}`)}</Text>
      ) : null}
    </>
  );
}

/* ───────── 내 가계부 ───────── */

function BookView({ ctx }: { ctx: Ctx }) {
  const { tx } = useI18n();
  const { L } = ctx;
  const cur = L.doc.currency;
  if (!L.me) return null;
  const b = myBook(L.doc, L.result.calc, L.me);
  const priv = L.doc.entries.filter((e) => !e.deleted && e.visibility === 'private');
  const rows: [string, number][] = [
    [tx('わたしが払ったお金 (共同)', '내가 낸 돈 (공동)', 'I paid (shared)'), b.paidByMe],
    [tx('わたしの分', '내 몫', 'My share'), b.myShare],
    [tx('自分だけの出費', '나만 쓴 돈', 'Just for me'), b.personal],
  ];
  return (
    <>
      <Card>
        <Text style={s.label}>{tx('この旅でわたしが使ったお金', '이번 여행에 내가 쓴 돈', 'What I spent on this trip')}</Text>
        <Text style={s.big}>{fmtMoney(b.total, cur)}</Text>
        {rows.map(([k, v]) => (
          <View key={k} style={s.kv}>
            <Text style={s.kvK}>{k}</Text>
            <Text style={s.kvV}>{fmtMoney(v, cur)}</Text>
          </View>
        ))}
      </Card>
      <Card>
        <Text style={s.cardTitle}>{tx('まだ共有していない記録', '아직 공유 안 한 기록', 'Not shared yet')}</Text>
        <Text style={s.hint}>{tx('「自分だけ」の記録は精算に入りません・共有すると入ります', '"나만 보기" 기록은 정산에 안 들어가요 · 공유하면 들어가요', '"Only me" records stay out of the split until you share them')}</Text>
        {priv.length ? (
          priv.map((e) => (
            <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <EntryRow ctx={ctx} e={e} />
              </View>
              {L.doc.status === 'open' ? (
                <Pressable
                  style={s.smallBtn}
                  onPress={() => L.saveEntry({ ...e, visibility: 'shared' }, false).catch(ctx.fail)}
                  testID={`settle-share-${e.id}`}
                >
                  <Text style={s.smallBtnText}>{tx('共有する', '공유하기', 'Share')}</Text>
                </Pressable>
              ) : null}
            </View>
          ))
        ) : (
          <Text style={s.emptyText}>{tx('ありません', '없어요', 'None')}</Text>
        )}
      </Card>
    </>
  );
}

/* ───────── 사람 (이름만 추가 · 중간 합류 · 먼저 떠남) ───────── */

function PeopleView({ ctx }: { ctx: Ctx }) {
  const { tx } = useI18n();
  const { L } = ctx;
  const [name, setName] = useState('');
  const canManage = (L.isOwner || L.isTreasurer) && L.doc.status === 'open';
  const days = ctx.days;
  const myLinked = L.people.some((p) => p.userId && p.userId === L.uid);
  return (
    <>
      {L.doc.people.map((p) => (
        <Card key={p.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Face ctx={ctx} id={p.id} size={34} />
            <View style={{ flex: 1 }}>
              <Text style={s.cardTitle}>{p.name}</Text>
              <Text style={s.sub}>
                {p.userId
                  ? tx('アプリのメンバー', '앱 사용 멤버', 'Uses the app')
                  : tx('名前だけ (アプリなし)', '이름만 (앱 없음)', 'Name only (no app)')}
                {p.id === L.doc.treasurer ? ` · ${tx('幹事', '총무', 'Organizer')}` : ''}
              </Text>
            </View>
            {!p.userId && L.server && L.doc.status === 'open' && myLinked ? (
              <Pressable style={s.smallBtn} onPress={() => L.claim(p.id).catch(ctx.fail)}>
                <Text style={s.smallBtnText}>{tx('これがわたし', '이 이름이 나예요', "That's me")}</Text>
              </Pressable>
            ) : null}
          </View>
          {days.length > 1 && canManage ? (
            <>
              <Text style={[s.label, { marginTop: 10 }]}>{tx('参加する日', '함께하는 날', 'Days with the group')}</Text>
              <View style={s.rowWrap}>
                {days.map((d) => {
                  const on = (!p.from || d >= p.from) && (!p.to || d <= p.to);
                  return (
                    <Chip
                      key={d}
                      on={on}
                      label={md(d)}
                      onPress={() => {
                        // 누른 날을 시작 또는 끝으로: 앞쪽이면 합류일, 뒤쪽이면 떠나는 날
                        const from = p.from ?? days[0];
                        const to = p.to ?? days[days.length - 1];
                        let nf = from;
                        let nt = to;
                        if (on) {
                          if (d === from) nf = days[days.indexOf(d) + 1] ?? from;
                          else nt = days[days.indexOf(d) - 1] ?? to;
                        } else if (d < from) nf = d;
                        else nt = d;
                        L.updatePerson({ ...p, from: nf === days[0] ? null : nf, to: nt === days[days.length - 1] ? null : nt }).catch(ctx.fail);
                      }}
                    />
                  );
                })}
              </View>
              <Text style={s.hint}>{tx('途中参加・先に帰る人は、その期間の支出だけで割ります', '중간 합류·먼저 떠나는 사람은 그 기간 지출만 나눠요', 'Late joiners and early leavers only share costs on their days')}</Text>
            </>
          ) : null}
        </Card>
      ))}
      {canManage ? (
        <Card>
          <View style={s.row}>
            <TextInput
              style={[s.input, { flex: 1 }]}
              value={name}
              onChangeText={setName}
              placeholder={tx('アプリのない同行者は名前だけ追加', '앱 없는 동행은 이름만 추가', 'Add a name for someone without the app')}
              placeholderTextColor="#9aa3ad"
              maxLength={40}
            />
            <Btn
              kind="sub"
              label={tx('追加', '추가', 'Add')}
              onPress={() => {
                L.addPerson(name).catch(ctx.fail);
                setName('');
              }}
            />
          </View>
        </Card>
      ) : null}
    </>
  );
}

/* ───────── 지출 기록 시트 ───────── */

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'];

function EntrySheet({
  ctx,
  entry,
  kind: kind0,
  preset,
  onClose,
}: {
  ctx: Ctx;
  entry: LedgerEntry | null;
  kind?: EntryKind;
  preset?: { title: string; date?: string; private?: boolean };
  onClose: () => void;
}) {
  const { tx, pick } = useI18n();
  const { L } = ctx;
  const { doc } = L;
  const rates = useRates();
  const nameOf = useNameOf(ctx);
  const pool = doc.mode === 'pool';
  const isNew = !entry;
  const [kind, setKind] = useState<EntryKind>(entry?.kind ?? kind0 ?? 'expense');
  const [cur, setCur] = useState<LedgerCurrency>(entry?.currency ?? doc.currency);
  const [digits, setDigits] = useState(entry ? String(entry.amount / 10 ** MINOR_DIGITS[entry.currency]) : '');
  const [payer, setPayer] = useState<string | null>(entry ? (entry.fromPool ? null : entry.paidBy) : pool ? null : L.me);
  const presetDay = preset?.date ? isoOf(preset.date) : null;
  const day0 =
    entry?.spentAt ??
    (presetDay && ctx.days.includes(presetDay) ? presetDay : ctx.days.includes(todayIso()) ? todayIso() : (ctx.days[0] ?? todayIso()));
  const [day, setDay] = useState(day0);
  // 나만의 일정에서 연 경비: 나만 보기 + 나 혼자 (정산에 안 들어가요). 같이 간 일정은 보통대로 함께 나눠요
  const [sharers, setSharers] = useState<string[]>(
    entry?.shares.map((x) => x.personId) ?? (preset?.private && L.me ? [L.me] : defaultSharers(doc.people, day0)),
  );
  const [cat, setCat] = useState<Category | null>(entry?.category ?? null);
  const [title, setTitle] = useState(entry?.title ?? preset?.title ?? '');
  const [memo, setMemo] = useState(entry?.memo ?? '');
  const [vis, setVis] = useState<'shared' | 'private'>(entry?.visibility ?? (preset?.private ? 'private' : 'shared'));
  const [refundOf, setRefundOf] = useState<string | null>(entry?.refundOf ?? null);
  const [manualRate, setManualRate] = useState(entry?.fx?.manual ? String(entry.fx.rate) : '');
  const [busy, setBusy] = useState(false);
  const [askDel, setAskDel] = useState(false);
  const amount = parseMoney(digits, cur);

  // 이 기록의 환율: 고친 기록은 저장한 값, 새 기록은 오늘 fx_rates. 없으면 직접 넣기
  const autoRate = useMemo(() => {
    if (cur === doc.currency) return 1;
    if (entry?.fx && !entry.fx.manual && entry.currency === cur) return entry.fx.rate;
    return rateBetween(cur, doc.currency, (rates?.rates ?? {}) as Partial<Record<LedgerCurrency, number>>);
  }, [cur, doc.currency, entry, rates]);
  const rate = manualRate ? Number(manualRate) || null : autoRate;
  const fx = cur === doc.currency ? null : rate ? { rate, at: manualRate ? todayIso() : (entry?.fx?.at ?? rates?.updated ?? null), manual: !!manualRate } : null;
  const settleAmt = amount ? toSettle({ amount, currency: cur, fx }, doc.currency) : 0;

  const expenses = doc.entries.filter((e) => !e.deleted && e.kind === 'expense' && e.visibility === 'shared' && L.result.calc.entries[e.id]?.included);
  const toggle = (id: string) => setSharers((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));
  const onlyMe = L.me ? sharers.length === 1 && sharers[0] === L.me : false;

  const press = (k: string) =>
    setDigits((d) => {
      if (k === '⌫') return d.slice(0, -1);
      const next = (d === '0' ? '' : d) + k;
      return next.replace(/^0+(?=\d)/, '').slice(0, 10);
    });

  const ready =
    amount > 0 &&
    (cur === doc.currency || !!rate) &&
    (kind === 'refund' ? !!refundOf : kind === 'transfer' ? !!payer && sharers.length === 1 && sharers[0] !== payer : sharers.length > 0 && (pool ? true : !!payer));

  const save = () => {
    if (!ready) return;
    const e: LedgerEntry = {
      id: entry?.id ?? newId(),
      seq: entry?.seq ?? Date.now(),
      kind,
      paidBy: kind === 'refund' ? null : payer,
      fromPool: kind === 'refund' ? false : !payer,
      amount,
      currency: cur,
      fx,
      settleOverride: null,
      split: 'equal',
      shares: kind === 'refund' ? [] : sharers.map((personId) => ({ personId })),
      refundOf: kind === 'refund' ? refundOf : null,
      category: kind === 'expense' ? cat : null,
      title: title.trim(),
      memo: memo.trim(),
      spentAt: day,
      visibility: vis,
      createdBy: entry?.createdBy,
    };
    if (kind === 'refund') {
      // 원래 지출과 같은 낸 사람 · 대상 (서버 표에도 그대로)
      const o = doc.entries.find((x) => x.id === refundOf);
      e.paidBy = o?.fromPool ? null : (o?.paidBy ?? null);
      e.fromPool = !!o?.fromPool;
      e.shares = o?.shares ?? [];
      e.category = o?.category ?? null;
    }
    setBusy(true);
    L.saveEntry(e, isNew)
      .then(() => {
        ctx.note(
          vis === 'private' ? '自分だけの記録に保存しました' : '記録しました',
          vis === 'private' ? '나만 보기로 저장했어요' : '기록했어요',
          vis === 'private' ? 'Saved for you only' : 'Saved',
        );
        onClose();
      })
      .catch((err) => {
        setBusy(false);
        ctx.fail(err);
      });
  };

  return (
    <Sheet
      onClose={onClose}
      maxHeight={0.94}
      head={
        <SheetHead
          icon={isNew ? 'add-circle-outline' : 'create-outline'}
          title={isNew ? tx('支出を記録', '지출 기록', 'Add expense') : tx('記録を直す', '기록 고치기', 'Edit record')}
          onClose={onClose}
        />
      }
    >
      <View style={{ gap: 12, paddingTop: 4 }}>
        {entry?.kind === 'contribution' ? null : (
          <View style={s.row}>
            <Chip on={kind === 'expense'} label={tx('支出', '지출', 'Expense')} onPress={() => setKind('expense')} />
            <Chip on={kind === 'refund'} label={tx('返金', '돌려받음', 'Refund')} onPress={() => setKind('refund')} />
            <Chip on={kind === 'transfer'} label={tx('渡したお金', '건넨 돈', 'Handed over')} onPress={() => setKind('transfer')} />
          </View>
        )}
        <View style={s.amountBox}>
          <View style={s.curToggle}>
            {(['KRW', 'JPY'] as const).map((c) => (
              <Pressable key={c} style={[s.curBtn, cur === c && s.curBtnOn]} onPress={() => setCur(c)} testID={`settle-cur-${c}`}>
                <Text style={[s.curText, cur === c && { color: '#fff' }]}>{c === 'KRW' ? '₩' : '¥'}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.amount} numberOfLines={1} adjustsFontSizeToFit testID="settle-amount">
            {amount ? fmtMoney(amount, cur).replace(/^[^\d]+/, '') : '0'}
          </Text>
        </View>
        {cur !== doc.currency ? (
          autoRate && !manualRate ? (
            <Text style={s.hint}>
              {`1${cur === 'JPY' ? '¥' : '₩'} = ${fmtRate(autoRate, doc.currency)} · ${settleAmt ? `≈ ${fmtMoney(settleAmt, doc.currency)}` : ''} ${tx('(記録した日のレートで固定)', '(기록한 날 환율로 고정)', '(rate fixed on the day you record)')}`}
            </Text>
          ) : (
            <View style={[s.suggest, { backgroundColor: feasibilityColors.tight.bg }]}>
              <Text style={[s.suggestText, { color: feasibilityColors.tight.fg, flex: 1 }]}>
                {autoRate ? tx('レートを直接入力', '환율 직접 넣기', 'Enter the rate') : tx('為替レートをまだ受け取っていません・直接入力', '환율을 아직 못 받았어요 · 직접 넣기', "We haven't got the exchange rate yet · enter it")}
              </Text>
              <TextInput
                style={[s.input, { width: 90, paddingVertical: 6 }]}
                value={manualRate}
                onChangeText={(v) => setManualRate(v.replace(/[^\d.]/g, ''))}
                keyboardType="decimal-pad"
                placeholder={`1${cur === 'JPY' ? '¥' : '₩'}=?`}
                placeholderTextColor="#9aa3ad"
                testID="settle-rate"
              />
            </View>
          )
        ) : null}
        <View style={s.keypad}>
          {KEYS.map((k) => (
            <Pressable key={k} style={s.key} onPress={() => press(k)} testID={`settle-key-${k}`}>
              {k === '⌫' ? <Ionicons name="backspace-outline" size={22} color={colors.navy} /> : <Text style={s.keyText}>{k}</Text>}
            </Pressable>
          ))}
        </View>

        {kind === 'refund' ? (
          <>
            <Text style={s.label}>{tx('どの支出の返金ですか', '어느 지출을 돌려받았나요', 'Refund for which expense?')}</Text>
            <Text style={s.hint}>{tx('元の支出と同じ人・同じ割合で差し引きます', '원래 지출과 같은 사람·같은 비율로 빼 줘요', 'Taken off with the same people and ratio as the original')}</Text>
            <View style={{ gap: 6 }}>
              {expenses.map((e) => (
                <Chip key={e.id} on={refundOf === e.id} label={`${md(e.spentAt)} ${e.title || (e.category ? pick(CAT[e.category]) : '')} ${fmtMoney(e.amount, e.currency)}`} onPress={() => setRefundOf(e.id)} />
              ))}
              {!expenses.length ? <Text style={s.emptyText}>{tx('記録がありません', '기록이 없어요', 'No records')}</Text> : null}
            </View>
          </>
        ) : (
          <>
            <Text style={s.label}>{kind === 'transfer' ? tx('渡した人', '준 사람', 'Given by') : tx('誰が払いましたか', '누가 냈나요', 'Who paid?')}</Text>
            <View style={s.rowWrap}>
              {pool && kind === 'expense' ? <Chip on={payer === null} icon="wallet-outline" label={tx('会費から', '회비에서', 'From pool')} onPress={() => setPayer(null)} /> : null}
              {doc.people.map((p) => (
                <Chip key={p.id} on={payer === p.id} label={p.id === L.me ? tx('わたし', '나', 'Me') : p.name} onPress={() => setPayer(p.id)} testID={`settle-payer-${p.name}`} />
              ))}
            </View>
            <View style={s.cardHead}>
              <Text style={s.label}>{kind === 'transfer' ? tx('受け取った人', '받은 사람', 'Given to') : tx('誰の分ですか', '누구 몫인가요', 'For whom?')}</Text>
              {kind === 'expense' ? (
                <View style={s.row}>
                  <Pressable onPress={() => setSharers(defaultSharers(doc.people, day))} hitSlop={6}>
                    <Text style={s.link}>{tx('みんな', '모두', 'Everyone')}</Text>
                  </Pressable>
                  {L.me ? (
                    <Pressable onPress={() => setSharers([L.me!])} hitSlop={6}>
                      <Text style={s.link}>{tx('わたしだけ', '나만', 'Just me')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
            <View style={s.rowWrap}>
              {doc.people.map((p) => {
                const on = sharers.includes(p.id);
                return (
                  <Pressable
                    key={p.id}
                    style={[s.faceChip, on && s.faceChipOn]}
                    onPress={() => (kind === 'transfer' ? setSharers([p.id]) : toggle(p.id))}
                    testID={`settle-share-${p.name}`}
                  >
                    <Avatar emoji={ctx.emojiOf(p)} name={p.name} size={30} />
                    <Text style={[s.faceName, on && { color: colors.coral }]} numberOfLines={1}>
                      {p.id === L.me ? tx('わたし', '나', 'Me') : p.name}
                    </Text>
                    {on ? <Ionicons name="checkmark-circle" size={15} color={colors.coral} style={s.faceCheck} /> : null}
                  </Pressable>
                );
              })}
            </View>
            {kind === 'expense' && sharers.length && settleAmt ? (
              <Text style={s.hint}>
                {onlyMe
                  ? tx('わたしだけの出費は精算に入らず、家計簿だけに入ります', '나만 쓴 돈은 정산에 안 들어가고 내 가계부에만 들어가요', "Just-for-me spending stays out of the split and goes in your own book")
                  : tx(
                      `均等に割る · 1人 約${fmtMoney(Math.floor(settleAmt / sharers.length), doc.currency)}`,
                      `똑같이 나누기 · 1인당 약 ${fmtMoney(Math.floor(settleAmt / sharers.length), doc.currency)}`,
                      `Shared equally · about ${fmtMoney(Math.floor(settleAmt / sharers.length), doc.currency)} each`,
                    )}
              </Text>
            ) : null}
          </>
        )}

        {kind === 'expense' ? (
          <>
            <Text style={s.label}>{tx('分類', '분류', 'Category')}</Text>
            <View style={s.cats}>
              {CATEGORIES.map((c) => (
                <Pressable key={c} style={[s.cat, cat === c && { borderColor: CAT[c].color, backgroundColor: `${CAT[c].color}14` }]} onPress={() => setCat(cat === c ? null : c)}>
                  <Ionicons name={CAT[c].icon} size={20} color={CAT[c].color} />
                  <Text style={s.catText}>{pick(CAT[c])}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
        <TextInput
          style={s.input}
          value={title}
          onChangeText={setTitle}
          placeholder={tx('タイトル (例: カルビ)', '제목 (예: 갈비)', 'Title (e.g. Galbi)')}
          placeholderTextColor="#9aa3ad"
          maxLength={60}
        />
        <TextInput
          style={s.input}
          value={memo}
          onChangeText={setMemo}
          placeholder={tx('メモ', '메모', 'Note')}
          placeholderTextColor="#9aa3ad"
          maxLength={300}
        />
        {ctx.days.length > 1 ? (
          <View style={s.rowWrap}>
            {ctx.days.map((d) => (
              <Chip key={d} on={day === d} label={md(d)} onPress={() => setDay(d)} />
            ))}
          </View>
        ) : null}
        <View style={s.row}>
          <Chip on={vis === 'shared'} icon="people-outline" label={tx('共有する', '공유하기', 'Share')} onPress={() => setVis('shared')} />
          <Chip on={vis === 'private'} icon="eye-off-outline" label={tx('自分だけ', '나만 보기', 'Only me')} onPress={() => setVis('private')} testID="settle-private" />
        </View>
        {vis === 'private' ? <Text style={s.hint}>{tx('自分だけの記録は精算に入りません・あとで「共有する」で入ります', '나만 보기 기록은 정산에 안 들어가요 · 나중에 "공유하기"를 누르면 들어가요', '"Only me" records stay out of the split · tap Share later to add them')}</Text> : null}
        <Btn label={busy ? '…' : tx('保存', '저장', 'Save')} onPress={save} disabled={!ready || busy} testID="settle-save" />
        {!isNew ? (
          <Btn
            kind="sub"
            icon="trash-outline"
            label={tx('この記録を消す', '이 기록 지우기', 'Delete this record')}
            onPress={() => setAskDel(true)}
          />
        ) : null}
        <ConfirmDialog
          open={askDel}
          title={tx('この記録を削除しますか？', '이 기록을 지울까요?', 'Delete this record?')}
          body={tx('一覧の下の「消した記録」から戻せます。', '목록 아래 "지운 기록"에서 되돌릴 수 있어요.', 'You can restore it from “Deleted” at the bottom of the list.')}
          onYes={() => {
            setAskDel(false);
            L.deleteEntry(entry!.id)
              .then(() => {
                ctx.note('記録を消しました・一覧の下から戻せます', '기록을 지웠어요 · 목록 아래에서 되돌릴 수 있어요', 'Deleted · you can restore it at the bottom of the list');
                onClose();
              })
              .catch(ctx.fail);
          }}
          onNo={() => setAskDel(false)}
          testID="entry-del-ask"
        />
      </View>
    </Sheet>
  );
}

const fmtRate = (r: number, to: LedgerCurrency) =>
  `${to === 'KRW' ? '₩' : to === 'JPY' ? '¥' : ''}${r >= 100 ? Math.round(r).toLocaleString('en-US') : r >= 1 ? r.toFixed(2) : r.toFixed(4)}`;

/* ───────── 회비 입금 시트 ───────── */

function DepositSheet({ ctx, per: per0, onClose }: { ctx: Ctx; per?: number; onClose: () => void }) {
  const { tx } = useI18n();
  const { L } = ctx;
  const { doc } = L;
  const rates = useRates();
  const [cur, setCur] = useState<LedgerCurrency>(doc.currency);
  const d = MINOR_DIGITS[cur];
  const [per, setPer] = useState(per0 ? String(per0 / 10 ** d) : '');
  const [checked, setChecked] = useState<Record<string, boolean>>(Object.fromEntries(doc.people.map((p) => [p.id, true])));
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const rate = cur === doc.currency ? 1 : rateBetween(cur, doc.currency, (rates?.rates ?? {}) as Partial<Record<LedgerCurrency, number>>);
  const paidSoFar = (id: string) =>
    doc.entries.filter((e) => !e.deleted && e.kind === 'contribution' && e.paidBy === id).reduce((a, e) => a + (L.result.calc.entries[e.id]?.settle ?? 0), 0);
  const amountOf = (id: string) => parseMoney(custom[id] ?? per, cur);
  const total = doc.people.filter((p) => checked[p.id]).reduce((a, p) => a + amountOf(p.id), 0);
  const save = async () => {
    setBusy(true);
    try {
      let i = 0;
      for (const p of doc.people) {
        const amt = amountOf(p.id);
        if (!checked[p.id] || !(amt > 0)) continue;
        await L.saveEntry(
          {
            id: newId(),
            seq: Date.now() + i++,
            kind: 'contribution',
            paidBy: p.id,
            fromPool: false,
            amount: amt,
            currency: cur,
            fx: cur === doc.currency ? null : { rate: rate!, at: rates?.updated ?? null },
            split: 'equal',
            shares: [],
            spentAt: todayIso(),
            visibility: 'shared',
            title: '',
          },
          true,
        );
      }
      ctx.note('会費の入金を記録しました', '회비 입금을 기록했어요', 'Pool deposits saved');
      onClose();
    } catch (e) {
      ctx.fail(e);
      setBusy(false);
    }
  };
  return (
    <Sheet onClose={onClose} maxHeight={0.9} head={<SheetHead icon="cash-outline" title={tx('会費の入金', '회비 입금', 'Pool deposits')} onClose={onClose} />}>
      <View style={{ gap: 12, paddingTop: 4 }}>
        <Text style={s.label}>{tx('1人あたり', '1인당 금액', 'Per person')}</Text>
        <View style={s.row}>
          <View style={s.curToggle}>
            {(['KRW', 'JPY'] as const).map((c) => (
              <Pressable key={c} style={[s.curBtn, cur === c && s.curBtnOn]} onPress={() => setCur(c)}>
                <Text style={[s.curText, cur === c && { color: '#fff' }]}>{c === 'KRW' ? '₩' : '¥'}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={[s.input, { flex: 1, fontSize: 20, fontWeight: '800' }]}
            value={per}
            onChangeText={(v) => setPer(v.replace(/[^\d.]/g, ''))}
            keyboardType="number-pad"
            placeholder={cur === 'KRW' ? '100000' : '10000'}
            placeholderTextColor="#9aa3ad"
            testID="settle-per"
          />
        </View>
        {cur !== doc.currency && !rate ? (
          <Text style={[s.hint, { color: colors.coral }]}>{tx('為替レートをまだ受け取っていません', '환율을 아직 못 받았어요', "We haven't got the exchange rate yet")}</Text>
        ) : null}
        {cur === 'JPY' && doc.currency === 'KRW' ? (
          <Text style={s.hint}>
            {tx('円で集めた会費をウォンに両替したら、両替手数料は共同の支出として記録してください', '엔으로 걷은 회비를 원으로 바꿨다면 환전 수수료는 공동 지출로 기록해 주세요', 'If you exchanged a yen pool into won, record the exchange fee as a shared expense')}
          </Text>
        ) : null}
        <Text style={s.label}>{tx('払った人にチェック・金額が違う人は直してください', '낸 사람을 체크하고, 다르게 낸 사람은 금액을 고쳐요', 'Check who paid · fix the amount for anyone who paid differently')}</Text>
        {doc.people.map((p) => (
          <View key={p.id} style={s.depRow}>
            <Pressable onPress={() => setChecked({ ...checked, [p.id]: !checked[p.id] })} hitSlop={6}>
              <Ionicons name={checked[p.id] ? 'checkbox' : 'square-outline'} size={22} color={checked[p.id] ? colors.coral : '#b8c0c9'} />
            </Pressable>
            <Avatar emoji={ctx.emojiOf(p)} name={p.name} size={26} />
            <View style={{ flex: 1 }}>
              <Text style={s.balName}>{p.name}</Text>
              {paidSoFar(p.id) ? (
                <Text style={s.entrySub}>{tx(`これまで ${fmtMoney(paidSoFar(p.id), doc.currency)}`, `지금까지 ${fmtMoney(paidSoFar(p.id), doc.currency)}`, `So far ${fmtMoney(paidSoFar(p.id), doc.currency)}`)}</Text>
              ) : null}
            </View>
            <TextInput
              style={[s.input, { width: 110, textAlign: 'right', paddingVertical: 6 }]}
              value={custom[p.id] ?? per}
              onChangeText={(v) => setCustom({ ...custom, [p.id]: v.replace(/[^\d.]/g, '') })}
              keyboardType="number-pad"
              editable={!!checked[p.id]}
            />
          </View>
        ))}
        <Text style={s.sub}>{tx(`合計 ${fmtMoney(total, cur)}`, `합계 ${fmtMoney(total, cur)}`, `Total ${fmtMoney(total, cur)}`)}</Text>
        <Btn label={busy ? '…' : tx('入金を記録', '입금 기록', 'Save deposits')} onPress={save} disabled={!total || busy || (cur !== doc.currency && !rate)} testID="settle-dep-save" />
      </View>
    </Sheet>
  );
}

/* ───────── 여행 만들기 끝 한 줄 권유 ───────── */

export function SettleAsk({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  const { tx } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.ask, { bottom: insets.bottom + 96 }]} testID="settle-ask">
      <Ionicons name="wallet-outline" size={20} color={colors.coral} />
      <Text style={s.askText}>{tx('費用もいっしょに割り勘しますか？', '경비도 함께 나눌까요?', 'Settle up the costs too?')}</Text>
      <Pressable onPress={onYes} hitSlop={6} testID="settle-ask-yes">
        <Text style={s.link}>{tx('はじめる', '시작', 'Start')}</Text>
      </Pressable>
      <Pressable onPress={onNo} hitSlop={6}>
        <Ionicons name="close" size={18} color={colors.sub} />
      </Pressable>
    </View>
  );
}

/* ───────── 모양 ───────── */

const s = StyleSheet.create({
  page: { backgroundColor: colors.bg, zIndex: 40 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 8, backgroundColor: colors.bg },
  navBack: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontSize: 17, fontWeight: '900', color: colors.navy },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 16, gap: 6 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontSize: 15, fontWeight: '900', color: colors.navy },
  h1: { fontSize: 22, fontWeight: '900', color: colors.navy },
  sub: { fontSize: 12.5, color: colors.sub, lineHeight: 18 },
  hint: { fontSize: 11.5, color: colors.sub, lineHeight: 17 },
  label: { fontSize: 12, fontWeight: '800', color: colors.sub },
  tag: { fontSize: 11, fontWeight: '800', color: colors.coral },
  big: { fontSize: 34, fontWeight: '900', color: colors.navy, letterSpacing: -0.5 },
  mid: { fontSize: 22, fontWeight: '900' },
  link: { fontSize: 13, fontWeight: '900', color: colors.coral },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  emptyText: { fontSize: 13, color: colors.sub, textAlign: 'center', paddingVertical: 10, lineHeight: 19 },
  modeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderColor: 'transparent' },
  modeOn: { borderColor: colors.coral },
  modeIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#eef0f3', alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8, backgroundColor: '#eef0f3' },
  chipOn: { backgroundColor: colors.navy },
  chipText: { fontSize: 13, fontWeight: '800', color: colors.navy },
  chipTextOn: { color: '#fff' },
  btn: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.coral, borderRadius: 16, paddingVertical: 14 },
  btnSub: { backgroundColor: '#e7eaee' },
  btnLine: { backgroundColor: '#06c755' },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  smallBtn: { backgroundColor: '#fff0e9', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 },
  smallBtnText: { fontSize: 12, fontWeight: '900', color: colors.coralDark },
  input: { minWidth: 0, backgroundColor: '#f1f3f6', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.navy },
  personPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f1f3f6', borderRadius: 999, paddingLeft: 4, paddingRight: 10, paddingVertical: 4 },
  personPillText: { fontSize: 13, fontWeight: '700', color: colors.navy },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff0e9', borderRadius: 16, padding: 12 },
  bannerText: { flex: 1, fontSize: 13, fontWeight: '800', color: colors.navy },
  gauge: { height: 10, borderRadius: 999, backgroundColor: '#eef0f3', overflow: 'hidden', marginVertical: 4 },
  gaugeFill: { height: 10, borderRadius: 999 },
  suggest: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, padding: 10, marginTop: 6 },
  suggestText: { flex: 1, fontSize: 13, fontWeight: '800' },
  balRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  balName: { width: 78, fontSize: 13, fontWeight: '800', color: colors.navy },
  barTrack: { flex: 1, height: 10, borderRadius: 999, backgroundColor: '#f1f3f6', overflow: 'hidden' },
  barMid: { position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: '#cfd5dc' },
  bar: { position: 'absolute', top: 0, bottom: 0, borderRadius: 999 },
  balAmt: { width: 92, textAlign: 'right', fontSize: 13, fontWeight: '900' },
  tile: { flex: 1, backgroundColor: colors.card, borderRadius: 18, paddingVertical: 14, alignItems: 'center', gap: 6 },
  tileText: { fontSize: 12, fontWeight: '800', color: colors.navy },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  entryIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  entryTitle: { fontSize: 14, fontWeight: '800', color: colors.navy },
  entrySub: { fontSize: 11.5, color: colors.sub },
  entryAmt: { fontSize: 14, fontWeight: '900', color: colors.navy },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line },
  trText: { fontSize: 13, fontWeight: '800', color: colors.navy },
  trAmt: { fontSize: 17, fontWeight: '900', color: colors.navy },
  mark: { borderRadius: 999, borderWidth: 1.5, borderColor: '#d5dae0', paddingHorizontal: 9, paddingVertical: 4, alignItems: 'center' },
  markOn: { backgroundColor: colors.teal, borderColor: colors.teal },
  markText: { fontSize: 11, fontWeight: '900', color: colors.sub },
  markTextOn: { color: '#fff' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  kvK: { fontSize: 13, color: colors.sub },
  kvV: { fontSize: 14, fontWeight: '900', color: colors.navy },
  fab: {
    position: 'absolute',
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 16px rgba(204,58,31,0.35)',
  },
  amountBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#f6f7f9', borderRadius: 18, padding: 12 },
  amount: { flex: 1, textAlign: 'right', fontSize: 34, fontWeight: '900', color: colors.navy },
  curToggle: { flexDirection: 'row', backgroundColor: '#e7eaee', borderRadius: 12, padding: 3 },
  curBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  curBtnOn: { backgroundColor: colors.navy },
  curText: { fontSize: 16, fontWeight: '900', color: colors.navy },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  key: { width: '32%', flexGrow: 1, height: 46, borderRadius: 12, backgroundColor: '#f1f3f6', alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 20, fontWeight: '800', color: colors.navy },
  faceChip: { width: 64, alignItems: 'center', gap: 4, paddingVertical: 6, borderRadius: 14, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: '#f6f7f9' },
  faceChipOn: { borderColor: colors.coral, backgroundColor: '#fff4f0' },
  faceName: { fontSize: 11, fontWeight: '800', color: colors.navy, maxWidth: 58 },
  faceCheck: { position: 'absolute', top: 2, right: 4 },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cat: { width: '31%', flexGrow: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5, borderColor: '#eef0f3' },
  catText: { fontSize: 12, fontWeight: '800', color: colors.navy },
  depRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ask: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    boxShadow: '0 6px 18px rgba(31,45,61,0.18)',
    zIndex: 30,
  },
  askText: { flex: 1, fontSize: 13.5, fontWeight: '800', color: colors.navy },
});
