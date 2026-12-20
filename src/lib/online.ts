/**
 * 인터넷 연결 상태 (민 2026-12-20 "오프라인 보강").
 *
 * 따로 네트워크 모듈을 더하지 않고, 서버(Supabase)에 가볍게 물어봐서(probe) 알아요:
 *  - 앱을 켤 때 · 앱으로 돌아올 때 · 저장이 실패했을 때 한 번 물어봐요.
 *  - 오프라인으로 보이는 동안은 15초마다 다시 물어봐요. 온라인이면 조용히 있어요.
 *  - 오프라인 → 온라인이 되면 onReconnect 로 등록한 일(못 보낸 저장 다시 보내기 등)을 불러요.
 * 서버를 안 쓰는 빌드(EXPO_PUBLIC_SUPABASE_URL=off)는 항상 온라인으로 봐요.
 */
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { supabaseKey, supabaseUrl } from './supabase';

let online = true;
const subs = new Set<() => void>();
const back = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let probing: Promise<boolean> | null = null;

const PROBE_MS = 15_000;
const TIMEOUT_MS = 5_000;

function set(v: boolean) {
  if (v === online) return;
  online = v;
  if (!v && !timer) timer = setInterval(() => void probe(), PROBE_MS);
  if (v && timer) {
    clearInterval(timer);
    timer = null;
  }
  subs.forEach((f) => f());
  if (v) back.forEach((f) => f());
}

/** 서버에 닿는지 한 번 물어봐요 (어떤 응답이든 오면 온라인) */
export function probe(): Promise<boolean> {
  if (!supabaseUrl) return Promise.resolve(true);
  probing ??= (async () => {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tm = setTimeout(() => ctl?.abort(), TIMEOUT_MS);
    try {
      await fetch(`${supabaseUrl}/auth/v1/health`, { headers: { apikey: supabaseKey }, signal: ctl?.signal });
      set(true);
    } catch {
      set(false);
    } finally {
      clearTimeout(tm);
      probing = null;
    }
    return online;
  })();
  return probing;
}

/** 저장·불러오기가 실패했을 때 불러요: 진짜 연결 문제인지 확인해요 */
export const reportFailure = () => void probe();

export const isOnline = () => online;

/** 오프라인 → 온라인이 될 때마다 불려요. 돌려준 함수로 끊어요 */
export function onReconnect(f: () => void): () => void {
  back.add(f);
  return () => {
    back.delete(f);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => online,
    () => true,
  );
}

if (supabaseUrl) {
  void probe();
  AppState.addEventListener('change', (st) => {
    if (st === 'active') void probe();
  });
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.addEventListener('online', () => void probe());
    window.addEventListener('offline', () => set(false));
  }
}
