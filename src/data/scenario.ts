/**
 * 시뮬레이터(아이폰 시안)의 여행 중 시나리오를 대구 일정에 맞춘 데이터.
 * 장소별 AI 제안·알림(CTX), GPS 도착 확인(ASK), 내 주변(NEAR), 이동 방법(MODES),
 * 지도 위치(MAP), 3일차 추천 규칙에 쓰여요. 모두 시안용 샘플이에요.
 */
import type { PlaceTag } from '../trip/recoPrep';
import { hm, type Leg, type PlanStop, type StopKind } from '../engine';
import { cleanPlaceName, googleWebUrl, kakaoWebUrl, naverWebUrl, type RoutePoint } from '../lib/route';
import type { Localized } from '../i18n';
import type { Media, StopContent } from './daegu';
import type { Move } from '../trip/tasteStore';

const L = (ja: string, ko: string): Localized => ({ ja, ko });

export type Tone = 'g' | 'y' | 'r';

/** 일정에 새로 들어가는 블록 (AI 제안·들르기) */
export interface NewBlock {
  id: string;
  /** 추천 메뉴에서 추가한 일정 표시 */
  origin?: 'ai';
  stop: Omit<PlanStop, 'id' | 'legToNext'>;
  content: StopContent;
  /** 앞 블록에서 이 블록까지 이동 */
  legIn: Leg;
}

export type SuggestionAction =
  | { kind: 'insert'; block: NewBlock }
  | { kind: 'replace'; target: string; content: Partial<StopContent>; stop?: Partial<PlanStop> }
  | { kind: 'none' };

export interface Suggestion {
  name: Localized;
  sub: Localized;
  tag: Localized;
  tone: Tone;
  evidence?: { curators: number; editorPick: boolean; media: Media[] };
  action: SuggestionAction;
}

export interface StopContext {
  alert?: { text: Localized; tone: Tone };
  ai?: { msg: Localized; groups: { label?: Localized; options: Suggestion[] }[] };
}

const block = (
  id: string,
  kind: StopKind,
  stayMin: number,
  name: Localized,
  note: Localized,
  stamp: Localized,
  stampColor: string,
  legIn: Leg,
  extra: Partial<StopContent> = {},
  hours?: PlanStop['hours'],
): NewBlock => ({
  id,
  origin: 'ai',
  stop: { kind, stayMin, hours },
  content: { name, note, stamp, stampColor, ...extra },
  legIn,
});

