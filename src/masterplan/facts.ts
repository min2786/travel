/**
 * 자료에서 센 값 (민 2026-12-25 "다 올려").
 * 관리자 사이트의 규칙 값(DEFAULT_CONFIG)과 따로 둬요. 저장할 때 모르는 칸을 거절하기 때문이에요.
 */

/**
 * 장소의 한국어 이름(똑같아야 해요) → 여행 조사에서 실제로 머문 분 (민 2026-12-25 "문의할필요없이 해도된다고 · 진행해").
 * 이월드는 넣지 않아요. 조사대로 하루를 거의 다 쓰면 연인 여행의 99%에 들어가서, config.ts 의 반나절 규칙을 써요.
 */
export const STAY_PLACE: Record<string, number> = {
  황남빵: 20, 최영화빵: 20, '영도 흰여울해안터널': 20, 'BIFF 광장': 40, 보수동책방골목: 40, '초량 이바구길': 60,
  '김광석 다시그리기길': 52,
  김광석다시그리기길: 52,
  '근대골목 투어': 74,
  팔공산케이블카: 73,
  // 지나가며 보는 곳 (민 2026-12-26 "고치기": 돌담길에 103분, 광장에 143분씩 있었어요)
  '덕수궁 돌담길': 40,
  광화문광장: 40,
  서울광장: 30,
  '열린송현 녹지광장': 40,
  대림미술관: 80,
  해방촌마을: 50,
  '청와대 앞길': 35,
  숭례문: 30,
  에버랜드: 360, 화성행궁: 60, 지동시장: 40, 팔달문시장: 45, 나혜석거리: 35, 수원통닭거리: 30, // 하루를 보내는 놀이공원 (다른 곳과 묶여 3시간만 있었어요)
  한국민속촌: 180,
  '아침고요수목원': 110,
  청계천: 50,
  '경의선숲길 연남동 구간': 50,
  파피어프로스트: 30,
  아원공방: 30,
  통인시장: 50,
  '문화역 서울 284': 50,
  '하이커 그라운드': 60,
  '올리브영 명동 플래그십': 50,
  세종문화회관: 40,
  '케이스타로드(KstarROAD)': 35,
  // 작은 곳에 70~105분씩 있었어요 (채점 2026-12-26)
  쌈지길: 35,
  '흥인지문(동대문)': 25,
  '환구단(원구단)': 25,
  '광야 서울': 40,
  정동전망대: 35,
  서촌마을: 60,
  더한강: 55,
  디키디키: 60,
  // 105분씩 있었던 작은 곳 (채점 2026-12-26 넷째)
  조계사: 35,
  대각사: 25,
  사직단: 25,
  '청와대 사랑채': 45,
  서순라길: 45,
  정독도서관: 30,
  '세종마을 음식문화거리': 35,
  '익선동 한옥거리': 60,
  인사동: 60,
  삼청동거리: 50,
  탑골공원: 25,
  '압구정 로데오거리': 60,
  청담패션거리: 45,
  대학로: 60,
  '신사동 가로수길': 60,
  // 다섯째 채점: 성수·홍대는 70분만 보고 떠나고, 백화점은 두 시간씩 있었어요
  '성수동 카페거리': 95,
  홍대: 95,
  '롯데백화점 본점': 60,
  '신세계백화점 본점 더 리저브': 50,
  '현대아울렛 동대문점': 60,
  '장충동 족발 골목': 40,
  코엑스: 50,
  '스타필드 코엑스몰': 70,
  이태원포스트: 30,
};

/**
 * 오래 머무는 곳에 저절로 더 붙는 점수(weights.fillPerMin)를 얼마나 뺄지. 0 = 안 뺌, 1 = 모두 뺌.
 * 안 빼면 3시간짜리 놀이공원이 거의 모든 일정에 들어가요.
 */
export const FAIR_STAY = 0.7;

/**
 * 쉬는 날을 모르는 곳은 닫혀 있을 비율 × score 만큼 점수를 빼요.
 * rate: 쉬는 날이 적힌 우리 장소에서 센 요일별 닫는 비율 (일~토).
 * must 볼거리 · hall 전시관 · open 거리·공원처럼 늘 열린 곳
 */
export const REST_RISK: { score: number; rate: Record<string, number[]> } = {
  score: 10,
  rate: {
    must: [0.049, 0.229, 0.042, 0.01, 0.01, 0.007, 0.01],
    open: [0.018, 0.088, 0.006, 0, 0, 0, 0.006],
    hall: [0.152, 0.696, 0.051, 0.013, 0.013, 0.019, 0.057],
    shop: [0.123, 0.046, 0.031, 0.015, 0, 0.031, 0.077],
    eat: [0.215, 0.143, 0.063, 0.027, 0.013, 0.014, 0.071],
    cafe: [0.07, 0.088, 0.088, 0.088, 0.018, 0.018, 0.018],
  },
};

/** 식사 때(점심 11시 · 저녁 17시)까지 앞 장소에서 더 머물 수 있는 가장 긴 시간(분) · 그 1분당 감점 · 식당까지 이동 1분에 더 빼는 점수
 *  near 분을 넘게 가는 식당은 넘은 1분마다 overPerMin 점을 더 빼요 (민 2026-12-26 "줄이기": 맛집을 고르면 30분 넘게 가는 밥집이 12%였어요) */
export const MEAL_NEAR = { linger: 45, idlePerMin: 0.04, eatPerMin: 0.12, near: 25, overPerMin: 0.1 };

/** 식사 때까지 앞 장소에서 더 머무는 시간의 한도: 원래 시간의 ratio 배까지 · 다 합쳐 top 분까지 (원래 오래 머무는 곳도 least 분은 더). 머무는 시간을 따로 정해 둔 작은 곳(small 분 이하)은 smallRatio 배까지만 */
export const STAY_MORE = { ratio: 0.45, top: 100, least: 20, small: 60, smallRatio: 0.35, slow: 1.2 };

/**
 * 처음 온 사람이 빠뜨리면 서운한 곳. 그 도시에 days 일 이상 있으면 full 을 더해요 (민 2026-12-26 "고치기").
 * short 일까지의 짧은 여행은 FIRST 에 있는 곳을 more 배로 봐서 먼저 넣어요
 */
/** 여러 도시를 도느라 서울에 며칠만 있을 때 경복궁(쉬는 날이면 창덕궁)을 더 챙기는 점수 */
export const FEW_DAYS = 24;
/** 하루 이틀만 들르는 도시에서 꼭 한 번은 볼 곳 (부산에 가서 바다를 못 보는 일이 많았어요) */
export const FEW_SEE: Record<string, Record<string, number>> = { busan: { 'bs-gwangalli': 11 } };
export const LANDMARK = { days: 2, full: 5, short: 3, more: 1.8, note: '처음 오면 꼭 가는 곳' };
/** 도시 → 장소 → 위 점수에 곱하는 값 (서울타워는 산 위라 이동 점수에서 많이 깎여서 더 줘요) */
export const LANDMARKS: Record<string, Record<string, number>> = {
  // 경복궁 · 명동 · 남산 서울타워 · 북촌 · 홍대 · 광장시장 · 성수
  seoul: { 'se-gyeongbokgung': 1.6, 'sk-264311': 1, 'se-seoultower': 2.5, 'se-bukchon': 1.4, 'kto-781031': 1, 'se-gwangjangmarket': 1.9, 'sk-2930901': 1.2 },
  // 해운대 · 광안리 · 감천문화마을 · 자갈치시장 · 흰여울문화마을 · 블루라인파크 · 해동용궁사
  busan: { 'kto-126081': 2.4, 'bs-gwangalli': 2.6, 'bs-gamcheon': 2.8, 'bs-jagalchi': 1.6, 'kto-2684712': 1.4, 'bs-blueline': 1.6, 'bs-yonggungsa': 1.8 },
  // 불국사 · 동궁과 월지 · 대릉원 · 첨성대 · 황리단길
  gyeongju: { 'gj-bulguksa': 2.4, 'gj-donggung-wolji': 2.6, 'gj-daereungwon': 2.2, 'kto-126207': 1, 'kto-2658227': 1 },
  // 서문시장 · 근대골목 · 김광석길 · 동성로 · 앞산전망대
  daegu: { seomun: 2.4, kundae: 2, 'kto-1871383': 1.4, 'kto-2599899': 1.4, apsan: 2.2 },
  // 성산일출봉 · 협재해수욕장 · 오설록 티뮤지엄 · 천지연폭포 · 섭지코지 · 비자림 · 동문시장 (섬이 넓어서 멀리 있는 곳일수록 더 줘야 하루가 시내에만 머물지 않아요)
  jeju: { 'kj-126435': 4.5, 'kj-127490': 4, 'kj-2660802': 3, 'kj-126438': 3.5, 'kj-127813': 2, 'kj-126472': 2, 'kj-1013246': 1.2 },
  // 수원 화성 · 화성행궁 · 한국민속촌 · 에버랜드 · 헤이리 · 임진각 · 아침고요수목원
  gyeonggi: { 'kg-125555': 1.6, 'kg-129437': 1.4, 'kg-125578': 2, 'kg-127797': 2.4, 'kg-128168': 2.4, 'kg-127548': 1.4, 'kg-126668': 2.4 },
};

