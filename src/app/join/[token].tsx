/**
 * 친구가 보낸 초대 링크 …/join/<token> (민 2026-12-16 함께 편집).
 * 토큰을 기억해 두고 첫 화면으로 가요. 첫 화면이 로그인 뒤 그 여행에 참가시켜요.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

export default function JoinLink() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const [done, setDone] = useState(false);
  useEffect(() => {
    const t = String(token ?? '').replace(/[^a-f0-9]/gi, '');
    (t ? AsyncStorage.setItem('pendingJoin', t) : Promise.resolve()).finally(() => setDone(true));
  }, [token]);
  if (done) return <Redirect href="/" />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff7f2' }}>
      <ActivityIndicator color="#FC573F" />
    </View>
  );
}
