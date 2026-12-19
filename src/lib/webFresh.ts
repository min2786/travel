/**
 * 웹 체험판: 새로고침할 때마다 처음(로그인 화면)부터 보이도록 저장된 상태를 지워요 (민 2026-12-15).
 * 앱(iOS/Android)은 그대로 저장해요. 로그인에서 돌아오는 /auth 주소일 때만은 지우지 않아요.
 */
import { Platform } from 'react-native';

if (Platform.OS === 'web' && typeof window !== 'undefined' && !window.location.pathname.startsWith('/auth')) {
  try {
    window.localStorage.clear();
  } catch {
    // 저장소를 못 쓰는 브라우저면 그냥 둬요
  }
}
