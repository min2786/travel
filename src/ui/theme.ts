import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import type { Media } from '../data/daegu';
import type { StopKind, TravelMode } from '../engine';

/** 시안(아이폰 시뮬레이터)과 같은 색. */
export const colors = {
  navy: '#1f2d3d',
  coral: '#cc3a1f',
  coralDark: '#a02c15',
  teal: '#0b6e69',
  tealSoft: '#e2f1f0',
  bg: '#f4f5f7',
  card: '#ffffff',
  line: '#e3e6ea',
  sub: '#5b6876',
  gold: '#d9a400',
  naver: '#03a94d',
} as const;

/** 신호등 색: [배경, 글자] */
export const feasibilityColors = {
  ok: { bg: '#e3f4ea', fg: '#17673a', border: '#9fd6b0' },
  tight: { bg: '#fdf1d6', fg: '#7a5400', border: '#ecd08f' },
  impossible: { bg: '#fbe4e1', fg: '#a12a1e', border: '#f0b3a6' },
} as const;

/** 블록 종류별 아이콘 칸 색 */
export const kindColors: Record<StopKind, string> = {
  fixed: '#1f2d3d',
  must: '#cc3a1f',
  end: '#6d5bb8',
  stay: '#2f6f9f',
  shop: '#a0307a',
  eat: '#e0623f',
  cafe: '#8a5f00',
};

type IconName = ComponentProps<typeof Ionicons>['name'];

export const kindIcons: Record<StopKind, IconName> = {
  fixed: 'lock-closed-outline',
  must: 'star-outline',
  end: 'airplane-outline',
  stay: 'bed-outline',
  shop: 'bag-handle-outline',
  eat: 'restaurant-outline',
  cafe: 'cafe-outline',
};

export const modeEmoji: Record<TravelMode, string> = {
  walk: '🚶',
  taxi: '🚕',
  bus: '🚌',
  train: '🚆',
  subway: '🚇',
};

/** 언급 매체 동그라미 [글자, 색] */
export const mediaMarks: Record<Media, [string, string]> = {
  yt: ['▶', '#d9190f'],
  blog: ['B', '#0f8a43'],
  cafe: ['C', '#2a7d2e'],
  ct: ['CT', '#d0461e'],
  ig: ['IG', '#a0307a'],
};
