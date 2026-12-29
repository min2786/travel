/**
 * 다국어 찾기 (React 없이 쓰는 부분 · 테스트용으로 index.tsx 에서 나눔).
 * 영어: 일본어 문장을 열쇠로 en.ts, 중국어 간체·번체: 같은 열쇠로 zh.ts (민 2026-12-17).
 */
import { EN } from './en';
import { ZH } from './zh';

export type Lang = 'ja' | 'ko' | 'en' | 'zh-Hans' | 'zh-Hant';
export const LANGS: Lang[] = ['ja', 'ko', 'en', 'zh-Hans', 'zh-Hant'];
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as string[]).includes(v);
export const isZh = (l: Lang): l is 'zh-Hans' | 'zh-Hant' => l === 'zh-Hans' || l === 'zh-Hant';
/** 앱 이름. 한국어·영어는 Local-Picks, 일본어·중국어는 새 이름이 정해질 때까지 예전 이름 그대로 (민 2026-12-30) */
export const isRenamed = (l: Lang) => l === 'ko' || l === 'en';
export const brandName = (l: Lang) => (isRenamed(l) ? 'Local-Picks' : 'ミチクサ韓国');
export interface Localized {
  ja: string;
  ko: string;
  en?: string;
  /** 중국어 간체 · 번체 (없으면 사전 → 영어) */
  'zh-Hans'?: string;
  'zh-Hant'?: string;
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

/** 중국어 사전 패턴 ({} 자리 = 실행 중에 들어가는 값) */
const ZH_PATTERNS = Object.keys(ZH)
  .filter((k) => k.includes('{}'))
  .map((k) => ({
    re: new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\}/g, '([\\s\\S]*?)')}$`),
    zh: ZH[k],
  }))
  .sort((a, b) => b.re.source.length - a.re.source.length);
const zhCache: [Map<string, string | null>, Map<string, string | null>] = [new Map(), new Map()];

/** 일본어 문장 → 중국어 (i 0 = 간체, 1 = 번체). 사전에 없으면 undefined */
export function zhLookup(ja: string, i: 0 | 1): string | undefined {
  const hit = ZH[ja];
  if (hit !== undefined) return hit[i];
  const c = zhCache[i].get(ja);
  if (c !== undefined) return c ?? undefined;
  let out: string | null = null;
  // 서버에서 온 긴 설명글은 화면 문구 패턴에 걸리면 일본어가 섞여 나와요 → 사전 통째 일치만
  for (const p of ja.length > 60 ? [] : ZH_PATTERNS) {
    const m = p.re.exec(ja);
    if (m) {
      out = p.zh[i].replace(/\{(\d)\}/g, (_, n: string) => {
        const v = m[Number(n) + 1] ?? '';
        return v ? toZh(v, i) : v;
      });
      break;
    }
  }
  zhCache[i].set(ja, out);
  return out ?? undefined;
}

/** 일본어 문장 → 중국어. 사전에 없으면 영어 (영어도 없으면 일본어) */
export function toZh(ja: string, i: 0 | 1): string {
  const hit = zhLookup(ja, i);
  if (hit !== undefined) return hit;
  // '食べ歩き・カフェ' 처럼 ・ 로 이어 붙인 말은 조각마다 찾아요
  if (ja.includes('・')) {
    const parts = ja.split('・').map((x) => zhLookup(x.trim(), i));
    if (parts.every((x) => x !== undefined)) return parts.join(' · ');
  }
  return toEn(ja);
}

/** 영어 사전에 있을 때만 영어. 없으면 undefined → 호출한 쪽이 한국어로 떨어져요 (민 2026-12-20: 폴백은 일본어가 아니라 한국어) */
function enOrUndef(ja: string): string | undefined {
  const r = toEn(ja);
  return r !== ja ? r : undefined;
}

/** 언어별 글자: 데이터 안 {ja, ko, en?} 묶음에서 고르기 (함수 밖에서도 써요) */
export function pickText(text: Localized, lang: Lang): string {
  if (lang === 'en') return text.en ?? enOrUndef(text.ja) ?? text.ko;
  if (isZh(lang)) return text[lang] || (zhLookup(text.ja, lang === 'zh-Hans' ? 0 : 1) ?? text.en ?? enOrUndef(text.ja) ?? text.ko);
  return text[lang];
}

/** tx('日本語', '한국어', 'English') 를 언어에 맞게 */
export function txFor(lang: Lang, ja: string, ko: string, en?: string): string {
  if (lang === 'ja') return ja;
  if (lang === 'ko') return ko;
  if (isZh(lang)) return zhLookup(ja, lang === 'zh-Hans' ? 0 : 1) ?? en ?? enOrUndef(ja) ?? ko;
  return en ?? enOrUndef(ja) ?? ko;
}

