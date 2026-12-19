/**
 * 설정 → 평소 이동 수단 · 길찾기 앱 · 통화 표시 (민 2026-12-17 정함).
 * 기기 안(AsyncStorage 'prefs')에 저장해요. 모양은 tasteStore 와 같아요.
 *  - 이동 수단은 여행 취향(tasteStore의 move)으로 옮겼어요 (민 2026-12-17: 설정과 취향 카드를 하나로)
 *  - 길찾기 앱: NAVER Map(기본) · KakaoMap · Google 지도 · 매번 고르기 → "길찾기"가 여는 앱
 *  - 맛 도감 보기: 끄면 프로필 창에서 맛 도감 카드가 빠져요
 *  - 통화: 원 옆에 붙는 어림 통화. null 이면 앱 언어를 따라요 (일본어 → 엔, 영어 → 달러, 한국어 → 없음)
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import type { Lang } from '../i18n';

export type NavApp = 'naver' | 'kakao' | 'google' | 'ask';
export type Currency = 'JPY' | 'USD' | 'CNY' | 'HKD' | 'TWD' | 'EUR';

export interface Prefs {
  nav: NavApp;
  /** null = 앱 언어 따라가기, 'none' = 원만 */
  currency: Currency | 'none' | null;
  /** 프로필 창(계정 메뉴)에 맛 도감 카드를 보일지 (민 2026-12-17) */
  showFood: boolean;
  /** 메인 화면을 왼쪽으로 밀면 지도가 열릴지 (민 2026-12-17). 꺼도 지도 버튼으로는 열려요 */
  swipeMap: boolean;
  /** 누를 때 손끝 진동(햅틱) 반응. 꺼도 눌림 효과는 남아요 (2026-12-19) */
  haptics: boolean;
}

export const defaultPrefs = (): Prefs => ({
  nav: 'naver',
  currency: null,
  showFood: false,
  swipeMap: false,
  haptics: true,
});

export const CURRENCIES: Currency[] = ['JPY', 'USD', 'CNY', 'HKD', 'TWD', 'EUR'];

/** 실제로 쓸 통화 (null 이면 언어로 정해요) */
export function currencyFor(p: Prefs, lang: Lang): Currency | null {
  if (p.currency === 'none') return null;
  if (p.currency) return p.currency;
  if (lang === 'zh-Hans') return 'CNY';
  if (lang === 'zh-Hant') return 'TWD';
  return lang === 'ja' ? 'JPY' : lang === 'en' ? 'USD' : null;
}

let cur: Prefs = defaultPrefs();
let loaded = false;
const subs = new Set<(p: Prefs) => void>();

export const getPrefs = () => cur;

export function setPrefs(p: Prefs) {
  cur = p;
  AsyncStorage.setItem('prefs', JSON.stringify(p));
  subs.forEach((f) => f(p));
}

/** 개발·데모 "처음부터 다시": 이 기기의 설정만 기본값으로 */
export function resetPrefsLocal() {
  cur = defaultPrefs();
  loaded = true;
  AsyncStorage.removeItem('prefs').catch(() => {});
  subs.forEach((f) => f(cur));
}

export function usePrefs(): [Prefs, (p: Prefs) => void] {
  const [p, setP] = useState(cur);
  useEffect(() => {
    subs.add(setP);
    if (!loaded) {
      loaded = true;
      AsyncStorage.getItem('prefs').then((v) => {
        if (!v) return;
        try {
          cur = { ...defaultPrefs(), ...JSON.parse(v) };
          subs.forEach((f) => f(cur));
        } catch {
          /* 깨진 값은 무시 */
        }
      });
    }
    return () => {
      subs.delete(setP);
    };
  }, []);
  return [p, setPrefs];
}
