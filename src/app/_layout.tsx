import '../lib/webFresh';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { I18nProvider } from '../i18n';
import { RemoteConfigProvider } from '../lib/remoteConfig';
import { ensureCities } from '../lib/cityData';

// 장소 자료: 폰 저장본을 먼저 쓰고, 뒤에서 서버에 바뀐 게 있으면 받아요 (지금 일정은 대구 샘플)
ensureCities(['daegu']);

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <RemoteConfigProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </RemoteConfigProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
