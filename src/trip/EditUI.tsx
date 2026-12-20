/**
 * 만들어진 일정 손보기 화면 조각 (민 2026-12-17)
 *  - EditSheet: 일정을 길게 누르면 맨 위에 일정 삭제 / 숙소에서 쉬기 / 다른 일정 추천, 아래에 보이는 범위
 *  - SwapSheet: 다른 일정 추천 → AI 추천 / 내 주변 / 직접 찾기
 *  - GapCard: 삭제한 자리에 메인 화면에서 바로 뜨는 추천 (AI 추천 · 내 주변 · 직접 찾기 · 그냥 비워 두기)
 *  - DragGrip: 끌어서 옮기는 손잡이
 *  - MoveDialog: 옮기기 전 확인 · 시간이 안 맞으면 경고
 *  - UndoToast: 되돌리기
 * "AI 추천"은 아직 AI가 연결되지 않아서, 취향 순서 + 지금 영업 중인 곳을 규칙으로 골라요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, type ComponentProps, type ReactNode } from 'react';
import { haptic } from '../ui/feedback';
import { Animated, Easing, Image, PanResponder, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Tap as Pressable } from '../ui/Tap';

import { GEO, NEAR, type NearPlace } from '../data/scenario';
import { useI18n, type StringKey } from '../i18n';
import { CORAL_DEPTH, depthStyle } from '../ui/depth';
import { colors } from '../ui/theme';
import type { MoveCheck } from './edits';
import { Sheet, SheetHead } from './Sheet';
import { byTaste, tasteScore, useTaste } from './tasteStore';
import { inPickedArea, rankByArea } from '../lib/districts';
import { byMoment, tagLine, type MomentTag } from './recoPrep';
import { nearFromCity, useCityRev } from '../lib/cityData';

type IconName = ComponentProps<typeof Ionicons>['name'];

function Row({
  icon,
  title,
  sub,
  onPress,
  tone,
  off,
  testID,
}: {
  icon: IconName;
  title: string;
  sub?: string;
  onPress: () => void;
  tone?: 'danger';
  off?: boolean;
  testID?: string;
}) {
  const c = off ? '#b6bdc5' : tone === 'danger' ? '#c0392b' : colors.coral;
  return (
    <Pressable
      disabled={off}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: '#f6f2ef' }]}
    >
      <View style={[s.rowIcon, { backgroundColor: off ? '#f1f3f5' : tone === 'danger' ? '#fdecea' : '#fff0ea' }]}>
        <Ionicons name={icon} size={19} color={c} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.rowT, off && { color: '#9aa3ad' }, tone === 'danger' && !off && { color: '#b3261e' }]}>{title}</Text>
        {sub ? <Text style={s.rowS}>{sub}</Text> : null}
      </View>
      {!off ? <Ionicons name="chevron-forward" size={16} color="#9aa3ad" /> : null}
    </Pressable>
  );
}

/** 일정을 길게 눌렀을 때 */
export function EditSheet({
  name,
  time,
  locked,
  rested,
  onRemove,
  onRest,
  onSwap,
  onPrivacy,
  onClose,
}: {
  name: string;
  time: string;
  /** 공항 · 숙소 · 시간이 정해진 일정, 이미 다녀온 일정 */
  locked: boolean;
  /** 이미 숙소에서 쉬기로 바꾼 자리 */
  rested: boolean;
  onRemove: () => void;
  onRest: () => void;
  onSwap: () => void;
  onPrivacy: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      onClose={onClose}
      head={<SheetHead icon="create-outline" title={name} sub={time} onClose={onClose} />}
    >
      <EditActions locked={locked} rested={rested} onRemove={onRemove} onRest={onRest} onSwap={onSwap} onPrivacy={onPrivacy} />
    </Sheet>
  );
}

type EditActionsProps = {
  locked: boolean;
  rested: boolean;
  onRemove: () => void;
  onRest: () => void;
  onSwap: () => void;
  onPrivacy: () => void;
};

