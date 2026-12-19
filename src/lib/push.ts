/**
 * 푸시 알림 등록. 실제 로그인 후 한 번 불러요.
 * Expo Go 에서는 원격 푸시가 막혀 있어서(안드로이드) 조용히 넘어가고, dev build 에서 동작해요.
 * 토큰은 push_tokens 에 저장 → 서버 함수 notify 가 사람별 언어로 보내요.
 */
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { savePushToken } from './sync';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function registerPush(): Promise<string | null> {
  try {
    if (Platform.OS === 'web' || !Device.isDevice) return null;
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync('default', {
        name: 'ミチクサ韓国',
        importance: Notifications.AndroidImportance.HIGH,
      });
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return null; // eas init 전에는 projectId 가 없어요
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await savePushToken(data, Platform.OS);
    return data;
  } catch (e) {
    console.warn('[push]', e);
    return null;
  }
}
