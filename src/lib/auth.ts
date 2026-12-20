/**
 * 로그인 5종 (민 순서: Google > Apple > LINE > 카카오 > 메일).
 *
 * Supabase 키가 없으면 지금처럼 데모로 바로 성공해요.
 * 키가 있으면:
 *  - Google / Kakao: Supabase 기본 제공 OAuth
 *  - LINE: Supabase 커스텀 OIDC 공급자 'custom:line' (대시보드에서 issuer https://access.line.me 로 등록)
 *  - Apple: iOS 는 기기 Apple 로그인 → signInWithIdToken, 그 외는 웹 OAuth
 *  - 메일: 메일 + 비밀번호 (signInWithPassword / signUp, 찾기는 resetPasswordForEmail).
 * OAuth 는 PKCE: 브라우저 → michikusa://auth?code=… → exchangeCodeForSession.
 */
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { supabase, isSupabaseConfigured, supabaseUrl, supabaseKey } from './supabase';

export type AuthProvider = 'Google' | 'Apple' | 'LINE' | 'Kakao' | 'mail';

WebBrowser.maybeCompleteAuthSession();

const OAUTH: Record<Exclude<AuthProvider, 'mail'>, string> = {
  Google: 'google',
  Apple: 'apple',
  LINE: 'custom:line',
  Kakao: 'kakao',
};

export const redirectTo = () => Linking.createURL('auth');

/**
 * 서버에서 실제로 켜 둔 로그인 방법 (Supabase /auth/v1/settings 의 external).
 * 아직 안 켠 회사 버튼은 지금처럼 데모 로그인으로 넘어가서 체험판이 안 깨져요.
 * 민이 대시보드에서 Google·카카오 등을 켜면 다시 빌드 없이 바로 진짜 로그인이 돼요.
 */
const KEY_OF: Record<AuthProvider, string[]> = {
  Google: ['google'],
  Apple: ['apple'],
  LINE: ['custom:line', 'line'],
  Kakao: ['kakao'],
  mail: ['email'],
};
let enabled: Record<string, boolean> | null = null;
let loading: Promise<Record<string, boolean>> | null = null;
export function loadProviders(): Promise<Record<string, boolean>> {
  if (!isSupabaseConfigured || !supabaseUrl) return Promise.resolve({});
  if (enabled) return Promise.resolve(enabled);
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tm = setTimeout(() => ctl?.abort(), 6000);
  loading ??= fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseKey }, signal: ctl?.signal })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`settings ${r.status}`))))
    .then((j: any) => (enabled = (j?.external ?? {}) as Record<string, boolean>))
    .catch(() => {
      loading = null; // 다음에 다시 시도
      return {};
    })
    .finally(() => clearTimeout(tm));
  return loading;
}
loadProviders();
/** 지금 알고 있는 값으로 바로 (아직 못 받았으면 false) */
export const providerReadyNow = (p: AuthProvider) => !!enabled && KEY_OF[p].some((k) => enabled![k]);
/**
 * 서버에 닿아서 로그인 방법 목록을 받았는지. 못 받았으면(오프라인) 데모로 넘기지 않고 '연결 안 됨'으로 알려요
 * (예전엔 오프라인이면 목록이 비어서 조용히 데모 로그인이 됐어요).
 */
export async function serverReachable(): Promise<boolean> {
  if (!isSupabaseConfigured || !supabaseUrl) return true;
  await loadProviders();
  return enabled !== null;
}
export const providerReady = async (p: AuthProvider) => {
  const e = await loadProviders();
  return KEY_OF[p].some((k) => e[k]);
};

export type SignInResult =
  | { ok: true; demo?: boolean; redirecting?: boolean }
  | { ok: false; error?: string; cancelled?: boolean };

/** 앱으로 돌아온 주소(…/auth?code=…)에서 세션을 만들어요. 딥링크 핸들러에서도 불러요. */
export async function finishFromUrl(url: string): Promise<boolean> {
  if (!supabase) return false;
  const { queryParams } = Linking.parse(url);
  const code = typeof queryParams?.code === 'string' ? queryParams.code : null;
  if (!code) return false;
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  return !error;
}

async function appleNative(): Promise<SignInResult | null> {
  if (Platform.OS !== 'ios') return null;
  try {
    // dev build 에서만 있는 모듈이라 동적으로 불러요 (Expo Go 에서도 있긴 하지만 번들 ID 가 달라 실패해요)
    const Apple = await import('expo-apple-authentication');
    if (!(await Apple.isAvailableAsync())) return null;
    const cred = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
    });
    if (!cred.identityToken) return { ok: false, error: 'no token' };
    const { error } = await supabase!.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken });
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return { ok: false, cancelled: true };
    return null; // 웹 OAuth 로 넘어가요
  }
}