function EditActions({ locked, rested, onRemove, onRest, onSwap, onPrivacy }: EditActionsProps) {
  const { tx } = useI18n();
  return (
    <>
      <Row
        icon="trash-outline"
        tone="danger"
        title={tx('予定を削除', '일정 삭제', 'Remove from plan')}
        sub={tx('空いた時間におすすめを出します', '빈 시간에 추천을 띄워 드려요', 'We suggest something for the free time')}
        onPress={onRemove}
        off={locked}
        testID="ed-remove"
      />
      <Row
        icon="bed-outline"
        title={tx('宿でひと休み', '숙소에서 쉬기', 'Rest at the hotel')}
        sub={tx('この時間は宿で休みます', '이 시간은 숙소에서 쉬어요', 'Spend this time resting at your hotel')}
        onPress={onRest}
        off={locked || rested}
        testID="ed-rest"
      />
      <Row
        icon="swap-horizontal-outline"
        title={tx('ほかの予定をおすすめ', '다른 일정 추천', 'Suggest something else')}
        sub={tx('AIおすすめ・周辺・直接さがす', 'AI 추천 · 내 주변 · 직접 찾기', 'AI picks · nearby · search')}
        onPress={onSwap}
        off={locked}
        testID="ed-swap"
      />
      <Text style={s.lockNote}>
        {locked
          ? tx(
              '空港・宿・時間が決まった予定、もう行った予定はそのままにします。',
              '공항 · 숙소 · 시간이 정해진 일정과 이미 다녀온 일정은 그대로 둬요.',
              'Airport, hotel, fixed-time and finished stops stay as they are.',
            )
          : tx('右の ⠿ を押したまま動かすと順番を変えられます。', '오른쪽 ⠿ 을 누른 채로 움직이면 순서를 바꿀 수 있어요.', 'Hold ⠿ on the right and drag to change the order.')}
      </Text>
      <View style={s.sep} />
      <Row
        icon="person-outline"
        title={tx('だれに見える？', '누구에게 보일까요?', 'Who can see it?')}
        sub={tx('一緒・自分だけ', '함께 · 나만', 'Together · just me')}
        onPress={onPrivacy}
        testID="ed-pv"
      />
    </>
  );
}

/**
 * 길게 누른 일정 카드가 갈라지며 카드 안(머리 줄 아래)에 펼쳐지는 설정 패널 (민 2026-12-19, 기획 문서 수정목록 10번 참고 이미지)
 * 연분홍 머리줄(일정 설정 | 장소 · 날짜 · 시각 ^) + 아이콘 4칸(삭제 · 숙소 휴식 · 다른 일정 · 공개 설정).
 * 누르면 칸이 살짝 눌리고(작아짐 + 연분홍 바탕) 가벼운 진동.
 */
export function InlineEditPanel({
  name,
  time,
  locked,
  rested,
  onRemove,
  onRest,
  onSwap,
  onPrivacy,
  onExpense,
  onClose,
}: EditSheetProps & {
  /** 경비: 이 일정에 쓴 돈을 여행정산에 바로 기록 */
  onExpense?: () => void;
}) {
  const { tx, lang } = useI18n();
  const open = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(open, { toValue: 1, stiffness: 260, damping: 22, mass: 0.8, useNativeDriver: true }).start();
  }, [open]);
  return (
    <Animated.View
      style={[
        s.inlineEdit,
        {
          opacity: open,
          transform: [{ translateY: open.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }],
        },
      ]}
      testID="inline-edit"
    >
      <Pressable
        onPress={onClose}
        style={({ pressed }) => [s.inlineHead, pressed && { backgroundColor: '#fbe2db' }]}
        accessibilityRole="button"
        accessibilityLabel={tx('閉じる', '닫기', 'Close')}
      >
        <Ionicons name="options-outline" size={22} color={colors.coral} />
        <Text style={s.inlineTitle}>{tx('予定の設定', '일정 설정', 'Stop options')}</Text>
        <View style={s.inlineBar} />
        <Text style={s.inlineSub} numberOfLines={1}>
          {name} · {time}
        </Text>
        <Ionicons name="chevron-up" size={20} color={colors.coral} />
      </Pressable>
      <View style={s.inlineBtns}>
        <PanelBtn icon="trash-outline" label={tx('削除', '삭제', 'Remove')} onPress={onRemove} off={locked} testID="ed-remove" />
        <View style={s.inlineDiv} />
        <PanelBtn icon="bed-outline" label={tx('宿で休む', '숙소 휴식', 'Rest')} onPress={onRest} off={locked || rested} testID="ed-rest" />
        <View style={s.inlineDiv} />
        <PanelBtn icon="swap-horizontal-outline" label={tx('ほかの予定', '다른 일정', 'Swap')} onPress={onSwap} off={locked} testID="ed-swap" />
        <View style={s.inlineDiv} />
        <PanelBtn icon="person-outline" label={tx('公開設定', '공개 설정', 'Visibility')} onPress={onPrivacy} testID="ed-pv" />
        {onExpense ? (
          <>
            <View style={s.inlineDiv} />
            <PanelBtn
              glyph={lang === 'ko' ? '₩' : lang === 'en' ? '$' : '¥'}
              label={tx('経費', '경비', 'Expense')}
              onPress={onExpense}
              testID="ed-expense"
            />
          </>
        ) : null}
      </View>
      {locked ? (
        <Text style={s.inlineLock}>
          {tx(
            '空港・宿・時間が決まった予定、もう行った予定はそのままにします。',
            '공항 · 숙소 · 시간이 정해진 일정과 이미 다녀온 일정은 그대로 둬요.',
            'Airport, hotel, fixed-time and finished stops stay as they are.',
          )}
        </Text>
      ) : null}
    </Animated.View>
  );
}

