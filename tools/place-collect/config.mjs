/**
 * 장소 수집 도구 설정. 도시 코드 · 종류 대응 · 태그 목록.
 * 태그 목록은 앱(src/trip/recoPrep.ts 의 PLACE_TAGS)과 같아야 해요. 바꾸면 둘 다 바꿔요.
 */

/** 관광공사 TourAPI 언어별 서비스 (공공데이터포털에서 각각 활용신청) */
export const SERVICES = {
  ja: 'JpnService2', // 일문
  en: 'EngService2', // 영문
  ko: 'KorService2', // 국문
};
export const API_BASE = 'https://apis.data.go.kr/B551011';

/**
 * 도시 → 법정동 코드 (lDongRegnCd 시도, lDongSignguCd 시군구).
 * `node collect.mjs codes` 로 관광공사 코드표와 맞는지 확인할 수 있어요.
 */
export const CITIES = {
  seoul: { regn: '11', name: { ko: '서울', ja: 'ソウル', en: 'Seoul' }, prefix: 'se' },
  busan: { regn: '26', name: { ko: '부산', ja: '釜山', en: 'Busan' }, prefix: 'bs' },
  daegu: { regn: '27', name: { ko: '대구', ja: '大邱', en: 'Daegu' }, prefix: 'dg' },
  daejeon: { regn: '30', name: { ko: '대전', ja: '大田', en: 'Daejeon' }, prefix: 'dj' },
  gyeongju: { regn: '47', signgu: '47130', name: { ko: '경주', ja: '慶州', en: 'Gyeongju' }, prefix: 'gj' },
};

/**
 * 관광 타입 (contentTypeId). 국문과 외국어판 번호가 달라요.
 * kind: 앱 places.kind (must · eat · cafe · shop · stay). null 이면 기본으로 안 받아요.
 */
export const TYPES = [
  { key: 'sight', ko: 12, foreign: 76, kind: 'must' }, // 관광지
  { key: 'culture', ko: 14, foreign: 78, kind: 'must' }, // 문화시설 (박물관 · 미술관)
  { key: 'food', ko: 39, foreign: 82, kind: 'eat' }, // 음식점 (카페는 이름 · 분류로 따로 골라요)
  { key: 'shop', ko: 38, foreign: 79, kind: 'shop' }, // 쇼핑
  { key: 'festival', ko: 15, foreign: 85, kind: null }, // 축제 · 공연 · 행사 (앱 자리 정해지면 켜요)
  { key: 'leports', ko: 28, foreign: 75, kind: null }, // 레포츠
  { key: 'stay', ko: 32, foreign: 80, kind: null }, // 숙박
];
export const DEFAULT_TYPES = ['sight', 'culture', 'food', 'shop'];

/** 음식점 중 카페로 볼 이름 */
export const CAFE_WORDS = [/카페|커피|찻집|다방|베이커리|디저트/, /カフェ|コーヒー|珈琲|茶房|ベーカリー/i, /cafe|café|coffee|tea ?house|bakery|dessert/i];

/** 앱이 읽는 장소 태그 (recoPrep.ts PLACE_TAGS 와 같게) */
export const PLACE_TAGS = ['indoor', 'outdoor', 'seated', 'quiet', 'lively', 'locals', 'view', 'sunset', 'window', 'night'];

/** 앱 스탬프 그림 목록 (travel-places 안내와 같게) */
export const ARTS = 'art,bakery,bathhouse,bbq,beauty,book,burger,cablecar,chicken,church,coffee,conv,dessert,dutyfree,fashion,festival,hanbok,hanok,hansik,market,mart,mountain,museum,nightview,noodle,pagoda,palace,park,photo,ramen,rest,sea,seafood,show,soju,stew,street,streetfood,tower,variety'.split(',');

export const STAMP_COLOR = { must: '#2f6f9f', eat: '#cc3a1f', cafe: '#0b6e69', shop: '#a0307a', stay: '#6d5bb8' };

/** 같은 곳으로 볼 거리 (m) */
export const SAME_PLACE_M = 120;
