/** 집중률(0~100 예측값) → 1 여유 2 보통 3 다소 혼잡 4 혼잡 (React 없이, 테스트에서 바로 돌려요) */
export const crowdLevel = (rate: number): 1 | 2 | 3 | 4 => (rate < 30 ? 1 : rate < 60 ? 2 : rate < 80 ? 3 : 4);
