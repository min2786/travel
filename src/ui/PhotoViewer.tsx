/**
 * 사진 크게 보기 (민 2026-12-16): 전체 화면, 좌우로 넘기기, ✕ 또는 빈 곳 눌러 닫기.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { Tap as Pressable } from './Tap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function PhotoViewer({
  photos,
  start,
  onClose,
}: {
  photos: string[];
  start: number | null;
  onClose: () => void;
}) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [at, setAt] = useState(start ?? 0);
  const sc = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (start == null) return;
    setAt(start);
    const t = setTimeout(() => sc.current?.scrollTo({ x: start * W, animated: false }), 0);
    return () => clearTimeout(t);
  }, [start, W]);
  const go = (k: number) => {
    const n = Math.max(0, Math.min(photos.length - 1, k));
    setAt(n);
    sc.current?.scrollTo({ x: n * W, animated: true });
  };
  return (
    <Modal visible={start != null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={v.bg} testID="photo-viewer">
        <ScrollView
          ref={sc}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / W))}
          onScroll={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / W))}
          scrollEventThrottle={64}
        >
          {photos.map((u) => (
            <Pressable key={u} style={{ width: W, height: H, justifyContent: 'center' }} onPress={onClose}>
              <Image source={{ uri: u }} style={{ width: W, height: H * 0.8 }} contentFit="contain" transition={150} cachePolicy="memory-disk" />
            </Pressable>
          ))}
        </ScrollView>
        <Pressable
          style={[v.close, { top: insets.top + 10 }]}
          onPress={onClose}
          hitSlop={10}
          accessibilityLabel="close"
          testID="photo-close"
        >
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>
        {photos.length > 1 ? (
          <>
            <Text style={[v.count, { top: insets.top + 18 }]}>{`${at + 1} / ${photos.length}`}</Text>
            {at > 0 ? (
              <Pressable style={[v.arrow, { left: 8, top: H / 2 - 22 }]} onPress={() => go(at - 1)} testID="photo-prev">
                <Ionicons name="chevron-back" size={26} color="#fff" />
              </Pressable>
            ) : null}
            {at < photos.length - 1 ? (
              <Pressable
                style={[v.arrow, { right: 8, top: H / 2 - 22 }]}
                onPress={() => go(at + 1)}
                testID="photo-next"
              >
                <Ionicons name="chevron-forward" size={26} color="#fff" />
              </Pressable>
            ) : null}
          </>
        ) : null}
      </View>
    </Modal>
  );
}

const v = StyleSheet.create({
  bg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)' },
  close: {
    position: 'absolute',
    right: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { position: 'absolute', alignSelf: 'center', color: '#fff', fontSize: 14, fontWeight: '800' },
  arrow: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
