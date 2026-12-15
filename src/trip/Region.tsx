/**
 * 첫 실행 1단계: 여행 지역 고르기 (민 2026-12-15, 처음엔 대구·경주·부산).
 * 여러 곳을 고르면 누른 순서대로 번호가 붙고, 그 순서로 이어서 일정을 짜요.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n, type Localized } from '../i18n';

const NAVY = '#102F5A';
const L = (ja: string, ko: string): Localized => ({ ja, ko });

export const REGIONS: {
  id: string;
  name: Localized;
  kana: string;
  kanji: string;
  a: string;
  b: string;
  d1: Localized;
  d2: Localized;
  chip: Localized;
}[] = [
  {
    id: 'daegu',
    name: L('大邱', '대구'),
    kana: 'テグ',
    kanji: '大邱',
    a: '#FC573F',
    b: '#ffe3d6',
    d1: L('近代路地・西門市場・83タワー', '근대골목 · 서문시장 · 83타워'),
    d2: L('マクチャン・ナプチャクマンドゥ', '막창 · 납작만두'),
    chip: L('✈ 大邱空港へ直行便', '✈ 대구공항 직항'),
  },
  {
    id: 'gyeongju',
    name: L('慶州', '경주'),
    kana: 'キョンジュ',
    kanji: '慶州',
    a: '#7a5cc2',
    b: '#ece5fb',
    d1: L('仏国寺・瞻星台の夜景・皇理団通り', '불국사 · 첨성대 야경 · 황리단길'),
    d2: L('韓屋ステイ・慶州パン', '한옥 숙소 · 경주빵'),
    chip: L('🚌 釜山・大邱から1時間ほど', '🚌 부산·대구에서 1시간 안팎'),
  },
  {
    id: 'busan',
    name: L('釜山', '부산'),
    kana: 'プサン',
    kanji: '釜山',
    a: '#1f7fc4',
    b: '#dcefff',
    d1: L('海雲台・甘川文化村・チャガルチ市場', '해운대 · 감천문화마을 · 자갈치시장'),
    d2: L('テジクッパ・ミルミョン', '돼지국밥 · 밀면'),
    chip: L('✈ 金海空港へ直行便多数', '✈ 김해공항 직항 많아요'),
  },
];

function Badge({ n, on, color }: { n: number; on: boolean; color: string }) {
  const s = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(s, { toValue: on ? 1 : 0, useNativeDriver: true, speed: 22, bounciness: 12 }).start();
  }, [on, s]);
  return (
    <Animated.View style={[r.badge, { backgroundColor: color, transform: [{ scale: s }] }]}>
      <Text style={r.badgeText}>{n || ''}</Text>
    </Animated.View>
  );
}

export function RegionPicker({ onDone }: { onDone: (ids: string[]) => void }) {
  const { tx, pick } = useI18n();
  const insets = useSafeAreaInsets();
  const [sel, setSel] = useState<string[]>([]);
  const toggle = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const names = sel.map((id) => pick(REGIONS.find((g) => g.id === id)!.name));
  return (
    <View style={[StyleSheet.absoluteFill, r.wrap]} testID="region">
      <View style={[r.head, { paddingTop: insets.top + 40 }]}>
        <Text style={r.kicker}>STEP 1 / 4</Text>
        <Text style={r.title}>{tx('どこへ旅行しますか?', '어디로 여행 가세요?')}</Text>
        <Text style={r.sub}>
          {tx(
            'いくつか選ぶと、選んだ順につないで旅程を作ります。',
            '여러 곳을 고르면 고른 순서대로 이어서 일정을 짜요.',
          )}
        </Text>
      </View>
      <ScrollView contentContainerStyle={r.list}>
        {REGIONS.map((g) => {
          const k = sel.indexOf(g.id);
          const on = k >= 0;
          return (
            <Pressable
              key={g.id}
              onPress={() => toggle(g.id)}
              style={({ pressed }) => [
                r.card,
                { borderColor: on ? g.a : 'transparent' },
                pressed && { transform: [{ scale: 0.98 }] },
              ]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <LinearGradient
                colors={['#fff', '#fff', g.b]}
                locations={[0, 0.3, 1]}
                start={{ x: 0, y: 0.2 }}
                end={{ x: 1, y: 0.8 }}
                style={StyleSheet.absoluteFill}
              />
              <Text style={[r.kanji, { color: g.a }]}>{g.kanji}</Text>
              <Badge n={k + 1} on={on} color={g.a} />
              <Text style={r.name}>
                {pick(g.name)} <Text style={[r.kana, { color: g.a }]}>{g.kana}</Text>
              </Text>
              <Text style={r.desc}>
                {pick(g.d1)}
                {'\n'}
                {pick(g.d2)}
              </Text>
              <Text style={[r.chip, { color: g.a, borderColor: g.b }]}>{pick(g.chip)}</Text>
            </Pressable>
          );
        })}
        <Text style={r.soon}>{tx('ソウル・全州・済州はもうすぐ追加されます', '서울 · 전주 · 제주는 곧 추가돼요')}</Text>
      </ScrollView>
      <View style={[r.foot, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={r.sel}>{sel.length ? names.join(' → ') : tx('地域を選んでください', '지역을 골라 주세요')}</Text>
        <Pressable
          disabled={!sel.length}
          onPress={() => onDone(sel)}
          style={({ pressed }) => [
            r.go,
            !sel.length
              ? r.goOff
              : {
                  boxShadow: pressed ? '0 1px 0 #c43a26' : '0 4px 0 #c43a26',
                  transform: [{ translateY: pressed ? 3 : 0 }],
                },
          ]}
          testID="region-go"
        >
          <Text style={r.goText}>
            {sel.length > 1
              ? tx(`${sel.length}か所をつないで旅程を作る`, `${sel.length}곳 이어서 일정 짜기`)
              : tx('この地域で旅程を作る', '이 지역으로 일정 짜기')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const r = StyleSheet.create({
  wrap: { backgroundColor: '#fff7f2', zIndex: 89 },
  head: { paddingHorizontal: 22, paddingBottom: 10 },
  kicker: { fontSize: 11, fontWeight: '900', letterSpacing: 0.9, color: '#FC573F' },
  title: { marginTop: 6, marginBottom: 6, fontSize: 25, fontWeight: '900', color: NAVY },
  sub: { fontSize: 13, color: '#5b6876' },
  list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 12 },
  card: {
    overflow: 'hidden',
    borderWidth: 2,
    borderRadius: 20,
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 15,
    gap: 6,
    backgroundColor: '#fff',
    boxShadow: '0 1px 0 rgba(16,47,90,0.06)',
  },
  kanji: {
    position: 'absolute',
    right: 12,
    bottom: -14,
    fontSize: 76,
    lineHeight: 80,
    fontWeight: '900',
    opacity: 0.12,
  },
  badge: {
    position: 'absolute',
    right: 14,
    top: 14,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  name: { fontSize: 22, fontWeight: '900', color: NAVY },
  kana: { fontSize: 13, fontWeight: '800' },
  desc: { fontSize: 12.5, lineHeight: 19, color: '#33476a' },
  chip: {
    alignSelf: 'flex-start',
    fontSize: 11,
    fontWeight: '800',
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  soon: { textAlign: 'center', fontSize: 12, color: '#8a939c', marginTop: 4 },
  foot: { paddingHorizontal: 16, paddingTop: 10, gap: 8 },
  sel: { textAlign: 'center', fontSize: 13, fontWeight: '800', color: NAVY },
  go: { minHeight: 50, borderRadius: 14, backgroundColor: '#FC573F', alignItems: 'center', justifyContent: 'center' },
  goOff: { backgroundColor: '#d5dae0' },
  goText: { color: '#fff', fontSize: 15, fontWeight: '900' },
});
