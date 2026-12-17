/**
 * 설정 → 평소 이동 수단 · 길찾기 앱 · 통화 표시 (민 2026-12-17 정함).
 * 기기 안(AsyncStorage 'prefs')에 저장해요. 모양은 tasteStore 와 같아요.
 *  - 이동 수단: 상황에 맞게(기본) · 도보+대중교통 · 도보+택시 · 택시 위주 → 이동 방법 고르기 창의 순서
 *  - 길찾기 앱: NAVER Map(기본) · KakaoMap · Google 지도 · 매번 고르기 → "길찾기"가 여는 앱
 *  - 통화: 원 옆에 붙는 어림 통화. null 이면 앱 언어를 따라요 (일본어 → 엔, 영어 → 달러, 한국어 → 없음)
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import type { Lang } from '../i18n';

export type MovePref = 'auto' | 'walk_transit' | 'walk_taxi' | 'taxi';
export type NavApp = 'naver' | 'kakao' | 'google' | 'ask';
export type Currency = 'JPY' | 'USD' | 'CNY' | 'HKD' | 'TWD' | 'EUR';

export interface Prefs {
  move: MovePref;
  nav: NavApp;
  /** null = 앱 언어 따라가기, 'none' = 원만 */
  currency: Currency | 'none' | null;
}

export const defaultPrefs = (): Prefs => ({
  move: 'auto',
  nav: 'naver',
  currency: null,
});

export const CURRENCIES: Currency[] = ['JPY', 'USD', 'CNY', 'HKD', 'TWD', 'EUR'];

/** 실제로 쓸 통화 (null 이면 언어로 정해요) */
export function currencyFor(p: Prefs, lang: Lang): Currency | null {
  if (p.currency === 'none') return null;
  if (p.currency) return p.currency;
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

/** 이동 방법 고르기 창의 순서: 원래 순서(번호)는 그대로 두고, 보여 주는 순서만 바꿔요 */
export function orderModes<T extends { leg: { mode: string; minutes: number } }>(
  opts: T[],
  move: MovePref,
): { o: T; i: number }[] {
  const list = opts.map((o, i) => ({ o, i }));
  if (move === 'auto') return list;
  const rank = (x: T) => {
    const m = x.leg.mode;
    if (move === 'taxi') return m === 'taxi' ? 0 : m === 'walk' && x.leg.minutes <= 5 ? 1 : 2;
    if (move === 'walk_transit') {
      if (m === 'walk') return x.leg.minutes <= 15 ? 0 : 2;
      return m === 'subway' || m === 'bus' || m === 'train' ? 1 : 3;
    }
    // walk_taxi: 15분까지 걷고, 그보다 멀면 택시
    if (m === 'walk') return x.leg.minutes <= 15 ? 0 : 3;
    return m === 'taxi' ? 1 : 2;
  };
  return list.sort((a, b) => rank(a.o) - rank(b.o) || a.i - b.i);
}