/** 장소별 상황 안내 + AI 제안 (누르면 타임라인에 반영) */
export const CTX: Record<string, StopContext> = {
  kundae: {
    ai: {
      msg: L(
        '30分ほど余裕ができました。キム・グァンソク通りへ行く途中に寄る所を選んでおきましょう。',
        '30분 여유가 생겼어요. 김광석길 가는 길에 들를 곳을 골라 두세요.',
      ),
      groups: [
        {
          options: [
            {
              name: L('薬令市 韓医薬博物館', '약령시 한의약박물관'),
              sub: L('途中・徒歩5分・無料', '가는 길 · 도보 5분 · 무료'),
              tag: L('途中', '가는 길'),
              tone: 'g',
              action: {
                kind: 'insert',
                block: block(
                  'museum',
                  'must',
                  40,
                  L('薬令市 韓医薬博物館', '약령시 한의약박물관'),
                  L('350年続く漢方市場・無料・18:00まで', '350년 한방 시장 · 무료 · 18:00까지'),
                  L('見学！', '관람 완료'),
                  '#6d5bb8',
                  { mode: 'walk', minutes: 5 },
                  { rating: { score: 4.5, count: 61 } },
                  { open: hm('09:00'), close: hm('18:00') },
                ),
              },
            },
            {
              name: L('韓屋カフェでひと休み', '한옥 카페에서 쉬기'),
              sub: L('近代路地のすぐ横', '근대골목 바로 옆'),
              tag: L('ゆったり', '여유'),
              tone: 'g',
              evidence: { curators: 18, editorPick: false, media: ['ig', 'blog'] },
              action: {
                kind: 'insert',
                block: block(
                  'hanokcafe',
                  'cafe',
                  40,
                  L('韓屋カフェ', '한옥 카페'),
                  L('近代路地の韓屋カフェ・ひと休み', '근대골목 한옥 카페 · 쉬어가기'),
                  L('ひと息', '한 모금'),
                  '#8a5f00',
                  { mode: 'walk', minutes: 3 },
                  { evidence: { curators: 18, editorPick: false, media: ['ig', 'blog'] } },
                  { open: hm('10:00'), close: hm('22:00') },
                ),
              },
            },
            {
              name: L('宿で休む', '숙소에서 쉬기'),
              sub: L('チェックイン・荷物整理', '체크인 · 짐 정리'),
              tag: L('休憩', '휴식'),
              tone: 'y',
              action: {
                kind: 'insert',
                block: block(
                  'rest',
                  'stay',
                  50,
                  L('宿で休む', '숙소에서 쉬기'),
                  L('チェックイン・荷物整理', '체크인 · 짐 정리'),
                  L('充電完了', '충전 완료'),
                  '#2f6f9f',
                  { mode: 'taxi', minutes: 10 },
                ),
              },
            },
          ],
        },
      ],
    },
  },
  apsan: {
    ai: {
      msg: L(
        'そろそろ夕食の時間です。宿に戻りそうなので2パターン用意しました。',
        '저녁 시간이 다가와요. 숙소로 돌아가실 것 같아서 두 가지로 준비했어요.',
      ),
      groups: [
        {
          label: L('途中で食べる', '가는 길에 먹기'),
          options: [
            {
              name: L('安芝廊コプチャン通り', '안지랑 곱창골목'),
              sub: L('タクシー15分・地元の常連多め', '택시 15분 · 현지인 단골'),
              tag: L('途中', '가는 길'),
              tone: 'g',
              evidence: { curators: 41, editorPick: false, media: ['yt', 'blog', 'ig'] },
              action: {
                kind: 'replace',
                target: 'dinner',
                content: {
                  name: L('夕食・安芝廊(アンジラン)コプチャン通り', '저녁 · 안지랑 곱창골목'),
                  note: L('地元の人が通うホルモン焼き', '현지인 단골 곱창·막창'),
                },
              },
            },
            {
              name: L('前山カフェ通りのチムタク', '앞산 카페거리 찜닭'),
              sub: L('ケーブルカーの下・21:00まで', '케이블카 아래 · 21:00까지'),
              tag: L('途中', '가는 길'),
              tone: 'g',
              evidence: { curators: 22, editorPick: true, media: ['blog', 'ct'] },
              action: {
                kind: 'replace',
                target: 'dinner',
                content: {
                  name: L('夕食・前山カフェ通りのチムタク', '저녁 · 앞산 카페거리 찜닭'),
                  note: L('ケーブルカーの下・21:00まで', '케이블카 아래 · 21:00까지'),
                  evidence: { curators: 22, editorPick: true, media: ['blog', 'ct'] },
                },
                stop: { hours: { open: hm('11:00'), close: hm('21:00'), lastEntry: hm('20:00') } },
              },
            },
          ],
        },
        {
          label: L('宿の近くで食べる', '숙소 근처에서 먹기'),
          options: [
            {
              name: L('東城路ナプチャクマンドゥ', '동성로 납작만두·떡볶이'),
              sub: L('宿から徒歩3分・23:00まで', '숙소 도보 3분 · 23:00까지'),
              tag: L('宿の近く', '숙소 근처'),
              tone: 'y',
              evidence: { curators: 14, editorPick: false, media: ['blog', 'cafe'] },
              action: {
                kind: 'replace',
                target: 'dinner',
                content: {
                  name: L('夕食・東城路ナプチャクマンドゥ', '저녁 · 동성로 납작만두'),
                  note: L('宿から徒歩3分・23:00まで', '숙소 도보 3분 · 23:00까지'),
                  evidence: { curators: 14, editorPick: false, media: ['blog', 'cafe'] },
                },
                stop: { hours: { open: hm('11:00'), close: hm('23:00') } },
              },
            },
          ],
        },
      ],
    },
  },
  dinner: {
    alert: {
      text: L(
        '食事のあとオリーブヤングまで地下鉄20分。買い物の時間は十分あります。',
        '식사 끝나면 올리브영까지 지하철 20분이에요. 쇼핑 시간 충분해요.',
      ),
      tone: 'g',
    },
  },
  oy: {
    alert: { text: L('閉店50分前にお知らせします。', '마감 50분 전에 알려드릴게요.'), tone: 'g' },
    ai: {
      msg: L(
        '明日は出国時間から逆算しました。朝10時に開くお店だけ選んでおきますね。',
        '내일은 출국 시간에서 거꾸로 계산했어요. 오전 10시에 여는 곳만 골라 둘게요.',
      ),
      groups: [],
    },
  },
  seomun: {
    ai: {
      msg: L(
        '1時間ほど余裕があります。お昼の前に青蘿の丘を散歩しませんか？タクシー5分です。',
        '1시간 여유가 있어요. 점심 전에 청라언덕 산책 어때요? 택시 5분이에요.',
      ),
      groups: [
        {
          options: [
            {
              name: L('青蘿の丘を散歩', '청라언덕 산책'),
              sub: L('タクシー5分・無料', '택시 5분 · 무료'),
              tag: L('途中', '가는 길'),
              tone: 'g',
              action: {
                kind: 'insert',
                block: block(
                  'chungna',
                  'must',
                  30,
                  L('青蘿(チョンナ)の丘を散歩', '청라언덕 산책'),
                  L('洋館と坂道・無料', '선교사 주택과 언덕길 · 무료'),
                  L('散歩完了', '산책 완료'),
                  '#17673a',
                  { mode: 'taxi', minutes: 5 },
                ),
              },
            },
            {
              name: L('そのまま市場を見る', '그대로 시장 구경'),
              sub: L('西門市場', '서문시장'),
              tag: L('ゆったり', '여유'),
              tone: 'g',
              action: { kind: 'none' },
            },
          ],
        },
      ],
    },
  },
  bag: {
    alert: {
      text: L(
        '空港までタクシー20分。16:30までに十分間に合います。',
        '공항까지 택시 20분이에요. 16:30까지 여유 있어요.',
      ),
      tone: 'y',
    },
  },
};

