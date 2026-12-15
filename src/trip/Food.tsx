/**
 * 계정 메뉴 A안 (민 2026-12-15 확정): 여권 도장 진행 자리를 "대구 맛 도감"으로 바꾸고,
 * 공유 여행이면 함께 여행 중인 친구 카드, 혼자면 초대 카드. 여권 도장은 출국 이벤트 페이지에 그대로 남아요.
 * 대구 10미 = 대구시가 고른 대표 음식 10가지. 일정에서 그 음식점을 마치면 자동으로 채워져요.
 */
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useI18n, type Localized } from '../i18n';
import { ART } from '../ui/art';
import { colors } from '../ui/theme';
import { Face } from './Brand';
import { Sheet, SheetHead } from './Sheet';

const L = (ja: string, ko: string): Localized => ({ ja, ko });

export const FOODS: { art: keyof typeof ART; name: Localized; short: Localized; stop?: string }[] = [
  { art: 'hansik', name: L('タロクッパ', '따로국밥'), short: L('タロクッパ', '따로국밥'), stop: 'lunch2' },
  {
    art: 'stew',
    name: L('トンインドン・チムカルビ', '동인동 찜갈비'),
    short: L('チムカルビ', '찜갈비'),
    stop: 'lunch1',
  },
  { art: 'bbq', name: L('マクチャン', '막창'), short: L('マクチャン', '막창'), stop: 'dinner' },
  { art: 'streetfood', name: L('ナプチャクマンドゥ', '납작만두'), short: L('ナプチャク', '납작만두'), stop: 'seomun' },
  { art: 'noodle', name: L('ヌルングクス', '누른국수'), short: L('ヌルングクス', '누른국수') },
  { art: 'seafood', name: L('ムチムフェ', '무침회'), short: L('ムチムフェ', '무침회') },
  { art: 'ramen', name: L('ヤキウドン', '야끼우동'), short: L('ヤキウドン', '야끼우동') },
  { art: 'bbq', name: L('ムンティギ', '뭉티기'), short: L('ムンティギ', '뭉티기') },
  { art: 'stew', name: L('ノンメギ・メウンタン', '논메기 매운탕'), short: L('メウンタン', '매운탕') },
  { art: 'seafood', name: L('フグプルコギ', '복어불고기'), short: L('フグプルコギ', '복어불고기') },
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

/** 계정 메뉴 안 남색 카드 */
export function FoodCard({ st, onOpen }: { st: FoodState; onOpen: () => void }) {
  const { pick, tx } = useI18n();
  const n = st.eaten.filter(Boolean).length;
  return (
    <Pressable style={f.card} onPress={onOpen} testID="acc-food">
      <View style={f.t}>
        <Text style={f.tText}>
          🍲 {tx('大邱グルメ図鑑', '대구 맛 도감')} {n} / 10
        </Text>
        <Text style={f.more}>{tx('見る ›', '보기 ›')}</Text>
      </View>
      <View style={f.bar}>
        <View style={[f.fill, { width: `${n * 10}%` }]} />
      </View>
      <View style={f.grid}>
        {FOODS.map((d, i) => (
          <View key={i} style={f.cell}>
            <Image source={ART[d.art]} style={[f.ic, !st.eaten[i] && f.off]} />
            <Text style={[f.cellText, !st.eaten[i] && { color: '#9fb0c6' }]} numberOfLines={1}>
              {pick(d.short)}
            </Text>
          </View>
        ))}
      </View>
      <Text style={f.nx}>
        {st.next ? (
          <>
            {tx('次の味: ', '다음 맛: ')}
            <Text style={{ fontWeight: '900', color: '#fff' }}>{pick(FOODS[st.next.i].short)}</Text>
            {` · ${st.next.time} ${stripMeal(pick(st.next.place))} `}
            {tx('が旅程にあります', '일정에 있어요')}
          </>
        ) : (
          tx('旅程にある味はぜんぶ食べました!', '일정에 있는 맛은 다 먹었어요!')
        )}
      </Text>
    </Pressable>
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
            '大邱市が選んだ代表グルメ10品(大邱10味)。旅程で「満喫した!」にすると自動で埋まります。',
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
            <Text style={[f.sn, !st.eaten[i] && { color: '#9aa4ae' }]}>{pick(d.name)}</Text>
            <Text style={[f.ss, st.eaten[i] && { color: '#0b6e69' }]}>
              {st.eaten[i] ? tx('食べた ✓', '먹었어요 ✓') : tx('まだ', '아직')}
            </Text>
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
}: {
  crew: number;
  loc: boolean;
  onMap: () => void;
  onInvite: () => void;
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
  const rest = crew - PEOPLE.length;
  return (
    <Pressable style={f.fr} onPress={onMap} testID="acc-friends">
      <View style={f.h}>
        <Text style={f.hText}>👥 {tx(`一緒に旅行中・${crew + 1}人`, `함께 여행 중 · ${crew + 1}명`)}</Text>
        <Text style={f.hMore}>{tx('地図で見る ›', '지도에서 보기 ›')}</Text>
      </View>
      {PEOPLE.slice(0, crew).map((p) => {
        const on = p.loc && loc;
        return (
          <View key={p.face} style={f.r}>
            <View style={[f.face, { borderColor: p.ring }]}>
              <Face i={p.face} size={28} />
            </View>
            <Text style={f.rn}>{pick(p.name)}</Text>
            <Text style={f.rs} numberOfLines={1}>
              {on ? tx('西門市場の近く・2分前', '서문시장 근처 · 2분 전') : tx('位置情報オフ', '위치 끔')}
            </Text>
            <View style={[f.dot, { backgroundColor: on ? '#2fd36b' : '#c3c9cf' }]} />
          </View>
        );
      })}
      {rest > 0 ? <Text style={f.rest}>{tx(`ほか${rest}人`, `외 ${rest}명`)}</Text> : null}
    </Pressable>
  );
}

const f = StyleSheet.create({
  card: { backgroundColor: '#102F5A', borderRadius: 16, padding: 12, gap: 8 },
  t: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tText: { color: '#fff', fontSize: 13, fontWeight: '900' },
  more: { color: '#b9c6d8', fontSize: 11, fontWeight: '700' },
  bar: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: '#FC573F', borderRadius: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  cell: { width: '20%', alignItems: 'center', gap: 2 },
  ic: { width: 30, height: 30, borderRadius: 8 },
  off: { opacity: 0.5, filter: 'grayscale(1)' },
  cellText: { color: '#fff', fontSize: 8.5, fontWeight: '800' },
  nx: {
    color: '#d5deea',
    fontSize: 11,
    lineHeight: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 9,
  },
  sg: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, paddingTop: 6, paddingBottom: 10 },
  sc: { width: '33.33%', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  sic: { width: 62, height: 62, borderRadius: 14 },
  sn: { fontSize: 12, fontWeight: '800', color: '#102F5A', textAlign: 'center' },
  ss: { fontSize: 10.5, fontWeight: '700', color: '#9aa4ae' },
  fr: { borderWidth: 1.5, borderColor: '#e2e6ea', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 },
  h: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  hText: { fontSize: 13, fontWeight: '900', color: colors.navy },
  hMore: { fontSize: 11, color: colors.sub },
  r: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 2 },
  face: { width: 33, height: 33, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  rn: { fontSize: 12, fontWeight: '900', color: colors.navy },
  rs: { flex: 1, fontSize: 11, color: colors.sub },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rest: { fontSize: 11, color: colors.sub, paddingTop: 2, paddingLeft: 2 },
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
