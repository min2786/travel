/**
 * 여행 날짜에 열리는 근처 축제 카드 + 화면 맨 아래 출처 한 줄 (민 2026-12-19 인기 표시 ④).
 * 축제가 없으면 아무것도 그리지 않아요. 축제 이름은 자료 그대로 한국어예요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import type { Festival } from '../lib/festival';
import { Tap as Pressable } from '../ui/Tap';
import { colors } from '../ui/theme';

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

export function FestivalCards({ items }: { items: Festival[] }) {
  const { tx } = useI18n();
  if (!items.length) return null;
  return (
    <View style={s.wrap} testID="festival-cards">
      <View style={s.headRow}>
        <Ionicons name="sparkles-outline" size={15} color={colors.coral} />
        <Text style={s.head}>{tx('この日、近くで開催中のお祭り・イベント', '이날 근처에서 열리는 축제·행사', 'Festivals on now nearby')}</Text>
      </View>
      {items.map((f) => (
        <View key={f.id} style={s.card}>
          <Text style={s.name}>{f.name}</Text>
          <Text style={s.meta}>
            {f.start === f.end ? md(f.start) : `${md(f.start)}〜${md(f.end)}`}
            {f.place ? ` · ${f.place}` : ''}
          </Text>
          {f.desc ? (
            <Text style={s.desc} numberOfLines={2}>
              {f.desc}
            </Text>
          ) : null}
          {f.url ? (
            <Pressable onPress={() => Linking.openURL(f.url!).catch(() => {})} hitSlop={6} style={s.link}>
              <Text style={s.linkT}>{tx('公式ページ（韓国語）', '공식 페이지', 'Official page (Korean)')}</Text>
              <Ionicons name="open-outline" size={13} color={colors.teal} />
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** 출처 한 줄 (12pt, 읽을 수 있는 대비). 축제 카드가 떠 있을 때만 */
export function FestivalSource({ show }: { show: boolean }) {
  const { tx } = useI18n();
  if (!show) return null;
  return (
    <Text style={s.source}>
      {tx('出典：公共データ（文化祭り標準データ）', '출처: 공공데이터(전국문화축제표준데이터)', 'Source: Korea public data (cultural festival standard data)')}
    </Text>
  );
}

const s = StyleSheet.create({
  wrap: { marginBottom: 12, gap: 8 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  head: { fontSize: 13, fontWeight: '800', color: colors.navy, flexShrink: 1 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 3,
  },
  name: { fontSize: 15, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 12.5, color: colors.sub },
  desc: { fontSize: 12.5, color: colors.sub, lineHeight: 18 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3, alignSelf: 'flex-start' },
  linkT: { fontSize: 12.5, fontWeight: '700', color: colors.teal },
  source: { fontSize: 12, color: colors.sub, textAlign: 'center', marginTop: 18, marginBottom: 6 },
});
