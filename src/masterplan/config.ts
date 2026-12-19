/**
 * 마스터플랜(일정 엔진) 규칙 값. 숫자만 모아 둬서 관리자 "마스터플랜" 탭에서 바꿀 수 있게 했어요.
 * 코드 안에 숫자를 따로 박지 않고 모두 여기서 읽어요 (민 2026-12-19).
 */
export interface MasterConfig {
  /** 점수 (높을수록 먼저 골라요) */
  weights: {
    /** "가장 기대되는 것"과 종류가 맞을 때 */
    expect: number;
    /** 좋아하는 것과 맞을 때 (하나당) */
    like: number;
    /** 볼거리 기본 점수 */
    see: number;
    /** 큐레이터(한국인이 추천한 수) 10명당 점수 · 최대 */
    curatorsMax: number;
    editorPick: number;
    /** 고른 지역구 안 */
    area: number;
    /** 점심·저녁 때 식당 */
    meal: number;
    /** 이동 1분당 감점 */
    travelPerMin: number;
    /** 좋아하는 종류를 하루에 처음 넣을 때 (여러 취향을 골고루) */
    newCat: number;
    /** 좋아하는 종류인데 하루에 하나도 못 넣었을 때 */
    missingCat: number;
    /** 같은 종류가 연달아 나올 때 감점 */
    repeatKind: number;
    /** 장소에서 보내는 시간 1분당 점수 (목표 시간까지) · 하루를 알차게 채우는 힘 */
    fillPerMin: number;
    /** 점심·저녁이 들어갈 시간인데 식사를 못 넣었을 때 */
    missingMeal: number;
    /** 짐을 들고 다닐 때(숙소에 안 들를 때) 감점 */
    carryBags: number;
  };
  /** 종류별 머무는 시간(분) */
  stay: { must: number; eat: number; cafe: number; shop: number };
  /** 이름·종류에 이 글이 있으면 머무는 시간을 바꿔요 (위에서부터 먼저 맞는 것) */
  stayRules: { pattern: string; minutes: number; note: string }[];
  /** 누구와 가는지에 따라 이름에 이 글이 든 장소의 점수를 바꿔요 (+ 더 먼저, − 덜) */
  whoRules: { who: string[]; pattern: string; score: number; note: string }[];
  /** 이름에 이 글이 든 장소의 점수를 바꿔요 (브랜드 단독 매장처럼 여행지로 약한 곳) */
  placeRules: { pattern: string; score: number; note: string }[];
  /** 못 먹는 것: 식당 이름에 이 글이 있으면 빼요 */
  avoidRules: Record<string, string>;
  meals: {
    /** [시작, 끝] 분 (11:30~14:00) */
    lunch: [number, number];
    dinner: [number, number];
  };
  /** 여행 속도(느긋 · 보통 · 알차게)별 */
  pace: {
    maxStops: [number, number, number];
    /** 쓸 수 있는 시간 중 장소에서 보낼 목표 비율 */
    fillRatio: [number, number, number];
  };
  travel: {
    transitBase: number;
    transitPerKm: number;
    taxiBase: number;
    taxiPerKm: number;
    /** 걸어갈 수 있는 거리(km) · 걷기 취향이면 walkMaxKmLong */
    walkMaxKm: number;
    walkMaxKmLong: number;
    /** 걸을 때 1km당 분 (직선 거리 1.3배 보정 포함) */
    walkMinPerKm: number;
    maxTransit: number;
  };
  /** 공항 ↔ 시내 어림 분 (공항 코드별). 없으면 거리로 계산 */
  airportMin: Record<string, number>;
  day: {
    /** 둘째 날부터 하루 시작 */
    start: number;
    /** 밤 숙소에 도착해야 하는 시각 */
    end: number;
    /** 출발 몇 분 전까지 공항 도착 */
    airportBuffer: number;
    /** 도착 후 입국 심사·짐 */
    arrivalBuffer: number;
    bagDrop: number;
    bagPick: number;
  };
  /** 마지막 날 짐: hotel = 숙소에 들러 찾기 · carry = 들고 다니기 · auto = 둘 다 계산해 좋은 쪽 */
  bags: 'hotel' | 'carry' | 'auto';
  search: { beam: number; maxWait: number; cafeMax: number; sameSpotKm: number };
}

