/**
 * 아래에서 올라오는 시트 (시안의 .sheetw). 화면 안에 겹쳐 그려서 다른 창(도장·푸시)과 순서를 맞춰요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { Animated, Dimensions, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '../i18n';
import { colors } from '../ui/theme';
import { depthStyle } from '../ui/depth';

export function Sheet({
  onClose,
  children,
  head,
  maxHeight = 0.82,
}: {
  onClose: () => void;
  children: ReactNode;
  head?: ReactNode;
  maxHeight?: number;
}) {
  const v = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, [v]);
  const ty = v.interpolate({ inputRange: [0, 1], outputRange: [500, 0] });
  const h = Dimensions.get('window').height;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, s.backdrop, { opacity: v }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="close" />
      </Animated.View>
      <Animated.View style={[s.sheet, { maxHeight: h * maxHeight, transform: [{ translateY: ty }] }]}>
        {head}
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 24 }}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

type IconName = ComponentProps<typeof Ionicons>['name'];

export function SheetHead({
  icon,
  title,
  sub,
  onClose,
  closeLabel,
  children,
}: {
  icon: IconName;
  title: string;
  sub?: string;
  onClose: () => void;
  closeLabel?: string;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <View style={s.head}>
      <View style={s.grab} />
      <View style={s.titleRow}>
        <Ionicons name={icon} size={17} color={colors.navy} />
        <Text style={s.title} numberOfLines={2}>
          {title}
        </Text>
        <Pressable style={s.x} onPress={onClose} hitSlop={8}>
          <Text style={s.xText}>{closeLabel ?? t('close')}</Text>
        </Pressable>
      </View>
      {sub ? <Text style={s.sub}>{sub}</Text> : null}
      {children}
    </View>
  );
}

export function Chips<T extends string>({
  items,
  value,
  onChange,
}: {
  items: [T, string][];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
      {items.map(([k, label]) => (
        <Pressable
          key={k}
          style={({ pressed }) => [
            s.chip,
            value === k && s.chipOn,
            depthStyle(value === k ? '#0d1620' : '#d5dae0', 3, 1)(pressed),
          ]}
          onPress={() => onChange(k)}
        >
          <Text style={[s.chipText, value === k && s.chipTextOn]}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export const sheetStyles = StyleSheet.create({
  sub: { fontSize: 12.5, color: colors.sub, lineHeight: 18 },
  input: {
    marginTop: 10,
    borderWidth: 1.5,
    borderColor: '#d5dae0',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.navy,
    backgroundColor: '#fff',
  },
  addBtn: { backgroundColor: colors.coral, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  addText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  section: { fontSize: 13, fontWeight: '900', color: colors.navy, marginTop: 16 },
});

const s = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(15,22,30,0.45)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  head: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 10 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#d5dae0', marginBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { flex: 1, fontSize: 16, fontWeight: '900', color: colors.navy },
  x: { backgroundColor: colors.bg, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  xText: { fontSize: 12, fontWeight: '800', color: colors.navy },
  sub: { fontSize: 12.5, color: colors.sub, marginTop: 6, lineHeight: 18 },
  chips: { gap: 6, paddingTop: 10 },
  chip: {
    marginBottom: 3,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#d5dae0',
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 12.5, fontWeight: '800', color: colors.navy },
  chipTextOn: { color: '#fff' },
});