/** 패널 아이콘 칸: 누르는 동안 살짝 작아지고 바탕이 연분홍 */
function PanelBtn({
  icon,
  glyph,
  label,
  onPress,
  off,
  testID,
}: {
  icon?: IconName;
  /** 아이콘 대신 화폐 기호 (₩ ¥ $) */
  glyph?: string;
  label: string;
  onPress: () => void;
  off?: boolean;
  testID?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, stiffness: 420, damping: 20, useNativeDriver: true }).start();
  return (
    <Pressable
      disabled={off}
      haptic="none"
      fx="none"
      onPressIn={() => {
        to(0.9);
        haptic.select();
      }}
      onPressOut={() => to(1)}
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off }}
      style={({ pressed }) => [s.inlineBtn, pressed && s.inlineBtnOn]}
    >
      <Animated.View style={{ alignItems: 'center', gap: 6, transform: [{ scale }] }}>
        {glyph ? (
          <View style={[s.coin, off && { borderColor: '#c3c9cf' }]}>
            <Text style={[s.coinT, off && { color: '#c3c9cf' }]}>{glyph}</Text>
          </View>
        ) : icon ? (
          <Ionicons name={icon} size={26} color={off ? '#c3c9cf' : colors.coral} />
        ) : null}
        <Text style={[s.inlineBtnT, off && { color: '#aab2ba' }]} numberOfLines={1} adjustsFontSizeToFit>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

type EditSheetProps = EditActionsProps & {
  name: string;
  time: string;
  onClose: () => void;
};

/** 규칙으로 고른 추천 3곳 (AI 연결 전): 취향 순서, 지금 일정에 없는 곳 */
/**
 * 추천 3곳: 취향 순서 → 지금 때(많이 걸은 오후 · 노을 · 밤)에 맞는 곳을 앞으로. AI 연결 전 규칙이에요.
 * 기준 일정(anchorId)이 서버 도시 장소면 같은 도시 장소(가까운 순 · 태그 포함)에서 골라요. 아니면 샘플(NEAR).
 */
export function usePicks(area: keyof typeof NEAR, skipNames: string[], moment: MomentTag[] = [], anchorId?: string | null) {
  const [taste] = useTaste();
  const cityRev = useCityRev();
  return useMemo(() => {
    const skip = new Set(skipNames);
    const base = anchorId ? anchorId.replace(/^rest-/, '') : null;
    const city = base ? nearFromCity(base, skip) : [];
    const list = byTaste(
      city.length ? city : NEAR[area].filter((p) => !skip.has(p.name.ko)),
      (p) => p.cat,
      taste,
    );
    // 지금 때(비 · 노을…)로 앞당긴 뒤, 고른 구 + 취향 순서를 다시 한 번 우선해요
    return rankByArea(
      byMoment(list, moment),
      (p) => tasteScore(p.cat, taste),
      (p) => inPickedArea(GEO[p.id]),
      undefined,
      false,
    ).slice(0, 3);
  }, [area, skipNames, taste, moment, anchorId, cityRev]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * AI 추천 상자: 일정 카드 아래 기존 남색 AI 상자(Inline AiBox)와 같은 모양 (민 2026-12-17: 전 디자인이 더 예뻐요).
 * 줄을 누르면 넣고, ⓘ 를 누르면 장소 정보를 봐요.
 */
function AiPicks({
  msg,
  picks,
  onAdd,
  onOpen,
  moment = [],
  children,
}: {
  msg: string;
  picks: NearPlace[];
  onAdd: (p: NearPlace) => void;
  onOpen?: (p: NearPlace) => void;
  moment?: MomentTag[];
  children?: ReactNode;
}) {
  const { tx, pick, lang } = useI18n();
  return (
    <View style={s.ai}>
      <View style={s.aiHead}>
        <View style={s.spark}>
          <Image source={require('../../assets/ai-icon.png')} style={{ width: 27, height: 27 }} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.aiLabel}>{tx('AIが先に準備しました・押すと予定に反映', 'AI가 미리 준비했어요 · 누르면 일정에 반영', 'Prepared by AI · tap to add to your plan')}</Text>
          <Text style={s.aiMsg}>{msg}</Text>
        </View>
      </View>
      {picks.map((p) => (
        <Pressable
          key={p.id}
          onPress={() => onAdd(p)}
          style={({ pressed }) => [s.aiOpt, pressed && s.aiOptOn]}
          testID={`pick-${p.id}`}
        >
          {({ pressed }) => (
            <>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.aiOptName, pressed && { color: colors.navy }]} numberOfLines={1}>
                  {pick(p.name)}
                </Text>
                <Text style={[s.aiOptSub, pressed && { color: colors.sub }]} numberOfLines={1}>
                  {[pick(p.dist), pick(p.hours)].filter(Boolean).join(' · ')}
                </Text>
                {tagLine(p.tags, moment, lang) ? (
                  <Text style={[s.aiOptTag, pressed && { color: colors.coralDark }]} numberOfLines={1}>
                    {tagLine(p.tags, moment, lang)}
                  </Text>
                ) : null}
              </View>
              {onOpen ? (
                <Pressable onPress={() => onOpen(p)} hitSlop={8} testID={`pick-info-${p.id}`}>
                  <Ionicons name="information-circle-outline" size={20} color={pressed ? colors.sub : 'rgba(255,255,255,0.7)'} />
                </Pressable>
              ) : null}
              <View style={s.aiTag}>
                <Text style={s.aiTagT}>{tx('入れる', '넣기', 'Add')}</Text>
              </View>
            </>
          )}
        </Pressable>
      ))}
      <Text style={s.aiNote}>{AI_NOTE(tx)}</Text>
      {children}
    </View>
  );
}

