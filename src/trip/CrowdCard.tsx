/**
 * 일정 카드 안 붐빔 예측 표시 + 화면 맨 아래 출처 한 줄 (민 2026-12-20 인기 표시 ①, 한국관광공사 집중률 예측).
 * 별도 카드가 아니라 장소 카드(스택) 안 작은 한 줄로 녹여요. 값이 없으면 아무것도 안 그려요. "예측"이라고 항상 적어요.
 */
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import type { DayCrowd } from '../lib/crowd';
import { colors } from '../ui/theme';

export const CROWD_COLOR = ['', '#2e9e6b', '#c28a00', '#d9622b', '#c0392b'];

export function CrowdChip({ crowd }: { crowd?: DayCrowd }) {
  const { tx } = useI18n();
  if (!crowd) return null;
  const label = [
    '',
    tx('空いている', '여유', 'Quiet'),
    tx('ふつう', '보통', 'Moderate'),
    tx('やや混む', '다소 혼잡', 'Busy'),
    tx('混む', '혼잡', 'Crowded'),
  ][crowd.level];
  const color = CROWD_COLOR[crowd.level];
  return (
    <View style={s.row} testID="crowd-chip">
      <View style={[s.dot, { backgroundColor: color }]} />
      <Text style={s.text} numberOfLines={1}>
        {tx('混雑予想', '붐빔 예측', 'Crowd forecast')}
        {'  '}
        <Text style={[s.lv, { color }]}>{label}</Text>
      </Text>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { fontSize: 12.5, color: colors.sub },
  lv: { fontWeight: '800' },
  source: { fontSize: 12, color: colors.sub, textAlign: 'center', marginTop: 4, marginBottom: 6 },
});
