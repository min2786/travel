/**
 * 익명 화면 기록 (민 2026-12-16): 어느 화면이 얼마나 열리고 얼마나 머무는지만 서버에 모아요.
 * 이름·계정·위치·일정 내용은 보내지 않아요. 무작위 세션 번호(앱을 켤 때마다 새로)와 화면 이름, 머문 시간뿐.
 * 서버 키가 없거나 실패해도 앱은 아무 영향이 없어요. 관리자 사이트에서만 집계해서 봐요.
 */
import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';

import { supabase } from './supabase';

type Row = { sid: string; screen: string; ms: number; platform: string; lang: string; ver: string };

const sid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
const ver = String(Constants.expoConfig?.version ?? '').slice(0, 20);
let buf: Row[] = [];
let cur: { screen: string; at: number; lang: string } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!supabase || !buf.length) return;
  const rows = buf;
  buf = [];
  Promise.resolve(supabase.from('app_events').insert(rows)).then(
    () => {},
    () => {},
  );
}

function close() {
  if (!cur) return;
  const ms = Math.min(3600000, Math.max(0, Date.now() - cur.at));
  if (ms >= 300) buf.push({ sid, screen: cur.screen, ms, platform: Platform.OS, lang: cur.lang, ver });
  cur = null;
  if (buf.length >= 15) flush();
  else if (!timer) timer = setTimeout(flush, 30000);
}

/** 화면이 바뀔 때 부르세요. 같은 이름이면 무시해요. */
export function trackScreen(screen: string, lang: string) {
  if (cur?.screen === screen) return;
  close();
  cur = { screen: screen.slice(0, 40), at: Date.now(), lang: lang.slice(0, 5) };
}

// 백그라운드로 가면 지금까지를 보내고, 돌아오면 같은 화면에서 다시 세요
let resume: { screen: string; lang: string } | null = null;
AppState.addEventListener('change', (st) => {
  if (st !== 'active') {
    resume = cur ? { screen: cur.screen, lang: cur.lang } : resume;
    close();
    flush();
  } else if (resume) {
    cur = { ...resume, at: Date.now() };
    resume = null;
  }
});

/**
 * 오류 기록 (민 2026-12-16): 앱이 죽거나 처리 못 한 오류의 짧은 메시지(200자)와 화면 이름만 보내요.
 * 한 번 켠 동안 5건까지. 개인 정보가 섞이지 않게 이메일·긴 숫자는 가려요.
 */
let errCount = 0;
export function trackError(kind: string, err: unknown) {
  try {
    if (!supabase || errCount >= 5) return;
    errCount += 1;
    const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    const msg = raw
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<mail>')
      .replace(/\d{6,}/g, '<n>')
      .slice(0, 200);
    Promise.resolve(
      supabase.from('app_errors').insert({
        sid, screen: cur?.screen ?? resume?.screen ?? null, kind: kind.slice(0, 20), msg, platform: Platform.OS, ver,
      }),
    ).then(
      () => {},
      () => {},
    );
  } catch {
    // 오류 기록이 오류를 만들면 안 돼요
  }
}

// 처리 안 된 오류를 잡아서 기록하고, 원래 처리(빨간 화면 등)는 그대로 둬요
type EU = { getGlobalHandler?: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler?: (h: (e: unknown, fatal?: boolean) => void) => void };
const eu = (globalThis as unknown as { ErrorUtils?: EU }).ErrorUtils;
if (eu?.getGlobalHandler && eu.setGlobalHandler) {
  const prev = eu.getGlobalHandler();
  eu.setGlobalHandler((e, fatal) => {
    trackError(fatal ? 'crash' : 'error', e);
    prev(e, fatal);
  });
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && Platform.OS === 'web') {
  window.addEventListener('unhandledrejection', (ev) => trackError('promise', (ev as PromiseRejectionEvent).reason));
}