/** GPS 도착 확인 창 */
export interface Ask {
  icon: 'airplane-outline' | 'bed-outline';
  where: Localized;
  q: Localized;
  d: Localized;
  yes: [Localized, Localized];
  alt?: [Localized, Localized];
  no: [Localized, Localized];
  /** 새 날 아침 버전: 해돋이 머리 + "새로운 날이 밝았어요" */
  morning?: boolean;
  /** 아침 인사(체크아웃 없는 날): 도장·GPS 표시 없음, 예 = 오늘 일정 보기 */
  greet?: boolean;
}

export const ASK: Record<string, Ask> = {
  ap: {
    icon: 'airplane-outline',
    where: L('大邱国際空港 国際線到着ロビー', '대구국제공항 국제선 도착장'),
    q: L('入国しましたか？', '입국하셨나요?'),
    d: L(
      '大邱空港に着きましたね。入国審査が終わったら、パスポートに最初のスタンプを押しますね。',
      '비행기에서 내린 걸 확인했어요. 입국 심사를 마치면 여권에 첫 도장을 찍어 드릴게요.',
    ),
    yes: [L('はい、入国しました', '네, 입국했어요'), L('入国！', '입국!')],
    no: [
      L('まだ審査中です', '아직 심사 중이에요'),
      L('審査が終わったらまた聞きますね', '입국 심사 끝나면 다시 물어볼게요'),
    ],
  },
  lug: {
    icon: 'bed-outline',
    where: L('東城路の宿 (登録したホテル)', '동성로 숙소 (등록한 호텔)'),
    q: L('チェックインしましたか？', '체크인하셨나요?'),
    d: L(
      '登録した宿に初めて入りましたね。チェックインは15:00からです。',
      '등록해 둔 숙소에 처음 들어오셨네요. 체크인은 15:00부터예요.',
    ),
    yes: [L('チェックイン完了', '체크인 완료'), L('チェックイン', '체크인')],
    alt: [L('荷物だけ預けました', '짐만 맡겼어요'), L('荷物OK', '짐 맡김')],
    no: [L('まだ外です', '아직 밖이에요'), L('宿の前に来たらまた聞きますね', '숙소 앞에 오면 다시 물어볼게요')],
  },
  co: {
    icon: 'bed-outline',
    morning: true,
    where: L('東城路の宿', '동성로 숙소'),
    q: L('チェックアウトしましたか？', '체크아웃하셨나요?'),
    d: L(
      'おはようございます。今日のチェックアウトは11:00までです。大きな荷物はフロントに預けておけば、空港へ向かう前に受け取りに寄ればOKです。',
      '좋은 아침이에요. 오늘은 체크아웃이 11:00까지예요. 큰 짐은 프런트에 맡겨 두면 공항 가기 전에 찾으러 들르면 돼요.',
    ),
    yes: [L('チェックアウト完了', '체크아웃 완료'), L('チェックアウト', '체크아웃')],
    alt: [L('荷物を預けてチェックアウトしました', '짐 맡기고 체크아웃했어요'), L('荷物OK', '짐 맡김')],
    no: [
      L('まだ部屋です', '아직 방이에요'),
      L('10:30にもう一度お知らせします', '10:30에 체크아웃 시간을 다시 알려 드릴게요'),
    ],
  },
  h1: {
    icon: 'bed-outline',
    where: L('東城路の宿', '동성로 숙소'),
    q: L('宿に戻りましたか？', '숙소에 돌아오셨나요?'),
    d: L(
      '今日の予定はここまで。スタンプを押して、明日の予定を先にお見せしますね。',
      '오늘 일정은 여기까지예요. 도장을 찍고 내일 일정을 미리 보여드릴게요.',
    ),
    yes: [L('はい、今日はおしまい', '네, 오늘 마무리'), L('おやすみ', '굿밤')],
    no: [
      L('もう少し遊びます', '조금 더 놀래요'),
      L('宿の近くで遅くまで開いている所を探しておきます', '숙소 근처 늦게까지 여는 곳을 찾아 둘게요'),
    ],
  },
  fly: {
    icon: 'airplane-outline',
    where: L('大邱国際空港 国際線出発ロビー', '대구국제공항 국제선 출국장'),
    q: L('搭乗手続きは終わりましたか？', '탑승 수속 마치셨나요?'),
    d: L(
      '最後のスタンプです。旅の間に集めたスタンプをパスポートのページでお見せしますね。',
      '마지막 도장이에요. 여행 동안 모은 도장을 여권 페이지로 보여드릴게요.',
    ),
    yes: [L('手続き完了、出国！', '수속 완료, 출국!'), L('出国！', '출국!')],
    no: [
      L('まだです', '아직이에요'),
      L('チェックインカウンターの場所をお知らせします', '수속 카운터 위치를 알려드릴게요'),
    ],
  },
};