/** 대표 명소가 그날 쉬면(공사 휴관 등) 대신 챙길 곳 → LANDMARKS 처럼 곱하는 값 (서울타워 전망대는 2027년 1~3월 휴관) */
export const STAND_IN: Record<string, Record<string, number>> = { 'se-gyeongbokgung': { 'se-changdeokgung': 3.4, 'kto-126509': 1 }, 'se-seoultower': { 'kto-2492348': 2.6, 'sv-24679': 0.8, 'kto-129501': 0.6 } };

/** 비슷한 곳: 여행 안에서 free 곳까지는 그대로, 넘으면 넘은 수 × cut 을 빼요 (like 를 골랐으면 free 가 하나 늘어요) */
export const THEMES: { ko: string; re: RegExp; not?: RegExp; free: number; cut: number; like?: string }[] = [
  { ko: '궁궐', re: /(^|[^아])궁( |$)|종묘/, not: /박물관|미술관/, free: 2, cut: 5 },
  { ko: '한강', re: /한강/, not: /라면/, free: 1, cut: 5, like: 'nature' },
  { ko: '전시', re: /박물관|미술관|기념관|전시관/, free: 1, cut: 4 },
  { ko: '공원', re: /공원|숲( |$|길)/, free: 2, cut: 3, like: 'nature' },
  { ko: '시장', re: /시장( |$)/, free: 2, cut: 3, like: 'market' },
  { ko: '백화점·쇼핑몰', re: /백화점|아울렛|두타몰|롯데월드몰|스타필드|IFC|센트럴시티|더현대|쇼핑몰/, free: 1, cut: 4 },
  { ko: '산·성곽', re: /한양도성(?!박물관)|북악산|^인왕산$|안산 자락길|아차산/, free: 1, cut: 10 },
];
/** 야경을 고른 사람은 밤에 이만큼(분) 더 늦게까지 */
export const NIGHT_LATE = 45;

/** 좋아한다고 고른 것(야경·자연·K-POP·시장) → 장소 태그. 이 여행에 아직 없으면 그 태그가 있는 곳에 점수를 더해요 */
export const WANT_TAG: Record<string, string> = { night: 'night', nature: 'nature', kpop: 'kpop', market: 'market' };
export const WANT = { score: 8, dayNight: 6 };
/** 예산 답: 가격(원)이 이 값까지면 그 점수 (0 아끼면서 · 2 여기선 써요). 가격을 모르면 0점 */
export const BUDGET: Record<number, [number, number][]> = {
  0: [[10000, 4], [15000, 1], [20000, -2], [30000, -5], [Infinity, -9]],
  2: [[10000, -2], [20000, 0], [30000, 2], [Infinity, 4]],
};

/** 식당으로 적혀 있지만 카페·빵집·떡집인 곳: 설명 첫 문장이 이렇게 끝나면 끼니로 치지 않고 카페로 봐요 */
export const SNACK_PLACE = /(카페|빵집|제과점|(?<!빈대)떡집|찻집|다방|디저트 가게|디저트 전문점|호떡집|호떡을 구워 온 가게|아이스크림 가게|베이커리)(예요|이에요|로,|로 |입니다)/;
/** 이름만 봐도 간식인 집 (첫날 저녁이 토스트 가게였어요) */
export const SNACK_NAME = /토스트|호떡/;
/** 끼니가 되는 곳이라는 말이 있으면 그대로 식당이에요 */
export const MEAL_PLACE = /식당|레스토랑|한식|정식|밥|국수|면 |고기|구이|파스타|피자|스테이크|브런치|분식|김밥|샐러드|닭|덮밥|돈가스|버거|칵테일/;

/** 영업시간이 적혀 있지 않은 시장은 이 시간에만 가요 (일정에 영업시간으로 보여 주지는 않아요) */
/** 시간이 안 적힌 공연장: 낮 공연부터 밤 공연까지로 어림해요 (화면에는 안 보내요) */
export const SHOW_GUESS = { open: 840, close: 1290 };
export const MARKET_GUESS = { open: 540, close: 1080 };
/** 앞날에 간 동네(km 안)를 또 가면 빼는 점수. 숙소 둘레(hotelKm)는 빼지 않아요 */
export const AGAIN = { score: 3, km: 0.8, hotelKm: 2.5 };

/** 날마다 갈 동네를 먼저 정했을 때: 오늘 동네에 더하는 점수 · 뒷날에 갈 동네를 오늘 가면 빼는 점수 */
export const ZONE_SCORE = { own: 3, hold: 5 };

/**
 * 이동이 얼마나 불편한지 (민 2026-12-25 "반경이 가까워도 교통이 불편하면 좋지않고 반경이 좀 멀어도 교통이 편리하면 좋아").
 * 걸리는 시간에 더해서 "느끼는 시간"(분)으로 셈해요. 일정의 시각에는 넣지 않고 점수에만 써요.
 * change: 한 번 갈아탈 때 · walk: walkFree 분을 넘겨 걷는 1분마다 · crowd: 열차가 seat(자리가 다 차는 혼잡도 %)를 넘는 1%마다 타는 시간에 곱하는 값 · bus: 버스를 탈 때
 */
export const EASE = { on: 1, change: 9, walk: 0.75, walkFree: 8, crowd: 0.01, seat: 34, bus: 3 };

/**
 * 저녁을 먹기 좋은 시각은 정해 두지 않고 그날에 맞춰요 (민 2026-12-25 "유기적으로 범위를 정해서").
 * 점심을 마치고 after 분 뒤 (from ~ to 사이, 점심을 모르면 at) + 여행·날마다 0~spread 분. 그보다 이르면 1분마다 perMin 을 빼요.
 * near · reach: K-Pick 이 코앞이면 near 분까지 일러도 괜찮고, 멀어질수록 줄어서 reach 분 거리부터는 봐주지 않아요
 */
export const DINNER = { at: 1080, perMin: 0.12, max: 99, leave: 90, after: 360, from: 1020, to: 1125, spread: 30, near: 45, reach: 20 };

/** 이름만 다른 같은 곳 (한 여행에 하나만 넣어요) */
export const SAME_PLACE: string[][] = [["se-seoultower", "sv-35015"], ["bs-bustower", "bv-368"], ["kto-754052", "sv-1136"], ["kto-1590323", "nf-111"], ["kto-2703807", "n-sunset"], ["gj-hwangnam-bread", "gj-sb-012"], ["sk-264311", "hot-seoul-1994"], ["kto-129501", "nf-015"], ["kto-264353", "kto-128553"], ["kgs", "kto-1871383"], ["kto-1019271", "kto-229901", "sv-24663"], ["kto-2492348", "kto-2900115", "sv-21278", "sv-44180"], ["kto-126490", "sv-1853"], ["sv-15338", "sv-4037"], ["kto-130275", "sv-846"], ["bv-2551", "kto-128290"], ["kto-129166", "kto-3006865"], ["gj-national-museum", "kto-3022997"], ["se-seoultower", "sv-36", "kto-126485"], ["kto-128627", "n-83"], ["sk-2900483", "sv-50154"], ["kto-2611146", "n-apcafe"]];

/**
 * 역사를 고른 사람에게 더하는 국립박물관 (민 2026-12-28 "역사를 좋아하는 사람에게 국립박물관은 좋은점수를 주고").
 * 덜 알려진 곳이라 빼는 점수도 이 사람에게는 안 빼요. 항공·기상·산악·국악처럼 역사가 아닌 국립박물관은 넣지 않아요
 */
