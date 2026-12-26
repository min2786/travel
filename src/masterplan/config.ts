/**
 * 마스터플랜(일정 엔진) 규칙 값. 숫자만 모아 둬서 관리자 "마스터플랜" 탭에서 바꿀 수 있게 했어요.
 * 코드 안에 숫자를 따로 박지 않고 모두 여기서 읽어요 (민 2026-12-19).
 */
import { TAG_DEFS, type TagDef } from './tags';

/** 한 가지 선택(여행자 지역 · 커플 · 쇼핑 같은 것)이 일정에 미치는 효과. 선택이 여러 개면 점수는 더하고, 시간 배수는 곱하고, 뺄 장소는 합쳐요 */
export interface Effect {
  /** 이름 (일정표 "왜 여기예요?"에 보여요) */
  label?: string;
  /** 장소 종류별 점수 가감 */
  cat?: Partial<Record<'see' | 'eat' | 'shop' | 'cafe', number>>;
  /** 이름에 이 글이 든 장소의 점수 가감 (올리브영 · 유적 같은 것) */
  rules?: { pattern: string; score: number; note?: string }[];
  /** 머무는 시간 배수 (1 = 그대로) */
  stayMul?: number;
  /** 하루 최대 곳 수 가감 */
  stopsDelta?: number;
  /** 이름에 이 글이 든 장소는 아예 뺀다 */
  exclude?: string[];
}

/** 선택지 하나의 태그 조건 (민 2026-12-20): 꼭 있어야(없으면 빠짐) · 빼 주세요(있으면 빠짐) · 있으면 좋아요(많이 맞을수록 먼저) */
export interface TagCond {
  must?: string[];
  no?: string[];
  like?: string[];
  /** 관리자 메모 */
  memo?: string;
}

/** 앱 처음 화면에 나오는 질문 하나(묶음)와 그 선택지 */
export interface ChoiceGroup {
  id: string;
  title: Record<string, string>;
  /** 하나만 · 여러 개 */
  select: 'one' | 'multi';
  max?: number;
  /** designs 의 서식 이름 */
  design: string;
  /** 앱에 원래 들어 있는 묶음이면 true (삭제 대신 숨기기만) */
  builtin?: boolean;
  hidden?: boolean;
  /** 이 지역에서만 보여요 (jp · tw · en · zh). 비면 모두 */
  show?: string[];
  choices: { id: string; label: Record<string, string>; desc?: Record<string, string>; icon?: string; hidden?: boolean }[];
}

