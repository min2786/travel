/**
 * 경주 1박 2일 샘플 데이터 (아이폰 시뮬레이터 시안과 같은 일정).
 * 시간·운영시간·추천 수는 시안용 샘플이에요. 나중에 Supabase 에서 불러오도록 바꿀 예정.
 *
 * 엔진이 쓰는 값(PlanStop)과 화면에 보여줄 글(StopContent)을 분리해 두었어요.
 */
import { hm, type DayPlan } from '../engine';
import type { Localized } from '../i18n';

export interface StopContent {
  name: Localized;
  note: Localized;
  /** 도착하면 찍히는 여권 도장 문구 */
  stamp: Localized;
  stampColor: string;
  /** 현지인 큐레이터 추천 근거 (있을 때만) */
  evidence?: { curators: number; editorPick: boolean };
}

export const TRIP_TITLE: Localized = { ja: '慶州 1泊2日', ko: '경주 1박 2일' };
export const TRIP_DATES = ['12.21', '12.22'];

export const PLANS: DayPlan[] = [
  {
    day: 1,
    startAt: hm('12:00'),
    stops: [
      { id: 'ap', kind: 'fixed', stayMin: 60, legToNext: { mode: 'bus', minutes: 60 } },
      { id: 'lug', kind: 'stay', stayMin: 10, legToNext: { mode: 'walk', minutes: 5 } },
      {
        id: 'lunch1',
        kind: 'eat',
        stayMin: 50,
        hours: { open: hm('11:00'), close: hm('21:00'), lastOrder: hm('20:00') },
        legToNext: { mode: 'taxi', minutes: 25 },
      },
      {
        id: 'bgs',
        kind: 'must',
        stayMin: 90,
        hours: { open: hm('07:00'), close: hm('17:00') },
        legToNext: { mode: 'taxi', minutes: 25 },
      },
      {
        id: 'cst',
        kind: 'must',
        stayMin: 40,
        hours: { open: hm('09:00'), close: hm('21:00') },
        legToNext: { mode: 'walk', minutes: 7 },
      },
      {
        id: 'dinner',
        kind: 'eat',
        stayMin: 60,
        hours: { open: hm('11:30'), close: hm('21:30'), lastOrder: hm('20:30') },
        legToNext: { mode: 'walk', minutes: 8 },
      },
      {
        id: 'oy',
        kind: 'shop',
        stayMin: 60,
        hours: { open: hm('10:00'), close: hm('22:00') },
        legToNext: { mode: 'walk', minutes: 6 },
      },
      { id: 'h1', kind: 'stay', stayMin: 0 },
    ],
  },
  {
    day: 2,
    startAt: hm('10:00'),
    stops: [
      {
        id: 'sh2',
        kind: 'shop',
        stayMin: 90,
        hours: { open: hm('10:00'), close: hm('21:00') },
        legToNext: { mode: 'walk', minutes: 10 },
      },
      {
        id: 'lunch2',
        kind: 'eat',
        stayMin: 50,
        hours: { open: hm('09:00'), close: hm('20:00'), lastOrder: hm('19:30') },
        legToNext: { mode: 'walk', minutes: 5 },
      },
      {
        id: 'bread',
        kind: 'shop',
        stayMin: 20,
        hours: { open: hm('08:00'), close: hm('22:00') },
        legToNext: { mode: 'walk', minutes: 8 },
      },
      { id: 'bag', kind: 'stay', stayMin: 15, legToNext: { mode: 'taxi', minutes: 10 } },
      {
        id: 'bus',
        kind: 'fixed',
        stayMin: 0,
        fixedStart: hm('16:20'),
        legToNext: { mode: 'bus', minutes: 60 },
      },
      { id: 'fly', kind: 'end', stayMin: 0, arriveBy: hm('17:30') },
    ],
  },
];

