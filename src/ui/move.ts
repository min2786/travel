// 이동수단 그림 아이콘 (민 ChatGPT 2026-12-15 확정). 브랜드 로고를 흉내 내지 않음.
/* eslint-disable @typescript-eslint/no-require-imports */
export const MOVE = {
  bike: require('../../assets/move/bike.png'),
  ferry: require('../../assets/move/ferry.png'),
  limo: require('../../assets/move/limo.png'),
  monorail: require('../../assets/move/monorail.png'),
  rentcar: require('../../assets/move/rentcar.png'),
  subway: require('../../assets/move/subway.png'),
  tourbus: require('../../assets/move/tourbus.png'),
  walk: require('../../assets/move/walk.png'),
  taxi: require('../../assets/art/taxi.png'),
  bus: require('../../assets/art/bus.png'),
  train: require('../../assets/art/train.png'),
} as const;

/** 이동수단 → 그림. KTX = train, 공항 리무진 = limo, 대구 3호선 = monorail */
export function moveArt(mode: string, art?: string) {
  const k = (art && art in MOVE ? art : mode) as keyof typeof MOVE;
  return MOVE[k];
}
