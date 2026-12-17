/**
 * 앱 연동의 순수한 부분 (React Native 없이 테스트할 수 있게 따로 · remoteConfig.tsx 가 써요).
 */
import { zhLookup, type Lang } from '../i18n/lookup';

export const MAX_TXT = 600;

export type Txt = { ja: string; ko?: string; en?: string; 'zh-Hans'?: string; 'zh-Hant'?: string };
export type Notice = Txt & { on: boolean; from?: string; to?: string };
/** 비어 있으면 그 확인은 안 해요 */
export type Version = { latest: string; min: string; msg?: Txt };
export type Values = Record<string, unknown>;

export interface Stored {
  version: number;
  values: Values;
  prev?: { version: number; values: Values };
  /** 화면을 멈추게 해서 되돌린 버전 */
  bad?: number[];
  /** 최근 기록 몇 개 (서버 기록 표가 생기기 전까지 이 기기에만) */
  log?: RcEvent[];
}

export interface RcEvent {
  at: string;
  kind: 'applied' | 'invalid' | 'fetch_failed' | 'reverted';
  /** 받으려던(또는 되돌린) 게시 버전. 서버에 묻기부터 실패하면 null */
  version: number | null;
  reason?: string;
}

/* ---------- 모양 검사 ---------- */
const isStr = (v: unknown, max = MAX_TXT) => typeof v === 'string' && v.length <= max;
const optStr = (v: unknown, max = MAX_TXT) => v === undefined || v === null || isStr(v, max);
export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isTxt = (v: unknown): v is Txt =>
  isObj(v) && isStr(v.ja) && optStr(v.ko) && optStr(v.en) && optStr(v['zh-Hans']) && optStr(v['zh-Hant']);
const isWhen = (v: unknown) => v === undefined || v === '' || (typeof v === 'string' && !isNaN(Date.parse(kst(v))));
const isNotice = (v: unknown): v is Notice =>
  isObj(v) &&
  typeof v.on === 'boolean' &&
  optStr(v.ja) &&
  optStr(v.ko) &&
  optStr(v.en) &&
  isWhen(v.from) &&
  isWhen(v.to);
const SEMVER = /^\d{1,3}(\.\d{1,3}){0,2}$/;
const isVersion = (v: unknown): v is Version =>
  isObj(v) &&
  typeof v.latest === 'string' &&
  (v.latest === '' || SEMVER.test(v.latest)) &&
  typeof v.min === 'string' &&
  (v.min === '' || SEMVER.test(v.min)) &&
  (v.msg === undefined || isObj(v.msg));
const LOGIN_WAYS = ['google', 'apple', 'line', 'kakao', 'mail'];
const isHide = (v: unknown) =>
  isObj(v) && Object.entries(v).every(([k, x]) => LOGIN_WAYS.includes(k) && typeof x === 'boolean');