/** 선택지 디자인 서식 (앱이 지원하는 모양 안에서 고르는 값) */
export interface ChoiceDesign {
  card: 'grid' | 'row' | 'chip' | 'tile';
  button: 'raised' | 'flat' | 'outline';
  line: 'thin' | 'thick' | 'none' | 'title';
  cols: number;
  height: number;
  radius: number;
  accent: string;
  icon: 'left' | 'top' | 'none';
  desc: boolean;
  numbers: boolean;
}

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
    /** 덜 알려진 곳(detail.minor) 감점. 공개한 규칙 값에 없으면 기본값을 써요 */
    minor?: number;
    /** 여행마다 다르게 고르기: 여행 번호가 있을 때 식당·카페·쇼핑에 장소마다 0~이 점수를 더해요 (번호가 같으면 늘 같은 점수). 볼거리는 varySee */
    vary?: number;
    varySee?: number;
    /** 같은 메뉴(menus.ts 의 같은 묶음)를 여행 안에서 또 먹을 때 감점. 0 이면 안 봐요 */
    sameMenu?: number;
    /** 바로 앞 끼니와 같은 갈래(고기 · 국물 · 면 …)일 때 감점. 장소 태그가 있을 때만 봐요 */
    sameKin?: number;
    /** 비 오는 날: 밖에 있는 곳 · 안팎이 섞인 곳에서 빼는 점수, 걷는 1분마다 더 빼는 점수. 없으면 placeTags.ts 의 RAIN */
    rainOut?: number;
    rainBoth?: number;
    rainWalk?: number;
    /** 고른 지역구 안 */
    area: number;
    /** 고른 지역구와 맞닿은 구 (고른 구에 모자라면 옆 구부터) */
    areaNear: number;
    /** "있으면 좋아요" 태그가 하나 맞을 때 */
    likeTag: number;
    /** 야경을 좋아할 때, 해가 진 뒤에 있게 되는 야경 장소에 더 주는 점수. 해가 지기 전에 떠나면 이 점수와 likeTag 를 안 줘요 */
    dusk?: number;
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
    /** 방금 들른 곳에서 한국인이 이어서 많이 가는 곳일 때(연관 1위 기준 · 순위가 내려가면 줄어요) */
    related: number;
    /** 연관 순위 몇 위까지 점수를 줄지 */
    relatedMaxRank: number;
  };
  /** 종류별 머무는 시간(분) */
  stay: { must: number; eat: number; cafe: number; shop: number };
  /** 이름·종류에 이 글이 있으면 머무는 시간을 바꿔요 (위에서부터 먼저 맞는 것) */
  stayRules: { pattern: string; minutes: number; note: string; off?: boolean }[];
  // 아래 셋은 facts.ts 의 값을 써요. 관리자 사이트는 모르는 칸을 저장하지 않아서 DEFAULT_CONFIG 에는 넣지 않아요 (시험할 때만 여기로 바꿔요)
  /** 장소 이름(한국어) → 조사에서 실제로 머문 분. stayRules 보다 먼저 봐요 */
  stayPlace?: Record<string, number>;
  /** 오래 머무는 곳에 저절로 더 붙는 점수(fillPerMin)를 얼마나 뺄지. 0 = 안 뺌, 1 = 모두 뺌 */
  fairStay?: number;
  /** 쉬는 날을 모르는 곳: 종류(must 볼거리, hall 전시관, open 거리·공원, eat, cafe, shop) → 요일마다 닫혀 있을 비율(일~토). 비율 × 이 점수만큼 빼요 */
  restRisk?: { score: number; rate: Record<string, number[]> };
  /** 누구와 가는지에 따라 이름에 이 글이 든 장소의 점수를 바꿔요 (+ 더 먼저, − 덜) */
  whoRules: { who: string[]; pattern: string; score: number; note: string; off?: boolean }[];
  /** 이름에 이 글이 든 장소의 점수를 바꿔요 (브랜드 단독 매장처럼 여행지로 약한 곳) */
  placeRules: { pattern: string; score: number; note: string; off?: boolean }[];
  /** 못 먹는 것: 식당 이름·메뉴·설명(한국어)에 이 글이 있으면 빼요. 이름만 보면 자갈치시장·해물칼국수집 같은 곳이 새요 */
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
  search: { homePer?: number; trip?: number; view?: number; few?: number; fewSee?: number; tour?: number; course?: number; marketLunch?: number; courseOwn?: number; guide?: number; palace?: number; courseOut?: number; likeGoal?: number; nightOut?: number; cafeDay?: number; turn?: number; legPer?: number; dayPer?: number; linger?: number; idlePerMin?: number; eatPerMin?: number; eatOver?: number; stayMore?: number; stayTop?: number; landmark?: number; theme?: number; nightLate?: number; kpop?: number; want?: number; dayNight?: number; budget?: number; again?: number; ease?: number; dinnerEarly?: number; dinnerStay?: number; dinnerSpread?: number; dinnerAfter?: number; dinnerNear?: number; miss?: number; dinnerLeave?: number; dinnerMax?: number; zoneMin?: number; zoneMax?: number; zoneOwn?: number; zoneHold?: number; beam: number; maxWait: number; cafeMax: number; sameSpotKm: number };
  /**
   * 겹치는 순서: 기본 규칙 → 여행자 지역(regions) → 사용자가 앱에서 고른 선택(choices).
   * choices 의 열쇠는 "who:couple" · "like:shop" · "expect:food" · "pace:2" · "avoid:meat" 또는 직접 만든 선택지 id.
   */
  profiles: { regions: Record<string, Effect>; choices: Record<string, Effect> };
  /** 선택 열쇠(who:family · expect:food · like:shop · avoid:raw · 직접 만든 선택지 id) → 태그 조건 */
  cond: Record<string, TagCond>;
  /** 표준 태그 목록 (비면 기본 목록) */
  tags: TagDef[];
  /** 앱 처음 화면 질문(묶음) 목록. 비어 있으면 앱에 들어 있는 기본 질문을 써요 */
  groups: ChoiceGroup[];
  /** 선택지 디자인 서식 모음 (이름 → 서식) */
  designs: Record<string, ChoiceDesign>;
}

const h = (hh: number, mm = 0) => hh * 60 + mm;

