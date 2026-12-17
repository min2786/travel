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

/**
 * 도시마다 먼저 받을 이름난 곳 (공공데이터에는 인기순이 없어서 이름으로 먼저 골라요).
 * 괄호 · 대괄호 안을 뺀 공공데이터 이름과 같거나, 네 글자 이상 이름은 이 이름 + 띄어쓰기로 시작해도 골라요 (예: 명동교자 본점).
 * 같은 곳의 다른 이름은 여러 개 적어도 돼요. 서버에 이미 있는 그 도시 장소 이름도 함께 써요.
 */
export const FAMOUS = {
  seoul: [
    '경복궁', '창덕궁', '창경궁', '덕수궁', '종묘', '경희궁', '북촌한옥마을', '서촌', '인사동', '인사동 쌈지길', '쌈지길', '익선동', '익선동 한옥거리',
    '삼청동', '남산서울타워', 'N서울타워', 'YTN서울타워', '남산공원', '남산골한옥마을', '명동', '명동거리', '명동성당', '명동대성당', '청계천',
    '광화문광장', '청와대', '서울광장', '동대문디자인플라자', 'DDP', '낙산공원', '이화마을', '서울숲', '성수동', '홍대', '홍대거리', '연남동',
    '경의선숲길', '이태원', '여의도한강공원', '반포한강공원', '뚝섬한강공원', '서울로7017', '롯데월드타워', '서울스카이', '롯데월드', '롯데월드 어드벤처',
    '석촌호수', '봉은사', '코엑스', '별마당 도서관', '가로수길', '하늘공원', '월드컵공원', '63스퀘어', '63빌딩', '북한산국립공원', '북악스카이웨이',
    '국립중앙박물관', '국립민속박물관', '국립고궁박물관', '국립현대미술관 서울', '리움미술관', '전쟁기념관', '서대문형무소역사관', '서울역사박물관',
    '대한민국역사박물관', '세종문화회관', '예술의전당', '광장시장', '남대문시장', '동대문시장', '통인시장', '망원시장', '경동시장', '노량진수산시장',
    '가락시장', '방산시장', '더현대 서울', '스타필드 코엑스몰', '신세계백화점 본점', '롯데백화점 본점', '현대백화점 압구정본점', '고속터미널 지하상가',
    '올리브영 명동 플래그십', '토속촌삼계탕', '토속촌', '명동교자', '명동교자 본점', '진옥화할매원조닭한마리', '런던베이글뮤지엄', '어니언 안국',
  ],
  busan: [
    '해운대해수욕장', '광안리해수욕장', '광안대교', '감천문화마을', '해동용궁사', '태종대', '자갈치시장', '부산 자갈치시장', '국제시장', '부평깡통시장',
    'BIFF광장', '용두산공원', '부산타워', '흰여울문화마을', '해운대 블루라인파크', '송도해수욕장', '송도해상케이블카', '오륙도', '이기대', '동백섬',
    '누리마루 APEC하우스', '더베이101', '신세계 센텀시티', '영화의전당', '부산시립미술관', '범어사', '광복로', '서면', '전포카페거리', '해리단길',
  ],
  daegu: [
    '김광석다시그리기길', '서문시장', '동성로', '이월드', '83타워', '앞산공원', '수성못', '근대골목', '청라언덕', '계산성당', '대구근대역사관',
    '팔공산', '동화사', '약령시', '대구약령시', '방천시장', '칠성시장', '국립대구박물관', '대구미술관', '디아크',
  ],
  daejeon: [
    '성심당', '성심당 본점', '한밭수목원', '엑스포과학공원', '대전엑스포과학공원', '한빛탑', '국립중앙과학관', '대전시립미술관', '이응노미술관',
    '유성온천', '계족산', '장태산자연휴양림', '대청호', '소제동', '으능정이 문화의거리', '중앙시장', '대전 중앙시장', '뿌리공원', '오월드',
  ],
  gyeongju: [
    '불국사', '석굴암', '대릉원', '첨성대', '동궁과 월지', '월정교', '교촌마을', '경주 교촌마을', '황리단길', '국립경주박물관', '보문관광단지',
    '양동마을', '경주 양동마을', '분황사', '황룡사지', '오릉', '계림', '경주월드', '문무대왕릉', '감은사지', '골굴사',
  ],
};