const AI_NOTE = (tx: ReturnType<typeof useI18n>['tx']) =>
  tx(
    'AIはまだつないでいないので、好みと営業時間から選んでいます。',
    'AI는 아직 연결 전이라, 취향과 영업시간으로 골랐어요.',
    "AI isn't connected yet, so these are picked from your taste and opening hours.",
  );

/** 다른 일정 추천: AI 추천(바로 아래) · 내 주변 · 직접 찾기 */
export function SwapSheet({
  moment,
  name,
  picks,
  onPick,
  onNear,
  onSearch,
  onOpen,
  onClose,
}: {
  moment?: MomentTag[];
  name: string;
  picks: NearPlace[];
  onPick: (p: NearPlace) => void;
  onNear: () => void;
  onSearch: () => void;
  onOpen: (p: NearPlace) => void;
  onClose: () => void;
}) {
  const { tx } = useI18n();
  return (
    <Sheet
      onClose={onClose}
      head={
        <SheetHead
          icon="swap-horizontal-outline"
          title={tx('ほかの予定をおすすめ', '다른 일정 추천', 'Suggest something else')}
          sub={tx(`「${name}」の代わりに`, `'${name}' 대신`, `Instead of ${name}`)}
          onClose={onClose}
        />
      }
    >
      <AiPicks
        msg={tx(`「${name}」の代わりに、こんな所はどうですか？`, `'${name}' 대신 이런 곳은 어때요?`, `How about one of these instead of ${name}?`)}
        picks={picks}
        onAdd={onPick}
        onOpen={onOpen}
        moment={moment}
      />
      <View style={s.sep} />
      <Row icon="locate-outline" title={tx('周辺', '내 주변', 'Nearby')} sub={tx('いま営業中の所', '지금 영업 중인 곳', 'Open now')} onPress={onNear} />
      <Row icon="search-outline" title={tx('直接さがす', '직접 찾기', 'Search')} sub={tx('名前・ジャンルで', '이름·종류로', 'By name or type')} onPress={onSearch} />
    </Sheet>
  );
}