export const DEFAULT_CONFIG: MasterConfig = {
  weights: {
    expect: 4,
    like: 2,
    see: 1.5,
    curatorsMax: 3,
    editorPick: 1.5,
    minor: 6,
    vary: 8,
    varySee: 3,
    sameMenu: 12,
    area: 8,
    areaNear: 4,
    likeTag: 3,
    dusk: 10,
    meal: 20,
    travelPerMin: 0.12,
    newCat: 3,
    missingCat: 8,
    repeatKind: 3,
    fillPerMin: 0.08,
    missingMeal: 30,
    carryBags: 6,
    related: 2.5,
    relatedMaxRank: 10,
  },
  stay: { must: 70, eat: 60, cafe: 40, shop: 50 },
  // 이름은 "한국어 일본어"로 이어 붙여 봐요. 그래서 한국어 이름의 끝은 ( |$) 로 찾아요
  stayRules: [
    { pattern: '어드벤처|어뮤즈먼트|^이월드 |놀이공원|놀이동산|테마파크|(^|[^자파])랜드( |$)', minutes: 180, note: '테마파크는 반나절' },
    { pattern: '백화점|스타시티|아울렛|몰( |$)', minutes: 90, note: '큰 쇼핑몰' },
    { pattern: '공원|호수|한강|숲길|산책', minutes: 60, note: '산책 코스' },
    { pattern: '박물관|미술관|(^|[^부])전시|아쿠아리움', minutes: 90, note: '전시·관람' },
    { pattern: '(^|[^아])궁(?!구름|동|산)|사찰|사원', minutes: 80, note: '고궁·사찰' },
  ],
  whoRules: [
    { who: ['couple', 'friends', 'solo'], pattern: '어린이|키즈|상상나라|키자니아|동물원', score: -12, note: '아이 대상 장소' },
    { who: ['family'], pattern: '어린이|키즈|상상나라|키자니아|동물원|아쿠아리움|놀이', score: 4, note: '아이와 가기 좋은 곳' },
  ],
  placeRules: [
    // 시내에서 멀어 거리 감점으로 빠지던 곳 (불국사밀면·서울 불국사는 안 걸리게 뒤에 빈칸)
    { pattern: '^불국사 ', score: 5, note: '경주 대표 명소' },
    // 대구는 볼거리끼리 점수가 비슷해서, 안 빼면 연인·가족 여행의 90%에 이월드가 들어가요 (민 2026-12-25 "이월드고쳐")
    { pattern: '어뮤즈먼트|^이월드 ', score: -5, note: '반나절 걸리는 놀이공원' },
    { pattern: '에비뉴엘점|사후면세|事後免税', score: -3, note: '브랜드 매장 한 곳 (백화점 단위로 묶는 편이 나아요)' },
    { pattern: '씨어터|극장|공연장|시어터', score: -6, note: '공연 시간이 맞아야 가요' },
  ],
  avoidRules: {
    sea: '해산?물|수산|생선|횟|초밥|스시|시미|[물침]회|(?<!육)회[센집국덮냉비]|세꼬시|게장|[대꽃홍]게|게살|크랩|조개|바지락|굴[국밥전짬순튀비매찜로]|생굴|전복|전가복|양장피|재첩|꼬막|홍합|가리비|갈치|삼치|가자미|아[귀구]|아나고|낙지|[주쭈]꾸미|새우|감바스|쉬림프|랍스|[다닷]가재|복[어국튀매불]|추어튀|어탕|매운탕|[연광민문장방홍징등활북]어|우럭|참치|가오리|과메기|코다리|[동황명흑생]태|대구[탕뽈찜]|어묵|오뎅|멸치|명란|성게|알[밥탕]|짬뽕|봉골레|물고기|텐[동푸]|밴댕|벤뎅|떡볶|김밥|순두부찌|진주냉|꿍|팟퐁|초비',
    raw: '횟|초밥|스시|사시미|오마카세|육회|뭉티기|천엽|게장|과메기|세꼬시|활어|물회|무침회|생굴|참치([^주김마 ]| [^등]|$)|네기도로|프 ?타르타르|회[덮국냉센집]|(생선|막|모둠|모듬|광어|민어|홍어|가오리|오징어|방어)회|(^|[ ,/·])(생고기[ (를]|회([ ,·/(를와도]|정식|코스|비빔|무침|직판|$))',
    offal: '곱창|막창|대창|순대|내장|선지|양곰탕|양구이|특양|양깃|염통|허파|천엽|모츠|똥집|닭발|술국|양평해장국',
    meat: '고기|고깃|갈비|갈빗|[삼오]겹|목살|갈매기|가브리|항정|돼지|한돈|한우|우설|[등안]심|차돌|차슈|스팸|양지|스테이?[크키]|족발|보쌈|수육|제육|정육|편육|육[회전개포]|뭉티기|닭|계탕|백숙|치킨|(^|[^가])오리[^엔지]|[곱막대]창|순대|선지|내장|모츠|설렁탕|곰탕|(^|[^물굴])국밥|해장국|감자탕|뼈|불백|부대찌개|돈[까가카]|카츠|버거|함박|햄|학세|소시지|베이컨|바[비베]큐|만두|탕수|[짜자]장|짬뽕|마파|라멘|양꼬치|케밥|폭[립찹]|샤[부브]|분짜|짜조|훠궈|[냉밀]면|온반|쟁반|김밥|비프|랭쌥',
  },
  meals: { lunch: [h(11, 30), h(14)], dinner: [h(17, 30), h(20)] },
  pace: { maxStops: [5, 7, 8], fillRatio: [0.45, 0.6, 0.75] },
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
  // beam 은 120 이었어요. 편한 길·동네 점수를 더 재는 만큼 줄여서 서버 계산량을 맞췄고, 서울 320여행에서 결과는 거의 같았어요
  search: { beam: 60, maxWait: 30, cafeMax: 1, sameSpotKm: 0.15 },
  profiles: {
    // 여행자 지역별 기본 취향 (민 2026-12-20): 일본 = 조용한 카페·올리브영 같은 쇼핑, 대만 = 요즘 유행하는 곳, 영어권 = 문화재·유적
    regions: {
      jp: {
        label: '일본 여행자',
        cat: { shop: 1.5, cafe: 1 },
        rules: [{ pattern: '올리브영|OLIVE ?YOUNG|オリーブヤング|다이소|드럭', score: 2, note: '일본 여행자가 즐겨 찾는 뷰티·생활 쇼핑' }],
      },
      tw: {
        label: '대만 여행자',
        cat: { shop: 1, cafe: 1 },
        rules: [{ pattern: '핫플|팝업|포토|스타일난다|젠틀몬스터|성수', score: 2, note: '요즘 유행하는 곳' }],
      },
      en: {
        label: '영어권 여행자',
        cat: { see: 1.5 },
        rules: [{ pattern: '궁|사찰|사원|종묘|한옥|박물관|유적|성곽|향교', score: 2, note: '문화재·유적' }],
      },
      zh: { label: '중화권 여행자', cat: { shop: 1.5, eat: 0.5 } },
    },
    choices: { 'pace:0': { label: '느긋하게', stayMul: 1.4 } },
  },
  // 예시 조건 (민이 써 준 설명 기준 · 관리자에서 고쳐요)
  cond: {
    'who:family': { like: ['kids', 'play', 'park'], no: ['nokids'] },
    'who:couple': { like: ['date', 'mood', 'night'] },
    'who:solo': { like: ['quiet', 'walk'] },
    'who:friends': { like: ['hot', 'famous'] },
    'expect:food': { like: ['famous'] },
    'expect:sight': { like: ['heritage', 'museum'] },
    'expect:shop': { like: ['mall', 'beauty', 'market'] },
    'expect:local': { like: ['market', 'walk', 'hot'] },
    // 좋아하는 것 (민 2026-12-25): 전에는 넷 다 '볼거리'로만 봐서 야경을 골라도 자연을 골라도 일정이 같았어요
    'like:night': { like: ['night'] },
    'like:nature': { like: ['nature'] },
    'like:kpop': { like: ['kpop'] },
    'like:market': { like: ['market'] },
    'avoid:raw': { no: ['raw'] },
  },
  tags: TAG_DEFS,
  groups: [],
  designs: {
    기본: { card: 'grid', button: 'raised', line: 'thin', cols: 2, height: 44, radius: 14, accent: '#FC573F', icon: 'left', desc: false, numbers: false },
    '한 줄 설명': { card: 'row', button: 'flat', line: 'thin', cols: 1, height: 56, radius: 14, accent: '#FC573F', icon: 'left', desc: true, numbers: false },
    '칩 여러 개': { card: 'chip', button: 'outline', line: 'none', cols: 3, height: 34, radius: 99, accent: '#FC573F', icon: 'none', desc: false, numbers: false },
    '그림 타일': { card: 'tile', button: 'raised', line: 'thick', cols: 2, height: 96, radius: 16, accent: '#FC573F', icon: 'top', desc: false, numbers: false },
  },
};

type Deep<T> = { [K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : Deep<T[K]>) : T[K] };

/** 바꾼 값만 담은 설정을 기본값 위에 덮어요 (관리자 화면에서 저장한 값) */
export function mergeConfig(over?: Deep<MasterConfig>): MasterConfig {
  // 이름 → 값 모음(지역 · 선택 · 서식)은 보낸 것으로 통째로 바꿔요. 그래야 관리자 화면에서 지운 항목이 기본값으로 되살아나지 않아요
  const WHOLE = new Set(['profiles.regions', 'profiles.choices', 'designs']);
  const walk = (base: unknown, o: unknown, path = ''): unknown => {
    if (o === undefined || o === null) return base;
    if (WHOLE.has(path)) return o;
    if (Array.isArray(base) || typeof base !== 'object' || base === null) return o;
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    for (const k of Object.keys(o as object)) {
      out[k] = walk((base as Record<string, unknown>)[k], (o as Record<string, unknown>)[k], path ? `${path}.${k}` : k);
    }
    return out;
  };
  return walk(DEFAULT_CONFIG, over) as MasterConfig;
}
