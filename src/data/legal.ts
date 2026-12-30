/**
 * 이용약관 · 개인정보 처리방침 화면 글. 본문은 legal.json 이고, iOS 앱(trip-ios 의 Trip/Resources/Legal.json)을 그대로 복사한 파일이에요.
 * 글을 고칠 때는 앱의 Legal.json 을 고쳐 여기로 복사하고, homepage/public/legal-data.js 와 시행일도 함께 고쳐요.
 * 홈페이지와 어긋나면 src/engine/__tests__/legal.test.ts 가 알려 줘요.
 */
import type { Lang, Localized } from '../i18n/lookup';
import data from './legal.json';

export type LegalBlock = { h: string } | { p: string } | { li: string; n?: number } | { table: string[][] };
type Doc = Record<Lang, LegalBlock[]>;

/** 시행일. 홈페이지에 올린 날과 같아요 */
export const EFFECTIVE: Localized | null = {
  ja: '2026年12月30日',
  ko: '2026년 12월 30일',
  en: 'December 30, 2026',
  'zh-Hans': '2026年12月30日',
  'zh-Hant': '2026年12月30日',
};

export const PRIVACY = data.privacy as Doc;
export const TERMS = data.terms as Doc;

export const legalFor = (doc: Doc, lang: Lang): LegalBlock[] => doc[lang];
