/**
 * 계정 메뉴 A안 (민 2026-12-15 확정): 여권 도장 진행 자리를 "대구 맛 도감"으로 바꾸고,
 * 공유 여행이면 함께 여행 중인 친구 카드, 혼자면 초대 카드. 여권 도장은 출국 이벤트 페이지에 그대로 남아요.
 * 대구 10미 = 대구시가 고른 대표 음식 10가지. 일정에서 그 음식점을 마치면 자동으로 채워져요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';

import { useI18n, type Localized } from '../i18n';
import { ART } from '../ui/art';
import { colors } from '../ui/theme';
import { Face } from './Brand';
import { Avatar } from '../ui/Avatar';
import type { Person } from './Group';
import { Sheet, SheetHead } from './Sheet';

const L = (ja: string, ko: string): Localized => ({ ja, ko });

export const FOODS: { art: keyof typeof ART; name: Localized; short: Localized; stop?: string }[] = [
  {
    art: 'hansik',
    name: L('タロクッパ', '따로국밥'),
    short: L('タロクッパ', '따로국밥'),
    stop: 'lunch2',
  },
  {
    art: 'stew',
    name: L('トンインドン・チムカルビ', '동인동 찜갈비'),
    short: L('チムカルビ', '찜갈비'),
    stop: 'lunch1',
  },
  {
    art: 'bbq',
    name: L('マクチャン', '막창'),
    short: L('マクチャン', '막창'),
    stop: 'dinner',
  },
  {
    art: 'streetfood',
    name: L('ナプチャクマンドゥ', '납작만두'),
    short: L('ナプチャク', '납작만두'),
    stop: 'seomun',
  },
  {
    art: 'noodle',
    name: L('ヌルングクス', '누른국수'),
    short: L('ヌルングクス', '누른국수'),
  },
  { art: 'seafood', name: L('ムチムフェ', '무침회'), short: L('ムチムフェ', '무침회') },
  {
    art: 'ramen',
    name: L('ヤキウドン', '야끼우동'),
    short: L('ヤキウドン', '야끼우동'),
  },
  { art: 'bbq', name: L('ムンティギ', '뭉티기'), short: L('ムンティギ', '뭉티기') },
  {
    art: 'stew',
    name: L('ノンメギ・メウンタン', '논메기 매운탕'),
    short: L('メウンタン', '매운탕'),
  },
  {
    art: 'seafood',
    name: L('フグプルコギ', '복어불고기'),
    short: L('フグプルコギ', '복어불고기'),
  },
];

export interface FoodState {
  eaten: boolean[];
  /** 다음에 먹을 음식: [음식 번호, 시각, 장소 이름] */
  next?: { i: number; time: string; place: Localized };
}

/** 일정 순서대로 보고: 마친 장소 → 먹었어요, 아직 안 간 첫 장소 → 다음 맛 */
export function foodState(order: { id: string; done: boolean; time: string; place: Localized }[]): FoodState {
  const done = new Set(order.filter((o) => o.done).map((o) => o.id));
  const eaten = FOODS.map((f) => !!f.stop && done.has(f.stop));
  for (const o of order) {
    if (o.done) continue;
    const i = FOODS.findIndex((f) => f.stop === o.id);
    if (i >= 0) return { eaten, next: { i, time: o.time, place: o.place } };
  }
  return { eaten };
}

const stripMeal = (s: string) => s.replace(/^(昼食|夕食|ランチ|ディナー|점심|저녁)\s*[・·]\s*/, '');

/* eslint-disable @typescript-eslint/no-require-imports */
const FOOD_BG = require('../../assets/food-bg-daegu.jpg');
/* eslint-enable @typescript-eslint/no-require-imports */