/**
 * 메일 + 비밀번호 로그인 (민 2026-12-16: 메일로 계속하기 = 메일·비번 입력, 아래 회원가입 / 아이디·비번 찾기).
 * 서버가 없거나 메일 로그인을 아직 안 켰으면 지금처럼 데모로 넘어가요 (체험판 유지).
 */
export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  if (!isSupabaseConfigured || !supabase) return { ok: true, demo: true };
  if (!(await serverReachable())) return { ok: false, error: 'offline' };
  if (!(await providerReady('mail'))) return { ok: true, demo: true };
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data?.session) return { ok: false, error: error?.message ?? 'login' };
  return { ok: true };
}

/**
 * 회원가입: 메일 · 비밀번호 · 닉네임만. 닉네임은 profiles.display_name 으로 들어가요 (가입 트리거).
 * 서버에서 '메일 인증'이 켜져 있으면 세션 없이 돌아와요 → error 'confirm' (메일 속 링크를 눌러야 끝나요)
 */
export async function signUpWithPassword(email: string, password: string, nickname: string): Promise<SignInResult> {
  if (!isSupabaseConfigured || !supabase) return { ok: true, demo: true };
  if (!(await serverReachable())) return { ok: false, error: 'offline' };
  if (!(await providerReady('mail'))) return { ok: true, demo: true };
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { nickname, name: nickname }, emailRedirectTo: redirectTo() },
  });
  if (error) return { ok: false, error: error.message };
  // 이미 가입된 메일이면 Supabase 는 오류 대신 신원(identities)이 빈 사용자를 돌려줘요
  if (data.user && !data.user.identities?.length) return { ok: false, error: 'User already registered' };
  if (!data.session) return { ok: false, error: 'confirm' };
  return { ok: true };
}

/** 비밀번호 찾기: 재설정 메일 보내기. 메일 링크 → /auth?type=recovery → 새 비밀번호 입력 */
export async function sendPasswordReset(email: string): Promise<'sent' | 'demo' | string> {
  if (!isSupabaseConfigured || !supabase) return 'demo';
  if (!(await serverReachable())) return 'offline';
  if (!(await providerReady('mail'))) return 'demo';
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: Linking.createURL('auth', { queryParams: { type: 'recovery' } }),
  });
  return error ? error.message : 'sent';
}

/** 재설정 링크로 들어온 뒤 새 비밀번호 저장 */
export async function updatePassword(password: string): Promise<SignInResult> {
  if (!supabase) return { ok: false, error: 'off' };
  const { error } = await supabase.auth.updateUser({ password });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Supabase 오류 문구 → 화면에 보일 이유 종류 */
export type AuthErrKind = 'wrong' | 'unconfirmed' | 'exists' | 'weak' | 'rate' | 'confirm' | 'same' | 'offline' | 'other';
export function authErrKind(e?: string): AuthErrKind {
  const m = String(e ?? '');
  if (m === 'confirm') return 'confirm';
  if (m === 'offline' || /network request failed|failed to fetch|network error|load failed/i.test(m)) return 'offline';
  if (/invalid login credentials/i.test(m)) return 'wrong';
  if (/not confirmed/i.test(m)) return 'unconfirmed';
  if (/already (registered|exists)/i.test(m)) return 'exists';
  if (/should be different|same.*password/i.test(m)) return 'same';
  if (/password/i.test(m) && /(at least|weak|short|characters)/i.test(m)) return 'weak';
  if (/rate|limit|seconds|too many/i.test(m)) return 'rate';
  return 'other';
}

export async function signIn(p: AuthProvider, email?: string): Promise<SignInResult> {
  if (!isSupabaseConfigured || !supabase) return { ok: true, demo: true };
  // 서버에 못 닿으면(오프라인) 데모로 넘기지 않고 알려요
  if (!(await serverReachable())) return { ok: false, error: 'offline' };
  // 서버에서 아직 안 켠 로그인 방법은 데모로 (체험판 유지)
  if (!(await providerReady(p))) return { ok: true, demo: true };
  if (p === 'mail') {
    if (!email) return { ok: false, error: 'email' };
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
    // 메일을 보냈을 뿐, 로그인은 링크를 눌렀을 때 끝나요
    return error ? { ok: false, error: error.message } : { ok: false, error: 'sent' };
  }
  if (p === 'Apple') {
    const r = await appleNative();
    if (r) return r;
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: OAUTH[p] as any,
    options: { redirectTo: redirectTo(), skipBrowserRedirect: Platform.OS !== 'web' },
  });
  if (error || !data?.url) return { ok: false, error: error?.message };
  // 웹은 페이지가 로그인 사이트로 넘어가요. 돌아와야 로그인이 끝나니 그 사이 화면은 그대로 둬요
  if (Platform.OS === 'web') return { ok: true, redirecting: true };
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo());
  if (res.type !== 'success') return { ok: false, cancelled: true };
  return (await finishFromUrl(res.url)) ? { ok: true } : { ok: false, error: 'exchange' };
}

