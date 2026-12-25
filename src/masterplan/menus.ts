/**
 * 식당의 메뉴 묶음: 한 여행에서 같은 메뉴를 되풀이하지 않게 봐요 (weights.sameMenu).
 * 관리자 사이트의 규칙 값(MasterConfig)에는 넣지 않아요. 저장할 때 서버가 모르는 칸은 거절해요.
 */
import type { CityPlace } from '../lib/cityCore';
import { rx } from './profiles';

/** 같은 자리에서 여러 묶음이 맞으면 위에 있는 것 (갈비탕 = 국밥·탕, 양갈비 = 양고기). 31개까지 */
export const MENU_RULES: { id: string; ko: string; pattern: string }[] = [
  { id: 'soup', ko: '국밥·탕', pattern: '국밥|곰탕|설렁탕|해장국|순댓|순대(?!구)|육개장|갈비탕|소머리|내장탕|추어탕|감자탕|도가니|우거지|선[지짓]국|뼈다귀|북어국|콩나물국|사골|미역국|만둣국|떡국|수구레국' },
  { id: 'blow', ko: '복어', pattern: '복국|복집|복어|복매운|복지리|복요리|까치복|복불고기|복튀김|복칼국수' },
  { id: 'cold', ko: '냉면·밀면', pattern: '냉면|밀면|면옥' },
  { id: 'memil', ko: '메밀·막국수', pattern: '메밀|모밀|막국수|소바' },
  { id: 'asia', ko: '동남아·인도 음식', pattern: '쌀국수|아시아 음식|베트남|태국|동남아|커리|카레|인도|분짜|케밥|타코|멕시코|팟타이|튀르키예|터키|뿌팟' },
  { id: 'noodle', ko: '칼국수·국수', pattern: '국[수숫시]|수제비|옹심이' },
  { id: 'fry', ko: '치킨', pattern: '치킨|통닭|닭강정|닭똥집|똥집' },
  { id: 'chick', ko: '삼계탕·닭', pattern: '삼계탕|백숙|닭(?!똥|강정|치킨|집)' },
  { id: 'duck', ko: '오리', pattern: '오리(?!엔|지|온)' },
  { id: 'lamb', ko: '양고기', pattern: '양꼬치|양고기|양갈비|징기스' },
  { id: 'offal', ko: '곱창·막창', pattern: '곱창|막창|대창|양구이|특양|양깃머리' },
  { id: 'bossam', ko: '족발·보쌈', pattern: '족발|보쌈|수육' },
  { id: 'yuk', ko: '육회', pattern: '육회|뭉티기' },
  { id: 'ftang', ko: '매운탕·생선탕', pattern: '매운탕|대구탕|동태|생태|해물탕|어탕|알탕|메기탕' },
  { id: 'raw', ko: '회·초밥', pattern: '횟집|회식당|회타운|회센[타터]|생선회|모[듬둠]회|(무침|자연산|광어|방어|민어|홍어|고등어|향어|참치)회|물회|회덮밥|회정식|회백반|활어|초밥|스시|사시미|참치|오마카세|세꼬시|자갈치|과메기' },
  { id: 'west', ko: '양식', pattern: '스테이크|파스타|스파게티|피자|브런치|이탈리|프랑스|프렌치|버거|리[조소][또토]|뇨끼|샐러드|샌드위치|비스트로|[경서]양식|양식당|양식집' },
  { id: 'bbq', ko: '고기구이·갈비', pattern: '갈비|갈빗|불고기|한우|등심|안심|차돌|소고기|쇠고기|생고기|삼겹|오겹|목살|항정|갈매기살|돼지고기|껍데기|고깃집|고기구이|정육식당|소금구이|숯불|화로구이' },
  { id: 'sea', ko: '해산물', pattern: '아[귀구][찜탕수 ]|게장|대게(?!닭)|꽃게|킹크랩|조개|낙지|낙곱새|[주쭈]꾸미|장어|생선|해산물|해물(?!칼|국수|짬|파전|순두)|굴[국밥전짬찜구]|생굴|전복|새우|갈치|고등어|가자미|꼬막|재첩|랍스|바닷가재|오징어|갈미' },
  { id: 'china', ko: '중식', pattern: '중식|중국|중화|짜장|짬뽕|탕수육|마라탕|훠궈|오향장육|양장피|마파|우육면|광동식' },
  { id: 'dump', ko: '만두', pattern: '만두|딤섬' },
  { id: 'japan', ko: '일식', pattern: '돈[가까]스|돈카츠|카츠|우동|라멘|텐동|규동|덮밥|이자카야|일식|일본식|히츠마부시|오코노미|꼬치구이' },
  { id: 'shabu', ko: '샤부샤부·전골', pattern: '샤[부브]|전골|스키야키' },
  { id: 'jeon', ko: '전·빈대떡', pattern: '빈대떡|파전|전집|부침개|모[듬둠]전' },
  { id: 'tofu', ko: '두부·찌개', pattern: '두부|찌개|청국장|된장|비지|콩국' },
  { id: 'snack', ko: '분식', pattern: '떡볶이|김밥|쫄면|분식|라볶이' },
  { id: 'rice', ko: '한정식·백반', pattern: '한정식|비빔밥|쌈밥|백반|보리밥|돌솥|솥밥|산채|기사식당|쌈정식|두루치기|제육' },
];

const memo = new WeakMap<CityPlace, number>();
/** 이 식당의 메뉴 묶음 번호 (MENU_RULES 의 자리 · 모르면 -1) */
export function menuOf(p: CityPlace): number {
  if (p.kind !== 'eat') return -1;
  let v = memo.get(p);
  if (v === undefined) {
    v = -1;
    // 이름이 가장 믿을 만하고, 메뉴판은 첫 줄이 대표 메뉴예요. 한 글 안에서는 먼저 나온 말을 따라요
    for (const text of [p.name.ko, p.info?.price?.ko, p.info?.desc.ko]) {
      if (!text) continue;
      let first = Infinity;
      for (let i = 0; i < MENU_RULES.length; i++) {
        const x = text.search(rx(MENU_RULES[i].pattern));
        if (x >= 0 && x < first) {
          first = x;
          v = i;
        }
      }
      if (v >= 0) break;
    }
    memo.set(p, v);
  }
  return v;
}
