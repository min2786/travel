/**
 * 새 설문의 답 (taste.picks 에 한국어 그대로 와요). 없으면 아무것도 바뀌지 않아요.
 *  - food:<음식>  그 음식을 파는 집 한 곳을 여행에 넣어요
 *  - life:<주제>  하루를 골라 한 동네에서 그 주제의 장소로 채워요
 *  - todo:<할 일>  정해 둔 곳(TODO) 가운데 하나를 넣어요. 자료가 없는 것은 그냥 지나가요
 *  - no:<재료> · diet:<방식>  이름·메뉴·소개 글에 적힌 만큼 식당을 걸러요 (알레르기를 막아 준다고 볼 수는 없어요)
 */
import type { CityPlace } from '../lib/cityCore';
import { kmBetween, mtagsOf, type Scored } from './day';
import { ASK, FAMOUS } from './facts';
import { rx } from './profiles';
import { menuNo, type TagInfo } from './placeTags';

const EAT = 'food:';
const TODO_KEY = 'todo:';
const LIFE = 'life:';
/** 음식 → 이름·메뉴에서 찾는 말 */
export const EATS: Record<string, string> = {
  '한우': '한우(?! ?(곰탕|국밥|탕|버거))|꽃등심|투뿔', '삼겹살': '삼겹|오겹|목살|돼지구이|흑돼지', '양념 갈비': '양념 ?갈비|돼지갈비|소갈비|왕갈비|숯불갈비', '보쌈': '보쌈', '족발': '족발', '곱창·막창': '곱창|막창|대창',
  '한국 치킨': '치킨|통닭', '닭한마리': '닭 ?한 ?마리', '닭갈비': '닭갈비', '삼계탕': '삼계탕', '비빔밥': '비빔밥', '김밥': '김밥', '김치찌개': '김치찌개', '순두부찌개': '순두부', '감자탕': '감자탕|뼈해장국|뼈다귀',
  '갈비탕': '갈비탕', '돼지국밥': '돼지국밥', '한정식': '한정식', '라면': '라면', '짜장면': '짜장|자장면', '국수': '국수|칼국수|수제비', '냉면': '냉면|면옥', '떡볶이': '떡볶이', '어묵': '어묵|오뎅', '호떡': '호떡',
  '붕어빵': '붕어빵|잉어빵', '핫도그': '핫도그', '간장게장': '게장', '회': '횟집|생선회|모[듬둠]회|활어|사시미|회센[터타]', '산낙지': '산낙지|탕탕이|연포탕|낙지', '육회': '육회', '떡': '(?<!빈대|호)떡(?!볶|갈비|국|집)|인절미', '한국식 디저트': '빙수|약과|한과|전통차|주악|다과', '한국식 베이커리': '베이커리|제과|빵',
};
/** 이름에 음식이 안 적혀 있으면, 메뉴 묶음(menus.ts · placeTags.ts 의 번호)도 맞아야 그 음식의 집으로 봐요 (인도 식당의 치킨 커리가 치킨집이 되지 않게) */
const EAT_MENU: Record<string, number[]> = {
  '한우': [26, 12], '삼겹살': [16], '양념 갈비': [16, 26], '보쌈': [11], '족발': [11], '곱창·막창': [10], '한국 치킨': [6], '닭한마리': [7], '닭갈비': [27], '삼계탕': [7], '비빔밥': [25], '김밥': [24], '김치찌개': [21], '순두부찌개': [21, 23],
  '감자탕': [0], '갈비탕': [0], '돼지국밥': [0], '한정식': [25], '라면': [24], '짜장면': [18], '국수': [3, 5], '냉면': [2, 3], '떡볶이': [24], '어묵': [24], '간장게장': [28], '회': [14], '산낙지': [17], '육회': [12],
};
const plan = (p: CityPlace, re: RegExp): number => {
  if (re.test(p.name.ko)) return 3;
  if (re.test(p.info?.price?.ko ?? '')) return 2;
  // 소개 글은 첫 문장(대표 음식)만 봐요
  return re.test((p.info?.desc?.ko ?? '').split(/(?<=[요다])\. ?/)[0]) ? 1 : 0;
};
const memo = new WeakMap<CityPlace[], Map<string, string[]>>();
/** 이 답을 채우는 곳들 (맞는 정도가 큰 것부터). 정해 둔 목록이 있으면 그것 */
export function askIds(city: string, key: string, places: CityPlace[], tags?: TagInfo): string[] | undefined {
  if (key.startsWith(TODO_KEY)) return TODO[city]?.[key.slice(TODO_KEY.length)];
  if (!key.startsWith(EAT)) return ASK[city]?.[key];
  const word = EATS[key.slice(EAT.length)];
  if (!word) return undefined;
  let m = memo.get(places);
  if (!m) memo.set(places, (m = new Map()));
  let v = m.get(key);
  if (!v) {
    const re = rx(word);
    const nos = EAT_MENU[key.slice(EAT.length)];
    const got = places.flatMap((p) => (p.kind === 'eat' || p.kind === 'cafe' ? [{ id: p.id, x: plan(p, re) }].filter((g) => g.x === 3 || (nos ? true : p.kind === 'cafe' || key === EAT + 'bakery')).filter((g) => g.x === 3 || !nos || nos.includes(menuNo(p, tags))) : [])).filter((g) => g.x);
    const firm = got.filter((g) => g.x >= 2);
    v = (firm.length >= 5 ? firm : got).sort((a, b) => b.x - a.x).map((g) => g.id);
    m.set(key, v);
  }
  return v.length ? v : undefined;
}
export const isEat = (k: string) => k.startsWith(EAT);
/** 한 번이면 되는 것 (공연 · 찜질방 · 등산을 하루에 둘씩 넣지 않게) */
export const isOnce = (k: string) => k.startsWith('try_') || k.startsWith(TODO_KEY);
/** 음식은 여섯 가지까지만 챙겨요. 너무 많으면 끼니가 모자라고 계산도 길어져요 */
const FOOD_MAX = 6;
export function asksOf(picks?: string[]): string[] {
  let n = 0;
  return (picks ?? []).filter((k) => !isEat(k) || n++ < FOOD_MAX);
}
/** 하고 싶은 것 → 갈 곳. 앞에 있는 곳일수록 대표. 찜질방 · 유람선 · 공연 · 화장품 · 옷은 앱이 try_ · buy_ 로 보내요 */
const TODO: Record<string, Record<string, string[]>> = {
  seoul: {
    '테마파크': ['kto-126498'],
    '등산·트레킹': ['kto-126479', 'nf-016', 'nf-019', 'kto-127220', 'kto-126480'],
    '한강·도심 러닝': ['kto-1059479', 'kto-1030763', 'kto-1059638'],
    '한강 치맥·자전거': ['kto-1059479', 'kto-1030763', 'kto-1059638'],
    '전통 공예': ['sv-18898', 'sv-27812', 'sv-25016'],
    '쿠킹 클래스': ['nf-048'],
    'K-Pop 댄스 클래스': ['nf-007', 'nf-008'],
    'e스포츠': ['nf-012'],
    '야구 직관': ['sk-2591873'],
    '편의점 투어': ['sv-50530'],
    '다이소': ['nf-062'],
    '대형마트 구경': ['sv-541', 'sv-9889'],
    '포장마차': ['sv-11053', 'sv-49551'],
    '전통주 체험': ['sv-54776', 'sk-4093468'],
    '퍼스널컬러 매칭': ['nf-051'],
    '안경 맞춤': ['sv-46887', 'sv-47643'],
    '사찰 방문': ['kto-126504', 'sv-2587', 'sv-3256', 'sv-6252'],
    '팝업 스토어': ['se-thehyundai-seoul', 'kto-2027870'],
    '빈티지': ['kto-1754832', 'sv-50156', 'sv-55150'],
  },
  gyeonggi: { '테마파크': ['kg-127797', 'kg-126719', 'kg-125578'], '등산·트레킹': ['kg-1624958', 'kg-4152152', 'kg-2569511'], '사찰 방문': ['kg-125531', 'kg-128926'] },
  busan: { '테마파크': ['kto-2815627'], '등산·트레킹': ['bv-396', 'kt-126196'], '사찰 방문': ['bs-yonggungsa', 'kto-126148'], '광안리 해변': ['bs-gwangalli'], '야구 직관': ['bv-527'] },
};
/** 못 먹는 것 → 이름·메뉴·소개 글에서 찾는 말. 고기 네 묶음(config.avoidRules)과 따로 더하는 규칙이에요 */
const FOOD_NO: Record<string, string> = {
  pork: '돼지|한돈|삼겹|오겹|목살|항정|갈매기살|가브리|껍데기|족발|보쌈|수육|순대|머[리릿]고기|제육|두루치기|돈[까가카]|카츠|햄|소시지|베이컨|스팸|부대찌개|감자탕|뼈|만두|딤섬|탕수|[짜자]장|짬뽕|마파|차슈|라멘|중식|중국|김치찌개|김치찜|김밥|분식|잡채|내장|곱창|막창|밀면|바[비베]큐|국밥(?!.*(소고기|한우))|^(?!.*(한우|소고기|쇠고기|소갈비|갈비탕|등심|안심|차돌|불고기|닭|양고기|양갈비|양꼬치|오리|장어)).*(고기|고깃|갈비)',
  beef: '한우|소고기|쇠고기|우설|[등안]심|차돌|양지|불고기|소갈비|갈비탕|갈비찜|떡갈비|육[회전개포사]|뭉티기|우육|규동|스테이?[크키]|함박|햄버거|버거|비프|설렁탕|곰탕|도가니|사골|소머리|우거지|선지|내장|해장국|양곰탕|곱창|대창|양구이|샤[부브]|쌀국수|냉면|온반|떡국|만두|미역국|국밥(?!.*돼지)|비빔밥|김밥|^(?!.*(돼지|한돈|삼겹|닭|양고기|양갈비|양꼬치|오리|장어)).*(고기|고깃|갈비)',
  shell: '[대꽃홍]게|게장|게살|크랩|킹크랩|새우|감바스|쉬림프|랍스|가재|조개|바지락|굴[국밥전짬순튀비매찜]|전복|꼬막|홍합|가리비|재첩|해물|해산물|짬뽕|팟타이|팟퐁|봉골레|꿍|칼국수|김치|순두부찌|김밥|만두',
  nuts: '땅콩|견과|호두|아몬드|잣[죽 ,]|피스타치오|캐슈|헤이즐|마카다미아|팟타이|마라|탄탄|깐풍|씨앗 ?호떡|강정|사테|훠궈|월남쌈|인도|커리',
  dairy: '치즈|크림|버터|우유|요거트|요구르트|피자|파스타|스파게|리[조소][또토]|그라탕|라[자쟈]냐|브런치|베이커리|빵|케이크|아이스크림|빙수|커리|카레|이탈리|프랑스|프렌치|양식',
  egg: '계란|달걀|에그|오므|오믈렛|지단|비빔밥|김밥|전집|빈대떡|파전|돈[까가카]|카츠|텐동|튀김|치킨|빵|베이커리|브런치|케이크|마요|라멘|냉면|쫄면|쌀국수|팟타이|오코노미|파스타|육회|떡국|만두',
  wheat: '국수|칼국|수제비|밀면|냉면|쫄면|라면|라멘|우동|소바|막국수|파스타|스파게|피자|빵|베이커리|버거|샌드|토스트|만두|딤섬|[짜자]장|짬뽕|탕수|중식|중국|돈[까가카]|카츠|튀김|치킨|통닭|강정|전집|빈대떡|파전|부침|텐동|떡볶|어묵|오뎅|핫도그|호떡|케이크|브런치|간장|양념|불고기|족발|부대찌개',
  spicy: '매운|매콤|얼큰|맵|불닭|불족|떡볶|닭갈비|낙지볶|낙곱새|[주쭈]꾸미|짬뽕|마라|훠궈|김치찌개|김치찜|순두부찌|부대찌개|육개장|매운탕|아[귀구]찜|해물찜|닭볶음탕|닭도리|제육|두루치기|비빔냉면|쫄면|비빔국수|비빔막|감자탕|뼈해장국|해장국|닭발|라면|커리',
};
/** 답 → 쓰는 규칙. 앞의 넷은 원래 있던 규칙이에요 */
const NO: Record<string, string[]> = {
  '돼지고기': ['pork'], '소고기': ['beef'], '해산물': ['sea', 'raw'], '갑각류': ['shell'], '견과류': ['nuts'], '유제품': ['dairy'], '달걀': ['egg'], '밀가루': ['wheat'], '내장류': ['offal'], '매운 음식': ['spicy'], '날음식': ['raw'],
};
const DIET: Record<string, string[]> = { '채식(베지테리언)': ['meat', 'sea', 'raw', 'offal'], '비건': ['meat', 'sea', 'raw', 'offal', 'dairy', 'egg'], '할랄': ['meat', 'offal'], '글루텐 프리': ['wheat'] };
/** 못 먹는 것 답이 있으면 그 답으로 규칙을 다시 정해요. 앱은 옛 서버를 위해 돼지고기만 골라도 meat 를 함께 보내서, 여기서 좁혀요 */
export function avoidOf(picks: string[] | undefined, avoid: string[] | undefined): { avoid: string[]; rules: Record<string, string> } | undefined {
  const no = (picks ?? []).filter((k) => k.startsWith('no:')).map((k) => NO[k.slice(3)] ?? []);
  const diet = (picks ?? []).filter((k) => k.startsWith('diet:')).map((k) => DIET[k.slice(5)] ?? []);
  if (!no.flat().length && !diet.flat().length) return undefined;
  const now = new Set([...no.flat(), ...diet.flat()]);
  const one = now.has('pork') || now.has('beef');
  // 갑각류만이면 생선은 먹을 수 있어요
  const fish = now.has('shell');
  for (const a of avoid ?? []) if (!(a === 'meat' && one && !now.has('meat')) && !(a === 'sea' && fish && !now.has('sea'))) now.add(a);
  return { avoid: [...now], rules: FOOD_NO };
}

