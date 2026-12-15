/** 시안(아이폰 시뮬레이터)과 같은 색. */
export const colors = {
  navy: '#1f2d3d',
  coral: '#cc3a1f',
  coralDark: '#a02c15',
  teal: '#0b6e69',
  bg: '#f4f5f7',
  card: '#ffffff',
  line: '#e3e6ea',
  sub: '#5b6876',
  gold: '#d9a400',
} as const;

/** 신호등 색: [배경, 글자] */
export const feasibilityColors = {
  ok: { bg: '#e3f4ea', fg: '#17673a' },
  tight: { bg: '#fdf1d6', fg: '#7a5400' },
  impossible: { bg: '#fbe4e1', fg: '#a12a1e' },
} as const;

/** 블록 종류별 아이콘 색 */
export const kindColors = {
  fixed: '#1f2d3d',
  must: '#cc3a1f',
  end: '#6d5bb8',
  stay: '#2f6f9f',
  shop: '#a0307a',
  eat: '#e0623f',
  cafe: '#8a5f00',
} as const;

export const kindEmoji = {
  fixed: '🔒',
  must: '★',
  end: '⏱',
  stay: '🛏',
  shop: '🛍',
  eat: '🍚',
  cafe: '☕',
} as const;