export const HISTORY_MUSEUM: { score: number; ids: string[] } = {
  score: 14,
  ids: ['sv-433', 'kto-129811', 'kto-2608977', 'gj-national-museum', 'kto-130132', 'kj-130461', 'kg-2738515'],
};
/** 시장을 고른 사람에게 장날인 오일장에 더하는 점수 */
export const FAIR_BONUS = 14;
/**
 * 반나절을 통째로 쓰는 코스 (민 2026-12-28 "우도와 dmz는 반나절코스로"). 한 번 여행에 한 번, 온전한 하루에만 넣어요.
 * stay: 오가는 배·버스와 섬 안 점심까지 더한 분 · from~last: 떠날 수 있는 시각 · close: 이때까지 돌아와요 (배 시간이 철마다 달라서 겨울 막배보다 넉넉하게)
 * days: 그 도시에 이만큼 있으면 · like/likeDays: 이 취향이면 더 짧아도 · score: 그날 더하는 점수 · dry: 비가 많이 오는 날에는 안 가요
 */
export const HALF_DAY: Record<string, { stay: number; from: number; last: number; close: number; days: number; like?: string; likeDays?: number; score: number; dry?: boolean }> = {
  'kj-udo-half': { stay: 270, from: 540, last: 750, close: 1020, days: 4, like: 'nature', likeDays: 3, score: 50, dry: true },
  'kg-dmz-half': { stay: 210, from: 560, last: 840, close: 1060, days: 1, score: 45 },
};

/** 그 철에만 볼 것이 있는 곳 [첫날, 끝날] (월*100+일). 이 밖의 날짜에는 넣지 않아요 */
export const SEASON_ONLY: Record<string, [number, number]> = {
  'kto-2756689': [920, 1115], // 경주 핑크뮬리
  'kto-2756694': [325, 412], // 흥무로 벚꽃길
  'kto-2763875': [401, 1031], // 반포 달빛무지개분수 (겨울에는 쉬어요)
};

// ---- 여행자가 기대하는 것 (민 2026-12-26: 방문자 채점 4점까지 "수정하고 돌리고를 반복해")

/** 짧은 여행에서 먼저 볼 대표 명소 */
export const FIRST: Record<string, string[]> = { seoul: ['se-gyeongbokgung', 'sk-264311', 'se-seoultower', 'se-bukchon'], jeju: ['kj-126435', 'kj-1013246'], gyeonggi: ['kg-125555', 'kg-129437'] };
/** 고른 취향 → 그 취향이면 기대하는 곳에 더하는 점수 */
export const LIKE_PLACES: Record<string, Record<string, Record<string, number>>> = {
  seoul: {
    shop: { 'sk-264311': 2, 'sk-2930901': 3, 'se-oliveyoung-myeongdong': 4, 'se-thehyundai-seoul': 3, 'kto-781031': 2 },
    sight: { 'se-gyeongbokgung': 4, 'se-bukchon': 1, 'se-changdeokgung': 4 },
    night: { 'se-seoultower': 3, 'sw-8': 1, 'kto-2492348': 2 },
    kpop: { 'sk-2834048': 6, 'nf-001': 4, 'sk-2988778': 8, 'sv-50154': 2 },
    market: { 'se-gwangjangmarket': 4, 'kto-132180': 5, 'kto-2499807': 5, 'kto-1590323': 1 },
    nature: { 'kto-128611': 3, 'kto-754052': 2, 'kto-1059479': 1 },
  },
  // 경기 (2026-12-27 채점: 시장·야경·자연·한류를 골랐는데 바로 옆의 그곳이 빠졌어요)
  gyeonggi: {
    market: { 'kg-2752650': 9, 'kg-1177952': 5, 'kg-2752971': 5 }, // 팔달문·못골·지동시장
    shop: { 'kg-1238580': 4, 'kg-690557': 4, 'kg-3033047': 3 },
    sight: { 'kg-125555': 3, 'kg-129437': 2, 'kg-127548': 3, 'kg-125578': 2, 'kg-1624958': 2 },
    nature: { 'kg-128918': 4, 'kg-407051': 3, 'kg-126668': 5, 'kg-1624958': 4, 'kg-2613658': 3 },
    night: { 'kg-2613658': 5 }, // 방화수류정 (밤에 불을 켜요)
    cafe: { 'kg-3033047': 4, 'kg-128168': 3, 'hot-paju-062': 3 },
    kpop: { 'kg-3033047': 5, 'kg-129437': 3, 'kg-125578': 4, 'kg-2661408': 5, 'kg-604009': 5 }, // 드라마 촬영지로 이름난 곳
  },
};
/** 지나가며 보는 곳: 이것만 보고 옆의 궁궐은 안 들르는 일이 많아서 빼는 점수 */
export const PASS_BY: Record<string, number> = { 광화문광장: 2.5, '덕수궁 돌담길': 2.5, '청와대 앞길': 2.5, '열린송현 녹지광장': 2.5, '장충동 족발 골목': 12 };

/** 메뉴 묶음(menus.ts · placeTags.ts 의 번호) → 처음 온 여행자가 기대하는 만큼 더하거나 빼는 점수 */
export const TOUR_MENU: Record<number, number> = {
  14: -1, 16: 4, 26: 4, 6: 3, 25: 2, 7: 2, 27: 2, 11: 1, 22: 1, 28: 1,
  2: -1, 3: -2, 10: -1, 9: -3, 15: -7, 18: -8, 20: -8, 4: -8, 30: -8, 21: -1, 13: -3, 29: -4, 1: -4,
};
/** 처음 온 여행자에게 어려운 음식 (이름 · 메뉴 · 설명에 있으면) */
export const HARD_FOOD = { re: /추어탕|미꾸라지|곰장어|꼼장어|장어|복국|복집|복매운|복지리|선[지짓]|양곰탕|내장탕|대구탕|홍어|보신|죽집|죽 전문|죽을 파는|팥죽|동태|북[어엇]국|북어해장국|횟집|순대 전문/, score: 9 };
/** 겨울에 밋밋한 찬 음식 */
export const WINTER_COLD = { re: /냉면|면옥|빙수|콩국수/, score: 4 };
/** 시장에서 먹고 바로 식사 (또는 식사 바로 뒤에 먹는 시장)일 때 빼는 점수.
 *  liked: 시장을 고른 사람은 이만큼만 · gap: 먹는 시장과 식사가 이 분보다 가까우면 · meals: 점심과 저녁이 이 분보다 가까우면 모자란 1분마다 mealPer */
export const EAT_MARKET = { re: /^(광장|통인|망원|남대문|경동|서문|칠성|부평깡통|국제|자갈치|중앙)시장/, score: 32, liked: 26, gap: 120, meals: 240, mealPer: 0.14 };