/** 새 날 아침 인사 (첫 일정이 체크아웃이 아닌 날). 하루에 한 번, 첫 일정 약 1시간 전 이내에 앱을 처음 열 때. */
export function greetAsk(
  first: { time: string; name: Localized },
  last: { time: string; name: Localized },
  n: number,
): Ask {
  const strip = (x: string) => x.replace(/^(ランチ・|夕食・|점심 · |저녁 · )/, '');
  return {
    icon: 'bed-outline',
    morning: true,
    greet: true,
    where: L('', ''),
    q: L('楽しい旅を始めましょう！', '즐거운 여행을 시작하세요!'),
    d: L(
      `今日は${first.time} ${strip(first.name.ja)}からスタート。${n}か所に寄って、最後は${last.time} ${strip(last.name.ja)}です。今日もスタンプをたくさん集めましょう。`,
      `오늘은 ${first.time} ${strip(first.name.ko)}부터 시작해요. ${n}곳을 들르고, 마지막은 ${last.time} ${strip(last.name.ko)}예요. 오늘도 도장 많이 모아 봐요.`,
    ),
    yes: [L('今日の予定を見る', '오늘 일정 보기'), L('', '')],
    no: [
      L('もう少し休みます', '조금 더 쉴래요'),
      L('最初の予定の30分前にまたお知らせします', '첫 일정 30분 전에 다시 알려 드릴게요'),
    ],
  };
}

/** 내 주변 · 직접 찾기 · 3일차 후보 */
export type NearCat = 'eat' | 'cafe' | 'see' | 'shop';
export interface NearPlace {
  id: string;
  cat: NearCat;
  name: Localized;
  dist: Localized;
  hours: Localized;
  tone: Tone;
  curators: number;
  leg: Leg;
  close?: number;
  /** 분위기 · 조용함 · 현지인 · 실내 · 노을 같은 태그 (서버 자료에 있을 때) */
  tags?: PlaceTag[];
  /** 별점 (서버 자료에 있을 때). 내 주변 별점순에 써요 */
  rating?: number;
}

const np = (
  id: string,
  cat: NearCat,
  ja: string,
  ko: string,
  dist: Localized,
  hours: Localized,
  tone: Tone,
  curators: number,
  leg: Leg,
  close?: string,
): NearPlace => ({ id, cat, name: L(ja, ko), dist, hours, tone, curators, leg, close: close ? hm(close) : undefined });

const walk = (m: number): Leg => ({ mode: 'walk', minutes: m });
const taxi = (m: number): Leg => ({ mode: 'taxi', minutes: m });