/** 삭제한 자리: 메인 화면에 바로 뜨는 추천 */
export function GapCard({
  moment,
  name,
  picks,
  canUndo,
  adding,
  onPick,
  onNear,
  onSearch,
  onOpen,
  onLeave,
  onUndo,
}: {
  moment?: MomentTag[];
  name: string;
  picks: NearPlace[];
  canUndo: boolean;
  /** + 버튼으로 연 새 일정 자리 (뺀 일정 없음) */
  adding?: boolean;
  onPick: (p: NearPlace) => void;
  onNear: () => void;
  onSearch: () => void;
  onOpen: (p: NearPlace) => void;
  onLeave: () => void;
  onUndo: () => void;
}) {
  const { tx } = useI18n();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 280, useNativeDriver: true }).start();
  }, [v]);
  return (
    <Animated.View
      style={[s.gap, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}
      testID="gap-card"
    >
      <AiPicks
        msg={adding ? tx('ここに何を入れますか？', '이 자리에 뭘 넣을까요?', 'What goes here?') : tx(`「${name}」を外しました。ここに何を入れますか？`, `'${name}'을 뺐어요. 이 자리에 뭘 넣을까요?`, `Removed ${name}. What goes here instead?`)}
        picks={picks}
        onAdd={onPick}
        onOpen={onOpen}
        moment={moment}
      >
        <View style={s.gapBtns}>
          <Pressable style={({ pressed }) => [s.gapBtn, pressed && s.aiOptOn]} onPress={onNear} testID="gap-near">
            <Ionicons name="locate-outline" size={15} color="#fff" />
            <Text style={s.gapBtnT}>{tx('周辺', '내 주변', 'Nearby')}</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [s.gapBtn, pressed && s.aiOptOn]} onPress={onSearch} testID="gap-search">
            <Ionicons name="search-outline" size={15} color="#fff" />
            <Text style={s.gapBtnT}>{tx('直接さがす', '직접 찾기', 'Search')}</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [s.gapBtn, pressed && s.aiOptOn]} onPress={onLeave} testID="gap-leave">
            <Ionicons name="cafe-outline" size={15} color="#fff" />
            <Text style={s.gapBtnT}>{adding ? tx('閉じる', '닫기', 'Close') : tx('空けておく', '그냥 비워 두기', 'Leave it free')}</Text>
          </Pressable>
        </View>
        {canUndo && !adding ? (
          <Pressable onPress={onUndo} hitSlop={8} style={{ alignSelf: 'center', marginTop: 14 }} testID="gap-undo">
            <Text style={s.undoLink}>{tx('元に戻す', '되돌리기', 'Undo')}</Text>
          </Pressable>
        ) : null}
      </AiPicks>
    </Animated.View>
  );
}

/** 끌어서 옮기는 손잡이. dy 는 누른 곳에서 움직인 거리 */
export function DragGrip({
  onStart,
  onMove,
  onEnd,
}: {
  onStart: () => void;
  onMove: (dy: number, pageY: number) => void;
  onEnd: (cancel: boolean) => void;
}) {
  const cb = useRef({ onStart, onMove, onEnd });
  cb.current = { onStart, onMove, onEnd };
  const pr = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        haptic.longPress();
        cb.current.onStart();
      },
      onPanResponderMove: (_e, g) => cb.current.onMove(g.dy, g.moveY),
      onPanResponderRelease: () => {
        haptic.select();
        cb.current.onEnd(false);
      },
      onPanResponderTerminate: () => cb.current.onEnd(true),
    }),
  ).current;
  const { tx } = useI18n();
  return (
    <View
      {...pr.panHandlers}
      style={s.grip}
      accessibilityLabel={tx('ドラッグして順番を変える', '끌어서 순서 바꾸기', 'Drag to reorder')}
      testID="drag-grip"
    >
      <Ionicons name="reorder-three" size={20} color="#1f3b63" />
    </View>
  );
}


