/**
 * Pressable 대신 쓰는 "반응하는 버튼" (2026-12-19).
 *  - 누르는 동안 살짝 작아지고(0.97) 조금 흐려져요 (옵션 패널 칸과 같은 느낌)
 *  - 손을 뗄 때(눌림 확정) 햅틱 (스크롤 중엔 안 울려요; 기본 light, haptic prop 으로 바꿈, 'none' 이면 없음)
 *  - 길게 누르기(onLongPress)가 있으면 눌린 채 시간이 차는 순간 medium 햅틱 + 살짝 더 작아짐
 *  - style 이 이미 transform 을 쓰면(입체 버튼 눌림 등) 크기 효과는 건너뛰고 흐림만 줘요
 *  - fx="none" 이면 눌림 효과 없이 햅틱만
 */
import { useRef, useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { haptic, type HapticKind } from './feedback';

export interface TapProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle> | ((s: { pressed: boolean }) => StyleProp<ViewStyle>);
  haptic?: HapticKind | 'none';
  fx?: 'press' | 'none';
  ref?: Ref<ComponentRef<typeof Pressable>>;
}

const isScrim = (st: TapProps['style']) => {
  if (typeof st === 'function') return false;
  const f = StyleSheet.flatten(st) || {};
  return f.position === 'absolute' && f.top === 0 && f.bottom === 0 && f.left === 0 && f.right === 0;
};

export function Tap({
  ref,
  style, haptic: kind = 'tap', fx = 'press', onPress, onPressIn, onPressOut, onLongPress, delayLongPress, ...rest }: TapProps) {
  const [lp, setLp] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasLong = !!onLongPress;
  const wait = delayLongPress ?? 500;
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setLp(false);
  };
  return (
    <Pressable
      ref={ref}
      {...rest}
      delayLongPress={delayLongPress}
      onPressIn={(e) => {
        if (hasLong) timer.current = setTimeout(() => setLp(true), Math.max(0, wait - 30));
        onPressIn?.(e);
      }}
      onPress={
        onPress
          ? (e) => {
              if (kind !== 'none' && !isScrim(style)) haptic[kind]();
              onPress(e);
            }
          : undefined
      }
      onPressOut={(e) => {
        clear();
        onPressOut?.(e);
      }}
      onLongPress={
        onLongPress
          ? (e) => {
              haptic.longPress();
              onLongPress(e);
            }
          : undefined
      }
      style={({ pressed }) => {
        const base = typeof style === 'function' ? style({ pressed }) : style;
        if (!pressed || fx === 'none') return base;
        const flat = StyleSheet.flatten(base) || {};
        // 화면 전체를 덮는 바깥 누르기 영역(스크림)은 눌림 효과 없음
        if (flat.position === 'absolute' && flat.top === 0 && flat.bottom === 0 && flat.left === 0 && flat.right === 0) return base;
        const fxStyle: ViewStyle = flat.transform ? { opacity: 0.85 } : { opacity: 0.88, transform: [{ scale: lp ? 0.94 : 0.97 }] };
        return [base, fxStyle];
      }}
    />
  );
}