/* 도시 고르기 (앱 연동 ②) */
export type RemoteCity = {
  id: string;
  ja: string;
  ko?: string;
  en?: string;
  d1?: Txt;
  d2?: Txt;
  chip?: Txt;
  soon?: boolean;
  hide?: boolean;
  img?: string;
};
const CITY_ID = /^[a-z0-9_-]{1,30}$/;
const optTxt = (v: unknown) => v === undefined || isTxt(v);
const optBool = (v: unknown) => v === undefined || typeof v === 'boolean';
/** 사진은 https 주소만 (관리자 사이트가 올린 app-assets 사진) */
const isImg = (v: unknown) =>
  v === undefined || v === '' || (typeof v === 'string' && v.length <= 500 && /^https:\/\/[^\s"'()<>]+$/.test(v));
const isCity = (v: unknown): v is RemoteCity =>
  isObj(v) &&
  typeof v.id === 'string' &&
  CITY_ID.test(v.id) &&
  isStr(v.ja, 40) &&
  optStr(v.ko, 40) &&
  optStr(v.en, 40) &&
  optTxt(v.d1) &&
  optTxt(v.d2) &&
  optTxt(v.chip) &&
  optBool(v.soon) &&
  optBool(v.hide) &&
  isImg(v.img);
export const isCities = (v: unknown): v is RemoteCity[] =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.length <= 30 &&
  v.every(isCity) &&
  new Set(v.map((c) => (c as RemoteCity).id)).size === v.length;
const isHead = (v: unknown) => isObj(v) && optTxt(v.title) && optTxt(v.sub);

/**
 * 관리자 도시 목록을 앱 기본 목록에 합쳐요.
 * - 순서 · 이름 · 설명 · 사진 · 곧 추가 · 숨기기는 관리자 목록대로
 * - 앱에 자료가 없는 새 도시는 항상 "곧 추가"(못 고름)로 보여요
 * - 관리자 목록에 없는 앱 기본 도시는 뒤에 그대로 붙여요
 * - 고를 수 있는 도시가 하나도 안 남으면 관리자 목록을 안 쓰고 앱 기본 목록 그대로
 */
export function mergeCities<B extends { id: string; soon?: boolean }>(
  base: B[],
  remote: unknown,
  make: (c: RemoteCity, b: B | undefined) => B,
): B[] {
  if (!isCities(remote)) return base;
  const seen = new Set<string>();
  const out: B[] = [];
  for (const c of remote) {
    seen.add(c.id);
    if (c.hide) continue;
    const b = base.find((x) => x.id === c.id);
    const m = make(c, b);
    out.push(b ? m : { ...m, soon: true });
  }
  for (const b of base) if (!seen.has(b.id)) out.push(b);
  return out.some((x) => !x.soon) ? out : base;
}

/* 도움말 · 자주 묻는 질문 (설정 → 도움말 · 문의 맨 위) */
export type FaqItem = { id: string; q: Txt; a: Txt; hide?: boolean };
const isFaqItem = (v: unknown): v is FaqItem =>
  isObj(v) &&
  typeof v.id === 'string' &&
  CITY_ID.test(v.id) &&
  isObj(v.q) &&
  isStr(v.q.ja, 200) &&
  optStr(v.q.ko, 200) &&
  optStr(v.q.en, 200) &&
  isObj(v.a) &&
  isStr(v.a.ja, 2000) &&
  optStr(v.a.ko, 2000) &&
  optStr(v.a.en, 2000) &&
  optBool(v.hide);
export const isFaq = (v: unknown): v is FaqItem[] =>
  Array.isArray(v) &&
  v.length <= 30 &&
  v.every(isFaqItem) &&
  new Set(v.map((f) => (f as FaqItem).id)).size === v.length;

/** 앱이 쓰는 항목만 검사해요. 다른 항목(다음 단계 화면)은 받아 두기만 하고 안 써요. */
const CHECK: Record<string, (v: unknown) => boolean> = {
  'login.intro': isTxt,
  'login.notice': isNotice,
  'login.hide': isHide,
  'global.banner': isNotice,
  'global.maint': isNotice,
  'global.version': isVersion,
  'region.head': isHead,
  'region.cities': isCities,
  'region.soon_line': isTxt,
  'help.faq': isFaq,
};

export function validate(values: Values): string | null {
  for (const [k, check] of Object.entries(CHECK)) {
    if (k in values && !check(values[k])) return `bad ${k}`;
  }
  return null;
}

/* ---------- 버전 · 날짜 ---------- */
/** 관리자는 한국 시간으로 입력해요 (datetime-local, 시간대 없음) */
export function kst(s: string) {
  return /[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}${s.length <= 16 ? ':00' : ''}+09:00`;
}
export function cmpVer(a: string, b: string) {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}
/** 공지가 지금 보여야 하는지: 켜짐 + 글자 있음 + 기간 안 */
export function noticeLive(n: Notice | undefined, lang: Lang, now = Date.now()): string | null {
  if (!inPeriod(n, now)) return null;
  return pickTxt(n, lang) || null;
}
/** 켜져 있고 기간 안인지 (글자는 안 봐요) */
export function inPeriod(n: Notice | undefined, now = Date.now()): boolean {
  if (!n || !n.on) return false;
  if (n.from && now < Date.parse(kst(n.from))) return false;
  if (n.to && now > Date.parse(kst(n.to))) return false;
  return true;
}
export function pickTxt(v: Partial<Txt> | undefined, lang: Lang): string {
  if (!v) return '';
  // 중국어 칸이 비어 있으면 영어, 그다음 일본어
  const zh = lang === 'zh-Hans' || lang === 'zh-Hant';
  return (v[lang] || (zh && v.ja ? zhLookup(v.ja, lang === 'zh-Hans' ? 0 : 1) : '') || (zh ? v.en : '') || v.ja || '').trim();
}

/* ---------- 받기 ---------- */
type Res<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>;
/** supabase 클라이언트 중 여기서 쓰는 부분만 */
export interface RcClient {
  rpc: (fn: 'app_config_version') => Res<unknown>;
  from: (t: 'app_config') => { select: (cols: string) => Res<unknown[]> };
}

export function withLog(s: Stored, e: Omit<RcEvent, 'at'>, send: (e: RcEvent) => void): Stored {
  const ev = { ...e, at: new Date().toISOString() };
  send(ev);
  return { ...s, log: [...(s.log ?? []), ev].slice(-20) };
}

/** 서버와 비교해서 새 게시본이 있으면 받아 검사 후 바꿔요. 바뀐 저장본 또는 null(그대로) */
export async function refresh(db: RcClient, cur: Stored, send: (e: RcEvent) => void): Promise<Stored | null> {
  const addLog = (s: Stored, e: Omit<RcEvent, 'at'>) => withLog(s, e, send);
  const { data: v, error: ve } = await db.rpc('app_config_version');
  if (ve || typeof v !== 'number') {
    return addLog(cur, {
      kind: 'fetch_failed',
      version: null,
      reason: (ve?.message ?? 'no version').slice(0, 200),
    });
  }
  if (v === cur.version || cur.bad?.includes(v)) return null;
  const { data, error } = await db.from('app_config').select('screen,item,value,version');
  if (error || !data) {
    return addLog(cur, { kind: 'fetch_failed', version: v, reason: (error?.message ?? 'no rows').slice(0, 200) });
  }
  const values: Values = {};
  for (const r of data as { screen: string; item: string; value: unknown }[]) values[`${r.screen}.${r.item}`] = r.value;
  const bad = validate(values);
  if (bad) return addLog(cur, { kind: 'invalid', version: v, reason: bad });
  // 게시본이 비었는데(되돌려서 다 지움 포함) 버전만 있으면 그대로 받아요: 앱 기본값으로 돌아가요
  return addLog(
    { ...cur, version: v, values, prev: { version: cur.version, values: cur.values } },
    { kind: 'applied', version: v },
  );
}
