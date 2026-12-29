/**
 * 화면 위에 잠깐 뜨는 것들: 큰 도장(쾅), 아래 안내(스낵), iOS 알림 배너, GPS 알약.
 * 시안의 #toast / #snack / #push / #gpsp 와 같은 동작이에요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { StopContent } from '../data/daegu';
import { StampArt, type StampKind } from '../ui/StampArt';
import { brandName, useI18n } from '../i18n';
import { colors } from '../ui/theme';
import type { FxEvent } from './useTrip';

/** 여권 도장 (원형, 이중 테두리) */
export function Stamp({
  text,
  date,
  color,
  size = 68,
  rotate = -10,
}: {
  text: string;
  date?: string;
  color: string;
  size?: number;
  rotate?: number;
}) {
  const big = size > 100;
  const fs = big
    ? text.length > 6
      ? 18
      : text.length > 5
        ? 22
        : 28
    : text.length > 6
      ? 7.5
      : text.length > 4
        ? 10
        : 13;
  return (
    <View
      style={[
        st.stamp,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: color,
          borderWidth: big ? 6 : 2.5,
          padding: big ? 6 : 3,
          transform: [{ rotate: `${rotate}deg` }],
          backgroundColor: big ? 'rgba(255,255,255,0.88)' : 'transparent',
        },
      ]}
    >
      <View style={[st.stampInner, { borderColor: color, borderRadius: size / 2, borderWidth: big ? 2 : 1 }]}>
        <Text style={{ color, fontSize: fs, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>
          {text}
        </Text>
        {date ? <Text style={{ color, fontSize: big ? 13 : 9, fontWeight: '700' }}>{date}</Text> : null}
      </View>
    </View>
  );
}

/** 완료 버튼을 누르면 화면 가운데에 크게 찍히는 도장 (scale 3 → 1, 페이드) */
function StampToast({ content, date, k, sk }: { content: StopContent; date: string; k: number; sk: StampKind }) {
  const { pick } = useI18n();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 275, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
      Animated.delay(550),
      Animated.timing(v, { toValue: 2, duration: 275, useNativeDriver: true }),
    ]).start();
  }, [k, v]);
  const scale = v.interpolate({ inputRange: [0, 1, 2], outputRange: [3, 1, 1.05] });
  const opacity = v.interpolate({ inputRange: [0, 0.6, 1, 2], outputRange: [0, 1, 1, 0] });
  return (
    <View style={st.toastWrap} pointerEvents="none">
      <Animated.View style={{ opacity, transform: [{ scale }] }}>
        <StampArt kind={sk} text={pick(content.stamp)} date={date} size={170} rotate={-8} />
      </Animated.View>
    </View>
  );
}

