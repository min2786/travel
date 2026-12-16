import '../lib/webFresh';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { I18nProvider } from '../i18n';
import { RemoteConfigProvider } from '../lib/remoteConfig';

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
