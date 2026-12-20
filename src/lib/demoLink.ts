/** 미리보기 주소 바로가기 (?demo=…): 규칙·사용법은 demoParse.ts 맨 위 설명을 보세요 */
import { Platform } from 'react-native';

import { parseDemo, type Demo } from './demoParse';

export type { Demo, DemoSettingsSub } from './demoParse';

/** 앱이 처음 열릴 때 한 번만 읽어요 */
export const DEMO: Demo | null =
  Platform.OS === 'web' && typeof window !== 'undefined' ? parseDemo(window.location.search, window.location.hostname) : null;