/** 그 시각이 아니면 볼 것이 적은 곳 [이 시각 전에 떠나면, 이 시각 뒤에 도착하면] · 빼는 점수는 OFF_HOUR.score */
export const GOOD_HOURS: Record<string, [number?, number?, number?]> = {
  'sk-264311': [780, undefined, 14], // 명동 (노점과 거리는 오후부터)
  'kto-2492348': [990, undefined, 50], // 서울스카이는 해 질 무렵부터
  'gj-donggung-wolji': [1050, undefined, 40], // 동궁과 월지는 불이 켜질 무렵
  'bs-gwangalli': [930, undefined, 14], // 광안리는 다리에 불이 켜질 무렵이 좋아요
  'kto-2350092': [1050, undefined, 16], // 더베이101 은 건너편 야경
  'bs-bustower': [960, undefined, 6],
  'bs-gamcheon': [undefined, 1050, 18], // 감천문화마을은 어두워지면 가게가 닫아요
  'gj-bulguksa': [undefined, 1010, 14], // 불국사는 입장이 오후 5시까지
  'bv-272': [undefined, 1050, 20], // 보수동책방골목
  'kto-1613870': [undefined, 1020, 12], // 청라언덕 선교사 주택
  'kto-1835746': [840, undefined, 14], // 평화시장 닭똥집 골목
  'kto-126533': [undefined, 1020, 10], // 청와대 앞길
  'sw-8': [990, undefined, 12], // 청계천은 불이 켜질 무렵
  'kto-129501': [990, undefined, 22], // 낙산공원은 노을과 야경
  'hot-seoul-1994': [900, undefined, 22], // 명동 야시장 (노점은 오후부터)
  'sv-35015': [990, undefined, 15], // 남산케이블카도 야경
  'sk-126701': [990, undefined, 15], // 한강유람선
  'sk-3487744': [990, undefined, 15], // 서울달
  'se-seoultower': [1020, undefined, 45], // 서울타워는 해가 진 뒤
  'sv-50161': [1080], // 을지로 노가리 골목
  'kto-781031': [900, undefined, 44], // 홍대
  'kto-2650046': [750, undefined, 14], // 익선동
  'kto-987720': [750, undefined, 12], // 가로수길
  'kto-128553': [660], // 쌈지길
  'st-028': [750, undefined, 16], // 연남동은 가게가 정오 무렵 열어요
  'sk-2930901': [750, 1080, 20], // 성수동 카페거리
  'se-gwangjangmarket': [680, undefined, 10], // 광장시장은 점심으로
  'kto-1590323': [undefined, 1020], // 통인시장
  'kto-2499807': [undefined, 1110], // 망원시장
  'sk-2761544': [undefined, 1050], // 해방촌마을
  // 경기: 어두워지면 볼 것이 없는 곳과 불이 켜져야 좋은 곳
  'kg-2745995': [undefined, 1020, 16], // 행궁동 벽화마을
  'kg-560481': [undefined, 1020, 16], // 파주 출판도시
  'kg-129516': [undefined, 990, 20], // 수종사 (산 중턱)
  'kg-2602619': [undefined, 1050, 16], // 물의 정원
  'kg-128918': [undefined, 1050, 14], // 두물머리
  'kg-128168': [undefined, 1050, 14], // 헤이리 예술마을은 가게가 일찍 닫아요
  'kg-1624958': [undefined, 1020, 14], // 남한산성 수어장대
  'kg-2763775': [undefined, 1020, 14], // 이천 예스파크
  'kg-2613664': [690, undefined, 14], // 수원통닭거리
  'kg-2613658': [1020, undefined, 10], // 방화수류정은 불이 켜질 무렵
};
/** score: 위 시각을 벗어날 때 · dark: 야경 태그가 없는 바깥 볼거리를 해가 진 뒤에 갈 때 · winter: 12~2월의 공원 · river: 12~2월의 한강 · early: 겨울 공원은 해 지기 이만큼(분) 전에는 도착해야 · nightOnly: 하루를 다 쓰는 날에 밤에 볼 곳(NIGHT_ONLY)을 낮에 갈 때 */
/** 점심때 가면 끼니로 치는 시장 (남대문·망원은 앉아 먹을 곳을 따로 찾아야 해서 빼요) */
export const LUNCH_MARKET = /^(광장|통인)시장/;
/**
 * 서울에서 이틀 넘게 있으면 전망은 한 번 보게 (남산타워가 쉬는 1~3월에는 서울스카이나 서울달로).
 * night: 저녁 뒤에 갈 때 더하는 점수 · day: 낮 일정에서 · like: 야경을 골랐으면 더 · far: 이만큼(분) 더 멀어도 · near: 야경을 안 골랐으면 far 대신 이만큼 · km·other: 숙소가 남산에서 이만큼 안이고 남산타워가 여는 날이 남았으면 다른 전망은 이만큼만 · dark: 야경을 골랐으면 이 시각까지는 머물게 · last: 떠나기 전날까지 못 봤으면 낮에라도 더
 */
export const VIEW: { at: Record<string, string[]>; night: number; day: number; like: number; far: number; last: number; km: number; other: number; near: number; dark: number } = { at: { seoul: ['se-seoultower', 'kto-2492348', 'sk-3487744'] }, night: 9, day: 4, like: 15, far: 20, last: 9, km: 6.5, other: 0.25, near: 4, dark: 1060 };
export const NIGHT_ONLY = ['se-seoultower'];
export const OFF_HOUR = { score: 5, dark: 9, winter: 11, cold: 16, river: 15, early: 70, nightOnly: 60, warmFrom: 930 };

/**
 * 해가 지면 도착하지 않는 곳: 불빛 없는 바닷가 · 오름 · 숲 (cities 에서만. 다른 도시는 '실내·야외' 자료와 야경 태그로 봐요).
 * lit = 밤에도 불이 켜지거나 여는 곳 · deep = 숲과 오름은 돌아 나올 길이 어두워서 early 분 먼저
 */
export const DARK_NATURE = {
  cities: ['jeju'],
  re: /해변|해수욕장|해안|바닷길|둘레길|산책로|오름|수목원|숲|곶자왈|휴양림|주상절리|폭포|코지|등대|봉$|산$|포구$|습지|목장|분화구|군락|계곡|외돌개|박수기정|알작지|소천지|청굴물|창꼼|쇠소깍|돌염전|논짓물|신비의도로|혼인지|동백포레스트/,
  lit: /천지연폭포|야시장|새연교|새섬|용두암|용연/,
  deep: /오름|수목원|숲|곶자왈|휴양림|둘레길|산$|봉$|습지|분화구/,
  early: 30,
};

/** 왔던 동네(km 안)로 min 분 넘게 걸려 되돌아가면 빼는 점수 */
export const TURN_BACK = { km: 1.6, min: 12, score: 8 };
/** 한 번에 leg 분 넘게 가면 넘은 1분마다, 하루 이동이 day 분을 넘으면 넘은 1분마다 더 빼는 점수 */
/** 볼거리가 넓게 흩어진 곳: 이동 1분마다 빼는 점수에 곱하는 값 · 긴 이동(legPer)과 하루 이동(dayPer)에서 더 빼는 점수 */
export const WIDE = { cities: ['jeju', 'gyeonggi', 'gyeongju'], travel: 0.5, legPer: 0.04, dayPer: 0.1 };
/** 하루 이동을 숙소로 돌아가는 길까지 더해서 free 분을 넘으면 1분마다 per 를 빼요 · night: 저녁 뒤 한 곳을 더해 이만큼을 넘으면 안 가요 (야경을 골랐으면 nightLike) */
export const HOME_MOVE = { free: 110, per: 0.4, night: 150, nightLike: 190 };
/** 저녁 늦게(from 뒤) 카페·가게 하나 보러 min 분 넘게 가지 않아요 */
export const LATE_SHOP = { from: 1170, min: 15 };
/** 짐을 든 채로 한 곳 넘게 다니면 한 곳마다 더 빼는 점수 (숙소에 맡겼다 찾는 쪽으로) */
export const CARRY_STOP = 16;
export const FAR_MOVE = { leg: 30, legPer: 0.35, day: 75, dayPer: 1.2 };
/** 밤에 도착한 첫날: 이 시각(분) 뒤에 시작하면 저녁 식사와 마치는 시각을 늦춰요 · far: 이동 감점을 이만큼 곱해 숙소 가까이에서 */
export const LATE_FIRST = { from: 1110, dinner: 1290, end: 1360, stops: 2, far: 2.5 };

/** 숙소에서 km 안이면 더하는 점수 (잠실에 묵는데 석촌호수가 빠졌어요) */
export const HOTEL_SIGHTS: { km: number; at: Record<string, number> } = { km: 1.5, at: { 'kto-754052': 7 } };

/** 여행이 끝나 가는데 아직 못 본 대표 명소: 그 도시에 남은 날(오늘까지)이 이만큼이면 더하는 점수 */
export const CATCH_UP: Record<number, number> = { 3: 10, 2: 16, 1: 16 };
/** 하루만 들러도 대표 명소를 챙기는 도시 (서울은 이틀부터) */
export const LANDMARK_ONE = ['busan', 'gyeongju', 'daegu'];
export const MUST_SEE: Record<string, string[]> = { busan: ['bs-gamcheon', 'kto-126081', 'bs-gwangalli'], gyeongju: ['gj-bulguksa', 'gj-daereungwon', 'gj-donggung-wolji'], daegu: ['seomun', 'kundae'], seoul: ['se-gyeongbokgung', 'sk-264311', 'se-seoultower', 'se-bukchon', 'se-gwangjangmarket'] };
/**
 * 처음 온 여행자가 일부러 갈 곳은 아닌 곳에서 빼는 점수 (채점에서 되풀이해 나온 곳).
 * unless: 이 취향을 골랐거나 이런 일행이면 빼지 않아요
 */
