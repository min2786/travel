/**
 * 관리자 사이트 "앱 관리"에서 게시한 값을 앱이 받아 쓰는 곳 (민 2026-12-16, 앱 연동 ①).
 *
 * 1. 앱을 켜면 저장해 둔 게시본을 바로 써요 (인터넷이 없어도 마지막 게시본 그대로).
 * 2. 뒤에서 서버의 게시 버전 번호(app_config_version)만 먼저 물어봐요. 같으면 끝.
 * 3. 다르면 게시본 전체(app_config)를 받아, 앱이 아는 항목은 모양을 하나하나 검사해요.
 *    하나라도 이상하면 그 게시본은 통째로 안 쓰고 이전 것을 그대로 둬요.
 * 4. 실패하면 앱을 다시 열거나 10분 뒤 앱으로 돌아올 때 다시 해 봐요.
 * 5. 게시본을 쓴 화면이 오류로 멈추면(RCBoundary) 그 버전을 "나쁜 버전"으로 표시하고 이전 게시본으로 되돌려요.
 *    나쁜 버전은 다시 받지 않고, 관리자가 새로 게시하면(버전 번호가 바뀌면) 그때 다시 받아요.
 * 6. 결과(받음·검사 실패·받기 실패·되돌림)를 서버 기록 표(app_config_fetch_log)로 보내요. 개인 정보는 없어요.
 *
 * 관리자 사이트 "미리 실행" 창 안에서는(rcPreview) 서버 게시본 대신 관리자 창이 건네준 게시 전 값을 써요. 저장 · 기록은 안 해요.
 *
 * 앱에 연결한 화면: login(첫 화면 · 로그인), global(앱 전체: 배너 · 점검 · 버전).
 * 값이 없으면 앱에 원래 들어 있는 글자를 그대로 써요.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Platform } from 'react-native';

import { useI18n } from '../i18n';
import { listenPreview, PREVIEW, tellAdmin } from './rcPreview';
import { isObj, refresh, validate, withLog, type RcClient, type RcEvent, type Stored, type Values } from './rcCore';
import { supabase } from './supabase';

export * from './rcCore';

const KEY = 'rc:v1';
const RETRY_MS = 10 * 60 * 1000;

export const appVersion = () => String(Constants.expoConfig?.version ?? '0.0.0');

/* ---------- 받기 ---------- */
async function load(): Promise<Stored> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const s = raw ? (JSON.parse(raw) as Stored) : null;
    if (s && typeof s.version === 'number' && isObj(s.values) && !validate(s.values)) return s;
  } catch {
    // 저장본이 깨졌으면 앱 기본값으로
  }
  return { version: 0, values: {} };
}
const save = (s: Stored) => AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});

/**
 * 결과를 서버 기록 표(app_config_fetch_log)로 보내요. 개인 정보 없이 버전 · 결과 · 이유 · 앱 버전 · OS만.
 * 같은 실패가 계속 나도 6시간에 한 번만 보내요. 보내기가 실패해도 앱은 그대로.
 */
const sent = new Map<string, number>();
const OS = ['ios', 'android', 'web', 'windows', 'macos'];
function sendLog(e: RcEvent) {
  if (!supabase) return;
  const k = `${e.kind}|${e.version}|${e.reason ?? ''}`;
  if (e.kind !== 'applied' && Date.now() - (sent.get(k) ?? 0) < 6 * 3600 * 1000) return;
  sent.set(k, Date.now());
  supabase
    .from('app_config_fetch_log')
    .insert({
      kind: e.kind,
      version: e.version,
      reason: e.reason?.slice(0, 200) ?? null,
      app_version: appVersion().slice(0, 20),
      os: OS.includes(Platform.OS) ? Platform.OS : null,
    })
    .then(
      () => {},
      () => {},
    );
}
const addLog = (s: Stored, e: Omit<RcEvent, 'at'>) => withLog(s, e, sendLog);

/* ---------- 화면에서 쓰기 ---------- */
interface Ctx {
  get: (key: string) => unknown;
  version: number;
  /** 게시본을 쓴 화면이 멈췄을 때: 이 버전을 나쁜 버전으로 두고 이전 게시본으로 */
  revert: (reason: string) => void;
  recheck: () => Promise<void>;
}
const RcCtx = createContext<Ctx>({ get: () => undefined, version: 0, revert: () => {}, recheck: async () => {} });

