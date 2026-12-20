/**
 * 그날 관광지 붐빔 예측 카드 + 출처 (민 2026-12-20 인기 표시 ①, 한국관광공사 집중률 예측).
 * 맞는 관광지가 없으면 아무것도 안 그려요. "예측"이라는 걸 항상 같이 적어요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import type { DayCrowd } from '../lib/crowd';
import { colors } from '../ui/theme';

const LEVEL_COLOR = ['', '#2e9e6b', '#c28a00', '#d9622b', '#c0392b'];

export function CrowdCard({ items }: { items: DayCrowd[] }) {
  const { tx } = useI18n();
  if (!items.length) return null;
  const label = [
    '',
    tx('空いている', '여유', 'Quiet'),
    tx('ふつう', '보통', 'Moderate'),
    tx('やや混む', '다소 혼잡', 'Busy'),
    tx('混む', '혼잡', 'Crowded'),
  ];
  return (
    <View style={s.card} testID="crowd-card">
      <View style={s.head}>
        <Ionicons name="people-outline" size={16} color={colors.coral} />
        <Text style={s.title}>{tx('この日の混雑予想', '이날의 붐빔 예측', 'Expected crowds today')}</Text>
      </View>
      {items.slice(0, 4).map((c) => (
        <View key={c.name} style={s.row}>
          <Text style={s.name} numberOfLines={1}>
            {c.name}
          </Text>
          <View style={[s.dot, { backgroundColor: LEVEL_COLOR[c.level] }]} />
          <Text style={[s.lv, { color: LEVEL_COLOR[c.level] }]}>{label[c.level]}</Text>
        </View>
      ))}
    </View>
  );
}

export function CrowdSource({ show }: { show: boolean }) {
  const { tx } = useI18n();
  if (!show) return null;
  return (
    <Text style={s.source}>
      {tx('出典：韓国観光公社（観光地集中率予測）', '출처: 한국관광공사(관광지 집중률 예측)', 'Source: Korea Tourism Organization (visitor concentration forecast)')}
    </Text>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 11, gap: 7, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: 13.5, fontWeight: '800', color: colors.navy },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 14, color: colors.navy },
  dot: { width: 9, height: 9, borderRadius: 5 },
  lv: { fontSize: 13, fontWeight: '800', minWidth: 62, textAlign: 'right' },
  source: { fontSize: 12, color: colors.sub, textAlign: 'center', marginTop: 4, marginBottom: 6 },
});
