/**
 * 손끝 반응(햅틱) 규칙 — 앱 전체가 같은 세기로 반응하도록 여기서만 호출해요 (2026-12-19).
 *  - tap     : 가벼운 탭 (light)         — 버튼·칩·카드 열기
 *  - select  : 선택 변경 (selection)     — 칩·탭·토글·옵션 고르기
 *  - success : 완료·저장 (success)       — 도장·완료 버튼·저장
 *  - warning : 삭제·경고 (warning)       — 삭제·되돌릴 수 없는 동작
 *  - longPress: 길게 누르기 시작 (medium) — 옵션 패널·편집 모드 진입
 * 웹에서는 건너뛰고, 설정 → 손끝 반응을 끄면 모두 건너뛰어요.
 */
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { getPrefs } from '../trip/prefsStore';

const on = () => Platform.OS !== 'web' && getPrefs().haptics !== false;
const run = (f: () => Promise<void>) => {
  if (on()) void f().catch(() => {});
};

export const haptic = {
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  select: () => run(() => Haptics.selectionAsync()),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  longPress: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
};

export type HapticKind = keyof typeof haptic;