export const SIDE_PLACES: Record<string, { cut: number; unless?: string }> = {
  // 부산·대구에서 대표 명소 자리를 차지하던 곳
  스파크랜드: { cut: 10 }, '롯데백화점 부산본점': { cut: 8, unless: 'shop' }, '유니클로 신세계백화점 대구점': { cut: 12 }, '바운스 트램폴린파크 동대구신세계백화점센터': { cut: 8, unless: 'family' }, 봉산문화거리: { cut: 5 }, '명동 황금사우나': { cut: 9 }, '동해도 광화문': { cut: 6 }, 미진분식: { cut: 6 }, 명동부산집: { cut: 9 }, 대백프라자갤러리: { cut: 9 }, 이티비티샵: { cut: 6 }, 승진완구: { cut: 9, unless: 'family' }, 명란브랜드연구소: { cut: 6 }, '부산 영화의 거리': { cut: 5 }, '영도 흰여울해안터널': { cut: 4 }, '해운대 관광특구': { cut: 6 }, '대구 아쿠아리움': { cut: 9, unless: 'family' }, '부산 차이나타운': { cut: 6 }, '168계단': { cut: 6 }, 전포공구길: { cut: 7 }, 보수동책방골목: { cut: 5 }, 민락어민활어직판장: { cut: 6 }, 더폴락: { cut: 8 }, 방천시장: { cut: 5 },
  // 여럿이 가는 코스·모임 집
  '롯데월드 아쿠아리움': { cut: 8, unless: 'family' },
  설가온: { cut: 5, unless: 'family' }, 일품당프리미엄: { cut: 5, unless: 'family' },
  파피어프로스트: { cut: 9 }, 아원공방: { cut: 5 }, 심산기념문화센터: { cut: 6 }, '서울 중앙시장': { cut: 4 }, 부암동: { cut: 3 }, 서울풍물시장: { cut: 5 }, 세계장신구박물관: { cut: 8 }, 배재학당역사박물관: { cut: 5 }, 한양도성박물관: { cut: 5 },
  서울역사박물관: { cut: 3 }, 경희궁: { cut: 3 }, '국립중앙박물관 어린이박물관': { cut: 5, unless: 'family' }, '하늘공원 메타세쿼이아 숲길': { cut: 5 },
  난지한강공원: { cut: 5 }, 망원한강공원: { cut: 3 }, 뚝섬한강공원: { cut: 4 }, '동대문 종합시장': { cut: 4 }, 대림미술관: { cut: 6 }, 디키디키: { cut: 9 },
  피규어뮤지엄W: { cut: 8, unless: 'family' }, 문래창작촌: { cut: 8 }, '동대문 문구완구거리': { cut: 8 }, 코엑스: { cut: 10 }, 탑골공원: { cut: 6 }, 대한민국역사박물관: { cut: 4 }, 예술의전당: { cut: 6 }, '청와대 사랑채': { cut: 5 }, '압구정 로데오거리': { cut: 4, unless: 'shop' }, 청담패션거리: { cut: 5 }, '스타필드 코엑스몰': { cut: 3, unless: 'shop' }, 숭례문: { cut: 3 }, 정동전망대: { cut: 3 }, 대학로: { cut: 4 }, 남산공원: { cut: 4 }, 서울달: { cut: 3 },
  먼데이에디션: { cut: 8 }, 떡박물관: { cut: 5 }, 블루스퀘어: { cut: 8 }, '코엑스아티움 우리은행홀': { cut: 12 }, '성수동 수제화 거리': { cut: 5 }, '칼린 홍대직영점': { cut: 8 }, 롯데월드몰: { cut: 3, unless: 'shop' },
  서강팔경: { cut: 6 }, 명동충무김밥: { cut: 6 }, 깔리: { cut: 5 }, 왕짱구식당: { cut: 5 }, 문어본가: { cut: 4 }, 유진식당: { cut: 4 },
  '종로 귀금속 거리': { cut: 6 }, 국제선센터: { cut: 6 }, '이화여자대학교 박물관': { cut: 5 }, '덕수궁 중명전': { cut: 4 }, '문화역 서울 284': { cut: 3 }, 'RSG 성수': { cut: 8 }, '무신사 킥스 성수': { cut: 3 }, 남산예장공원: { cut: 4 }, 세종문화회관: { cut: 5 }, 서울어린이대공원: { cut: 5, unless: 'family' }, 용산가족공원: { cut: 5 }, 해방촌마을: { cut: 2 }, '현대아울렛 동대문점': { cut: 8 },
  커먼그라운드: { cut: 4 }, 서울레코드: { cut: 9 }, 빈티지유니버스: { cut: 8 }, '서울도서관 (옛 서울시청사)': { cut: 8 }, 구하산방: { cut: 9 }, 풍월당: { cut: 9 }, 이태원포스트: { cut: 8 }, 세운상가: { cut: 6 }, 쿠에른: { cut: 7 }, 로우클래식: { cut: 8 }, "위안부 '기억의 터'": { cut: 8 }, 서울상상나라: { cut: 4, unless: 'family' }, 마로니에공원: { cut: 6 }, '키스 서울': { cut: 3, unless: 'shop' }, '무신사 메가스토어 성수': { cut: 2, unless: 'shop' },
  '롯데백화점 본점': { cut: 6, unless: 'shop' }, '신세계백화점 본점 더 리저브': { cut: 9 }, '현대백화점 압구정본점': { cut: 4 }, 두타몰: { cut: 3 }, 센트럴시티: { cut: 4 }, '서울스카이 롯데백화점 잠실 에비뉴엘점': { cut: 4 },
  '케이팝 스퀘어 홍대': { cut: 8, unless: 'kpop' }, 'AK PLAZA 홍대': { cut: 7, unless: 'kpop' }, '광야 서울': { cut: 5, unless: 'kpop' }, '케이스타로드(KstarROAD)': { cut: 4, unless: 'kpop' },
};
/** 여행마다 다르게(weights.vary)를 카페·쇼핑에는 이만큼만 (다 쓰면 약한 가게가 뽑혀요) */
export const VARY_LESS = 0.5;

/**
 * 고른 취향마다 이 여행에 몇 곳을 채울지 (민 2026-12-26 "취향 덜 담기는 것부터 고치고").
 * 전에는 한 곳만 들어가면 다 담은 것으로 쳐서, 시장을 골라도 광장시장 하나로 끝났어요.
 * goal: [이틀까지, 나흘까지, 닷새부터] · first: 아직 한 곳도 없을 때 · more: 채우는 중 · rush: 남은 날이 모자랄 때 더
 */
export const LIKE_GOAL: { goal: Record<string, [number, number, number]>; first: number; cafeDay: number; more: number; rush: number } = {
  goal: { market: [1, 2, 3], nature: [1, 2, 3], kpop: [1, 2, 3], shop: [2, 3, 4], night: [1, 2, 3], sight: [1, 3, 4], cafe: [1, 2, 3], food: [1, 1, 2] },
  first: 14,
  /** 카페를 고르면 날마다 한 곳은 들어가게 카페 점수에 더해요 */
  cafeDay: 11,
  more: 9,
  rush: 5,
};
/** 그 취향을 골랐을 때 "담았다"고 느낄 곳 (청계천·남산타워는 자연으로 치지 않아요) */
/** 안내 자료(guide)로 LIKE_HITS 를 넓히는 취향 */
export const HIT_MORE = ['kpop', 'market', 'nature'];
/** 안내 자료에는 그 취향이 적혀 있지만, 이것만으로는 취향을 채웠다고 하기 어려운 곳 (홍대 거리·서점·캐릭터 가게, 도심 광장·돌담길·궁궐) */
export const HIT_NOT: Record<string, string[]> = {
  kpop: ['sk-2900483', 'kto-781031', 'nf-006', 'nf-051', 'nf-069', 'nf-050'],
  nature: ['sk-3056152', 'se-changdeokgung', 'kto-126511', 'kto-126533', 'kto-129186', 'sv-2161'],
};
export const LIKE_HITS: Record<string, Record<string, string[]>> = {
  seoul: {
    market: ['se-gwangjangmarket', 'kto-132180', 'kto-2499807', 'kto-1590323'],
    nature: ['kto-128611', 'kto-754052', 'kto-1059479', 'kto-2763875', 'sv-2139', 'kto-129501', 'sv-379', 'sv-3833'],
    kpop: ['sk-2834048', 'sk-2988778', 'nf-001', 'sv-50154', 'sk-3074805'],
    shop: ['sk-264311', 'se-oliveyoung-myeongdong', 'sk-2930901', 'kto-781031', 'se-thehyundai-seoul'],
    night: ['se-seoultower', 'kto-2492348', 'kto-2763875', 'sw-8', 'sk-3487744', 'sk-126701', 'kto-1059479'],
    sight: ['se-gyeongbokgung', 'se-changdeokgung', 'se-bukchon', 'kto-126511', 'kto-126509', 'kto-264353', 'kto-126510', 'kto-126747', 'sv-433'],
    cafe: ['sk-2930901', 'st-028', 'kto-2650046'],
    food: ['se-gwangjangmarket', 'kto-2499807'],
  },
};
/** 고르지 않은 취향의 곳에서 빼는 점수 · 머무는 시간 한도 (맛집 여행에 박물관 126분, K-POP 을 안 골랐는데 하이커 98분) */
export const OFF_LIKE = { museum: 4, museumStay: 70, kpop: 4, odd: 14 };
/** 볼거리·쇼핑으로 나오지만 여행자가 들를 곳은 아닌 가게 */
export const ODD_SHOP = /약국|필방|화방|양복점|사진관|쌍마스튜디오/;

