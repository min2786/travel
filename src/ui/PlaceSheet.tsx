import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Animated, Easing, Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from './Tap';
import { useEffect, useRef } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { StopContent } from '../data/daegu';
import type { PlaceDetail } from '../data/daeguDetails';
import type { StopKind } from '../engine';
import { useI18n } from '../i18n';
import { useMoney } from '../lib/fx';
import { shareToLine } from '../lib/share';
import { LineBubble } from '../trip/Brand';
import { Evidence } from './StopCard';
import { PhotoHead } from './PhotoHead';
import { PopLine, PopSource } from './PopLine';
import { colors, kindColors, kindIcons } from './theme';

interface Props {
  visible: boolean;
  kind: StopKind;
  content: StopContent;
  detail: PlaceDetail;
  onClose: () => void;
  /** 내 후기 쓰기·수정·삭제 자리 (민 2026-12-15) */
  mine?: ReactNode;
  /** 여행자 사진 (내 사진 먼저). 0장 = 기존 그라데이션, 1~4장 = 넘기기, 5장+ = 콜라주 (민 2026-12-16 C→A) */
  photos?: string[];
  /** 사진 출처 (공공데이터 사진) — 있으면 "旅行者の写真" 대신 출처를 보여줘요 */
  credit?: string;
}

/** 장소 세부창 (시안의 바텀 시트). 장소 이름을 누르면 열려요. */
export function PlaceSheet({ visible, kind, content, detail, onClose, mine, photos = [], credit }: Props) {
  const { t, tx, pick, lang } = useI18n();
  const money = useMoney();
  const motion = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  useEffect(() => {
    closing.current = false;
    motion.setValue(0);
    Animated.timing(motion, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [motion]);
  const lift = motion.interpolate({ inputRange: [0, 1], outputRange: [480, 0] });
  const closeSheet = () => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(motion, {
      toValue: 0,
      duration: 240,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onClose();
    });
  };
  const naverUrl = `https://map.naver.com/p/search/${encodeURIComponent(content.name.ko)}`;
  const other = lang === 'ko' ? 'ja' : 'ko';
  const rows: [string, string | undefined][] = [
    [t('hours'), detail.hours && pick(detail.hours)],
    [t('price'), detail.price && money(pick(detail.price))],
    [t('where'), detail.where && pick(detail.where)],
  ];
  const shown = rows.filter((r): r is [string, string] => !!r[1]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={closeSheet}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: motion }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeSheet} />
      </Animated.View>
      <Animated.View style={[styles.sheet, { transform: [{ translateY: lift }] }]}>
        {photos.length ? (
          <PhotoHead photos={photos} credit={credit} closeLabel={t('close')} onClose={closeSheet} />
        ) : (
          <LinearGradient
            colors={[kindColors[kind], colors.navy]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <Ionicons name={kindIcons[kind]} size={44} color="#fff" />
            <Pressable style={styles.close} onPress={closeSheet} hitSlop={8}>
              <Text style={styles.closeText}>{t('close')}</Text>
            </Pressable>
          </LinearGradient>
        )}

        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.title}>{pick(content.name)}</Text>
          {content.rating ? (
            <View style={styles.ratingRow}>
              <Text style={styles.stars}>{'★'.repeat(Math.round(content.rating.score))}</Text>
              <Text style={styles.score}>{content.rating.score.toFixed(1)}</Text>
              <Text style={styles.reviewN}>{t('reviewsShort', { n: content.rating.count })}</Text>
            </View>
          ) : null}
          {content.evidence ? <Evidence ev={content.evidence} /> : null}

          <Text style={styles.desc}>{pick(detail.desc)}</Text>
          <PopLine pop={detail.pop} />

          {shown.length ? (
            <View style={styles.info}>
              {shown.map(([k, v]) => (
                <View key={k} style={styles.infoRow}>
                  <Text style={styles.infoKey}>{k}</Text>
                  <Text style={styles.infoVal}>{v}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {detail.reviews.length || mine ? (
            <View style={styles.reviews}>
              <Text style={styles.reviewsHead}>{t('travelerReviews')}</Text>
              {mine ? <View style={styles.mine}>{mine}</View> : null}
              {detail.reviews.map((r) => (
                <View key={r.name} style={styles.review}>
                  <View style={[styles.rAvatar, { backgroundColor: r.color }]}>
                    <Text style={styles.rAvatarText}>{r.name.slice(0, 1)}</Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.rHead}>
                      <Text style={styles.rName}>{r.name}</Text>
                      <View style={styles.verified}>
                        <Text style={styles.verifiedText}>{t('visitVerified')}</Text>
                      </View>
                      <Text style={styles.rStars}>{'★'.repeat(r.stars)}</Text>
                    </View>
                    <Text style={styles.rText}>{pick(r.text)}</Text>
                    <Text style={styles.rOrig}>{r.text[other]}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {/* 네이버 지도는 그대로, 옆에 LINE으로 보내기 (민 2026-12-15) */}
          <View style={styles.btnRow}>
            <Pressable style={[styles.actionCard, styles.mapAction]} onPress={() => Linking.openURL(naverUrl).catch(() => {})}>
              <View style={[styles.actionIcon, styles.mapIcon]}>
                <Ionicons name="navigate" size={17} color="#16884b" />
              </View>
              <View style={styles.actionCopy}>
                <Text style={styles.actionTitle} numberOfLines={1}>{t('openNaverMap')}</Text>
                <Text style={styles.actionSub}>{tx('道順を見る', '길찾기 열기')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#7d8995" />
            </Pressable>
            <Pressable
              style={[styles.actionCard, styles.lineAction]}
              onPress={() =>
                shareToLine(`${pick(content.name)}（${content.name.ko}）\n${pick(content.note)}\n${naverUrl}`)
              }
              testID="place-line"
            >
              <View style={[styles.actionIcon, styles.lineIcon]}><LineBubble size={17} /></View>
              <View style={styles.actionCopy}>
                <Text style={styles.actionTitle} numberOfLines={1}>LINE</Text>
                <Text style={styles.actionSub}>{tx('友だちに送る', '친구에게 보내기')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#7d8995" />
            </Pressable>
          </View>
          <PopSource pop={detail.pop} />
          <SafeAreaView edges={['bottom']} />
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(15,22,32,0.45)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '82%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: 'hidden',
  },
  hero: { height: 150, alignItems: 'center', justifyContent: 'center' },
  close: {
    position: 'absolute',
    top: 14,
    right: 14,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  closeText: { fontSize: 13, fontWeight: '800', color: colors.navy },
  body: { padding: 20, gap: 10 },
  title: { fontSize: 22, fontWeight: '900', color: colors.navy },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stars: { fontSize: 15, color: '#e0a100', letterSpacing: 1 },
  score: { fontSize: 16, fontWeight: '900', color: colors.navy },
  reviewN: { fontSize: 13, color: colors.sub },
  desc: { fontSize: 14.5, lineHeight: 23, color: colors.navy },
  info: { backgroundColor: colors.bg, borderRadius: 14, padding: 14, gap: 8 },
  infoRow: { flexDirection: 'row', gap: 14 },
  infoKey: { width: 44, fontSize: 13.5, fontWeight: '800', color: colors.sub },
  infoVal: { flex: 1, fontSize: 13.5, color: colors.navy },
  reviews: { gap: 12, marginTop: 4 },
  mine: { gap: 8, backgroundColor: '#fff7f2', borderRadius: 14, padding: 12 },
  reviewsHead: { fontSize: 13, fontWeight: '800', color: colors.sub },
  review: { flexDirection: 'row', gap: 10 },
  rAvatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  rAvatarText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  rHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rName: { fontSize: 13, fontWeight: '800', color: colors.navy },
  verified: { backgroundColor: colors.tealSoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  verifiedText: { fontSize: 10.5, fontWeight: '800', color: colors.teal },
  rStars: { fontSize: 11, color: '#e0a100' },
  rText: { fontSize: 13.5, color: colors.navy, lineHeight: 20 },
  rOrig: { fontSize: 11.5, color: colors.sub },
  btnRow: { flexDirection: 'row', gap: 9, marginTop: 8 },
  actionCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 66,
    paddingHorizontal: 9,
    paddingVertical: 9,
    borderRadius: 17,
    borderWidth: 1,
  },
  mapAction: { backgroundColor: '#f1f8f3', borderColor: '#dcefe2' },
  lineAction: { backgroundColor: '#f0faf4', borderColor: '#d9eee2' },
  actionIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  mapIcon: { backgroundColor: '#dff2e5' },
  lineIcon: { backgroundColor: '#dff4e7' },
  actionCopy: { flex: 1, minWidth: 0, gap: 3 },
  actionTitle: { fontSize: 12, fontWeight: '900', color: colors.navy },
  actionSub: { fontSize: 10.5, color: '#73818d' },
});
