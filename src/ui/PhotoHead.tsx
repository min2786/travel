/**
 * 장소 세부창 맨 위 사진 헤더 (민 2026-12-16 "C로 시작했다가 사진 늘어나면 A").
 * 1~4장: 한 장씩 꽉 차게, 좌우로 넘기기 + 점. 5장 이상: 콜라주(큰 1장 + 작은 4장, 마지막 칸 +N), 누르면 넘기기 보기로.
 * 넘기기 보기에서 사진을 누르면 전체 화면으로 크게 봐요.
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from './Tap';

import { useI18n } from '../i18n';
import { PhotoViewer } from './PhotoViewer';
import { colors } from './theme';

const H = 150;

export function PhotoHead({
  photos,
  credit,
  closeLabel,
  onClose,
}: {
  photos: string[];
  credit?: string;
  closeLabel: string;
  onClose: () => void;
}) {
  const { tx } = useI18n();
  const [w, setW] = useState(0);
  const [at, setAt] = useState(0);
  const [swipe, setSwipe] = useState(photos.length < 5);
  const [big, setBig] = useState<number | null>(null);
  const n = photos.length;
  // 열자마자 전부 받아 두기 (디스크 캐시에 저장돼 다음엔 바로 떠요)
  useEffect(() => {
    Image.prefetch(photos, 'memory-disk').catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos.join('|')]);
  const more = n - 5;

  return (
    <View style={h.wrap} onLayout={(e) => setW(e.nativeEvent.layout.width)} testID="photo-head">
      {w > 0 && swipe ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={64}
          onScroll={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / w))}
        >
          {photos.map((u, k) => (
            <Pressable key={u} onPress={() => setBig(k)}>
              <Image source={{ uri: u }} style={{ width: w, height: H }} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={u} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {w > 0 && !swipe ? (
        <Pressable style={h.grid} onPress={() => setSwipe(true)} testID="photo-collage">
          <Image source={{ uri: photos[0] }} style={[h.cell, { flex: 1.25 }]} contentFit="cover" transition={150} cachePolicy="memory-disk" />
          {[0, 1].map((c) => (
            <View key={c} style={h.col}>
              {[0, 1].map((r) => {
                const k = 1 + c + r * 2;
                return (
                  <View key={r} style={h.cell}>
                    <Image source={{ uri: photos[k] }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" />
                    {k === 4 && more > 0 ? (
                      <View style={h.moreBg}>
                        <Text style={h.moreT}>{`+${more}`}</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </Pressable>
      ) : null}
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.45)']} style={h.shade} pointerEvents="none" />
      <View style={h.pill} pointerEvents="none">
        <Text style={h.pillT}>{credit === 'kto' ? tx('📷 出典: 韓国観光公社', '📷 출처: 한국관광공사') : tx(`📷 旅行者の写真 ${n}枚`, `📷 여행자 사진 ${n}장`)}</Text>
      </View>
      {swipe && n > 1 ? (
        <View style={h.dots} pointerEvents="none">
          {photos.map((u, k) => (
            <View key={u} style={[h.dot, k === at && h.dotOn]} />
          ))}
        </View>
      ) : null}
      <Pressable style={h.close} onPress={onClose} hitSlop={8}>
        <Text style={h.closeT}>{closeLabel}</Text>
      </Pressable>
      <PhotoViewer photos={photos} start={big} onClose={() => setBig(null)} />
    </View>
  );
}

const h = StyleSheet.create({
  wrap: { height: H, backgroundColor: colors.navy, overflow: 'hidden' },
  grid: { flex: 1, flexDirection: 'row', gap: 3, backgroundColor: '#fff' },
  col: { flex: 1, gap: 3 },
  cell: { flex: 1, overflow: 'hidden', backgroundColor: '#dfe3e8' },
  moreBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreT: { color: '#fff', fontSize: 18, fontWeight: '900' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: H / 2 },
  pill: {
    position: 'absolute',
    left: 12,
    bottom: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  pillT: { color: '#fff', fontSize: 11, fontWeight: '800' },
  dots: { position: 'absolute', right: 12, bottom: 15, flexDirection: 'row', gap: 4, alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotOn: { width: 14, backgroundColor: '#fff' },
  close: {
    position: 'absolute',
    top: 14,
    right: 14,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  closeT: { fontSize: 13, fontWeight: '800', color: colors.navy },
});