export function RemoteConfigProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<Stored | null>(null);
  const ref = useRef<Stored | null>(null);
  const last = useRef(0);
  const busy = useRef(false);
  const put = useCallback((s: Stored) => {
    ref.current = s;
    setSt(s);
    save(s);
  }, []);

  const { setLang } = useI18n();
  const pv = useRef(0);

  const recheck = useCallback(async () => {
    const cur = ref.current;
    if (PREVIEW || !cur || busy.current) return;
    busy.current = true;
    last.current = Date.now();
    try {
      const next = supabase ? await refresh(supabase as unknown as RcClient, cur, sendLog) : null;
      if (next) put(next);
    } catch (e) {
      put(addLog(cur, { kind: 'fetch_failed', version: null, reason: String(e).slice(0, 200) }));
    } finally {
      busy.current = false;
    }
  }, [put]);

  // 미리 실행: 관리자 창이 보낸 값을 검사해서 쓰고(저장 안 함), 언어도 바꿔요
  useEffect(() => {
    if (!PREVIEW) return;
    ref.current = { version: 0, values: {} };
    setSt(ref.current);
    return listenPreview((m) => {
      if (m.lang === 'ja' || m.lang === 'ko' || m.lang === 'en') setLang(m.lang);
      if (m.values === undefined) return;
      const values = isObj(m.values) ? m.values : null;
      const bad = values ? validate(values) : 'bad values';
      if (!values || bad) {
        tellAdmin({ ok: false, reason: bad });
        return;
      }
      pv.current -= 1; // 버전이 바뀌면 화면 조각(RCBoundary)이 새로 그려져요
      ref.current = { version: pv.current, values };
      setSt(ref.current);
      tellAdmin({ ok: true });
    });
  }, [setLang]);

  useEffect(() => {
    if (PREVIEW) return;
    let alive = true;
    load().then((s) => {
      if (!alive) return;
      ref.current = s;
      setSt(s);
      recheck();
    });
    const sub = AppState.addEventListener('change', (a) => {
      if (a === 'active' && Date.now() - last.current > RETRY_MS) recheck();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [recheck]);

  const revert = useCallback(
    (reason: string) => {
      const cur = ref.current;
      if (PREVIEW) {
        tellAdmin({ ok: false, reason: `화면 오류 · ${reason}`.slice(0, 200) });
        return;
      }
      if (!cur || !cur.version) return;
      const back = cur.prev ?? { version: 0, values: {} };
      put(
        addLog(
          {
            version: back.version,
            values: back.values,
            bad: [...(cur.bad ?? []), cur.version].slice(-10),
            log: cur.log,
          },
          { kind: 'reverted', version: cur.version, reason: reason.slice(0, 200) },
        ),
      );
    },
    [put],
  );

  const value = useMemo<Ctx>(
    () => ({ get: (k) => st?.values[k], version: st?.version ?? 0, revert, recheck }),
    [st, revert, recheck],
  );
  return <RcCtx.Provider value={value}>{children}</RcCtx.Provider>;
}

export const useRemoteConfig = () => useContext(RcCtx);
export function useRC<T>(key: string): T | undefined {
  return useContext(RcCtx).get(key) as T | undefined;
}

/**
 * 게시본을 쓰는 화면 조각을 감싸요. 그 안에서 오류가 나면 조각은 안 보이고(앱은 계속),
 * 게시본을 이전 것으로 되돌려요.
 */
class Boundary extends Component<{ children: ReactNode; onError: (e: unknown) => void }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  componentDidCatch(e: unknown) {
    this.props.onError(e);
  }
  render() {
    return this.state.err ? null : this.props.children;
  }
}
export function RCBoundary({ name, children }: { name: string; children: ReactNode }) {
  const { revert, version } = useRemoteConfig();
  return (
    <Boundary key={version} onError={(e) => revert(`${name}: ${String(e)}`)}>
      {children}
    </Boundary>
  );
}
