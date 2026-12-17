/**
 * 계정 탈퇴 (민 2026-12-17 "계정탈퇴버튼 진행").
 * 앱 안에서 끝까지 지워요 (애플 심사 규칙: 탈퇴를 앱 안에서 마칠 수 있어야 해요).
 * 서버 함수 delete-account 가 로그인한 본인 계정과 그 사람의 기록을 지워요.
 *  - Apple 로 로그인한 계정이 iPhone 에서 탈퇴하면, Apple 로 한 번 더 확인받아 받은 일회용 코드(authorizationCode)를
 *    함께 보내요. 서버가 그 코드로 Apple 토큰을 취소해요 (Sign in with Apple 연결 끊기).
 *  - 로그인하지 않은 체험(데모)이면 서버에 지울 것이 없어요.
 */
import { Platform } from 'react-native';

import { supabase } from './supabase';

export type DeleteResult = { ok: true; demo?: boolean } | { ok: false; cancelled?: boolean; error: string };

/** 이 계정에 Apple 로그인이 붙어 있는지 */
export async function hasAppleIdentity(): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.auth.getUser();
  return !!data.user?.identities?.some((i) => i.provider === 'apple');
}

/** iPhone 에서 Apple 로 한 번 더 확인받고 일회용 코드를 받아요. 취소하면 null */
async function appleCode(): Promise<string | null | 'cancelled'> {
  if (Platform.OS !== 'ios') return null;
  try {
    const Apple = await import('expo-apple-authentication');
    if (!(await Apple.isAvailableAsync())) return null;
    const cred = await Apple.signInAsync({ requestedScopes: [] });
    return cred.authorizationCode ?? null;
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    return null;
  }
}

export async function deleteAccount(): Promise<DeleteResult> {
  if (!supabase) return { ok: true, demo: true };
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { ok: true, demo: true };
  let apple_code: string | undefined;
  if (await hasAppleIdentity()) {
    const c = await appleCode();
    if (c === 'cancelled') return { ok: false, cancelled: true, error: 'cancelled' };
    if (c) apple_code = c;
  }
  const { data: res, error } = await supabase.functions.invoke('delete-account', { body: { apple_code } });
  if (error || !res?.ok) return { ok: false, error: error?.message ?? res?.error ?? 'failed' };
  await supabase.auth.signOut().catch(() => {});
  return { ok: true };
}
