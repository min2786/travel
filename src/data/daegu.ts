/**
 * 대구 1박 2일 샘플 데이터.
 * 운영시간·추천 수·이동시간은 시안용 샘플이에요. 나중에 Supabase 에서 불러오도록 바꿀 예정.
 * (참고로 확인한 값: 앞산 케이블카 평일 10:30~18:30, 매표는 30분 전 마감 · 1월 기준 기사.
 *  서문야시장은 금·토·일만 열고 겨울엔 휴장이라 평일 일정에서 뺐어요.)
 *
 * 엔진이 쓰는 값(PlanStop)과 화면에 보여줄 글(StopContent)을 분리해 두었어요.
 */
import { hm, type DayPlan } from '../engine';
import type { Localized } from '../i18n';

export interface StopContent {
  name: Localized;
  note: Localized;
  /** 마치면 찍히는 여권 도장 문구 */
  stamp: Localized;
  stampColor: string;
  /** 현지인 큐레이터 추천 근거 (있을 때만). media = 언급된 곳 (yt 유튜브, blog, cafe, ct 캐치테이블, ig 인스타) */
  evidence?: { curators: number; editorPick: boolean; media: Media[] };
  /** 별점 (샘플) */
  rating?: { score: number; count: number };
  /** 장소 종류 그림 아이콘 이름 (src/ui/art.ts). 없으면 id 기본값 → 없으면 색 선 아이콘 */
  art?: string;
}

export type Media = 'yt' | 'blog' | 'cafe' | 'ct' | 'ig';

export const TRIP_TITLE: Localized = { ja: '大邱(テグ) 1泊2日', ko: '대구 1박 2일' };
export const TRIP_DATES = ['12.21', '12.22'];

export const PLANS: DayPlan[] = [
  {
    day: 1,
    startAt: hm('11:05'),
    stops: [
      { id: 'ap', kind: 'fixed', stayMin: 105, fixedStart: hm('11:05'), legToNext: { mode: 'taxi', minutes: 20 } }, // TW241 11:05 착 → 입국 심사·짐·유심/환전 → 12:50 출발
      { id: 'lug', kind: 'stay', stayMin: 10, legToNext: { mode: 'walk', minutes: 10 } },
      {
        id: 'lunch1',
        kind: 'eat',
        stayMin: 60,
        hours: { open: hm('11:00'), close: hm('21:30'), lastEntry: hm('20:30') },
        legToNext: { mode: 'taxi', minutes: 15 },
      },
      { id: 'kundae', kind: 'must', stayMin: 60, legToNext: { mode: 'walk', minutes: 10 } },
      { id: 'kgs', kind: 'must', stayMin: 40, legToNext: { mode: 'taxi', minutes: 20 } },
      {
        id: 'apsan',
        kind: 'must',
        stayMin: 70,
        hours: { open: hm('10:30'), close: hm('18:30'), lastEntry: hm('18:00') },
        legToNext: { mode: 'taxi', minutes: 15 },
      },
      {
        id: 'dinner',
        kind: 'eat',
        stayMin: 70,
        hours: { open: hm('16:00'), close: hm('24:00'), lastEntry: hm('23:00') },
        legToNext: { mode: 'subway', minutes: 20 },
      },
      {
        id: 'oy',
        kind: 'shop',
        stayMin: 60,
        hours: { open: hm('10:00'), close: hm('22:00') },
        legToNext: { mode: 'walk', minutes: 5 },
      },
      { id: 'h1', kind: 'stay', stayMin: 0 },
    ],
  },
  {
    day: 2,
    startAt: hm('09:40'),
    stops: [
      // 새 날 아침: 숙소 체크아웃 (시안 2026-12-15)
      { id: 'co', kind: 'stay', stayMin: 10, legToNext: { mode: 'taxi', minutes: 10 } },
      {
        id: 'seomun',
        kind: 'shop',
        stayMin: 60,
        hours: { open: hm('09:00'), close: hm('18:00') },
        legToNext: { mode: 'taxi', minutes: 10 },
      },
      {
        id: 'lunch2',
        kind: 'eat',
        stayMin: 50,
        hours: { open: hm('08:00'), close: hm('21:00'), lastEntry: hm('20:30') },
        legToNext: { mode: 'taxi', minutes: 25 },
      },
      {
        id: 'cafe',
        kind: 'cafe',
        stayMin: 70,
        hours: { open: hm('11:00'), close: hm('22:00') },
        legToNext: { mode: 'taxi', minutes: 25 },
      },
      {
        id: 'bread',
        kind: 'shop',
        stayMin: 20,
        hours: { open: hm('08:00'), close: hm('22:00') },
        legToNext: { mode: 'walk', minutes: 5 },
      },
      { id: 'bag', kind: 'stay', stayMin: 15, legToNext: { mode: 'taxi', minutes: 20 } },
      { id: 'fly', kind: 'end', stayMin: 0, arriveBy: hm('16:30') },
    ],
  },
];