export const NEAR: Record<'air' | 'apsan' | 'town', NearPlace[]> = {
  air: [
    np(
      'n-fc',
      'eat',
      '国際線フードコートのビビンバ',
      '국제선 푸드코트 비빔밥',
      L('徒歩2分', '도보 2분'),
      L('21:00まで', '21:00까지'),
      'g',
      12,
      walk(2),
      '21:00',
    ),
    np(
      'n-cvs',
      'shop',
      'コンビニ・SIM/交通カード',
      '편의점 · 유심/교통카드',
      L('徒歩1分', '도보 1분'),
      L('24時間', '24시간'),
      'g',
      0,
      walk(1),
    ),
    np(
      'n-fx',
      'shop',
      '両替所',
      '환전소',
      L('徒歩3分', '도보 3분'),
      L('20:00まで', '20:00까지'),
      'y',
      0,
      walk(3),
      '20:00',
    ),
    np(
      'n-taxi',
      'see',
      'タクシー乗り場',
      '택시 승강장',
      L('徒歩2分', '도보 2분'),
      L('いつでも', '언제나'),
      'g',
      0,
      walk(2),
    ),
  ],
  apsan: [
    np(
      'n-sunset',
      'see',
      '前山 夕日展望台',
      '앞산 해넘이 전망대',
      L('徒歩10分', '도보 10분'),
      L('いつでも', '언제나'),
      'g',
      21,
      walk(10),
    ),
    np(
      'n-apcafe',
      'cafe',
      '前山カフェ通り',
      '앞산 카페거리',
      L('タクシー5分', '택시 5분'),
      L('22:00まで', '22:00까지'),
      'g',
      17,
      taxi(5),
      '22:00',
    ),
    np(
      'n-anjirang',
      'eat',
      '安芝廊コプチャン通り',
      '안지랑 곱창골목',
      L('タクシー10分', '택시 10분'),
      L('24:00まで', '24:00까지'),
      'g',
      41,
      taxi(10),
      '24:00',
    ),
    np(
      'n-appark',
      'see',
      '前山公園の散歩道',
      '앞산공원 산책길',
      L('徒歩5分', '도보 5분'),
      L('いつでも', '언제나'),
      'g',
      9,
      walk(5),
    ),
  ],
  town: [
    np(
      'n-napjak',
      'eat',
      'ナプチャクマンドゥの店',
      '납작만두 가게',
      L('徒歩3分', '도보 3분'),
      L('23:00まで', '23:00까지'),
      'g',
      19,
      walk(3),
      '23:00',
    ),
    np(
      'n-hanok',
      'cafe',
      '韓屋カフェ',
      '한옥 카페',
      L('徒歩4分', '도보 4분'),
      L('22:00まで', '22:00까지'),
      'g',
      17,
      walk(4),
      '22:00',
    ),
    np(
      'n-chungna',
      'see',
      '青蘿の丘',
      '청라언덕',
      L('徒歩10分', '도보 10분'),
      L('いつでも', '언제나'),
      'g',
      28,
      walk(10),
    ),
    np(
      'n-yak',
      'see',
      '薬令市 韓医薬博物館',
      '약령시 한의약박물관',
      L('徒歩8分', '도보 8분'),
      L('18:00まで', '18:00까지'),
      'y',
      13,
      walk(8),
      '18:00',
    ),
    np(
      'n-suseong',
      'see',
      '寿城池の夜景',
      '수성못 야경',
      L('タクシー20分', '택시 20분'),
      L('いつでも', '언제나'),
      'g',
      33,
      taxi(20),
    ),
    np(
      'n-zakka',
      'shop',
      '東城路の雑貨店',
      '동성로 소품숍',
      L('徒歩2分', '도보 2분'),
      L('21:00まで', '21:00까지'),
      'g',
      11,
      walk(2),
      '21:00',
    ),
    np(
      'n-83',
      'see',
      '83タワー 夜景',
      '83타워 야경',
      L('タクシー15分', '택시 15분'),
      L('22:00まで', '22:00까지'),
      'g',
      25,
      taxi(15),
      '22:00',
    ),
  ],
};

export const NEAR_KIND: Record<NearCat, StopKind> = { eat: 'eat', cafe: 'cafe', see: 'must', shop: 'shop' };

/** 지금 있는 곳 → 내 주변 지역 */
export function areaOf(stopId: string): keyof typeof NEAR {
  if (stopId === 'ap' || stopId === 'fly') return 'air';
  if (stopId === 'apsan') return 'apsan';
  return 'town';
}

/** 이동 방법 고르기 (거리별). minutes 를 고르면 엔진이 뒤 일정을 다시 계산해요. */
export interface ModeOption {
  /** 이동수단 그림 이름 (src/ui/move.ts) */
  art: string;
  name: Localized;
  desc: Localized;
  tone: Tone;
  leg: Leg;
}

/**
 * 이동 취향이 먼저 오게 줄 세워요 (민 2026-12-17: 시내버스·지하철 같은 대중교통 먼저).
 * 맞는 게 없으면 원래 순서 그대로 (가까운 거리는 도보가 먼저).
 */
export function modeOptions(leg: Leg, toAirport: boolean, move: Move = 'transit'): ModeOption[] {
  const kind = (o: ModeOption) => (o.leg.mode === 'walk' ? 'walk' : o.leg.mode === 'taxi' ? 'taxi' : 'transit');
  const rank = (o: ModeOption) => (kind(o) === move && !(move === 'walk' && o.tone === 'r') ? 0 : 1);
  return baseModeOptions(leg, toAirport)
    .map((o, i) => ({ o, i }))
    .sort((a, b) => rank(a.o) - rank(b.o) || a.i - b.i)
    .map((x) => x.o);
}

