/**
 * 여행 취향 (민 확정 2026-12-15): 첫 실행 5단계 "어떤 여행 좋아하세요?"에서 고르고, 설정 → 여행 취향에서 바꿔요.
 * 지금은 기기 안(AsyncStorage 'taste')에 저장. 나중에 로그인하면 사용자 프로필로 옮겨요.
 * AI 추천 · 내 주변 · 직접 찾기 목록에서 좋아하는 종류가 먼저 나와요.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import type { NearCat } from '../data/scenario';

export type Like = 'food' | 'cafe' | 'shop' | 'sight' | 'kpop' | 'night' | 'nature' | 'market';
export type Avoid = 'sea' | 'raw' | 'offal' | 'meat' | 'none';

export interface Taste {
  likes: Like[];
  /** 0 느긋하게 · 1 보통 · 2 알차게 */
  pace: number;
  /** 0 못 먹어요 · 1 조금만 · 2 보통 · 3 좋아요 */
  spice: number;
  avoid: Avoid[];
  /** 0 아끼면서 · 1 보통 · 2 여기선 써요 */
  budget: number;
}

export const defaultTaste = (): Taste => ({ likes: ['food', 'cafe'], pace: 1, spice: 1, avoid: [], budget: 1 });

let cur: Taste = defaultTaste();
let loaded = false;
const subs = new Set<(t: Taste) => void>();

export function setTaste(t: Taste) {
  cur = t;
  AsyncStorage.setItem('taste', JSON.stringify(t));
  subs.forEach((f) => f(t));
}

export function useTaste(): [Taste, (t: Taste) => void] {
  const [t, setT] = useState(cur);
  useEffect(() => {
    subs.add(setT);
    if (!loaded) {
      loaded = true;
      AsyncStorage.getItem('taste').then((v) => {
        if (!v) return;
        try {
          cur = { ...defaultTaste(), ...JSON.parse(v) };
          subs.forEach((f) => f(cur));
        } catch {
          /* 깨진 값은 무시 */
        }
      });
    }
    return () => {
      subs.delete(setT);
    };
  }, []);
  return [t, setTaste];
}

/** 장소 종류 → 관련 취향 */
const CAT_LIKES: Record<NearCat, Like[]> = {
  eat: ['food', 'market'],
  cafe: ['cafe'],
  shop: ['shop'],
  see: ['sight', 'night', 'nature', 'kpop'],
};

export const tasteScore = (cat: NearCat, t: Taste) => CAT_LIKES[cat].filter((l) => t.likes.includes(l)).length;

/** 좋아하는 종류가 먼저 (같은 점수면 원래 순서 유지) */
export function byTaste<T>(list: T[], catOf: (x: T) => NearCat, t: Taste): T[] {
  return list
    .map((x, i) => ({ x, i, s: tasteScore(catOf(x), t) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((o) => o.x);
}

export const LIKE_SHORT: Record<Like, [string, string]> = {
  food: ['グルメ', '맛집'],
  cafe: ['カフェ', '카페'],
  shop: ['買い物', '쇼핑'],
  sight: ['名所', '볼거리'],
  kpop: ['K-POP', 'K-POP'],
  night: ['夜景', '야경'],
  nature: ['自然', '자연'],
  market: ['市場', '시장'],
};
export const PACE_SHORT: [string, string][] = [
  ['のんびり', '느긋하게'],
  ['ふつう', '보통 속도'],
  ['ぎっしり', '알차게'],
];