export async function signOut() {
  if (supabase) await supabase.auth.signOut();
}

/** 지금 로그인한 사람의 id (데모면 null) */
export async function currentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

/** 이미 로그인돼 있으면 어떤 방법으로 했는지 (웹은 Google 등에서 돌아온 뒤 이걸로 알아요). 없으면 null */
export async function currentProvider(): Promise<AuthProvider | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const u = data.session?.user;
  if (!u) return null;
  const p = String(u.app_metadata?.provider ?? '');
  if (p === 'google') return 'Google';
  if (p === 'apple') return 'Apple';
  if (p === 'kakao') return 'Kakao';
  if (p.includes('line')) return 'LINE';
  return 'mail';
}

/* ───────── 연결된 계정 (설정 > 연결된 계정) ─────────
 * Supabase 계정 하나에 여러 로그인 방법(identity)을 붙이고 떼요.
 * 대시보드 Authentication → Sign In / Providers 의 "Allow manual linking" 이 켜져 있어야 붙이기가 돼요.
 * 마지막 하나 남은 로그인 방법은 뗄 수 없어요 (계정에 못 들어오게 되니까).
 */
const PROVIDER_OF: Record<string, AuthProvider> = {
  google: 'Google',
  apple: 'Apple',
  kakao: 'Kakao',
  'custom:line': 'LINE',
  line: 'LINE',
  email: 'mail',
};

export type LinkedIdentity = { provider: AuthProvider; email?: string | null };

/** 이 계정에 붙어 있는 로그인 방법들. 데모(비로그인)면 null */
export async function listLinked(): Promise<LinkedIdentity[] | null> {
  if (!supabase) return null;
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return null;
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error || !data) return null;
  const out: LinkedIdentity[] = [];
  for (const i of data.identities) {
    const p = PROVIDER_OF[i.provider];
    if (p && !out.some((o) => o.provider === p))
      out.push({ provider: p, email: (i.identity_data as any)?.email ?? null });
  }
  return out;
}

export type LinkResult =
  | { ok: true; redirecting?: boolean }
  | { ok: false; error: 'cancelled' | 'unavailable' | 'taken' | 'failed' };

/** 다른 로그인 방법을 이 계정에 붙여요 (로그인한 상태에서 한 번 더 그 서비스로 확인) */
export async function linkProvider(p: Exclude<AuthProvider, 'mail'>): Promise<LinkResult> {
  if (!supabase) return { ok: false, error: 'unavailable' };
  if (!(await providerReady(p))) return { ok: false, error: 'unavailable' };
  const { data, error } = await supabase.auth.linkIdentity({
    provider: OAUTH[p] as any,
    options: { redirectTo: redirectTo(), skipBrowserRedirect: Platform.OS !== 'web' },
  });
  if (error || !data?.url) {
    const m = error?.message ?? '';
    if (/manual linking/i.test(m)) return { ok: false, error: 'unavailable' };
    return { ok: false, error: 'failed' };
  }
  if (Platform.OS === 'web') return { ok: true, redirecting: true };
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo());
  if (res.type !== 'success') return { ok: false, error: 'cancelled' };
  const { queryParams } = Linking.parse(res.url);
  const desc = String(queryParams?.error_description ?? queryParams?.error ?? '');
  if (/already (linked|exists|been)|identity_already_exists/i.test(desc)) return { ok: false, error: 'taken' };
  return (await finishFromUrl(res.url)) ? { ok: true } : { ok: false, error: desc ? 'taken' : 'failed' };
}

/** 로그인 방법 하나를 떼요. 마지막 하나면 'last' */
export async function unlinkProvider(p: AuthProvider): Promise<'ok' | 'last' | 'failed'> {
  if (!supabase) return 'failed';
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error || !data) return 'failed';
  const mine = data.identities.filter((i) => PROVIDER_OF[i.provider] === p);
  if (!mine.length) return 'ok';
  if (data.identities.length - mine.length < 1) return 'last';
  for (const i of mine) {
    const { error: e } = await supabase.auth.unlinkIdentity(i);
    if (e) return 'failed';
  }
  return 'ok';
}
