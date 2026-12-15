/**
 * 로그인 후 돌아오는 주소 michikusa://auth?code=… (메일 링크 · OAuth).
 * 코드를 세션으로 바꾸고 첫 화면으로 돌아가요.
 */
import * as Linking from 'expo-linking';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { finishFromUrl } from '../lib/auth';

export default function AuthReturn() {
  const url = Linking.useURL();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!url) return;
    finishFromUrl(url).finally(() => setDone(true));
  }, [url]);
  if (done) return <Redirect href="/" />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff7f2' }}>
      <ActivityIndicator color="#FC573F" />
    </View>
  );
}
