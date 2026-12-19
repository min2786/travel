// ★ 확정 2026-12-15 버튼 스타일 C "입체 도장": 흐림 없는 단색 오프셋 그림자 + 누르면 내려앉음.
// RN 0.76+ boxShadow 문자열은 iOS·Android(새 아키텍처)·웹에서 같은 모양으로 그려져요.
import type { ViewStyle } from 'react-native';

export const CORAL_DEPTH = '#8f2611';
export const NAVY_DEPTH = '#1f2d3d';

/** 기본 상태: 아래로 y px 단색 그림자 */
export const depth = (color: string, y = 5): ViewStyle => ({ boxShadow: `0 ${y}px 0 ${color}` });

/** 눌린 상태: (y - to)px 내려가고 그림자는 to px 만 남음 */
export const pressedDepth = (color: string, y = 5, to = 2): ViewStyle => ({
  boxShadow: `0 ${to}px 0 ${color}`,
  transform: [{ translateY: y - to }],
});

/** Pressable style 함수용 */
export const depthStyle =
  (color: string, y = 5, to = 2) =>
  (pressed: boolean): ViewStyle =>
    pressed ? pressedDepth(color, y, to) : depth(color, y);