const h = (hh: number, mm = 0) => hh * 60 + mm;

export const DEFAULT_CONFIG: MasterConfig = {
  weights: {
    expect: 4,
    like: 2,
    see: 1.5,
    curatorsMax: 3,
    editorPick: 1.5,
    area: 8,
    meal: 20,
    travelPerMin: 0.05,
    newCat: 3,
    missingCat: 8,
    repeatKind: 1.5,
    fillPerMin: 0.08,
    missingMeal: 30,
    carryBags: 6,
  },
  stay: { must: 70, eat: 60, cafe: 40, shop: 50 },
  stayRules: [
    { pattern: '어드벤처|놀이공원|놀이동산|테마파크|랜드$', minutes: 180, note: '테마파크는 반나절' },
    { pattern: '백화점|스타시티|아울렛|몰$', minutes: 90, note: '큰 쇼핑몰' },
    { pattern: '공원|호수|한강|숲길|산책', minutes: 60, note: '산책 코스' },
    { pattern: '박물관|미술관|전시|아쿠아리움', minutes: 90, note: '전시·관람' },
    { pattern: '궁|사찰|사원', minutes: 80, note: '고궁·사찰' },
  ],
  whoRules: [
    { who: ['couple', 'friends', 'solo'], pattern: '어린이|키즈|상상나라|키자니아|동물원', score: -12, note: '아이 대상 장소' },
    { who: ['family'], pattern: '어린이|키즈|상상나라|키자니아|동물원|아쿠아리움|놀이', score: 4, note: '아이와 가기 좋은 곳' },
  ],
  placeRules: [
    { pattern: '에비뉴엘점|사후면세|事後免税', score: -3, note: '브랜드 매장 한 곳 (백화점 단위로 묶는 편이 나아요)' },
    { pattern: '씨어터|극장|공연장|시어터', score: -6, note: '공연 시간이 맞아야 가요' },
  ],
  avoidRules: { sea: '해물|횟집|수산|생선|조개|굴|낙지|해산물', raw: '회|사시미|육회|생고기|초밥', offal: '곱창|막창|대창|순대|내장|양대창', meat: '고기|갈비|삼겹|불고기|구이|족발|보쌈' },
  meals: { lunch: [h(11, 30), h(14)], dinner: [h(17, 30), h(20)] },
  pace: { maxStops: [4, 6, 8], fillRatio: [0.45, 0.6, 0.75] },
  travel: {
    transitBase: 10,
    transitPerKm: 2.6,
    taxiBase: 8,
    taxiPerKm: 2.2,
    walkMaxKm: 0.9,
    walkMaxKmLong: 1.5,
    walkMinPerKm: 18.6,
    maxTransit: 75,
  },
  airportMin: { GMP: 45, ICN: 70, PUS: 40, TAE: 25 },
  day: { start: h(9, 40), end: h(21), airportBuffer: 120, arrivalBuffer: 105, bagDrop: 10, bagPick: 15 },
  bags: 'auto',
  search: { beam: 120, maxWait: 30, cafeMax: 1, sameSpotKm: 0.15 },
};

type Deep<T> = { [K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : Deep<T[K]>) : T[K] };

/** 바꾼 값만 담은 설정을 기본값 위에 덮어요 (관리자 화면에서 저장한 값) */
export function mergeConfig(over?: Deep<MasterConfig>): MasterConfig {
  const walk = (base: unknown, o: unknown): unknown => {
    if (o === undefined || o === null) return base;
    if (Array.isArray(base) || typeof base !== 'object' || base === null) return o;
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    for (const k of Object.keys(o as object)) out[k] = walk((base as Record<string, unknown>)[k], (o as Record<string, unknown>)[k]);
    return out;
  };
  return walk(DEFAULT_CONFIG, over) as MasterConfig;
}
