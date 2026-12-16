/**
 * 아주 작은 다국어 모듈. 일본어가 기본, 한국어는 개발·검수용, 영어는 다른 나라 여행자용 (민 2026-12-15).
 * 첫 언어는 접속 지역 언어 (일본 → 일본어, 한국 → 한국어, 그 밖 → 영어, firstLang.ts).
 * 사람 아이콘 메뉴 → 설정 → 언어에서 바꾸면 저장돼서 다음에도 그 언어예요.
 * 영어는 코드마다 따로 쓰지 않고, 일본어 문장을 열쇠로 en.ts 사전에서 찾아요 (없으면 일본어).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { EN } from './en';
import { firstLang } from './firstLang';
import { PREVIEW } from '../lib/rcPreview';

export type Lang = 'ja' | 'ko' | 'en';
export interface Localized {
  ja: string;
  ko: string;
  en?: string;
}

/** 사전 열쇠에 {}가 있으면 그 자리는 실행 중에 들어가는 값 (이름·숫자) */
const PATTERNS = Object.keys(EN)
  .filter((k) => k.includes('{}'))
  .map((k) => ({
    re: new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\}/g, '([\\s\\S]*?)')}$`),
    en: EN[k],
  }))
  // 고정 글자가 긴 것부터 (더 구체적인 문장 먼저)
  .sort((a, b) => b.re.source.length - a.re.source.length);
const cache = new Map<string, string>();

/** 일본어 문장 → 영어. 사전에 없으면 일본어 그대로 */
export function toEn(ja: string): string {
  const hit = EN[ja];
  if (hit !== undefined) return hit;
  const c = cache.get(ja);
  if (c !== undefined) return c;
  let out = ja;
  for (const p of PATTERNS) {
    const m = p.re.exec(ja);
    if (m) {
      out = p.en.replace(/\{(\d)\}/g, (_, i: string) => {
        const v = m[Number(i) + 1] ?? '';
        return v ? toEn(v) : v;
      });
      break;
    }
  }
  cache.set(ja, out);
  return out;
}

const STRINGS = {
  arrived: { ja: '到着しました', ko: '도착했어요' },
  // 지금 있는 곳을 마칠 때 버튼 (종류별)
  doneSight: { ja: '見終わった！', ko: '다 봤어요' },
  doneRest: { ja: 'ゆっくりできた！', ko: '잘 쉬었어요' },
  doneShop: { ja: '買い物完了！', ko: '다 샀어요' },
  doneEnjoy: { ja: '満喫した！', ko: '만끽했어요' },
  doneDepart: { ja: '出国！', ko: '출국!' },
  start: { ja: 'この旅に出発！', ko: '이 루트로 출발!' },
  reset: { ja: '最初から', ko: '처음부터' },
  skip: { ja: 'スキップ', ko: '건너뛰기' },
  undoSkip: { ja: '戻す', ko: '되돌리기' },
  skipped: { ja: 'スキップ済み', ko: '건너뜀' },
  dayN: { ja: '{n}日目', ko: '{n}일차' },
  nextDay: { ja: '{n}日目へ', ko: '{n}일차로' },
  dayDone: { ja: '今日の予定、ぜんぶ終わり！', ko: '오늘 일정 끝!' },
  tripDone: { ja: 'おつかれさまでした！楽しい旅でしたね', ko: '수고했어요! 즐거운 여행이었어요' },
  nowHere: { ja: 'いまここ', ko: '지금 여기' },
  nowAt: { ja: 'いま {name}', ko: '지금 {name}' },
  stayLabel: { ja: '滞在', ko: '머문 시간' },
  recalced: { ja: '次の予定を再計算しました', ko: '다음 일정 다시 계산했어요' },
  stayedBig: { ja: '滞在 {d}', ko: '머문 시간 {d}' },
  fold: { ja: 'たたむ', ko: '접기' },
  overBy: { ja: '予定より +{d}', ko: '예정보다 +{d}' },
  lateHint: {
    ja: '少し遅れ気味です・この後の予定を再計算しました',
    ko: '조금 늦어지고 있어요 · 다음 일정 다시 계산했어요',
  },
  stamps: { ja: 'スタンプ {n}個', ko: '여권 도장 {n}개' },
  reviews: { ja: '旅行者の口コミ {n}', ko: '여행자 후기 {n}' },
  reviewWrite: { ja: '口コミを書く・ひらく', ko: '후기 쓰기 · 펼치기' },
  route: { ja: 'ルート', ko: '길찾기' },
  legAbout: { ja: '{mode} 約{n}分', ko: '{mode} 약 {n}분' },
  share: { ja: '共有', ko: '공유' },
  yorimichi: { ja: '寄り道', ko: '들르기' },
  account: { ja: 'アカウント', ko: '계정' },
  language: { ja: '言語', ko: '언어' },
  close: { ja: '閉じる', ko: '닫기' },
  hours: { ja: '営業', ko: '영업' },
  price: { ja: '価格', ko: '가격' },
  where: { ja: '場所', ko: '위치' },
  reviewsShort: { ja: '口コミ {n}', ko: '후기 {n}' },
  travelerReviews: { ja: '旅行者の口コミ', ko: '여행자 후기' },
  visitVerified: { ja: '訪問済み', ko: '방문 인증' },
  openNaverMap: { ja: 'NAVER マップで見る', ko: '네이버 지도에서 보기' },
  sampleInfo: { ja: '※ サンプル情報です。', ko: '※ 시안용 샘플 정보예요.' },
  shareTrip: { ja: '友だちに旅程をシェア', ko: '친구에게 일정 공유하기' },
  comingSoon: { ja: '準備中です', ko: '다음 단계에서 만들어요' },
  nextStop: { ja: '次の目的地', ko: '다음 목적지' },
  stayed: { ja: '滞在時間', ko: '머문 시간' },
  stayPlan: { ja: '予定 {n}分', ko: '예정 {n}분' },
  leaveBy: { ja: '{t}までに出発すれば間に合います', ko: '{t}까지 출발하면 괜찮아요' },
  ahead: { ja: '予定より{n}分早いです', ko: '예정보다 {n}분 빨라요' },
  behind: { ja: '予定より{n}分遅れています', ko: '예정보다 {n}분 늦어요' },
  onTime: { ja: '予定どおり', ko: '예정대로' },
  slack: { ja: '{label}まで余裕 {n}分', ko: '{label}까지 여유 {n}분' },
  min: { ja: '{n}分', ko: '{n}분' },
  hourMin: { ja: '{h}時間{m}分', ko: '{h}시간 {m}분' },
  hourOnly: { ja: '{h}時間', ko: '{h}시간' },
  curators: { ja: '地元の人{n}人がおすすめ', ko: '현지인 {n}명 추천' },
  editorPick: { ja: 'エディターズピック', ko: '에디터 픽' },
  demoClock: { ja: 'デモ時計', ko: '데모 시계' },
  plus15: { ja: '+15分', ko: '+15분' },
  sample: {
    ja: '※ サンプルデータです。時間・営業時間・移動時間は今後実データにつなぎます。',
    ko: '※ 시안용 샘플이에요. 시간·운영시간·이동시간은 실제 데이터로 연결 예정.',
  },
  // 신호등
  ok: { ja: '余裕', ko: '여유' },
  tight: { ja: 'ギリギリ', ko: '빠듯' },
  impossible: { ja: '間に合わない', ko: '무리' },
  // 이동 수단
  walk: { ja: '徒歩', ko: '도보' },
  taxi: { ja: 'タクシー', ko: '택시' },
  bus: { ja: 'バス', ko: '버스' },
  train: { ja: '電車', ko: '기차' },
  subway: { ja: '地下鉄', ko: '지하철' },
  // 문제 설명
  closed_on_arrival: { ja: '着く頃には閉まっています', ko: '도착하면 이미 문을 닫아요' },
  not_open_yet: { ja: '開店まで{n}分待ちます', ko: '문 열 때까지 {n}분 기다려요' },
  closes_during_stay: { ja: '滞在中に閉まります({n}分オーバー)', ko: '머무는 중에 문을 닫아요 ({n}분 초과)' },
  last_entry_passed: { ja: '受付終了(L.O.・最終入場)に{n}分遅れます', ko: '접수 마감(라스트오더·매표)을 {n}분 넘겨요' },
  missed_fixed: { ja: '{n}分遅れで乗り遅れます', ko: '{n}분 늦어서 놓쳐요' },
  late_for_deadline: { ja: '{n}分遅れて到着します', ko: '{n}분 늦게 도착해요' },
} satisfies Record<string, { ja: string; ko: string }>;

export type StringKey = keyof typeof STRINGS;

export function translate(lang: Lang, key: StringKey, vars: Record<string, string | number> = {}) {
  const base = lang === 'en' ? toEn(STRINGS[key].ja) : STRINGS[key][lang];
  return base.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
  /** 데이터에 들어 있는 다국어 문구 고르기 */
  pick: (text: Localized) => string;
  /** 화면 안 짧은 문구: tx('日本語', '한국어') — 영어는 일본어로 사전에서 찾아요 (en을 주면 그걸 써요) */
  tx: (ja: string, ko: string, en?: string) => string;
}

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(firstLang);
  // 예전에 직접 고른 언어가 있으면 그걸로
  useEffect(() => {
    AsyncStorage.getItem('lang').then((v) => {
      if (v === 'ja' || v === 'ko' || v === 'en') setLangState(v);
    });
  }, []);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    if (PREVIEW) return; // 관리자 "미리 실행" 창: 언어만 바꾸고 저장 · 계정 동기화는 안 해요
    AsyncStorage.setItem('lang', l);
    // 로그인 중이면 계정에도 저장 → 다른 기기에서도 같은 언어
    import('../lib/sync').then((m) => m.saveLang(l)).catch(() => {});
  }, []);
  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      t: (key, vars) => translate(lang, key, vars),
      pick: (text) => (lang === 'en' ? (text.en ?? toEn(text.ja)) : text[lang]),
      tx: (ja, ko, en) => (lang === 'ja' ? ja : lang === 'ko' ? ko : (en ?? toEn(ja))),
    }),
    [lang, setLang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n must be used inside I18nProvider');
  return v;
}
