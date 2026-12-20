/**
 * 여행 취향 (민 확정 2026-12-15): 첫 실행 5단계 "어떤 여행 좋아하세요?"에서 고르고, 설정 → 여행 취향에서 바꿔요.
 * 지금은 기기 안(AsyncStorage 'taste')에 저장. 나중에 로그인하면 사용자 프로필로 옮겨요.
 * AI 추천 · 내 주변 · 직접 찾기 목록에서 좋아하는 종류가 먼저 나와요.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { inPickedArea, rankByArea } from '../lib/districts';
import { saveTaste } from '../lib/sync';
import { useEffect, useState } from 'react';

import type { NearCat } from '../data/scenario';

export type Like = 'food' | 'cafe' | 'shop' | 'sight' | 'kpop' | 'night' | 'nature' | 'market';
export type Who = 'solo' | 'friends' | 'couple' | 'family';
export type Expect = 'sight' | 'food' | 'shop' | 'local';
export type Avoid = 'sea' | 'raw' | 'offal' | 'meat' | 'none';
/** 이동할 때 (민 2026-12-17: 버스·지하철 같은 대중교통이 먼저) */
export type Move = 'transit' | 'taxi' | 'walk';

export interface Taste {
  /** 누구와 (기본 없음) */
  who: Who | null;
  /** 가장 기대되는 것 하나 (기본 없음) */
  expect: Expect | null;
  likes: Like[];
  /** 0 느긋하게 · 1 보통 · 2 알차게 */
  pace: number;
  avoid: Avoid[];
  /** 0 아끼면서 · 1 보통 · 2 여기선 써요 */
  budget: number;
  /** 이동 수단 (없으면 버스·지하철) */
  move?: Move;
  /** 관리자에서 만든 질문 묶음의 답: 묶음 id → 선택지 id 목록 */
  picks?: Record<string, string[]>;
}

export const defaultTaste = (): Taste => ({
  who: null,
  expect: null,
  // 좋아하는 것은 처음엔 아무것도 안 골라 둬요 (민 2026-12-17)
  likes: [],
  pace: 1,
  avoid: [],
  budget: 1,
  move: 'transit',
});

let cur: Taste = defaultTaste();
let loaded = false;
const subs = new Set<(t: Taste) => void>();

/** 화면 밖(일정 계산)에서 지금 취향 읽기 */
export const getTaste = () => cur;

export function setTaste(t: Taste) {
  cur = t;
  AsyncStorage.setItem('taste', JSON.stringify(t));
  saveTaste(t as unknown as Record<string, unknown>);
  subs.forEach((f) => f(t));
}

/** 로그인했을 때 계정에 저장된 취향을 이 기기에 받아요 (서버로 다시 올리지 않아요) */
export function adoptTaste(t: Partial<Taste>) {
  cur = { ...defaultTaste(), ...t };
  loaded = true;
  AsyncStorage.setItem('taste', JSON.stringify(cur));
  subs.forEach((f) => f(cur));
}

/** 개발·데모 "처음부터 다시": 이 기기의 취향만 기본값으로 (서버 저장본은 건드리지 않아요) */
export function resetTasteLocal() {
  cur = defaultTaste();
  loaded = true;
  AsyncStorage.removeItem('taste').catch(() => {});
  subs.forEach((f) => f(cur));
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

const EXPECT_CATS: Record<Expect, NearCat[]> = {
  sight: ['see'],
  food: ['eat'],
  shop: ['shop'],
  local: ['eat', 'cafe'],
};

/** 가장 기대되는 것이 좋아하는 것보다 먼저 (민 2026-12-15) */
export const tasteScore = (cat: NearCat, t: Taste) =>
  (t.expect && EXPECT_CATS[t.expect].includes(cat) ? 10 : 0) + CAT_LIKES[cat].filter((l) => t.likes.includes(l)).length;

/** 좋아하는 종류가 먼저 (같은 점수면 원래 순서 유지) */
export function byTaste<T>(list: T[], catOf: (x: T) => NearCat, t: Taste): T[] {
  return list
    .map((x, i) => ({ x, i, s: tasteScore(catOf(x), t) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((o) => o.x);
}

/** byTaste + 고른 지역구 먼저 (순서는 lib/districts rankByArea 설명). 구를 안 골랐으면 byTaste 와 같아요 */
export function byTasteArea<T>(
  list: T[],
  catOf: (x: T) => NearCat,
  t: Taste,
  geoOf: (x: T) => [number, number] | undefined,
  byScore = true,
): T[] {
  return rankByArea(
    list,
    (x) => tasteScore(catOf(x), t),
    (x) => inPickedArea(geoOf(x)),
    undefined,
    byScore,
  );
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
export const WHO_SHORT: Record<Who, [string, string]> = {
  solo: ['ひとりで', '혼자'],
  friends: ['友だちと', '친구와'],
  couple: ['恋人と', '연인과'],
  family: ['家族と', '가족과'],
};
export const MOVE_SHORT: Record<Move, [string, string]> = {
  transit: ['バス・地下鉄', '버스·지하철'],
  taxi: ['タクシー', '택시'],
  walk: ['徒歩', '걸어서'],
};
