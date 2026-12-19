/**
 * 삭제 같은 되돌리기 어려운 동작 앞의 확인 창 (민 2026-12-19): 취소 / 삭제.
 * 삭제 버튼은 빨간색 계열, 열릴 때 warning 햅틱. TripScreen 의 cf* 확인 창과 같은 모양.
 */
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { CORAL_DEPTH, NAVY_DEPTH, depthStyle } from './depth';
import { colors } from './theme';

export function ConfirmDialog({
  open,
  title,
  body,
  yesLabel,
  onYes,
  onNo,
  testID,
}: {
  open: boolean;
  title: string;
  body?: string;
  /** 빨간 버튼 글자. 없으면 '삭제' */
  yesLabel?: string;
  onYes: () => void;
  onNo: () => void;
  testID?: string;
}) {
  const { tx } = useI18n();
  useEffect(() => {
    if (open && Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  }, [open]);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onNo} statusBarTranslucent>
      <View style={s.wrap} testID={testID}>
        <View style={s.box}>
          <Text style={s.title}>{title}</Text>
          {body ? <Text style={s.body}>{body}</Text> : null}
          <View style={s.btns}>
            <Pressable
              style={({ pressed }) => [s.btn, s.no, depthStyle(NAVY_DEPTH, 4, 1)(pressed)]}
              onPress={onNo}
              testID={testID ? `${testID}-no` : undefined}
            >
              <Text style={s.noT}>{tx('キャンセル', '취소', 'Cancel')}</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [s.btn, s.yes, depthStyle(CORAL_DEPTH)(pressed)]}
              onPress={onYes}
              testID={testID ? `${testID}-yes` : undefined}
            >
              <Text style={s.yesT}>{yesLabel ?? tx('削除', '삭제', 'Delete')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: 'rgba(15,23,32,0.45)', alignItems: 'center', justifyContent: 'center' },
  box: { width: 290, backgroundColor: '#fff', borderRadius: 18, paddingTop: 20 },
  title: { fontSize: 16.5, fontWeight: '900', color: colors.navy, textAlign: 'center', paddingHorizontal: 18 },
  body: { fontSize: 13.5, color: colors.sub, textAlign: 'center', marginTop: 8, paddingHorizontal: 18, lineHeight: 19 },
  btns: { flexDirection: 'row', gap: 8, marginTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
  btn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  no: { backgroundColor: '#fff', borderWidth: 2, borderColor: colors.navy },
  yes: { backgroundColor: colors.coralDark },
  noT: { fontSize: 15, fontWeight: '700', color: colors.navy },
  yesT: { fontSize: 15, fontWeight: '900', color: '#fff' },
});