export const CONTENT: Record<string, StopContent> = {
  ap: {
    name: { ja: '金海空港 到着', ko: '김해공항 도착' },
    note: { ja: '国際線・入国 約40分', ko: '국제선 · 입국 약 40분' },
    stamp: { ja: '入国!', ko: '입국!' },
    stampColor: '#2f6f9f',
  },
  lug: {
    name: { ja: 'ファンリダンギルの宿に荷物を預ける', ko: '황리단길 숙소에 짐 맡기기' },
    note: { ja: 'チェックイン15:00・荷物だけ先に', ko: '체크인 15:00 · 짐 먼저' },
    stamp: { ja: 'チェックイン', ko: '체크인' },
    stampColor: '#0b6e69',
  },
  lunch1: {
    name: { ja: 'ランチ・サムパプ定食', ko: '점심 · 쌈밥 정식' },
    note: { ja: '大陵苑(テルンウォン)の近く', ko: '대릉원 근처' },
    stamp: { ja: 'もぐもぐ', ko: '냠냠' },
    stampColor: '#cc3a1f',
    evidence: { curators: 31, editorPick: true },
  },
  bgs: {
    name: { ja: '仏国寺(プルグクサ)', ko: '불국사' },
    note: { ja: '平均1時間30分・17:00まで', ko: '평균 1시간 30분 · 17:00 마감' },
    stamp: { ja: '行ってきた', ko: '다녀옴' },
    stampColor: '#6d5bb8',
  },
  cst: {
    name: { ja: '瞻星台(チョムソンデ)の夜景', ko: '첨성대 야경' },
    note: { ja: 'ライトアップ・冬は21:00まで', ko: '조명 켜지는 시간 · 21:00까지' },
    stamp: { ja: 'パシャ!', ko: '찰칵!' },
    stampColor: '#0b6e69',
  },
  dinner: {
    name: { ja: '夕食・韓牛トッカルビ', ko: '저녁 · 한우 떡갈비' },
    note: { ja: 'ラストオーダー 20:30', ko: '라스트오더 20:30' },
    stamp: { ja: '完食!', ko: '완뚝!' },
    stampColor: '#cc3a1f',
    evidence: { curators: 27, editorPick: false },
  },
  oy: {
    name: { ja: 'オリーブヤングでお買い物', ko: '올리브영 쇼핑' },
    note: { ja: '22:00閉店', ko: '22:00 마감' },
    stamp: { ja: 'ゲット!', ko: '득템!' },
    stampColor: '#a0307a',
  },
  h1: {
    name: { ja: '宿に到着', ko: '숙소 도착' },
    note: { ja: '明日は10時出発', ko: '내일은 10시 출발' },
    stamp: { ja: 'おやすみ', ko: '굿밤' },
    stampColor: '#2f6f9f',
  },
  sh2: {
    name: { ja: 'ファンリダンギルでお買い物', ko: '황리단길 쇼핑' },
    note: { ja: '10時オープンのお店だけ', ko: '10시 오픈 가게만' },
    stamp: { ja: 'ゲット!', ko: '득템!' },
    stampColor: '#a0307a',
  },
  lunch2: {
    name: { ja: 'ランチ・慶州クッパ', ko: '점심 · 경주 국밥' },
    note: { ja: 'ターミナルへ向かう途中', ko: '터미널 가는 길' },
    stamp: { ja: 'ほっこり', ko: '든든' },
    stampColor: '#cc3a1f',
    evidence: { curators: 19, editorPick: true },
  },
  bread: {
    name: { ja: '皇南パン(ファンナムパン)をテイクアウト', ko: '황남빵 포장' },
    note: { ja: 'おみやげ', ko: '기념품' },
    stamp: { ja: 'おみやげ!', ko: '챙김!' },
    stampColor: '#d0461e',
  },
  bag: {
    name: { ja: '宿で荷物を受け取る', ko: '숙소에서 짐 찾기' },
    note: { ja: 'バスの前に', ko: '버스 타기 전에' },
    stamp: { ja: '荷物OK', ko: '짐 OK' },
    stampColor: '#2f6f9f',
  },
  bus: {
    name: { ja: '慶州 → 金海空港 バス', ko: '경주 → 김해공항 버스' },
    note: { ja: '乗り遅れ厳禁の最終ライン', ko: '놓치면 안 되는 마지막 선' },
    stamp: { ja: '乗車!', ko: '탑승!' },
    stampColor: '#1f2d3d',
  },
  fly: {
    name: { ja: '金海空港から出国', ko: '김해공항 출국' },
    note: { ja: '19:30発・17:30までに空港へ', ko: '19:30 출발 · 17:30까지 공항 도착' },
    stamp: { ja: '出国!', ko: '출국!' },
    stampColor: '#6d5bb8',
  },
};
