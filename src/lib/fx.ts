/**
 * 통화 어림 (민 2026-12-17): 원 금액 옆에 고른 통화로 어림값을 붙여요. 예) 15,000원 (약 1,600엔)
 * 환율은 서버 표 fx_rates(code, per_krw, updated_at)에서 받아요. 서버가 하루 한 번 채워요.
 * 표는 앱에 로그인한 사람만 읽을 수 있어요 (ExchangeRate-API 약관: 재배포 금지). 로그인하면 그때 받아요.
 * 받기에 실패하면 기기에 있던 마지막 환율을 계속 써요.
 * 받은 값은 기기에 두고(AsyncStorage 'fx'), 12시간이 지나면 다시 물어봐요.
 * 환율이 아직 없으면(표가 없거나 받기 실패) 어림을 붙이지 않고 원만 보여 줘요. 환율을 지어내지 않아요.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { useI18n, type Lang } from '../i18n';
import { supabase } from './supabase';
import { currencyFor, usePrefs, type Currency } from '../trip/prefsStore';

export type Rates = Partial<Record<Currency, number>>;
interface Saved {
  rates: Rates;
  /** 기기가 받은 시각 (ms) */
  at: number;
  /** 서버 환율 날짜 */
  updated?: string;
}

const STALE = 12 * 60 * 60 * 1000;
let cur: Saved | null = null;
let started = false;
const subs = new Set<(s: Saved | null) => void>();

async function refresh() {
  if (!supabase) return;
  const { data, error } = await supabase.from('fx_rates').select('code, per_krw, updated_at');
  if (error || !data?.length) return;
  const rates: Rates = {};
  let updated: string | undefined;
  for (const r of data as {
    code: string;
    per_krw: number;
    updated_at: string;
  }[]) {
    if (r.per_krw > 0) rates[r.code as Currency] = Number(r.per_krw);
    if (!updated || r.updated_at > updated) updated = r.updated_at;
  }
  cur = { rates, at: Date.now(), updated };
  AsyncStorage.setItem('fx', JSON.stringify(cur));
  subs.forEach((f) => f(cur));
}

function start() {
  if (started) return;
  started = true;
  // 로그인 전에는 표를 못 읽어요. 로그인하면 (아직 환율이 없거나 오래됐을 때) 다시 받아요
  supabase?.auth.onAuthStateChange((ev) => {
    if (ev === 'SIGNED_IN' && (!cur || Date.now() - cur.at > STALE)) refresh().catch(() => {});
  });
  AsyncStorage.getItem('fx')
    .then((v) => {
      if (v) {
        try {
          cur = JSON.parse(v);
          subs.forEach((f) => f(cur));
        } catch {
          /* 깨진 값은 무시 */
        }
      }
      if (!cur || Date.now() - cur.at > STALE) return refresh();
    })
    .catch(() => {});
}

export function useRates(): Saved | null {
  const [s, setS] = useState(cur);
  useEffect(() => {
    subs.add(setS);
    start();
    return () => {
      subs.delete(setS);
    };
  }, []);
  return s;
}

const UNIT: Record<Currency, { ja: string; ko: string; en: string; zh: string; zt: string }> = {
  JPY: { ja: '円', ko: '엔', en: '¥', zh: '日元', zt: '日圓' },
  USD: { ja: 'ドル', ko: '달러', en: '$', zh: '美元', zt: '美元' },
  CNY: { ja: '元', ko: '위안', en: 'CN¥', zh: '元', zt: '人民幣' },
  HKD: { ja: '香港ドル', ko: '홍콩 달러', en: 'HK$', zh: '港元', zt: '港幣' },
  TWD: { ja: '台湾ドル', ko: '대만 달러', en: 'NT$', zh: '新台币', zt: '元' },
  EUR: { ja: 'ユーロ', ko: '유로', en: '€', zh: '欧元', zt: '歐元' },
};

/** 설정 화면에 쓰는 이름 */
export const CURRENCY_NAME: Record<Currency, { ja: string; ko: string; en: string }> = {
  JPY: { ja: '円 (JPY)', ko: '엔 (JPY)', en: 'Japanese yen (JPY)' },
  USD: { ja: '米ドル (USD)', ko: '미국 달러 (USD)', en: 'US dollar (USD)' },
  CNY: { ja: '人民元 (CNY)', ko: '위안 (CNY)', en: 'Chinese yuan (CNY)' },
  HKD: {
    ja: '香港ドル (HKD)',
    ko: '홍콩 달러 (HKD)',
    en: 'Hong Kong dollar (HKD)',
  },
  TWD: {
    ja: '台湾ドル (TWD)',
    ko: '대만 달러 (TWD)',
    en: 'New Taiwan dollar (TWD)',
  },
  EUR: { ja: 'ユーロ (EUR)', ko: '유로 (EUR)', en: 'Euro (EUR)' },
};

/** 어림값 숫자: 큰 값은 둥글게, 작은 값은 소수 한 자리 */
export function roundApprox(v: number): string {
  const n = v >= 1000 ? Math.round(v / 10) * 10 : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
  return n.toLocaleString('en-US');
}

export function formatApprox(v: number, c: Currency, lang: Lang): string {
  const n = roundApprox(v);
  const u = UNIT[c];
  if (lang === 'en') return ` (≈${u.en}${n})`;
  if (lang === 'ja') return `（約${n}${u.ja}）`;
  if (lang === 'zh-Hans') return `（约${n}${u.zh}）`;
  if (lang === 'zh-Hant') return `（約${n}${u.zt}）`;
  return ` (약 ${n}${c === 'HKD' || c === 'TWD' ? ' ' : ''}${u.ko})`;
}

/** 글 안의 원 금액마다 어림을 붙여요: 15,000원 / 15,000ウォン / ₩15,000 */
export function addApprox(text: string, rate: number | undefined, c: Currency | null, lang: Lang): string {
  if (!c || !rate || !text) return text;
  const won = (s: string) => Number(s.replace(/,/g, ''));
  const ok = (n: number) => Number.isFinite(n) && n > 0;
  return text
    .replace(/(\d[\d,]*)\s*(원|ウォン|韩元|韓元)(\s*(안팎|前後|左右))?/g, (m, a: string) =>
      ok(won(a)) ? m + formatApprox(won(a) * rate, c, lang) : m,
    )
    .replace(/₩\s?(\d[\d,]*)/g, (m, a: string) => (ok(won(a)) ? m + formatApprox(won(a) * rate, c, lang) : m));
}

/** 화면에서 쓰는 손잡이: money(글) → 어림이 붙은 글 */
export function useMoney(): (text: string) => string {
  const { lang } = useI18n();
  const [prefs] = usePrefs();
  const s = useRates();
  const c = currencyFor(prefs, lang);
  const rate = c ? s?.rates[c] : undefined;
  return useCallback((text: string) => addApprox(text, rate, c, lang), [rate, c, lang]);
}
