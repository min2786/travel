/**
 * 사람 동그라미 (민 2026-12-17): 고른 이모지 캐릭터가 있으면 캐릭터, 없으면 이름 첫 글자.
 * 설정 프로필 · 계정 메뉴 · 위쪽 얼굴 묶음 · 함께 여행 중 목록에서 같이 써요.
 */
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { avatarOf } from '../data/avatars';
import { colors } from './theme';

export const initialOf = (name?: string | null) =>
  name ? (Array.from(name.trim())[0]?.toUpperCase() ?? '?') : '?';

export function Avatar({
  emoji,
  name,
  size = 32,
  solid,
  style,
}: {
  emoji?: string | null;
  name?: string | null;
  size?: number;
  /** 첫 글자일 때 코랄 바탕 + 흰 글자 (위쪽 계정 버튼) */
  solid?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const a = avatarOf(emoji);
  const box: ViewStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: a ? a.bg : solid ? '#e8784f' : '#ffe3d8',
  };
  return (
    <View style={[box, style]}>
      {a ? (
        <Text
          style={{ fontSize: Math.round(size * 0.56), lineHeight: Math.round(size * 0.72), textAlign: 'center' }}
          allowFontScaling={false}
        >
          {a.e}
        </Text>
      ) : (
        <Text
          style={{ fontSize: Math.round(size * 0.4), fontWeight: '900', color: solid ? '#fff' : colors.coral }}
          allowFontScaling={false}
        >
          {initialOf(name)}
        </Text>
      )}
    </View>
  );
}
