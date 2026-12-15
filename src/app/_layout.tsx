import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { I18nProvider } from '../i18n';
import { InstallHint } from '../ui/InstallHint';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <Stack screenOptions={{ headerShown: false }} />
        <InstallHint />
      </I18nProvider>
    </SafeAreaProvider>
  );
}