function baseModeOptions(leg: Leg, toAirport: boolean): ModeOption[] {
  const m = leg.minutes;
  if (toAirport)
    return [
      {
        art: 'taxi',
        name: L('タクシー (カカオT)', '택시 (카카오 T)'),
        desc: L(`約${m}分・15,000ウォン前後`, `약 ${m}분 · 15,000원 안팎`),
        tone: 'g',
        leg: { mode: 'taxi', minutes: m },
      },
      {
        art: 'subway',
        name: L('地下鉄1号線+徒歩', '지하철 1호선 + 도보'),
        desc: L('約40分・1,500ウォン・峨洋橋駅から徒歩', '약 40분 · 1,500원 · 아양교역에서 도보'),
        tone: 'y',
        leg: { mode: 'subway', minutes: 40 },
      },
      {
        art: 'bus',
        name: L('急行バス', '급행버스'),
        desc: L('約45分・1,500ウォン・15分おき', '약 45분 · 1,500원 · 배차 15분'),
        tone: 'y',
        leg: { mode: 'bus', minutes: 45 },
      },
    ];
  // 공유 자전거 · 렌터카는 당분간 뺐어요 (민 2026-12-15). 그림 파일은 남겨 둬요
  if (leg.mode === 'walk' && m <= 12)
    return [
      {
        art: 'walk',
        name: L('徒歩', '도보'),
        desc: L(`${m}分・無料`, `${m}분 · 무료`),
        tone: 'g',
        leg: { mode: 'walk', minutes: m },
      },
      {
        art: 'taxi',
        name: L('タクシー (カカオT)', '택시 (카카오 T)'),
        desc: L('約4分・4,800ウォン前後', '약 4분 · 4,800원 안팎'),
        tone: 'g',
        leg: { mode: 'taxi', minutes: 4 },
      },
    ];
  return [
    {
      art: 'taxi',
      name: L('タクシー (カカオT)', '택시 (카카오 T)'),
      desc: L(`約${m}分・すぐ出発`, `약 ${m}분 · 바로 출발`),
      tone: 'g',
      leg: { mode: 'taxi', minutes: m },
    },
    {
      art: 'subway',
      name: L('地下鉄', '지하철'),
      desc: L(`約${m + 10}分・1,500ウォン`, `약 ${m + 10}분 · 1,500원`),
      tone: 'g',
      leg: { mode: 'subway', minutes: m + 10 },
    },
    {
      art: 'bus',
      name: L('市内バス', '시내버스'),
      desc: L(`約${m + 20}分・1,500ウォン・15~20分おき`, `약 ${m + 20}분 · 1,500원 · 배차 15~20분`),
      tone: 'y',
      leg: { mode: 'bus', minutes: m + 20 },
    },
    {
      art: 'walk',
      name: L('徒歩', '도보'),
      desc: L(`約${m * 4}分`, `약 ${m * 4}분`),
      tone: 'r',
      leg: { mode: 'walk', minutes: m * 4 },
    },
  ];
}

/** 길찾기용 지점: 한국어 이름 + 좌표 (GEO 에 없으면 이름만) */
const ROUTE_NAME: Record<string, string> = {
  ap: '대구국제공항',
  fly: '대구국제공항',
  lug: '동성로 숙소',
  co: '동성로 숙소',
  h1: '동성로 숙소',
  bag: '동성로 숙소',
};
const HOTEL_IDS = ['lug', 'co', 'h1', 'bag'] as const;
const HOTEL_DEFAULT = { name: '동성로 숙소', geo: [128.5958, 35.8694] as [number, number] };
/** 온보딩에서 고른 숙소로 길찾기 이름·좌표를 바꿔요 (없으면 샘플 동성로 숙소) */
export function setHotelPlace(h?: { name: string; lat?: number; lng?: number } | null) {
  for (const id of HOTEL_IDS) {
    ROUTE_NAME[id] = h?.name || HOTEL_DEFAULT.name;
    GEO[id] = h?.lat != null && h?.lng != null ? [h.lng, h.lat] : (GEO_DEFAULT[id] ?? HOTEL_DEFAULT.geo);
  }
}

export function routePoint(id: string, ko: string): RoutePoint {
  const g = GEO[id];
  return { name: ROUTE_NAME[id] ?? cleanPlaceName(ko), lat: g?.[1], lng: g?.[0] };
}

/** 지도 앱 길찾기 링크: 출발지·도착지·이동 방법을 넣은 채로 (민 2026-12-16) */
export function mapLinks(from: RoutePoint, to: RoutePoint, mode: Leg['mode']) {
  return [
    {
      name: 'NAVER',
      color: '#03a94d',
      mark: 'N',
      desc: L('日本語対応・おすすめ', '일본어 지원 · 추천'),
      url: naverWebUrl(from, to, mode),
      naver: true,
    },
    {
      name: 'KakaoMap',
      color: '#fee500',
      fg: '#3c1e1e',
      mark: 'K',
      desc: L('バス到着情報', '버스 도착 정보'),
      url: kakaoWebUrl(from, to, mode),
    },
    {
      name: 'Google',
      color: '#4285f4',
      mark: 'G',
      desc: L('公共交通中心', '대중교통 위주'),
      url: googleWebUrl(from, to, mode),
    },
    {
      name: 'Kakao T',
      color: '#ffcd00',
      fg: '#1f2d3d',
      mark: 'T',
      desc: L('タクシー配車・海外カード', '택시 호출 · 해외카드'),
      url: 'https://t.kakao.com/',
      taxiOnly: true,
    },
  ];
}