/**
 * 하루를 언제 시작하고 언제까지 놀지 (민 2026-12-26 "바꿔줘", "언제 일어나서 출발할지도").
 * 앱은 질문 묶음의 답(taste.picks)으로 보내요. 답이 없으면 보통이에요.
 */
export const WAKE: Record<string, number> = { wake_early: 510, wake_mid: 580, wake_late: 660 };
/** end: 숙소에 닿을 시각 · add: 저녁 뒤에 더 넣을 곳 수 · sleep: 다음 날 아침 답이 없을 때 늦출 분 · dinner: 저녁을 늦출 분 */
export const NIGHTS: Record<string, { end: number; add: number; sleep: number; dinner: number }> = {
  night_early: { end: 1230, add: 0, sleep: 0, dinner: 0 },
  night_mid: { end: 1320, add: 1, sleep: 0, dinner: 30 },
  night_late: { end: 1430, add: 3, sleep: 60, dinner: 45 },
};
/** 답이 없는 가족·느긋한 여행: 저녁을 early 전에 마친 날만 가까운 곳 한 군데 */
export const NIGHT_EASY = { end: 1260, add: 1, sleep: 0, dinner: 15, early: 1145, detour: 12, leg: 22, far: 12 };
/** 저녁을 못 넣은 날을 다시 짤 때 식사가 빠지는 감점에 곱하는 값 */
export const NO_DINNER_AGAIN = 4;
/** 저녁 뒤 한 곳: from 이후에 저녁이 끝나면 · leg/bed: 거기까지, 거기서 숙소까지 (분) · detour: 바로 숙소로 갈 때보다 더 걸려도 되는 분 · cafe: 걸어갈 만한 늦은 카페 (km) · vary: 여행마다 다르게 섞는 점수 */
export const NIGHT_OUT = { from: 1065, leg: 30, bed: 45, detour: 30, cafe: 1.2, score: 12, vary: 5 };
/** 밤에 쉬어 갈 카페로는 빵집을 안 넣어요 */
export const NOT_NIGHT = /빵집|베이커리|베이글|제과|도넛|브레드/;
/** 저녁 뒤에 갈 만한 곳 (장소 id → 점수). warm: 추운 철(11~3월)에는 안 넣어요 · who: 이런 일행에게만 · late: 심야까지 노는 사람에게만 · far: 이만큼(분) 더 멀어도 가요 */
export const NIGHT_SPOTS: Record<string, Record<string, { x: number; warm?: boolean; who?: string[]; late?: boolean; stay?: number; far?: number }>> = {
  gyeonggi: {
    'kg-2613658': { x: 8, warm: true, stay: 40 }, // 방화수류정
    'kg-3033047': { x: 4, stay: 50 }, // 행리단길
    'kg-129196': { x: 3, stay: 50 }, // 프로방스 마을
  },
  seoul: {
    'se-seoultower': { x: 16, far: 22 },
    'sw-8': { x: 1, stay: 40 },
    'kto-781031': { x: 4 },
    'sk-264311': { x: 3 },
    'kto-2492348': { x: 4 },
    'sv-24679': { x: 3, stay: 40 },
    'kto-2650046': { x: 3, stay: 50 },
    'kto-775394': { x: -3, stay: 30 },
    'kto-273756': { x: 3, stay: 60 }, // 두타몰
    'sv-26558': { x: 3, stay: 40 }, // 별마당 도서관
    'kto-2763875': { x: 4, warm: true },
    'kto-1059479': { x: 3, warm: true },
    'kto-754052': { x: 2, warm: true },
    'kto-129501': { x: 3, warm: true },
    'sk-126701': { x: 4, warm: true, who: ['couple', 'family'] },
    'sk-3487744': { x: 3 }, // 서울달 (밤 9시 반까지 떠요)
    'sv-50161': { x: 5, who: ['friends', 'couple', 'solo'], late: true, stay: 70 },
    'sv-11053': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 },
    'sv-40935': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 },
    'sv-55606': { x: 4, late: true, stay: 60 },
    'sv-34998': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 },
    'sv-46095': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 },
    'sv-47539': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 },
    'sv-54776': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 },
    'sv-55143': { x: 1, who: ['friends', 'couple', 'solo'], late: true, stay: 70 },
    'sv-56538': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 },
    // 밤늦게까지 여는 곳 더 (민 2026-12-27 "채우기"): 숙소가 많은 동네마다 술집·쇼핑·쉬는 곳
    'ng-seoul-1': { x: 5, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 올댓재즈 (이태원)
    'ng-seoul-2': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 트래픽 LP 바 (압구정)
    'ng-seoul-3': { x: 3, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 우드스탁 (신촌)
    'sf-0029': { x: 5, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 클럽 에반스 (홍대, 밤 8시부터 공연)
    'kto-2946494': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 힐즈앤유로파 (해방촌)
    'sk-1941669': { x: 5, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 제비다방 (상수)
    'sv-41789': { x: 5, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 부기우기 (경리단길)
    'sv-41790': { x: 3, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 펫사운즈 (경리단길)
    'sv-50110': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 남산술클럽 (녹사평)
    'sv-40936': { x: 6, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 천년동안도 (낙원동)
    'sv-45616': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 다람쥐 (서순라길)
    'sv-47036': { x: 3, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 법원 (계동)
    'sv-12080': { x: 3, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 음악의 숲 (약수)
    'sv-43451': { x: 2, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 사하라 (공덕)
    'sv-44175': { x: 5, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 서울리즘 (송리단길)
    'sv-54694': { x: 4, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 코르크 (송리단길)
    'sv-1064': { x: 3, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 더블린테라스 (강남역)
    'sk-2752554': { x: 2, who: ['friends', 'couple', 'solo'], late: true, stay: 70 }, // 스케줄청담
    'sk-2946571': { x: 4, stay: 60 }, // 언플러그드 (홍대)
    'sk-2947970': { x: 5, stay: 70 }, // 뮤직컴플렉스 (인사동)
    'nf-063': { x: 2, stay: 40 }, // 무신사 스탠다드 홍대
    'sk-2900483': { x: 1, stay: 40 }, // AK 홍대
    'se-oliveyoung-myeongdong': { x: 2, stay: 35 }, // 올리브영 명동
    'sv-541': { x: 1, stay: 50 }, // 롯데마트 서울역 (밤 12시까지)
    'sv-419': { x: 2, stay: 45 }, // IFC몰
    'st-032': { x: 2, stay: 45 }, // 롯데월드몰
    'nf-069': { x: 1, stay: 40 }, // 교보문고 광화문
    'nf-053': { x: -3, late: true, stay: 90 }, // 스파렉스 동대문 (찜질방)
  },
  busan: {
    'bs-gwangalli': { x: 16, far: 22, stay: 60 }, // 광안대교 야경
    'kto-2350092': { x: 9, far: 8, stay: 45 }, // 더베이101
    'bs-bustower': { x: 8, stay: 50 },
    'kto-126081': { x: 5, stay: 45 }, // 해운대 밤바다
    'kto-2617724': { x: 3, stay: 40 }, // 마린시티
  },
  gyeongju: {
    'gj-donggung-wolji': { x: 16, far: 22, stay: 60 },
    'kto-2603509': { x: 9, stay: 40 }, // 월정교
    'kto-126207': { x: 6, stay: 30 }, // 첨성대
    'kto-2658227': { x: 4, stay: 50 }, // 황리단길
  },
  daegu: {
    'n-83': { x: 7, far: 8, stay: 60 }, // 83타워
    'kto-2703807': { x: 6, stay: 45 }, // 앞산 해넘이전망대
    'kto-1115613': { x: 6, stay: 45 }, // 수성못
    'kto-2599899': { x: 4, stay: 50 }, // 동성로
  },
};
/** 술집은 점심·저녁 끼니로 안 넣어요 (칵테일 바가 점심으로 들어갔어요) */
export const BAR = /칵테일|와인 ?바|펍|재즈 ?(바|라운지)|노가리|호프집|전통주 술집/;

/**
 * 덜 알려진(detail.minor) 볼거리·가게: 더 빼는 점수 · 머무는 시간 한도(분) (민 2026-12-26 "고치고 다시": 악기 가게·사진관·동네 공원에 한 시간 넘게 있었어요).
 * hot 태그가 있는 곳은 빼는 점수를 반만
 */
export const MINOR_SIDE = { cut: 5, see: 50, shop: 40 };
/** 그 도시에 days 일 이상 있으면 떠나기 전에 볼 곳 (CATCH_UP 점수 × x). like: 이 취향을 골랐을 때만 · warm: 추운 철(11~3월)에는 안 챙겨요 */
export const LONG_SEE: Record<string, { id: string; days: number; x: number; like?: string; warm?: boolean }[]> = {
  seoul: [
    { id: 'se-seoultower', days: 2, x: 0.6 },
    { id: 'kto-781031', days: 2, x: 1 },
    { id: 'sk-2930901', days: 4, x: 0.6 },
    { id: 'kto-781031', days: 2, x: 2.2, like: 'kpop' },
    { id: 'sk-2930901', days: 2, x: 1.6, like: 'cafe' },
    { id: 'kto-2650046', days: 2, x: 1.2, like: 'cafe' },
    { id: 'st-028', days: 3, x: 1.2, like: 'cafe' },
    { id: 'sk-2930901', days: 3, x: 0.8, like: 'kpop' },
    { id: 'se-changdeokgung', days: 3, x: 0.9, like: 'sight' },
    { id: 'kto-128611', days: 3, x: 0.7, like: 'nature' },
    { id: 'kto-1059479', days: 4, x: 0.7, like: 'nature' },
    { id: 'kto-1059479', days: 4, x: 0.5, warm: true },
  ],
};
/** K-POP 을 안 고른 사람의 굿즈 가게·춤 교실·기획사 건물 */
export const KPOP_ONLY = { re: /위드뮤|케이타운|포카부|광야|케이팝|원밀리언|JYP|SM엔터|하이브 사옥/, score: 6 };
/** 카페에서 나와 이 분 안에 끼니를 먹을 때 빼는 점수 (빵집에 들른 뒤 바로 이른 점심) */
export const CAFE_FULL = { gap: 75, score: 8 };

/** 하루에 궁궐·종묘를 free 곳 넘게 보면 넘은 곳마다 score 를, 두 곳째는 second 를 빼요 */
export const PALACE_DAY = { free: 2, score: 14, second: 3 };
/** 마지막 날 짐을 든 채로 구경하면 더 빼는 점수 */
export const CARRY_MORE = 12;
/** 첫날 낮에 도착하면(이 시각 사이에 시작) 점심을 end 까지 늦게라도 먹어요 */
export const LATE_LUNCH = { from: 735, to: 850, end: 950 };
/** 저녁 뒤 술집: 하루에 max 곳, 이 분보다 멀면 안 가요 */
export const NIGHT_BAR = { max: 1, leg: 18 };

/** 자기 나라 음식: 한국까지 와서 먹을 이유가 약한 집에서 빼는 점수 (여행자 지역 → 이름·메뉴·설명) */
const CHINESE = /중식|중국|중화|도향촌|딤섬|훠궈|마라|짜장|탕수육|양꼬치/;
export const HOME_FOOD: Record<string, RegExp> = { jp: /초밥|스시|일식|일본|카레|돈가스|돈카츠|우동|라멘|소바|이자카야|오마카세|텐동|야키토리/, zh: CHINESE, tw: CHINESE };
export const HOME_CUT = 9;
/** 예산 답과 안 맞는 집: 아끼는 사람의 한우·한정식 · 쓰겠다는 사람의 분식·국밥 (가격을 모르는 집이 많아서 메뉴로 봐요) */
export const BUDGET_FOOD: Record<number, { re: RegExp; cut: number }> = {
  0: { re: /한우|등심|한정식|오마카세|코스 ?요리|꽃등심/, cut: 7 },
  2: { re: /떡볶이|분식|국밥|충무김밥|백반|만두|칼국수/, cut: 5 },
};
/** 날것을 못 먹는 사람에게 더 거를 말 */
export const AVOID_MORE: Record<string, RegExp> = { raw: /굴보쌈|굴 보쌈/, sea: /굴보쌈|굴 보쌈/, meat: /니쿠|추어탕|용금옥|프로슈토|돼후|다로베/, offal: /국밥|머릿?고기|곱도리/ };

/**
 * 짧은 여행(days 일까지)을 통째로 재는 값 (./trip). 채점 129건에서 점수를 가장 많이 깎은 순서예요.
 * must: 빠지면 빼는 점수 · view: 전망이 없을 때 · likeNone/likeMore: 고른 취향이 한 곳도 없을 때/모자랄 때 · split: 붙어 있는 두 곳이 다른 날 ·
 * movePer: 이동 1분마다 · dayScore: 하루 점수에 곱하는 값 · push: 밀어 넣는 점수 · tries: 다시 짜 보는 횟수(여행 일수별)
 */
export const TRIP = {
  days: 3,
  tries: [0, 0, 8, 8],
  /** 대표 명소가 여는 날이 없으면 대신 갈 곳은 이만큼 · 이만큼(점) 넘게 아까운 것이 밀려나면 둘을 함께 넣어 봐요 */
  standIn: 0.7,
  lost: 6,
  // [점수, 이 취향을 골랐거나 아무것도 안 골랐을 때만 그대로(아니면 other 배)]. 경복궁은 역사를 안 고른 사람에게는 있으나 없으나 점수가 비슷했어요
  must: { seoul: { 'se-gyeongbokgung': [14, 'sight'], 'se-bukchon': [7, 'sight'], 'sk-264311': [7, 'shop'], 'se-gwangjangmarket': [5, 'market'] } } as Record<string, Record<string, [number, string]>>,
  other: 0.5,
  /** 다시 짜는 날 수의 한도 (여행 일수별). 서버 계산 한도를 넘지 않게 */
  builds: [0, 0, 7, 10],
  /** 꼭 가고 싶은 곳을 고른 여행의 한도. 그곳을 넣으며 짜는 날이 무거워서 조금 덜 짜요 */
  wishBuilds: [0, 0, 7, 8],
  together: { seoul: [['se-gyeongbokgung', 'se-bukchon']] } as Record<string, [string, string][]>,
  view: 7,
  viewNight: 13,
  likeNone: 14,
  likeMore: 6,
  split: 3,
  movePer: 0.06,
  dayScore: 0.12,
  thin: { free: 300, stops: 2, cut: 6 },
  dayLeast: 150,
  nextDay: 3,
  push: 30,
  gain: 1,
};

/**
 * 한국에 몇 번째 오는지 (민 2026-12-26 "여러번온 외국인은 계속 같은곳만 갈수 없으니 잘 조절해야지").
 * 앱이 taste.picks 로 보내요. 답이 없으면 처음으로 보고 전과 똑같이 짜요.
 * fame: 대표 명소에 더 주는 점수에 곱하는 값 · seen: 이미 봤을 대표 명소에서 빼는 점수 · local: K-Pick 점수에 곱하는 값 · side: 덜 알려진 곳에서 빼는 점수에 곱하는 값
 */
export const VISIT: Record<string, { fame: number; seen: number; local: number; side: number }> = {
  visit_first: { fame: 1, seen: 0, local: 1, side: 1 },
  visit_few: { fame: 0.5, seen: 3, local: 1.3, side: 0.7 },
  visit_many: { fame: 0, seen: 12, local: 1.7, side: 0.3 },
};
/** 여러 번 온 사람은 이미 봤을 곳 */
export const FAMOUS: Record<string, string[]> = {
  seoul: ['se-gyeongbokgung', 'se-bukchon', 'sk-264311', 'se-gwangjangmarket', 'se-seoultower', 'kto-781031', 'kto-264353', 'kto-2492348', 'se-oliveyoung-myeongdong', 'se-changdeokgung', 'kto-2650046', 'sk-2930901'],
  busan: ['kto-126081', 'bs-gwangalli', 'bs-gamcheon', 'bs-jagalchi', 'bs-yonggungsa', 'bs-blueline'],
  gyeongju: ['gj-bulguksa', 'gj-daereungwon', 'gj-donggung-wolji', 'kto-126207', 'kto-2658227'],
  daegu: ['seomun', 'kundae', 'kto-2599899', 'apsan'],
  jeju: ['kj-126435', 'kj-127490', 'kj-2660802', 'kj-126438'],
  gyeonggi: ['kg-125555', 'kg-125578', 'kg-127797'],
};
export const visitOf = (picks?: string[]) => VISIT[(picks ?? []).find((x) => VISIT[x]) ?? 'visit_first'];
/**
 * 꼭 가고 싶은 곳 (앱이 taste.picks 에 'wish:장소id' 로 보내요. 셋까지).
 * cut · push 가 작으면 먼 곳은 다녀오는 시간 때문에 빼 버려요 (2026-12-29 시험: 잘 빠지던 곳이 71% → 98%). ask: 사고 싶은 것 · 해 보고 싶은 것의 [cut, push]
 * score: 날마다 더하는 점수 · rush: 남은 날이 이틀 이하일 때 더 · cut: 여행 전체에서 빠졌을 때 빼는 점수 · tries: 긴 여행에서 다시 짜 보는 횟수
 */
export const WISH = { key: 'wish:', max: 3, score: 20, rush: 14, cut: 150, push: 200, ask: [40, 90], tries: 4 };
export const wishOf = (picks?: string[]) => [...new Set((picks ?? []).filter((x) => x.startsWith(WISH.key)).map((x) => x.slice(WISH.key.length)))].slice(0, WISH.max);
/** 이미 가 본 곳 ('been:장소id'): 이번에는 넣지 않아요 */
export const beenOf = (picks?: string[]) => (picks ?? []).filter((x) => x.startsWith('been:')).map((x) => x.slice(5));
/**
 * 함께 가는 사람 (taste.picks). slow: 하루 속도를 낮추는 단계 · climb: 오르막이 긴 곳에서 빼는 점수 · fun: 아이가 좋아하는 곳에 더하는 점수
 */
export const WITH: Record<string, { slow: number; climb: number; fun: number }> = {
  with_kid: { slow: 1, climb: 14, fun: 7 },
  with_senior: { slow: 1, climb: 18, fun: 0 },
};
export const withOf = (picks?: string[]) => (picks ?? []).map((x) => WITH[x]).filter(Boolean);
/**
 * 가족이 함께 즐길 곳 (아이도 어른도). '가족'이라고 답한 여행이면 머무는 도시마다 한 곳, 그 도시에 long 일 넘게 있으면 두 곳을 챙겨요.
 * 앱은 아이가 있는지는 묻지 않아서 아이만 노는 곳은 되도록 안 넣었어요. score: 오늘 갈 수 있는 곳 하나에 더하는 점수 · rush: 남은 날이 이틀 이하인데 아직 못 갔을 때 더. 장소 옆 숫자는 나들이다운 곳일수록 더 주는 점수
 * 국립민속박물관처럼 누구나 경복궁과 함께 들르는 곳은 넣지 않아요 (그것만으로 챙긴 셈이 되어 버려요)
 */
export const FAMILY: { score: number; rush: number; long: number; at: Record<string, Record<string, number>> } = {
  score: 24,
  rush: 14,
  long: 4,
  at: {
    // 롯데월드 어드벤처 · 롯데월드 아쿠아리움 · 서울어린이대공원 · 이랜드크루즈(한강유람선) · 서대문자연사박물관 · 서울숲 · 국립중앙박물관 어린이박물관 · 서울시립과학관
    seoul: { 'kto-126498': 4, 'kto-2476731': 4, 'kto-126490': 3, 'sk-126701': 3, 'kto-130448': 2, 'kto-128611': 1, 'kto-1177980': 1, 'sv-44450': 0 },
    // 에버랜드 · 한국민속촌 · 서울랜드 · 광명동굴 · 아쿠아플라넷 일산 · 아쿠아플라넷 광교 · 안성팜랜드 · 양평양떼목장 · 허브아일랜드 · 국립과천과학관 · 한국만화박물관 · 서해랑 제부도 해상케이블카
    gyeonggi: { 'kg-127797': 4, 'kg-125578': 4, 'kg-126719': 3, 'kg-2649975': 3, 'kg-1917066': 3, 'kg-2714652': 3, 'kg-2463653': 2, 'kg-2755456': 2, 'kg-127695': 2, 'kg-660722': 1, 'kg-2470347': 1, 'kg-2945376': 1 },
    // 씨라이프부산아쿠아리움 · 스카이라인루지 부산 · 롯데월드 어드벤처 부산 · 해운대 블루라인파크 · 부산 송도해상케이블카 · 아르떼뮤지엄 부산 · 국립부산과학관 · 부산해양자연사박물관 · 국립수산과학관
    busan: { 'kto-229912': 4, 'ba-1624': 3, 'kto-2815627': 3, 'bs-blueline': 3, 'kto-2504464': 2, 'ba-2091': 2, 'kto-2385666': 1, 'bv-270': 1, 'bv-291': 1 },
    // 아쿠아플라넷 제주 · 제주항공우주박물관 · 헬로키티아일랜드 · 제주민속촌 · 아르떼뮤지엄 제주 · 메이즈랜드
    jeju: { 'kj-2048059': 4, 'kj-2661407': 3, 'kj-1911160': 2, 'kj-130474': 2, 'kj-2714241': 2, 'kj-1329201': 1 },
    // 경주루지월드 · 주렁주렁 경주점
    gyeongju: { 'gj-list-080': 3, 'kto-2456795': 3 },
    // 이월드 · 대구 아쿠아리움 · 스파크랜드 · 앞산전망대 케이블카
    daegu: { 'kto-128627': 4, 'kto-2553566': 3, 'kt-2704112': 2, 'apsan': 2 },
  },
};
export const familyOf = (t: { who?: string | null; picks?: string[] }, city: string) => (t.who === 'family' || t.picks?.includes('with_kid') ? FAMILY.at[city] : undefined);
export const CLIMB = /한양도성(?!박물관)|자락길|북악산|인왕산|관악산|북한산|아차산|낙산공원|둘레길|용마산|수락산/;
export const KID_FUN = /어린이대공원|롯데월드 (어드벤처|아쿠아리움)|어린이박물관|코엑스 아쿠아리움|에버랜드|자연사박물관|서울숲|국립민속박물관|아르떼뮤지엄|스카이라인루지|카카오프렌즈|라인프렌즈/;
/** 사고 싶은 것 · 해 보고 싶은 것 (taste.picks): 이 가운데 한 곳은 여행에 넣어요. 앞에 있는 곳일수록 대표 */
export const ASK: Record<string, Record<string, string[]>> = {
  seoul: {
    buy_beauty: ['nf-055', 'se-oliveyoung-myeongdong', 'sv-38752', 'nf-051', 'nf-052'],
    buy_fashion: ['nf-056', 'kto-273756', 'kto-987720', 'nf-030', 'nf-057', 'nf-059'],
    buy_kpop: ['nf-001', 'nf-002', 'nf-003', 'nf-005', 'sk-2988778'],
    buy_gift: ['kto-264353', 'kto-128553', 'sv-541', 'sv-24420', 'kto-132180'],
    try_sauna: ['hot-seoul-1995', 'nf-053'],
    try_cruise: ['sk-126701'],
    try_show: ['nf-033', 'nf-035', 'nf-034'],
  },
};
