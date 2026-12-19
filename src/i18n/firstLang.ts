/**
 * 첫 언어 = 접속한 곳(기기·브라우저의 지역 설정)의 언어 (민 2026-12-15).
 * 일본 → 日本語, 한국 → 한국어, 중국 본토·싱가포르 → 简体中文, 대만·홍콩·마카오 → 繁體中文 (2026-12-17), 그 밖의 나라 → English.
 * 지역을 모르면 기기 언어로 판단하고, 그것도 없으면 일본어예요.
 * 사람이 설정에서 고른 언어는 AsyncStorage 'lang' 에 저장돼서 다음부터 그게 우선이에요.
 */
import { getLocales } from 'expo-localization';
import type { Lang } from './index';

export function firstLang(): Lang {
  try {
    const loc = getLocales()[0];
    const region = loc?.regionCode?.toUpperCase();
    if (region === 'JP') return 'ja';
    if (region === 'KR') return 'ko';
    if (region === 'CN' || region === 'SG') return 'zh-Hans';
    if (region === 'TW' || region === 'HK' || region === 'MO') return 'zh-Hant';
    if (region) return 'en';
    const code = loc?.languageCode?.toLowerCase();
    if (code === 'ja') return 'ja';
    if (code === 'ko') return 'ko';
    if (code === 'zh') return /Hant|TW|HK|MO/i.test(loc?.languageTag ?? '') ? 'zh-Hant' : 'zh-Hans';
    return code ? 'en' : 'ja';
  } catch {
    return 'ja';
  }
}
