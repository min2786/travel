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
          {/* 화면 바탕을 앱 크림색으로: 기본값(회색)이면 접속할 때 회색이 잠깐 비쳐요 (민 2026-12-17) */}
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fff7f2' } }} />
        </RemoteConfigProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
