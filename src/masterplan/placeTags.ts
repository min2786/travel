/**
 * 장소 태그(place_tags)를 일정에 쓰는 규칙. 태그를 안 넘기면 결과는 태그가 없을 때와 똑같아요.
 *  - 메뉴: 글자로 알아맞히던 메뉴 묶음을 태그로 더 정확하게 (menus.ts 의 번호를 그대로 쓰고 26번부터 더해요)
 *  - 못 먹는 것: 글에 안 적혀 있어도 대표 음식이 못 먹는 것이면 빼요
 *  - 비: 비 오는 날에는 밖에 있는 곳의 점수를 빼요
 */
import type { CityPlace } from '../lib/cityCore';
import { menuOf } from './menus';

export type Guide = [fit: number, stay: number, from: number, to: number, like?: string[]];
export interface TagInfo {
  /** 장소 id → 종류 태그 (중심이 되는 것부터) */
  t?: Record<string, string[]>;
  /** 식당 id → 메뉴 묶음 번호. 서버는 t 대신 이것을 읽어요 (작게, DB 에서 menuFromTags 와 같은 규칙으로 만들어요) */
  menu?: Record<string, number>;
  /** 장소 id → 0 실내 · 1 안팎이 섞임 · 2 밖. 없으면 비 오는 날 규칙이 꺼져요 */
  air?: Record<string, number>;
  /** 장소 id → 대표 음식이 걸리는 '못 먹는 것' (sea raw offal meat) */
  no?: Record<string, string[]>;
  /** 장소 id → [처음 온 여행자에게 맞는 정도 0~3, 머무는 분(모르면 0), 이 시각(분) 뒤가 좋음(0 = 상관없음), 이 시각 전이 좋음(0), 이 취향이면 일부러 감] */
  guide?: Record<string, Guide>;
}

/** 장소 안내 자료(guide)의 점수: 처음 온 여행자에게 맞는 정도 0~3 → 식당·카페 / 볼거리·매장.
 *  liked: 고른 취향의 사람이 일부러 가는 곳이면 더하는 점수 */
export const GUIDE = { food: [-12, -3, 0, 0.5], see: [-8, -3, 0, 6], liked: 1, off: 9 };

/** 26번부터의 묶음 이름 (menus.ts 의 묶음을 더 나눈 것). 30번까지 */
export const MORE_MENUS = ['소고기구이', '닭갈비·찜닭', '게', '장어', '인도 음식'];
const BLOW = 1;
const MEMIL = 3;
/** 태그에는 한정식으로 적혔지만 간장게장이 대표인 집 (한 여행에서 게장을 두 번 먹지 않게) */
const MENU_FIX: Record<string, number> = { 진사댁: 28, 큰기와집: 28 };
/** 종류 태그 → 메뉴 묶음 번호 */
const MENU_NO: Record<string, number> = {
  국밥: 0, 곰탕설렁탕: 0, 해장국감자탕: 0, 냉면막국수: 2, 밀면: 2, 동남아: 4, 국수메밀: 5, 칼국수수제비: 5, 치킨: 6, 삼계탕백숙: 7, 오리: 8, 양고기: 9,
  곱창막창: 10, 족발보쌈: 11, 육회뭉티기: 12, 추어탕매운탕: 13, 회: 14, 초밥: 14, 파스타이탈리아: 15, 스테이크양식: 15, 피자: 15, 버거샌드위치: 15, 브런치: 15, 샐러드건강식: 15,
  돼지구이: 16, 생선구이조림: 17, 아귀찜해물찜: 17, 낙지문어: 17, 조개굴새우: 17, 중식: 18, 만두: 19, 일식: 20, 찌개전골: 21, 전빈대떡: 22, 두부묵: 23, 분식: 24, 한정식백반: 25, 비빔밥솥밥: 25, 죽: 25,
  소고기구이: 26, 불고기: 26, 갈비찜: 26, 닭갈비찜닭: 27, 게장대게: 28, 장어: 29, 인도중동: 30,
};
/** 묶음 번호 → 큰 갈래. 바로 앞 끼니와 같은 갈래면 조금 빼요 (어제 저녁 돼지고기, 오늘 점심 소고기) */
const KIN = [1, 4, 3, 3, 9, 3, 2, 2, 5, 5, 5, 5, 5, 1, 4, 6, 5, 4, 7, 7, 8, 1, 10, 1, 11, 12, 5, 2, 4, 4, 13];
export const KIN_NAME = ['', '국물', '닭', '면', '해산물', '고기', '양식', '중식', '일식', '동남아 음식', '전', '분식', '한식 밥상', '인도 음식'];

/** 종류 태그에서 메뉴 묶음 번호 고르기 (중심이 되는 태그부터 보고, 없으면 undefined) */
export const menuFromTags = (t: string[] = []) => t.map((x) => MENU_NO[x]).find((no) => no !== undefined);
/** 이 식당의 메뉴 묶음 번호 (모르면 -1) */
export function menuNo(p: CityPlace, tags?: TagInfo): number {
  const old = menuOf(p);
  if (!tags || p.kind !== 'eat' || old === BLOW) return old;
  const no = MENU_FIX[p.name.ko] ?? tags.menu?.[p.id] ?? menuFromTags(tags.t?.[p.id]);
  return no === undefined ? old : no === 5 && old === MEMIL ? MEMIL : no;
}
/** 바로 앞 끼니와 같은 갈래일 때 빼는 점수 (weights.sameKin 이 없을 때) */
export const SAME_KIN = 4;
/** 묶음 번호의 큰 갈래 (모르면 0) */
export const kinOf = (no: number) => (no < 0 ? 0 : KIN[no]);

/** 비 오는 날 빼는 점수 [실내, 안팎이 섞임, 밖] · walk: 비 오는 날 걷는 1분마다 더 느끼는 분 */
export const RAIN = { air: [0, 2, 5], walk: 0.7 };
export const RAIN_NOTE = ['', '비 오는 날 (안팎이 섞인 곳)', '비 오는 날 (밖에 있는 곳)'];
