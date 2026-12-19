/**
 * 알림 창 (민 2026-12-17): 플로팅 메뉴의 종을 누르면 그 아래에 뜨는 또 하나의 플로팅 창.
 * 여행 중 안내(AI 상황 알림 · 늦어짐) 와 함께 편집(친구 합류 · 친구가 고침) 두 가지만 보여요.
 * 새 알림이 위, 안 읽은 줄은 옅은 바탕과 점으로 표시해요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';

import { fmt } from '../engine';
import { useI18n } from '../i18n';
import { colors } from '../ui/theme';
import type { Notice } from './useTrip';

export function NoticePanel({ notices, onOpen }: { notices: Notice[]; onOpen: (n: Notice) => void }) {
  const { tx, pick } = useI18n();
  return (
    <View style={s.card}>
      <Text style={s.head}>{tx('お知らせ', '알림')}</Text>
      {notices.length ? (
        <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 4 }}>
          {notices.map((n) => (
            <Pressable key={n.id} style={[s.row, !n.read && s.unread]} onPress={() => onOpen(n)}>
              <View style={[s.ic, n.kind === 'co' ? s.icCo : s.icTrip]}>
                <Ionicons
                  name={n.kind === 'co' ? 'people-outline' : 'navigate-outline'}
                  size={17}
                  color={n.kind === 'co' ? colors.coral : colors.navy}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.kind}>
                  {n.kind === 'co' ? tx('一緒に編集', '함께 편집') : tx('旅の案内', '여행 중 안내')} · {fmt(n.clock)}
                </Text>
                <Text style={s.title} numberOfLines={2}>
                  {pick(n.title)}
                </Text>
                {n.msg ? (
                  <Text style={s.msg} numberOfLines={2}>
                    {pick(n.msg)}
                  </Text>
                ) : null}
              </View>
              {!n.read ? <View style={s.dot} /> : null}
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <View style={s.empty}>
          <Ionicons name="notifications-off-outline" size={26} color="#b4bcc4" />
          <Text style={s.emptyText}>{tx('まだお知らせはありません', '아직 알림이 없어요')}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    width: 320,
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  head: { fontSize: 15, fontWeight: '900', color: colors.navy, paddingHorizontal: 4, paddingTop: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 10, borderRadius: 14 },
  unread: { backgroundColor: '#fdf3ee' },
  ic: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  icTrip: { backgroundColor: '#eaf2fd' },
  icCo: { backgroundColor: '#fdeeee' },
  kind: { fontSize: 11, fontWeight: '800', color: '#8a939c' },
  title: { fontSize: 14, fontWeight: '800', color: colors.navy },
  msg: { fontSize: 12, color: '#5b6876', lineHeight: 17 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FC573F', marginTop: 6 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 22 },
  emptyText: { fontSize: 13, color: '#8a939c', fontWeight: '700' },
});