export const CONTENT: Record<string, StopContent> = {
  ap: {
    name: { ja: '大邱国際空港 到着', ko: '대구국제공항 도착' },
    note: { ja: '国際線・入国 約40分', ko: '국제선 · 입국 약 40분' },
    stamp: { ja: '入国！', ko: '입국!' },
    stampColor: '#2f6f9f',
  },
  lug: {
    name: { ja: '東城路(トンソンノ)の宿に荷物を預ける', ko: '동성로 숙소에 짐 맡기기' },
    note: { ja: 'チェックイン15:00・荷物だけ先に', ko: '체크인 15:00 · 짐 먼저' },
    stamp: { ja: 'チェックイン', ko: '체크인' },
    stampColor: '#0b6e69',
  },
  co: {
    name: { ja: '宿をチェックアウト', ko: '숙소 체크아웃' },
    note: { ja: 'チェックアウト11:00まで・荷物はフロントに預ける', ko: '체크아웃 11:00까지 · 짐은 프런트에 맡기기' },
    stamp: { ja: 'チェックアウト', ko: '체크아웃' },
    stampColor: '#0b6e69',
  },
  lunch1: {
    name: { ja: 'ランチ・東仁洞(トンインドン)チムカルビ', ko: '점심 · 동인동 찜갈비' },
    note: { ja: '唐辛子とにんにくたっぷりの大邱名物', ko: '고춧가루·마늘 듬뿍, 대구 명물' },
    stamp: { ja: '完食！', ko: '완뚝!' },
    stampColor: '#cc3a1f',
    evidence: { curators: 34, editorPick: true, media: ['yt', 'blog', 'ct'] },
    rating: { score: 4.6, count: 212 },
  },
  kundae: {
    name: { ja: '近代路地(クンデゴルモク)散策', ko: '근대골목 투어' },
    note: { ja: '青蘿(チョンナ)の丘・桂山(ケサン)聖堂', ko: '청라언덕 · 계산성당' },
    stamp: { ja: 'てくてく', ko: '뚜벅뚜벅' },
    stampColor: '#6d5bb8',
    rating: { score: 4.6, count: 301 },
  },
  kgs: {
    name: { ja: 'キム・グァンソク通り', ko: '김광석 다시그리기길' },
    note: { ja: '壁画の路地・約40分', ko: '벽화 골목 · 약 40분' },
    stamp: { ja: 'パシャ！', ko: '찰칵!' },
    stampColor: '#0b6e69',
    rating: { score: 4.4, count: 256 },
  },
  apsan: {
    name: { ja: '前山(アプサン)展望台ケーブルカー', ko: '앞산전망대 케이블카' },
    note: { ja: '平日18:30まで・チケットは18:00まで', ko: '평일 18:30까지 · 매표 18:00 마감' },
    stamp: { ja: '絶景！', ko: '절경!' },
    stampColor: '#2f6f9f',
    rating: { score: 4.8, count: 412 },
  },
  dinner: {
    name: { ja: '夕食・安芝廊(アンジラン)コプチャン通り', ko: '저녁 · 안지랑 곱창골목' },
    note: { ja: '地元の人が通うホルモン焼き', ko: '현지인 단골 곱창·막창' },
    stamp: { ja: '満腹！', ko: '배불러!' },
    stampColor: '#cc3a1f',
    evidence: { curators: 41, editorPick: false, media: ['yt', 'blog', 'ig'] },
    rating: { score: 4.5, count: 388 },
  },
  oy: {
    name: { ja: '東城路のオリーブヤングでお買い物', ko: '동성로 올리브영 쇼핑' },
    note: { ja: '22:00閉店', ko: '22:00 마감' },
    stamp: { ja: 'ゲット！', ko: '득템!' },
    stampColor: '#a0307a',
    rating: { score: 4.2, count: 58 },
  },
  h1: {
    name: { ja: '宿に到着', ko: '숙소 도착' },
    note: { ja: '明日は10時出発', ko: '내일은 10시 출발' },
    stamp: { ja: 'おやすみ', ko: '굿밤' },
    stampColor: '#2f6f9f',
  },
  seomun: {
    name: { ja: '西門市場(ソムンシジャン)', ko: '서문시장 구경' },
    note: { ja: 'ナプチャクマンドゥを食べ歩き', ko: '납작만두 맛보기' },
    stamp: { ja: 'ゲット！', ko: '득템!' },
    stampColor: '#a0307a',
    evidence: { curators: 22, editorPick: false, media: ['blog', 'cafe'] },
    rating: { score: 4.4, count: 167 },
  },
  lunch2: {
    name: { ja: 'ランチ・大邱タロクッパ', ko: '점심 · 대구 따로국밥' },
    note: { ja: 'ご飯とスープが別々の大邱名物', ko: '밥과 국이 따로 나오는 대구 명물' },
    stamp: { ja: 'ほっこり', ko: '든든' },
    stampColor: '#cc3a1f',
    evidence: { curators: 19, editorPick: true, media: ['blog', 'cafe'] },
    rating: { score: 4.3, count: 94 },
  },
  cafe: {
    name: { ja: '寿城池(スソンモッ)のカフェ', ko: '수성못 카페' },
    note: { ja: '湖を眺めてひと休み', ko: '호수 보며 쉬어가기' },
    stamp: { ja: 'ひと息', ko: '한 모금' },
    stampColor: '#8a5f00',
    rating: { score: 4.5, count: 73 },
  },
  bread: {
    name: { ja: '三松(サムソン)パンでおみやげ', ko: '삼송빵집 기념품' },
    note: { ja: '名物のトウモロコシパン', ko: '명물 통옥수수빵' },
    stamp: { ja: 'おみやげ！', ko: '챙김!' },
    stampColor: '#d0461e',
    rating: { score: 4.6, count: 189 },
  },
  bag: {
    name: { ja: '宿で荷物を受け取る', ko: '숙소에서 짐 찾기' },
    note: { ja: '空港までタクシー約20分', ko: '공항까지 택시 약 20분' },
    stamp: { ja: '荷物OK', ko: '짐 OK' },
    stampColor: '#2f6f9f',
  },
  fly: {
    name: { ja: '大邱空港から出国', ko: '대구공항 출국' },
    note: { ja: '18:30発・16:30までに空港へ', ko: '18:30 출발 · 16:30까지 공항 도착' },
    stamp: { ja: '出国！', ko: '출국!' },
    stampColor: '#6d5bb8',
  },
};