function Snack({ text, k }: { text: string; k: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.delay(2200),
      Animated.timing(v, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [k, v]);
  const ty = v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
  return (
    <View style={st.snackWrap} pointerEvents="none">
      <Animated.View style={[st.snack, { opacity: v, transform: [{ translateY: ty }] }]}>
        <Text style={st.snackText}>{text}</Text>
      </Animated.View>
    </View>
  );
}

function Push({ title, msg, k, onTap }: { title: string; msg: string; k: number; onTap?: () => void }) {
  const { tx, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const v = useRef(new Animated.Value(0)).current;
  const [gone, setGone] = useState(false);
  useEffect(() => {
    setGone(false);
    v.setValue(0);
    Animated.spring(v, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
    const t = setTimeout(
      () => Animated.timing(v, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => setGone(true)),
      5200,
    );
    return () => clearTimeout(t);
  }, [k, v]);
  if (gone) return null;
  const ty = v.interpolate({ inputRange: [0, 1], outputRange: [-140, 0] });
  return (
    <Animated.View style={[st.push, { top: insets.top + 6, opacity: v, transform: [{ translateY: ty }] }]}>
      <Pressable
        style={st.pushIn}
        onPress={() => {
          Animated.timing(v, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setGone(true));
          onTap?.();
        }}
      >
        <Image source={require('../../assets/icon.png')} style={st.pushIcon} />
        <View style={{ flex: 1 }}>
          <View style={st.pushTop}>
            <Text style={st.pushApp}>{brandName(lang)}</Text>
            <Text style={st.pushNow}>{tx('今', '지금')}</Text>
          </View>
          <Text style={st.pushTitle}>{title}</Text>
          <Text style={st.pushMsg} numberOfLines={3}>
            {msg}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function Pill({ text, check, k }: { text: string; check?: boolean; k: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();
  useEffect(() => {
    v.setValue(0);
    Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.delay(1500),
      Animated.timing(v, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start();
  }, [k, v]);
  return (
    <View style={[st.pillWrap, { top: insets.top + 64 }]} pointerEvents="none">
      <Animated.View style={[st.pill, { opacity: v }]}>
        <View style={[st.pillDot, check && { backgroundColor: '#f2b632' }]} />
        <Text style={st.pillText} numberOfLines={1}>
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}

/** 최신 이벤트 하나씩 보여줘요. 도장은 따로 두어 스낵과 겹쳐도 보이게 했어요. */
export function FxLayer({
  ev,
  curName,
  onPushTap,
}: {
  ev: FxEvent | null;
  curName: string;
  onPushTap: (target?: 'ai' | 'recv') => void;
}) {
  const { pick } = useI18n();
  const [toast, setToast] = useState<FxEvent | null>(null);
  const [snack, setSnack] = useState<FxEvent | null>(null);
  const [push, setPush] = useState<FxEvent | null>(null);
  const [pill, setPill] = useState<{ ev: FxEvent; name: string } | null>(null);
  useEffect(() => {
    if (!ev) return;
    if (ev.fx.type === 'toast') setToast(ev);
    if (ev.fx.type === 'snack') setSnack(ev);
    if (ev.fx.type === 'push') setPush(ev);
    if (ev.fx.type === 'pill') setPill({ ev, name: curName });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev]);
  return (
    <>
      {toast && toast.fx.type === 'toast' ? (
        <StampToast k={toast.key} content={toast.fx.content} date={toast.fx.date} sk={toast.fx.sk} />
      ) : null}
      {pill && pill.ev.fx.type === 'pill' ? (
        <Pill
          k={pill.ev.key}
          check={pill.ev.fx.tone === 'check'}
          text={pill.ev.fx.tone === 'check' ? pick(pill.ev.fx.text) : `${pick(pill.ev.fx.text)} · ${pill.name}`}
        />
      ) : null}
      {snack && snack.fx.type === 'snack' ? <Snack k={snack.key} text={pick(snack.fx.text)} /> : null}
      {push && push.fx.type === 'push' ? (
        <Push
          k={push.key}
          title={pick(push.fx.title)}
          msg={pick(push.fx.msg)}
          onTap={() => push.fx.type === 'push' && onPushTap(push.fx.target)}
        />
      ) : null}
    </>
  );
}

export function GpsBadge({ text, outline }: { text: string; outline?: boolean }) {
  return (
    <View style={[st.gpsBadge, outline && st.gpsOutline]}>
      <Ionicons name="locate" size={12} color={colors.teal} />
      <Text style={st.gpsBadgeText} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  stamp: { alignItems: 'stretch' },
  stampInner: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  toastWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 60,
  },
  snackWrap: { position: 'absolute', left: 0, right: 0, bottom: 110, alignItems: 'center', zIndex: 130 },
  snack: {
    maxWidth: '88%',
    backgroundColor: 'rgba(31,45,61,0.94)',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  snackText: { color: '#fff', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  push: { position: 'absolute', left: 10, right: 10, zIndex: 130 },
  pushIn: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: 'rgba(250,250,252,0.97)',
    borderRadius: 20,
    padding: 12,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  pushIcon: { width: 38, height: 38, borderRadius: 9 },
  pushTop: { flexDirection: 'row', justifyContent: 'space-between' },
  pushApp: { fontSize: 12, fontWeight: '700', color: colors.sub },
  pushNow: { fontSize: 11, color: colors.sub },
  pushTitle: { fontSize: 14, fontWeight: '900', color: colors.navy, marginTop: 1 },
  pushMsg: { fontSize: 13, color: colors.navy, lineHeight: 18 },
  pillWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 65 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    maxWidth: '86%',
    backgroundColor: colors.navy,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pillDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3fd18a' },
  pillText: { color: '#fff', fontSize: 12.5, fontWeight: '800', flexShrink: 1 },
  gpsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: colors.tealSoft,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  gpsOutline: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#0b6e69',
    paddingHorizontal: 11,
    paddingVertical: 3,
  },
  gpsBadgeText: { fontSize: 11, fontWeight: '800', color: colors.teal, flexShrink: 1 },
});