interface Group {
  re?: string;
  tag?: string[];
  kind: string[];
  /** 대표 명소는 빼요 */
  local?: boolean;
  /** 저녁에 가야 하는 것 (고깃집 · 술집 · 야식) */
  eve?: boolean;
  /** 소개 글을 끝까지 봐요 */
  whole?: boolean;
  n?: number;
}
const SEE = ['must', 'shop'];
const g = (kind: string[], re?: string, tag?: string[], more: Partial<Group> = {}): Group => ({ kind, re, tag, ...more });
/** 살아보기 주제 → 그날 넣을 것들. 앞의 것이 동네를 정해요 */
export const LIVES: Record<string, Group[]> = {
  '대학생의 하루': [g(SEE, '대학로|홍대|이화여자대학교|커먼그라운드|대학교|캠퍼스|연트럴'), g(['eat'], '분식|떡볶이|국밥|백반|돈[가까]스|덮밥|라멘|김밥'), g(['cafe']), g(SEE, '네컷|오락|노래|소품|만화|플레이|포카')],
  '퇴근후 직장인의 저녁': [g(['eat'], '삼겹|목살|갈비(?!탕)|곱창|골뱅이|노가리|호프|족발|보쌈|차돌|고깃집|포차', undefined, { eve: true }), g(['eat'], '국밥|찌개|칼국수|백반|냉면|설렁탕|곰탕|해장국|제육'), g(['cafe']), g(SEE, '청계천|빌딩|광화문|여의도|을지로|서울광장|테헤란', ['night'])],
  '한국식 데이트': [g(SEE, undefined, ['date']), g(['cafe']), g(['eat'], '파스타|스테이크|와인|비스트로|한옥|이탈리|프렌치|분위기'), g(SEE, undefined, ['night'])],
  'K-Drama 속 하루': [g(SEE, '촬영|드라마|영화', ['celeb'], { n: 2, whole: true }), g(['eat'], '촬영|드라마|치킨|떡볶이|김밥|짜장|라면', undefined, { whole: true }), g(['cafe'], '촬영|드라마|방송|영화', ['celeb'], { whole: true })],
  '요즘 뜨는 동네 체험': [g(['shop', 'must'], '편집숍|플래그십|팝업|무신사|마뗑킴|아더에러|이구홈|스탠드오일|성수|가로수길|한남|연남', ['hot'], { n: 2 }), g(['cafe'], undefined, ['hot', 'mood']), g(['eat'], undefined, ['hot'])],
  '평범한 일상': [g(SEE, '시장', ['market'], { local: true }), g(['eat'], '백반|노포|오래|년째|기사식당|찌개|칼국수|국밥|손두부'), g(['cafe'], undefined, undefined, { local: true }), g(SEE, '산책|숲|길|공원|골목', ['walk'], { local: true })],
  '잠들지 않는 밤문화': [g(['eat'], '치킨|통닭|족발|곱창|포차|노가리|골뱅이|야식|호프', undefined, { eve: true }), g(SEE, '야시장|한강공원|청계천', ['night']), g(['shop', 'must'], '야시장|동대문|홍대|이태원|두타')],
  '현지인 찐 맛집': [g(['eat'], undefined, undefined, { n: 2 }), g(['cafe'], undefined, undefined, { local: true }), g(SEE, undefined, ['walk'], { local: true })],
  '한국인과 어울리기': [g(SEE, '공방|클래스|만들기|보드|방탈출|댄스|쿠킹|문화원'), g(['eat'], '삼겹|갈비(?!탕)|닭갈비|족발|보쌈|곱창|고깃집', undefined, { eve: true }), g(SEE, '한강|공원', ['park']), g(SEE, '노래|야시장|홍대', ['night'])],
  'K-Pop팬의 하루': [g(SEE, 'K-?POP|케이팝|아이돌|엔터테인먼트|하이브|케이스타|굿즈', ['kpop'], { n: 2, whole: true }), g(['cafe'], undefined, ['hot', 'mood', 'celeb']), g(['eat'], '떡볶이|치킨|삼겹|분식|김밥'), g(SEE, '플래그십|편집숍|소품|홍대|성수|명동', ['hot'])],
  '자연 속에서 하루': [g(SEE, '한강공원|숲|자락길|둘레길|산(?:$| |국립|공원)|수목원|호수|계곡|생태', undefined, { n: 2, local: true }), g(['eat'], '두부|보리밥|백반|산채|막국수|칼국수|닭백숙|비빔밥'), g(['cafe']), g(SEE, '산책|숲|길|전망', ['walk'], { local: true })],
  '옛 한국의 하루': [g(SEE, '궁(?:$| |\\()|한옥|종묘|민속|서원|향교|고택|성곽|가옥', ['heritage'], { n: 2 }), g(['eat'], '한정식|한옥|노포|년째|비빔밥|만두|전통'), g(['cafe'], '한옥|전통차|찻집|다원|다과'), g(SEE, '공예|한복|시장|인사동|쌈지|골동|공방')],
};
export const LIFE_DAY = { km: 1.6, score: 60, centers: 30, perKm: 3, vary: 6, eve: 18 * 60 + 15 };
/** 이틀에 하나, 많아도 셋까지만 */
export const livesOf = (picks: string[] | undefined, days: number) => [...new Set((picks ?? []).filter((k) => k.startsWith(LIFE)).map((k) => k.slice(LIFE.length)))].filter((k) => LIVES[k]).slice(0, Math.min(3, Math.max(1, Math.floor(days / 2))));
/** 누구나 가는 명소로 보는 이름: '동네'·'현지인' 주제에서는 빼요 */
const BIG = /유네스코|박물관|미술관|궁(?:$| |\()|종묘|왕릉|플라자|타워|기념관|면세|백화점|한옥마을|명동|N서울|롯데월드/;
const fits = (gr: Group, c: Scored, city: string) => {
  const p = c.p;
  if (!gr.kind.includes(p.kind) || (gr.local && (FAMOUS[city]?.includes(p.id) || BIG.test(p.name.ko) || (p.kind === 'cafe' && !c.ours)))) return false;
  if (!gr.re && !gr.tag) return p.kind !== 'eat' || !!c.ours;
  if (gr.tag?.some((t) => mtagsOf(p).includes(t))) return true;
  return !!gr.re && (plan(p, rx(gr.re)) > 0 || (!!gr.whole && rx(gr.re).test(p.info?.desc?.ko ?? '')));
};
/** 이 장소가 그 주제의 몇 번째 것인지 */
export const groupsOf = (life: string, c: Scored, city: string) => LIVES[life].flatMap((x, i) => (fits(x, c, city) ? [i] : []));
export interface LifeDay {
  life: string;
  at: [number, number];
  ids: string[];
  groups: number;
  /** 저녁에 가야 하는 곳 */
  eve: string[];
}
/** 그 주제의 것이 가장 잘 모여 있는 동네와 거기서 갈 곳들 */
export function lifeAt(life: string, city: string, all: Scored[], open: (c: Scored) => boolean, taken: Set<string>, luck: (id: string) => number, hotel?: [number, number]): LifeDay | undefined {
  const lists = LIVES[life].map((x) => all.filter((c) => c.p.geo && !taken.has(c.p.id) && fits(x, c, city) && open(c)).sort((a, b) => b.base - a.base));
  let best: (LifeDay & { v: number }) | undefined;
  for (const mid of lists[0].slice(0, LIFE_DAY.centers)) {
    const ids: string[] = [];
    const eve: string[] = [];
    let v = LIFE_DAY.vary * luck(mid.p.id) - (hotel ? (kmBetween(hotel, mid.p.geo) ?? 0) * 0.4 : 0);
    let groups = 0;
    LIVES[life].forEach((x, i) => {
      const near = (i ? lists[i] : [mid, ...lists[0].filter((c) => c !== mid)])
        .map((c) => ({ c, x: c === mid ? 99 : c.base - (kmBetween(mid.p.geo, c.p.geo) ?? 99) * LIFE_DAY.perKm, km: kmBetween(mid.p.geo, c.p.geo) ?? 99 }))
        .filter((c) => c.km <= LIFE_DAY.km && !ids.includes(c.c.p.id))
        .sort((a, b) => b.x - a.x)
        .slice(0, x.n ?? 1);
      if (near.length) groups++;
      for (const c of near) {
        ids.push(c.c.p.id);
        if (x.eve) eve.push(c.c.p.id);
        v += Math.max(-4, Math.min(14, c.x === 99 ? c.c.base : c.x));
      }
    });
    v += groups * 12;
    if (!best || v > best.v) best = { life, at: mid.p.geo!, ids, groups, eve, v };
  }
  const got = best && best.groups >= 2 ? best : undefined;
  return got;
}