/** 일러스트 지도 위치 (viewBox 393 x 600) */
export const MAP_POS: Record<string, [number, number]> = {
  ap: [318, 128],
  lug: [196, 300],
  lunch1: [252, 262],
  kundae: [118, 318],
  kgs: [222, 392],
  apsan: [132, 520],
  dinner: [92, 466],
  oy: [240, 330],
  h1: [168, 262],
  co: [168, 262],
  seomun: [84, 286],
  lunch2: [168, 344],
  cafe: [300, 486],
  bread: [222, 282],
  bag: [196, 300],
  fly: [318, 128],
};

/**
 * 실제 지도(MapLibre, dev build)용 위경도 [lng, lat]. 대구 샘플, 지도에서 대략 찍은 값이에요
 * (서버 places 테이블이 생기면 거기서 불러와요).
 */
export const GEO: Record<string, [number, number]> = {
  ap: [128.6589, 35.8941], // 대구국제공항
  lug: [128.5958, 35.8694], // 동성로
  co: [128.5958, 35.8694],
  h1: [128.5958, 35.8694],
  bag: [128.5958, 35.8694],
  lunch1: [128.6075, 35.8735], // 동인동 찜갈비 골목
  kundae: [128.5868, 35.8687], // 근대골목 (청라언덕)
  kgs: [128.6064, 35.8598], // 김광석 다시그리기길
  apsan: [128.5842, 35.8292], // 앞산 케이블카
  dinner: [128.5788, 35.8398], // 안지랑 곱창골목
  oy: [128.5967, 35.8686], // 동성로 올리브영
  seomun: [128.5807, 35.8695], // 서문시장
  lunch2: [128.5955, 35.8664], // 따로국밥
  cafe: [128.6247, 35.8287], // 수성못
  bread: [128.5981, 35.8705], // 삼송빵집 본점
  fly: [128.6589, 35.8941],
};
const GEO_DEFAULT: Record<string, [number, number]> = { ...GEO };
/** 서버에서 받은 장소 좌표를 넣어요 (lib/cityData). 숙소 자리는 온보딩 숙소가 있으면 그걸 그대로 둬요 */
export function applyGeo(id: string, ll: [number, number]) {
  const hotel = (HOTEL_IDS as readonly string[]).includes(id);
  GEO_DEFAULT[id] = ll;
  if (!hotel || ROUTE_NAME[id] === HOTEL_DEFAULT.name) GEO[id] = ll;
}

/** 3일차: 입국·출국 기준 가능 여부 판정 */
export interface Verdict {
  tone: Tone;
  label: Localized;
  why: Localized;
}

const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

export function d3Base(arrival?: string) {
  return arrival ? hm(arrival) + 90 : 600; // 입국 + 심사·택시·짐 맡기기
}
export function d3Leave(departure?: string) {
  return departure ? hm(departure) - 150 : undefined; // 2시간 전 공항 + 택시 20분 + 여유
}

export function verdict(k: number, p: NearPlace, arrival?: string, departure?: string): Verdict {
  const start = d3Base(arrival) + k * 90;
  const end = start + 60;
  if (p.close !== undefined && p.close < start + 30)
    return {
      tone: 'r',
      label: L('難しそうです', '어려울 것 같아요'),
      why: L(
        `${hhmm(start)}に着くとほぼ閉店(${hhmm(p.close)})です`,
        `${hhmm(start)}에 도착하면 거의 마감(${hhmm(p.close)})이에요`,
      ),
    };
  const leave = d3Leave(departure);
  if (leave === undefined)
    return {
      tone: 'g',
      label: L('いいですね', '좋아요'),
      why:
        p.close !== undefined
          ? L(
              `${hhmm(p.close)}まで営業・出国便を入れると間に合うかも確認します`,
              `${hhmm(p.close)}까지 열어요 · 출국을 넣으면 시간도 같이 봐 드려요`,
            )
          : L('出国便を入れると間に合うかも確認します', '출국 일정을 넣으면 시간도 같이 봐 드려요'),
    };
  const trav = p.leg.minutes >= 15 ? 25 : 10;
  const limit = leave - trav;
  if (end > limit)
    return {
      tone: 'r',
      label: L('難しそうです', '어려울 것 같아요'),
      why: L(
        `空港へ出る時間(${hhmm(leave)})に間に合いません・${hhmm(end)}に終わります`,
        `공항 갈 시간(${hhmm(leave)})에 못 맞춰요 · ${hhmm(end)}에 끝나요`,
      ),
    };
  if (end > limit - 30)
    return {
      tone: 'y',
      label: L('ギリギリです', '빠듯해요'),
      why: L(`空港へ出るまで余裕${limit - end}分`, `공항 갈 때까지 ${limit - end}분 여유`),
    };
  const r = limit - end;
  return {
    tone: 'g',
    label: L('いいですね', '좋아요'),
    why: L(
      `空港へ出る(${hhmm(leave)})まで${Math.floor(r / 60)}時間${r % 60}分の余裕`,
      `공항 갈 시간(${hhmm(leave)})까지 ${Math.floor(r / 60)}시간 ${r % 60}분 여유`,
    ),
  };
}