/** 카드 오른쪽 끝 세로 레일: 위 + · 끌기 ≡ · 아래 + (카드 라운드에 붙어 한 덩어리, 민 2026-12-20) */
export function EditRail({
  onTop,
  onBottom,
  topActive,
  bottomActive,
  ...grip
}: {
  onTop?: () => void;
  onBottom: () => void;
  topActive?: boolean;
  bottomActive?: boolean;
  onStart: () => void;
  onMove: (dy: number, pageY: number) => void;
  onEnd: (cancel: boolean) => void;
}) {
  const { tx } = useI18n();
  // 동그란 버튼 3개(위 + · ≡ · 아래 +)를 살짝 겹쳐 세우고, 왼쪽에 위·아래를 잇는 파란 곡선 (민 2026-12-20 시안)
  const circle = (active?: boolean) => [s.railCircle, active && s.railCircleOn];
  return (
    <View style={s.railSpace}>
      <View style={s.rail} pointerEvents="box-none">
        <Svg width={18} height={RAIL_H} style={s.railCurve} pointerEvents="none">
          <Path d={`M12 5 C -4 ${RAIL_H * 0.3}, -4 ${RAIL_H * 0.7}, 12 ${RAIL_H - 5}`} stroke="#a9cdf7" strokeWidth={2} fill="none" strokeLinecap="round" />
          <Circle cx={12} cy={5} r={4} fill="#4f8fe6" />
          <Circle cx={12} cy={RAIL_H - 5} r={4} fill="#4f8fe6" />
        </Svg>
        <View style={s.railStack}>
          {onTop ? (
            <Pressable
              onPress={onTop}
              style={circle(topActive)}
              accessibilityRole="button"
              accessibilityLabel={tx('この上に予定を追加', '위에 일정 추가', 'Add a stop above')}
              testID="rail-top"
            >
              <Ionicons name="add" size={22} color={topActive ? '#fff' : '#2f5fa8'} />
            </Pressable>
          ) : (
            <View style={[s.railCircle, { opacity: 0 }]} />
          )}
          <View style={[s.railCircle, { marginTop: -RAIL_OVERLAP }]}>
            <DragGrip {...grip} />
          </View>
          <Pressable
            onPress={onBottom}
            style={[...circle(bottomActive), { marginTop: -RAIL_OVERLAP }]}
            accessibilityRole="button"
            accessibilityLabel={tx('この下に予定を追加', '아래에 일정 추가', 'Add a stop below')}
            testID="rail-bottom"
          >
            <Ionicons name="add" size={22} color={bottomActive ? '#fff' : '#2f5fa8'} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const RAIL_C = 30;
const RAIL_OVERLAP = 6;
const RAIL_H = RAIL_C * 3 - RAIL_OVERLAP * 2;

/** 끄는 동안 놓을 자리가 벌어지는 높이 (민 2026-12-19: 위아래 카드가 양쪽으로 벌어지고 가이드가 그 안에 쏙) */
export const SLOT_H = 74;
export const SLOT_MS = 200;
/** 끄는 동안 놓을 자리 표시: 놓을 자리는 위아래가 벌어지고 붉은 점선 상자가 그 안에 들어가요. 놓을 수 없는 자리는 더 진한 빨강 */
export function DropSlot({ state, here, label }: { state: 'ok' | 'bad'; here: boolean; label?: string }) {
  const open = useRef(new Animated.Value(here ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(open, {
      toValue: here ? 1 : 0,
      duration: SLOT_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [here, open]);
  const c = state === 'ok' ? '#e5483a' : '#b3261e';
  return (
    <Animated.View
      style={{ height: open.interpolate({ inputRange: [0, 1], outputRange: [0, SLOT_H] }), zIndex: 5 }}
      pointerEvents="none"
    >
      {state === 'bad' && !here ? <View style={[s.slot, { backgroundColor: c, height: 3, opacity: 0.45 }]} /> : null}
      <Animated.View
        style={[
          s.slotBox,
          {
            borderColor: c,
            backgroundColor: state === 'ok' ? 'rgba(229,72,58,0.08)' : 'rgba(179,38,30,0.12)',
            opacity: open,
            transform: [{ scale: open.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
          },
        ]}
      >
        {label ? (
          <View style={[s.slotTag, { backgroundColor: c }]}>
            <Text style={s.slotTagT}>{label}</Text>
          </View>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

/** 옮기기 확인 / 경고 */
export function MoveDialog({
  name,
  check,
  badName,
  onYes,
  onClose,
}: {
  name: string;
  check: MoveCheck;
  badName?: string;
  onYes: () => void;
  onClose: () => void;
}) {
  const { tx, t } = useI18n();
  const ok = check.ok;
  const why = (() => {
    if (ok) return '';
    if (check.why === 'past')
      return tx('もう行った予定・いまいる場所より前には動かせません。', '이미 다녀온 일정이나 지금 있는 곳보다 앞으로는 옮길 수 없어요.', "You can't move it before stops you've already been to.");
    if (check.why === 'locked')
      return tx('空港・宿・時間が決まった予定の位置は変えられません。', '공항 · 숙소 · 시간이 정해진 일정의 자리는 바꿀 수 없어요.', "Airport, hotel and fixed-time stops can't change place.");
    const b = check.bad;
    const what = b ? t(b.code as StringKey, { n: b.minutes }) : '';
    return badName
      ? tx(`この位置だと「${badName}」が${what}`, `이 자리로 옮기면 '${badName}' 일정이 ${what}`, `In this spot, ${badName}: ${what}`)
      : tx(`この位置だと時間が合いません。${what}`, `이 자리로 옮기면 시간이 안 맞아요. ${what}`, `The times don't work in this spot. ${what}`);
  })();
  return (
    <View style={[StyleSheet.absoluteFill, s.dimWrap]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={s.dlg} testID={ok ? 'move-confirm' : 'move-warn'}>
        <View style={[s.dlgIcon, { backgroundColor: ok ? '#fff0ea' : '#fdecea' }]}>
          <Ionicons name={ok ? 'swap-vertical' : 'warning-outline'} size={22} color={ok ? colors.coral : '#c0392b'} />
        </View>
        <Text style={s.dlgT}>
          {ok ? tx(`「${name}」を動かしますか？`, `'${name}' 일정을 옮길까요?`, `Move ${name}?`) : tx('ここには動かせません', '이 자리로는 옮길 수 없어요', "It can't go here")}
        </Text>
        <Text style={s.dlgB}>
          {ok
            ? tx(
                'この予定を動かすと、それに合わせてほかの予定を調整します。',
                '해당 일정을 변경하면 이 일정에 맞게 다른 일정을 조정합니다.',
                "If you move this, we'll adjust the other stops to fit.",
              )
            : why}
        </Text>
        {ok && check.shifted > 0 ? (
          <Text style={s.dlgS}>
            {tx(`ほかの予定${check.shifted}件の時間が変わります。`, `다른 일정 ${check.shifted}개의 시간이 바뀌어요.`, `${check.shifted} other stop${check.shifted > 1 ? 's' : ''} will change time.`)}
          </Text>
        ) : null}
        {ok ? (
          <Text style={s.dlgS}>
            {tx(
              'AIはまだつないでいないので、営業時間と移動時間のルールで計算し直します。',
              'AI는 아직 연결 전이라, 영업시간과 이동 시간 규칙으로 다시 계산해요.',
              "AI isn't connected yet, so we recalculate with opening hours and travel times.",
            )}
          </Text>
        ) : null}
        <View style={s.dlgBtns}>
          {ok ? (
            <>
              <Pressable style={[s.dlgBtn, s.dlgNo]} onPress={onClose} testID="move-no">
                <Text style={s.dlgNoT}>{tx('やめる', '취소', 'Cancel')}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [s.dlgBtn, s.dlgYes, depthStyle(CORAL_DEPTH)(pressed)]}
                onPress={onYes}
                testID="move-yes"
              >
                <Text style={s.dlgYesT}>{tx('動かす', '옮기기', 'Move')}</Text>
              </Pressable>
            </>
          ) : (
            <Pressable style={[s.dlgBtn, s.dlgNo]} onPress={onClose} testID="move-ok">
              <Text style={s.dlgNoT}>{tx('わかりました', '알겠어요', 'Got it')}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

/** 손본 뒤 되돌리기 (6초) */
export function UndoToast({ text, k, onUndo, onHide }: { text: string; k: number; onUndo: () => void; onHide: () => void }) {
  const { tx } = useI18n();
  const v = useRef(new Animated.Value(0)).current;
  const hide = useRef(onHide);
  hide.current = onHide;
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 260, useNativeDriver: true }).start();
    const id = setTimeout(() => hide.current(), 6000);
    return () => clearTimeout(id);
  }, [v, k]);
  return (
    <Animated.View
      style={[s.toast, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}
      testID="undo-toast"
    >
      <Text style={s.toastT} numberOfLines={2}>
        {text}
      </Text>
      <Pressable onPress={onUndo} hitSlop={10} testID="undo-btn">
        <Text style={s.toastU}>{tx('元に戻す', '되돌리기', 'Undo')}</Text>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 4, borderRadius: 12 },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  rowT: { fontSize: 15, fontWeight: '800', color: colors.navy },
  rowS: { fontSize: 12, color: colors.sub, marginTop: 2 },
  lockNote: { fontSize: 12, color: colors.sub, marginTop: 6, marginHorizontal: 4, lineHeight: 17 },
  sep: { height: 1, backgroundColor: colors.line, marginVertical: 10 },
  aiNote: { fontSize: 11, color: 'rgba(255,255,255,0.6)', lineHeight: 15 },
  gap: { marginTop: 8, marginBottom: 4 },
  // 기존 남색 AI 상자(Inline.tsx AiBox)와 같은 값
  ai: { backgroundColor: colors.navy, borderRadius: 18, padding: 14, gap: 10 },
  aiHead: { flexDirection: 'row', gap: 10 },
  spark: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFF4E8', alignItems: 'center', justifyContent: 'center' },
  aiLabel: { color: '#f2b632', fontSize: 11.5, fontWeight: '900' },
  aiMsg: { color: '#fff', fontSize: 14, lineHeight: 20, marginTop: 3, fontWeight: '700' },
  aiOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    padding: 11,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  aiOptOn: { backgroundColor: '#fff', borderColor: '#fff' },
  aiOptName: { color: '#fff', fontSize: 14, fontWeight: '900' },
  aiOptSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12 },
  aiOptTag: { color: '#f2b632', fontSize: 11.5, fontWeight: '800' },
  aiTag: { backgroundColor: '#3fae73', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  aiTagT: { color: '#fff', fontSize: 11.5, fontWeight: '900' },
  gapBtns: { flexDirection: 'row', gap: 6, marginTop: 10 },
  gapBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingVertical: 9,
  },
  gapBtnT: { fontSize: 12, fontWeight: '800', color: '#fff' },
  undoLink: { fontSize: 13, fontWeight: '800', color: 'rgba(255,255,255,0.75)', textDecorationLine: 'underline' },
  railSpace: { width: 40, alignSelf: 'stretch' },
  rail: { position: 'absolute', right: -6, top: 0, bottom: 0, width: 50, justifyContent: 'center' },
  railStack: { alignSelf: 'flex-end', width: RAIL_C },
  railCurve: { position: 'absolute', left: 0, top: '50%', marginTop: -RAIL_H / 2 },
  railCircle: { width: RAIL_C, height: RAIL_C, borderRadius: RAIL_C / 2, backgroundColor: '#f8fafd', borderWidth: 1, borderColor: '#e4eaf3', alignItems: 'center', justifyContent: 'center', shadowColor: '#2f5fa8', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  railCircleOn: { backgroundColor: '#2f5fa8', borderColor: '#2f5fa8' },
  grip: { width: RAIL_C, height: RAIL_C, alignItems: 'center', justifyContent: 'center' },
  slot: { position: 'absolute', left: 6, right: 6, top: -3, borderRadius: 3 },
  slotBox: {
    position: 'absolute',
    left: 4,
    right: 4,
    top: 7,
    bottom: 7,
    borderRadius: 16,
    borderWidth: 2.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  slotTag: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  slotTagT: { color: '#fff', fontSize: 11, fontWeight: '900' },
  dimWrap: { backgroundColor: 'rgba(20,28,38,0.45)', alignItems: 'center', justifyContent: 'center', zIndex: 120, padding: 24 },
  dlg: { width: '100%', maxWidth: 360, backgroundColor: '#fff', borderRadius: 20, padding: 20, alignItems: 'center' },
  dlgIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  dlgT: { fontSize: 17, fontWeight: '900', color: colors.navy, textAlign: 'center' },
  dlgB: { fontSize: 14, color: colors.navy, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  dlgS: { fontSize: 12, color: colors.sub, textAlign: 'center', marginTop: 6, lineHeight: 17 },
  dlgBtns: { flexDirection: 'row', gap: 8, marginTop: 16, alignSelf: 'stretch' },
  dlgBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  dlgNo: { backgroundColor: '#f1f3f5' },
  dlgNoT: { fontSize: 15, fontWeight: '800', color: colors.navy },
  dlgYes: { backgroundColor: '#fc573f' },
  dlgYesT: { fontSize: 15, fontWeight: '900', color: '#fff' },
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 110,
    zIndex: 75,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1f2d3d',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  toastT: { flex: 1, color: '#fff', fontSize: 13, fontWeight: '700' },
  toastU: { color: '#ffb59f', fontSize: 14, fontWeight: '900' },
  inlineEdit: { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#efcdc2' },
  inlineHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: '#fdeeea',
    // 위 카드 머리 줄이 드리운 듯한 안쪽 그림자 (민 2026-12-19)
    boxShadow: 'inset 0px 7px 9px -5px rgba(120, 52, 30, 0.22)',
  },
  inlineTitle: { fontSize: 16, fontWeight: '900', color: colors.navy },
  inlineBar: { width: 1, height: 16, backgroundColor: '#e2cfc9' },
  inlineSub: { flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: '600', color: colors.sub },
  inlineBtns: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: 8, paddingHorizontal: 4 },
  inlineDiv: { width: 1, marginVertical: 10, backgroundColor: colors.line },
  inlineBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, marginHorizontal: 2, borderRadius: 14 },
  coin: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.coral, alignItems: 'center', justifyContent: 'center' },
  coinT: { fontSize: 14, lineHeight: 17, fontWeight: '900', color: colors.coral },
  inlineBtnOn: { backgroundColor: '#fff1ec' },
  inlineBtnT: { fontSize: 12.5, fontWeight: '800', color: colors.navy },
  inlineLock: { fontSize: 11.5, color: colors.sub, lineHeight: 16, paddingHorizontal: 16, paddingBottom: 12, marginTop: -2 },
});