/** 계정 메뉴 안 남색 카드 (민 2026-12-15 새 템플릿): 83타워 그림, 가로로 넘기는 음식 카드, 다음 코스 알약 */
export function FoodCard({
  st,
  onOpen,
  onLongPress,
  editMode = false,
  onDelete,
}: {
  st: FoodState;
  onOpen: () => void;
  onLongPress?: () => void;
  editMode?: boolean;
  onDelete?: () => void;
}) {
  const { pick, tx } = useI18n();
  const n = st.eaten.filter(Boolean).length;
  const nx = st.next?.i;
  const order = [
    ...FOODS.map((_, i) => i).filter((i) => st.eaten[i]),
    ...(nx !== undefined ? [nx] : []),
    ...FOODS.map((_, i) => i).filter((i) => !st.eaten[i] && i !== nx),
  ];
  // 편집 모드: 살짝 떨리는 효과 (민 2026-12-19)
  const wig = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!editMode) {
      wig.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wig, { toValue: 1, duration: 90, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(wig, { toValue: -1, duration: 180, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(wig, { toValue: 0, duration: 90, easing: Easing.linear, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [editMode, wig]);
  const wigStyle = editMode
    ? { transform: [{ rotate: wig.interpolate({ inputRange: [-1, 1], outputRange: ['-0.7deg', '0.7deg'] }) }] }
    : null;
  return (
    <Animated.View style={[f.card, wigStyle]}>
      {/* 민이 만든 대구 해질녘 배경 (83타워 오른쪽 위): 오른쪽 기준, 높이 100% */}
      <View style={f.bg} pointerEvents="none">
        <Image source={FOOD_BG} style={{ width: '100%', height: '100%' }} />
      </View>
      <Pressable onPress={onOpen} onLongPress={onLongPress} delayLongPress={550} testID="acc-food" style={{ gap: 10 }}>
        <View style={f.t}>
          <View style={f.tic}>
            <Ionicons name="restaurant" size={17} color="#fff" />
          </View>
          <Text style={f.tText}>
            {tx('大邱グルメ図鑑', '대구 맛 도감')} {n} / 10
          </Text>
          {editMode ? (
            <Pressable
              onPress={(event) => {
                event.stopPropagation();
                onDelete?.();
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={tx('削除', '삭제')}
              style={f.deleteBtn}
            >
              <Ionicons name="close" size={14} color="#fff" />
            </Pressable>
          ) : null}
        </View>
        <View style={f.row2}>
          <View style={f.bar}>
            <View style={[f.fill, { width: `${n * 10}%` }]} />
          </View>
          <Text style={f.more}>{tx('すべて見る ›', '전체보기 ›')}</Text>
        </View>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={f.dishes}>
        {order.map((i) => {
          const d = FOODS[i];
          const eaten = st.eaten[i];
          const next = i === nx;
          return (
            <Pressable
              key={i}
              onPress={onOpen}
              onLongPress={onLongPress}
              delayLongPress={550}
              style={[f.dish, eaten ? f.dEat : next ? f.dNext : f.dLock]}
            >
              {next ? (
                <View style={f.spark} pointerEvents="none">
                  {[-1, 0, 1].map((k) => (
                    <View key={k} style={[f.sparkBar, { transform: [{ rotate: `${k * 25}deg` }] }]} />
                  ))}
                </View>
              ) : null}
              <View>
                <Image source={ART[d.art]} style={[f.dImg, !eaten && !next && f.off]} />
                {!eaten && !next ? (
                  <View style={f.lock}>
                    <Ionicons name="lock-closed-outline" size={16} color="#fff" />
                  </View>
                ) : null}
              </View>
              <Text style={[f.dName, !eaten && !next && { color: 'rgba(255,255,255,0.75)' }]} numberOfLines={1}>
                {pick(d.short)}
              </Text>
              {eaten ? (
                <View style={f.check}>
                  <Ionicons name="checkmark" size={11} color="#fff" />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <Pressable style={f.pill} onPress={onOpen}>
        <View style={f.pillL}>
          <Ionicons name="calendar-outline" size={15} color={colors.coral} />
          <Text style={f.pillLabel}>{tx('次のコース', '다음 코스')}</Text>
        </View>
        <View style={f.pillDiv} />
        <Text style={f.pillText} numberOfLines={1} ellipsizeMode="tail">
          {st.next ? (
            <>
              <Text style={{ fontWeight: '900' }}>{pick(FOODS[st.next.i].short)}</Text>
              {` · ${st.next.time} ${stripMeal(pick(st.next.place))} `}
              {tx('の予定があります', '일정이 있어요')}
            </>
          ) : (
            tx('旅程にある味はぜんぶ食べました！', '일정에 있는 맛은 다 먹었어요!')
          )}
        </Text>
        <Text style={f.pillCh}>›</Text>
      </Pressable>
    </Animated.View>
  );
}

/** 보기 › 를 누르면 여는 도감 시트: 10가지 62px, 3칸 */
export function FoodSheet({ st, onClose }: { st: FoodState; onClose: () => void }) {
  const { pick, tx } = useI18n();
  const n = st.eaten.filter(Boolean).length;
  return (
    <Sheet
      onClose={onClose}
      head={
        <SheetHead
          icon="restaurant-outline"
          title={`${tx('大邱グルメ図鑑', '대구 맛 도감')} · ${n} / 10`}
          sub={tx(
            '大邱市が選んだ代表グルメ10品(大邱10味)。旅程で「満喫した！」にすると自動で埋まります。',
            '대구시가 고른 대표 음식 10가지(대구 10미). 일정에서 "만끽했어요"로 끝내면 자동으로 채워져요.',
          )}
          onClose={onClose}
        />
      }
    >
      <View style={f.sg}>
        {FOODS.map((d, i) => (
          <View key={i} style={f.sc}>
            <Image source={ART[d.art]} style={[f.sic, !st.eaten[i] && f.off]} />
            {/* 이름 밑 "아직 · 먹었어요 ✓" 줄은 뺐어요 (민 2026-12-17). 먹은 건 그림 색으로만 보여요 */}
            <Text style={[f.sn, !st.eaten[i] && { color: '#9aa4ae' }]}>{pick(d.name)}</Text>
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const PEOPLE = [
  { name: L('ミキ', '미키'), ring: '#2f6f9f', face: 1, loc: true },
  { name: L('ケン', '켄'), ring: '#8a5f00', face: 2, loc: false },
];

/** 공유 여행: 함께 여행 중 친구 목록 (누르면 지도), 혼자: 점선 초대 카드 (누르면 공유) */
export function FriendsCard({
  crew,
  loc,
  onMap,
  onInvite,
  people,
}: {
  crew: number;
  loc: boolean;
  onMap: () => void;
  onInvite: () => void;
  /** 실제 함께 여행하는 사람 (나 빼고). 있으면 데모 친구 대신 캐릭터와 닉네임 (민 2026-12-17) */
  people?: Person[];
}) {
  const { pick, tx } = useI18n();
  if (crew <= 0)
    return (
      <Pressable style={[f.fr, f.inv]} onPress={onInvite} testID="acc-invite">
        <View style={f.pl}>
          <Text style={f.plText}>+</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={f.invT}>{tx('友だちと一緒に旅する', '친구와 함께 여행하기')}</Text>
          <Text style={f.invS}>
            {tx('LINEで招待すると旅程・位置を一緒に見られます', 'LINE으로 초대하면 일정·위치를 같이 봐요')}
          </Text>
        </View>
        <Text style={{ color: colors.coral, fontWeight: '900', fontSize: 16 }}>›</Text>
      </Pressable>
    );
  if (people?.length) {
    const shown = people.slice(0, 4);
    const more = people.length - shown.length;
    return (
      <Pressable style={f.fr} onPress={onMap} testID="acc-friends">
        <View style={f.h}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="people-outline" size={18} color={colors.navy} />
            <Text style={f.hText}>{tx(`一緒に旅行中・${people.length + 1}人`, `함께 여행 중 · ${people.length + 1}명`)}</Text>
          </View>
          <Text style={f.hMore}>{tx('地図で見る ›', '지도에서 보기 ›')}</Text>
        </View>
        {shown.map((p, k) => (
          <View key={p.id} style={[f.r, k > 0 && f.rLine]}>
            <Avatar emoji={p.emoji} name={p.name ?? '?'} size={36} />
            <Text style={f.rnLong} numberOfLines={1} ellipsizeMode="tail">
              {p.name ?? tx('旅人', '여행자')}
            </Text>
          </View>
        ))}
        {more > 0 ? (
          <View style={[f.r, f.rLine]}>
            <View style={[f.face, { borderColor: '#d5dae0', backgroundColor: '#f2f4f7' }]}>
              <Ionicons name="people-outline" size={15} color="#8a939c" />
            </View>
            <Text style={f.rs}>{tx(`ほか${more}人`, `외 ${more}명`)}</Text>
          </View>
        ) : null}
      </Pressable>
    );
  }
  const rest = crew - PEOPLE.length;
  return (
    <Pressable style={f.fr} onPress={onMap} testID="acc-friends">
      <View style={f.h}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="people-outline" size={18} color={colors.navy} />
          <Text style={f.hText}>{tx(`一緒に旅行中・${crew + 1}人`, `함께 여행 중 · ${crew + 1}명`)}</Text>
        </View>
        <Text style={f.hMore}>{tx('地図で見る ›', '지도에서 보기 ›')}</Text>
      </View>
      {PEOPLE.slice(0, crew).map((p, k) => {
        const on = p.loc && loc;
        // 위치 켜짐 = 핀, 위치 끔 = 핀(회색), 아직 못 찾음 = 화살표
        const icon = p.loc ? 'location-outline' : 'navigate-outline';
        const text = p.loc
          ? on
            ? tx('西門市場の近く・2分前', '서문시장 근처 · 2분 전')
            : tx('位置情報オフ', '위치 끔')
          : tx('位置を探しています…', '위치 탐색 중…');
        return (
          <View key={p.face} style={[f.r, k > 0 && f.rLine]}>
            <View style={[f.face, { borderColor: p.ring }]}>
              <Face i={p.face} size={30} />
            </View>
            <Text style={f.rn}>{pick(p.name)}</Text>
            <Ionicons name={icon} size={15} color="#8a939c" />
            <Text style={f.rs} numberOfLines={1}>
              {text}
            </Text>
            <View style={[f.dot, { backgroundColor: on ? '#2fd36b' : '#c3c9cf' }]} />
          </View>
        );
      })}
      {rest > 0 ? (
        <View style={[f.r, f.rLine]}>
          <View style={[f.face, { borderColor: '#d5dae0', backgroundColor: '#f2f4f7' }]}>
            <Ionicons name="people-outline" size={15} color="#8a939c" />
          </View>
          <Text style={f.rs}>{tx(`ほか${rest}人`, `외 ${rest}명`)}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const f = StyleSheet.create({
  card: { borderRadius: 20, padding: 14, gap: 12, overflow: 'hidden', backgroundColor: '#143272' },
  bg: { position: 'absolute', top: 0, bottom: 0, right: 0, aspectRatio: 1536 / 1024 },
  t: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tic: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FC573F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tText: { color: '#fff', fontSize: 17, fontWeight: '900' },
  deleteBtn: {
    marginLeft: 'auto',
    width: 25,
    height: 25,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e54f43',
  },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bar: { flex: 1, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: '#FC573F', borderRadius: 4 },
  more: { color: '#fff', fontSize: 11.5, fontWeight: '800' },
  dishes: { gap: 8, paddingTop: 8, paddingBottom: 4, paddingRight: 4, paddingLeft: 2 },
  dish: {
    width: 58,
    height: 60,
    borderRadius: 13,
    paddingTop: 4,
    paddingHorizontal: 2,
    paddingBottom: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dEat: { backgroundColor: '#fff' },
  dNext: {
    backgroundColor: '#fff4f1',
    borderWidth: 2.5,
    borderColor: '#FC573F',
    // 테두리 두께만큼 안쪽 여백을 줄여 다른 카드와 그림·글씨 위치를 맞춰요
    paddingTop: 1.5,
    paddingBottom: 1.5,
    paddingHorizontal: 0,
    boxShadow: '0 0 10px rgba(252,87,63,0.65)',
  },
  dLock: { backgroundColor: 'rgba(255,255,255,0.14)' },
  dImg: { width: 38, height: 38, borderRadius: 9 },
  off: { opacity: 0.35, filter: 'grayscale(1)' },
  lock: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  dName: { fontSize: 9.5, lineHeight: 12, fontWeight: '900', color: '#102F5A' },
  check: {
    position: 'absolute',
    top: -5,
    right: -5,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FC573F',
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spark: { position: 'absolute', top: -9, flexDirection: 'row', gap: 3 },
  sparkBar: { width: 2, height: 5, borderRadius: 1, backgroundColor: '#FC573F' },
  pill: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  pillL: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pillLabel: { color: colors.coral, fontWeight: '900', fontSize: 12 },
  pillDiv: { width: 1, height: 26, backgroundColor: '#e3e6ea' },
  pillText: { flex: 1, minWidth: 0, fontSize: 11.5, lineHeight: 15, color: colors.navy },
  pillCh: { color: '#9aa4ae', fontSize: 16 },
  sg: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, paddingTop: 6, paddingBottom: 10 },
  sc: { width: '33.33%', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  sic: { width: 62, height: 62, borderRadius: 14 },
  sn: { fontSize: 12, fontWeight: '800', color: '#102F5A', textAlign: 'center' },
  fr: { borderWidth: 1.5, borderColor: '#e8ebef', borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14 },
  h: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  hText: { fontSize: 15, fontWeight: '900', color: colors.navy },
  hMore: { fontSize: 11.5, color: colors.sub },
  r: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8 },
  rLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#dde1e6' },
  face: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  rn: { width: 44, fontSize: 14, fontWeight: '900', color: colors.navy },
  rnLong: { flex: 1, fontSize: 14, fontWeight: '900', color: colors.navy },
  rs: { flex: 1, fontSize: 12, color: colors.sub },
  dot: { width: 9, height: 9, borderRadius: 5 },
  inv: { borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', gap: 10 },
  pl: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#9aa4ae',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plText: { color: '#9aa4ae', fontSize: 18, lineHeight: 20 },
  invT: { fontSize: 13, fontWeight: '900', color: colors.navy },
  invS: { fontSize: 11, color: colors.sub },
});