export const D3_ARRIVALS = ['09:30', '12:00', '15:00'];
export const D3_DEPARTURES = ['15:00', '19:30', '21:00'];

/** 3일차 + 칸 AI 추천 (앞뒤 일정과 시간대에 맞춰 최대 3곳) */
export function aiPicks(pos: number, list: NearPlace[], all: NearPlace[]): { place: NearPlace; why: Localized }[] {
  const have = new Set(list.map((x) => x.id));
  const prev = list[pos - 1];
  const next = list[pos];
  const mins = 600 + pos * 90;
  const out: { place: NearPlace; why: Localized }[] = [];
  const add = (id: string, why: Localized) => {
    const p = all.find((x) => x.id === id);
    if (p && !have.has(id) && !out.some((o) => o.place.id === id) && out.length < 3) out.push({ place: p, why });
  };
  if (!list.length) {
    add(
      'n-chungna',
      L(
        '最初は宿(東城路)から近い所から。午前10時台は人が少なく写真向きです。',
        '첫 일정은 숙소(동성로)에서 가까운 곳부터. 오전 10시대는 사람이 적어 사진 찍기 좋아요.',
      ),
    );
    add(
      'n-hanok',
      L(
        'ゆっくり始めたいなら宿の近くの韓屋カフェで朝ごはんを。地元の人17人がおすすめ。',
        '천천히 시작하고 싶다면 숙소 근처 한옥 카페에서 아침을. 현지인 17명이 추천했어요.',
      ),
    );
  }
  if (mins >= 1020) {
    add(
      'n-suseong',
      L(
        `${hhmm(mins)}ごろには日が沈んでライトアップ。いつでも行けます。`,
        `${hhmm(mins)} 무렵이면 해가 지고 조명이 켜져요. 언제든 갈 수 있어요.`,
      ),
    );
    add(
      'n-83',
      L(
        '大邱の夜景といえばここ。タクシー15分、地元の人25人がおすすめ。',
        '대구 야경 하면 여기. 택시 15분, 현지인 25명이 추천했어요.',
      ),
    );
  }
  if (prev && (prev.cat === 'see' || prev.cat === 'shop')) {
    add(
      'n-napjak',
      L(
        `前の予定「${prev.name.ja}」のあとにおやつタイム。徒歩3分です。`,
        `앞 일정 '${prev.name.ko}' 다음엔 간식 타임. 도보 3분이에요.`,
      ),
    );
    add(
      'n-hanok',
      L(
        `「${prev.name.ja}」のあとはひと休み。歩いて4分です。`,
        `'${prev.name.ko}' 다음엔 잠깐 쉬어 가요. 걸어서 4분이에요.`,
      ),
    );
  }
  if (prev && prev.cat === 'eat') {
    add(
      'n-chungna',
      L(
        `食後の散歩コース。「${prev.name.ja}」から歩いて行けます。`,
        `식사 후 산책 코스. '${prev.name.ko}'에서 걸어서 갈 수 있어요.`,
      ),
    );
  }
  if (next && next.cat === 'eat')
    add(
      'n-zakka',
      L(
        `次の「${next.name.ja}」の前に軽く見物。同じ通りです。`,
        `다음 일정 '${next.name.ko}' 전에 가볍게 구경. 같은 길에 있어요.`,
      ),
    );
  if (mins >= 690 && mins <= 810 && (!prev || prev.cat !== 'eat'))
    add(
      'n-anjirang',
      L(
        `${hhmm(mins)}はお昼の時間。地元の人41人がおすすめのコプチャン通りです。`,
        `${hhmm(mins)}는 점심 시간이에요. 현지인 41명이 추천한 곱창골목이에요.`,
      ),
    );
  add(
    'n-83',
    L('今回の旅でまだ行っていない大邱の定番スポットです。', '이번 여행에서 아직 안 가 본 대구 대표 명소예요.'),
  );
  add(
    'n-zakka',
    L('おみやげをまだ買っていないならここで。21:00まで。', '기념품을 아직 못 샀다면 여기서. 21:00까지 열어요.'),
  );
  return out;
}
