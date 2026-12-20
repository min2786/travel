/**
 * 오프라인 안내 띠 (민 2026-12-20): 인터넷이 끊기면 화면 위에 알려요.
 * 일정은 이 기기에 저장되고, 연결되면 자동으로 서버에 올라가요 (useTrip 의 이 기기 저장 + 다시 보내기).
 * 연결되면 저절로 사라져요. "다시 확인"을 누르면 바로 한 번 더 확인해요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { probe, useOnline } from '../lib/online';
import { Tap as Pressable } from '../ui/Tap';

export function OfflineBar() {
  const online = useOnline();
  const { tx } = useI18n();
  const [busy, setBusy] = useState(false);
  if (online) return null;
  return (
    <View style={s.bar} testID="offline-bar">
      <Ionicons name="cloud-offline-outline" size={17} color="#fff" />
      <Text style={s.text}>
        {tx(
          'ネットにつながっていません・変更はこの端末に保存し、つながったら自動で送ります',
          '인터넷에 연결되지 않았어요 · 변경은 이 기기에 저장하고 연결되면 자동으로 보내요',
          "You're offline · changes are saved on this device and sent when you reconnect",
        )}
      </Text>
      <Pressable
        hitSlop={10}
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          await probe();
          setBusy(false);
        }}
        accessibilityLabel="retry"
        testID="offline-retry"
      >
        <Text style={s.retry}>{busy ? '…' : tx('再確認', '다시 확인', 'Retry')}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#5B6876',
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  text: { flex: 1, color: '#fff', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  retry: { color: '#fff', fontSize: 13, fontWeight: '800', textDecorationLine: 'underline' },
});
