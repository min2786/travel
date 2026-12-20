/**
 * 여행 모드 상태. 아이폰 시뮬레이터(시안)와 같은 흐름이에요.
 *
 *  지금 여기(머문 시간 카운트) → 완료 버튼: 도장 쾅 → 이동 중 → 5초 뒤 GPS 자동 도착 → …
 *  → 1일차 끝 → 2일차 → 마지막 "出国！" → 여권 페이지
 *
 * 시간 계산은 모두 엔진(computeTimeline)이 해요. AI 제안·들르기·이동 수단 바꾸기는
 * 계획(DayPlan)을 고친 뒤 엔진이 뒤 일정을 다시 계산하는 방식이에요.
 * 샘플 시계는 x1이면 실제 시간처럼 1분에 1분 흐르고 (⋯ 메뉴에서 x2~x8 배속), 이동은 구간 시간만큼 지나면 GPS로 자동 도착해요.
 * 실제 앱에서는 expo-location 의 지오펜스 이벤트가 arrive() 를 부르게 바꾸면 돼요.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addStamp,
  forgetServerTrip,
  joinTrip,
  loadMyTrip,
  saveMyTrip,
  tripMembers,
  watchTrip,
  type ItemInput,
  type Member,
} from '../lib/sync';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { stampKindOf, type StampKind } from '../ui/StampArt';
import { setPickedAreas } from '../lib/districts';
import { currentUserId } from '../lib/auth';
import { onReconnect } from '../lib/online';
import { cityPlaces, ensureCities, isServerPlace, useCityRev } from '../lib/cityData';
import { buildCityPlans, cityLabel, isGenerated, shiftMD } from '../lib/cityPlan';
import { buildMasterPlans } from '../masterplan';
import { relatedRank } from '../masterplan/related';

import { CONTENT, PLANS, TRIP_DATES, TRIP_TITLE, type StopContent } from '../data/daegu';
import { applyFlights, fixedContent, hotelContent, insertFixed, type TripSetup } from './setup';
import { getTaste, useTaste } from './tasteStore';
import { applyEdits, checkMove, editKey, editScope, isLocked, movedIds, noEdits, restId, type Edits, type MoveCheck } from './edits';
import {
  ASK,
  CTX,
  GEO,
  NEAR,
  NEAR_KIND,
  modeOptions,
  setHotelPlace,
  type NearPlace,
  type NewBlock,
  type Suggestion,
} from '../data/scenario';
import {
  computeTimeline,
  insertAfter,
  replaceStop,
  type Actuals,
  type DayPlan,
  type Leg,
  type Minutes,
  type Timeline,
} from '../engine';
import type { Lang, Localized } from '../i18n';
import { behaviorNotes, MAX_ACTS, momentOf, sunsetMin, walkedToday, type Act, type MomentTag } from './recoPrep';

const TICK_MS = 60000; // 샘플 시계: x1 = 실제 시간과 같이 1분에 1분 (민 2026-12-15)
const SPEEDS = [1, 2, 3, 4, 8];
const ASK_DELAY_MS = 1800; // "GPS로 위치 확인 중…" 표시 시간
const PUSH_DELAY_MS = 1400;

export interface Extra {
  day: number;
  after: string;
  block: NewBlock;
}

export interface D3Item {
  key: string;
  place: NearPlace;
}

export interface D3State {
  items: D3Item[];
  arrival?: string;
  departure?: string;
  locked: boolean;
  editingAgain: boolean;
}

interface State {
  d: number;
  i: number;
  here: boolean;
  now: Minutes;
  /** 이동 중일 때 다음 장소에 도착하는 시각 (시계가 여기 닿으면 GPS 자동 도착) */
  arriveAt: Minutes | null;
  actuals: Actuals[];
  sel: Record<string, string | null>;
  extra: Extra[];
  stampOv: Record<string, Localized>;
  legOv: Record<string, Leg>;
  finished: boolean;
  popped: string | null;
  flash: string | null;
  /** 건너뛴 장소 `${d}-${id}` (도장 대신 회색 건너뜀) */
  skipped: Record<string, true>;
  d3: D3State;
  /** 온보딩 숙소 · 꼭 지킬 일정 */
  setup: TripSetup | null;
  /** 만들어진 일정 손보기: 삭제 · 숙소에서 쉬기 · 순서 옮기기 (민 2026-12-17) */
  edits: Edits;
  /** 바로 전 손보기 (되돌리기용 · 서버에 저장 안 해요). 바꾸기는 extra 도 바꾸니 같이 남겨요 */
  prevEdits: { edits: Edits; extra: Extra[]; acts: Act[] } | null;
  /** 손보기 기록 (AI 추천에 넘겨요: 뺀 곳 · 쉬기 · 바꾼 곳 · 옮긴 곳). 최근 MAX_ACTS 개 */
  acts: Act[];
  /** 마지막으로 손본 날 (다시 짤 범위 계산용) */
  editDay: number | null;
}

const initial = (): State => ({
  d: 0,
  i: 0,
  here: true,
  now: PLANS[0].startAt, // 비행기 도착 시각 (TW241 11:05)
  arriveAt: null,
  actuals: [{ ap: { arrivedAt: PLANS[0].startAt } }, {}],
  sel: {},
  extra: [],
  stampOv: {},
  legOv: {},
  finished: false,
  popped: null,
  flash: null,
  skipped: {},
  d3: { items: [], locked: false, editingAgain: false },
  setup: null,
  edits: noEdits(),
  prevEdits: null,
  editDay: null,
  acts: [],
});

export type Fx =
  | { type: 'snack'; text: Localized }
  | { type: 'push'; title: Localized; msg: Localized; target?: 'ai' | 'recv' }
  | { type: 'pill'; text: Localized; tone?: 'check' }
  | { type: 'toast'; content: StopContent; date: string; sk: StampKind };

export interface FxEvent {
  key: number;
  fx: Fx;
}

const L = (ja: string, ko: string, en?: string): Localized => (en ? { ja, ko, en } : { ja, ko });

export function optionOf(ctxId: string, v: string): Suggestion | undefined {
  const [gi, oi] = v.split('-').map(Number);
  return CTX[ctxId]?.ai?.groups[gi]?.options[oi];
}

/** 기본 계획 + AI 선택 + 들르기 + 이동 수단 바꾸기 → 실제 일정 */
function buildPlans(s: Pick<State, 'sel' | 'extra' | 'legOv' | 'setup' | 'edits'>) {
  setPickedAreas(s.setup?.areas);
  let content: Record<string, StopContent> = { ...CONTENT };
  let plans: DayPlan[] = PLANS.map((p) => ({ ...p, stops: [...p.stops] }));
  // 대구 말고 다른 도시가 들어간 여행: 고른 도시의 서버 장소로 날짜마다 일정을 새로 짜요 (민 2026-12-17)
  const gen = !!s.setup?.gen || isGenerated(s.setup?.days);
  if (gen && s.setup?.days) {
    const t = getTaste();
    const input = {
      days: s.setup.days,
      hotels: s.setup.hotels,
      fin: s.setup.fin,
      fout: s.setup.fout,
      areas: s.setup.areas,
      taste: t,
      places: cityPlaces,
    };
    // 마스터플랜 (민 2026-12-20): 시간·영업시간·공항 마감·한국인 이동 연관을 같이 계산해요. 못 짜면 기존 방식으로
    let out: ReturnType<typeof buildCityPlans>;
    try {
      out = buildMasterPlans({
        ...input,
        taste: { ...t, picks: Object.values(t.picks ?? {}).flat() },
        dates: s.setup.dates,
        related: relatedRank,
      });
    } catch {
      out = buildCityPlans(input);
    }
    plans = out.plans;
    content = { ...content, ...out.content };
    setHotelPlace(s.setup.hotels?.find((h) => h) ?? undefined);
    for (const [id, g] of Object.entries(out.geo)) GEO[id] = g;
  } else {
    // 온보딩 숙소 · 꼭 지킬 일정 (먼저 놓고, AI 선택·들르기는 그 위에)
    setHotelPlace(s.setup?.hotel);
    if (s.setup?.hotel) content = { ...content, ...hotelContent(s.setup.hotel, CONTENT) };
    if (s.setup) applyFlights(plans, content, s.setup);
  }
  for (const f of s.setup?.fixed ?? []) {
    if (!plans[f.day]) continue;
    plans[f.day] = insertFixed(plans[f.day], f);
    content[f.id] = fixedContent(f);
    if (f.lat != null && f.lng != null) GEO[f.id] = [f.lng, f.lat];
  }
  for (const [ctxId, v] of Object.entries(s.sel)) {
    if (!v) continue;
    const a = optionOf(ctxId, v)?.action;
    if (!a || a.kind === 'none') continue;
    plans.forEach((p, d) => {
      if (a.kind === 'insert' && p.stops.some((x) => x.id === ctxId)) {
        plans[d] = insertAfter(p, ctxId, { ...a.block.stop, id: a.block.id }, a.block.legIn);
        content[a.block.id] = a.block.content;
      }
      if (a.kind === 'replace' && p.stops.some((x) => x.id === a.target)) {
        if (a.stop) plans[d] = replaceStop(p, a.target, a.stop);
        content[a.target] = { ...content[a.target], ...a.content };
      }
    });
  }
  for (const x of s.extra) {
    if (plans[x.day].stops.some((y) => y.id === x.after)) {
      plans[x.day] = insertAfter(plans[x.day], x.after, { ...x.block.stop, id: x.block.id }, x.block.legIn);
      content[x.block.id] = x.block.content;
    }
  }
  // 만들어진 일정 손보기 (민 2026-12-17): 순서 · 숙소에서 쉬기 · 삭제
  const ed = s.edits ?? noEdits();
  for (const [k] of Object.entries(ed.rested)) {
    const id = k.slice(k.indexOf(':') + 1);
    const was = content[id];
    content[restId(id)] = {
      name: L('宿でひと休み', '숙소에서 쉬기'),
      note: was ? L(`「${was.name.ja}」の代わりに`, `'${was.name.ko}' 대신`) : L('', ''),
      stamp: L('ひと休み', '쉬었다!'),
      stampColor: '#7a8794',
      art: 'stay',
    };
  }
  plans = applyEdits(plans, ed);
  // 이동 취향 (민 2026-12-17): 기본은 시내버스·지하철 먼저. 직접 고른 이동(legOv)이 이보다 앞서요
  // (새로 짠 일정은 이미 취향대로 이동을 넣어서 건너뛰어요)
  const move = getTaste().move ?? 'transit';
  if (!gen) plans.forEach((p, d) => {
    plans[d] = {
      ...p,
      stops: p.stops.map((x, i) => {
        const leg = x.legToNext;
        if (!leg) return x;
        const toAirport = x.id === 'ap' || p.stops[i + 1]?.id === 'fly';
        const first = modeOptions(leg, toAirport, move)[0]?.leg;
        if (!first || (first.mode === leg.mode && first.minutes === leg.minutes)) return x;
        return { ...x, legToNext: { ...first, base: leg } };
      }),
    };
  });
  for (const [id, leg] of Object.entries(s.legOv)) {
    plans.forEach((p, d) => {
      if (p.stops.some((x) => x.id === id)) plans[d] = replaceStop(p, id, { legToNext: leg });
    });
  }
  return { plans, content };
}

/** 새 날 첫 일정이 숙소 체크아웃이면 이동 없이 숙소에서 하루가 시작돼요. */
function startsAtHotel(p?: DayPlan) {
  return /^co\d*$/.test(p?.stops[0]?.id ?? '');
}
/** 날짜가 늘어나도 그날 기록 칸이 있게 */
const padA = (a: Actuals[], d: number): Actuals[] => Array.from({ length: Math.max(a.length, d + 1) }, (_, k) => a[k] ?? {});
function dayStartNow(p: DayPlan) {
  return startsAtHotel(p) ? p.startAt : p.startAt - 20;
}
/** 다음 날로 넘어갈 때 시계와 도착 시각 (숙소에서 시작하면 바로 도착) */
function nextDayAt(p: DayPlan) {
  return { now: dayStartNow(p), arriveAt: startsAtHotel(p) ? null : p.startAt };
}

/** 서버 places 에 들어 있는 장소 id (seed_daegu_places + 서버에서 받은 도시 장소) */
const SEED_PLACES = new Set([...Object.keys(CONTENT), ...Object.values(NEAR).flatMap((xs) => xs.map((p) => p.id))]);
const KNOWN_PLACES = { has: (id: string) => SEED_PLACES.has(id) || isServerPlace(id) };

/** 이 기기에 둔 일정 저장본 (오프라인에서도 앱을 껐다 켜면 남게) */
const LOCAL_TRIP = 'tripLocal:v1';
interface LocalTrip {
  v: 1;
  state: Record<string, unknown>;
  /** 서버에 아직 못 올린 변경이 있는지 */
  dirty: boolean;
  /** dirty 일 때 누구 것인지 (다른 계정에 섞이지 않게) */
  uid: string | null;
  tripId: string | null;
}

/** 서버에 저장·복원하는 진행 상태 (화면 효과용 popped/flash 는 빼요) */
const SAVE_KEYS = [
  'd',
  'i',
  'here',
  'now',
  'arriveAt',
  'actuals',
  'sel',
  'extra',
  'stampOv',
  'legOv',
  'finished',
  'skipped',
  'd3',
  'setup',
  'edits',
  'acts',
] as const;
const isoDate = (md: string) => {
  const [m, d] = md.split('.');
  return `${m === '1' ? 2027 : 2026}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
};
/** 새로 짠 여행 제목: "釜山・慶州 2泊3日" */
function tripTitle(days: string[][]): Localized {
  const cs = [...new Set(days.flat())].map((c) => cityLabel(c));
  const n = days.length;
  const ja = cs.map((c) => c.ja).join('・');
  const ko = cs.map((c) => c.ko).join(' · ');
  return n > 1 ? { ja: `${ja} ${n - 1}泊${n}日`, ko: `${ko} ${n - 1}박 ${n}일` } : { ja: `${ja} 日帰り`, ko: `${ko} 당일치기` };
}

/**
 * 플로팅 메뉴 알림 (민 2026-12-17 "1,2번만"): 여행 중 안내 · 함께 편집.
 * 서버에 저장하지 않고 이 화면이 켜져 있는 동안만 모아요. clock = 그때 여행 시계(분)
 */
export interface Notice {
  id: number;
  kind: 'trip' | 'co';
  title: Localized;
  msg?: Localized;
  clock: number;
  target?: 'ai' | 'recv';
  read: boolean;
}

export function useTrip(baseDates: string[]) {
  const [s, setS] = useState<State>(initial);
  // 새로 짠 여행이면 고른 날짜를, 아니면 샘플 날짜를 써요
  const generated = !!s.setup?.gen || isGenerated(s.setup?.days);
  const dates = useMemo(
    () => (generated && s.setup?.dates?.length ? s.setup.dates : baseDates),
    [generated, s.setup?.dates, baseDates],
  );
  const [fx, setFx] = useState<FxEvent | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  // 도착 팝업에 답한 장소 `${d}${id}` · 답하기 전엔 머문 시간 상자를 숨겨요 (민 2026-12-15)
  const [answered, setAnswered] = useState<Record<string, true>>({});
  const [user, setUser] = useState<string | null>(null);
  const [passport, setPassport] = useState(false);
  const fxKey = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const travelT = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 체험판 시간 배속 (⋯ 메뉴, 누를 때마다 x1 → x2 → x3 → x4 → x8 → x1)
  const [speed, setSpeed] = useState(1);
  const asked = useRef('');
  const pushed = useRef('');
  const latePushed = useRef('');

  const [notices, setNotices] = useState<Notice[]>([]);
  const noticeKey = useRef(0);
  const clockRef = useRef(s.now);
  clockRef.current = s.now;
  const addNotice = useCallback((n: Omit<Notice, 'id' | 'clock' | 'read'>) => {
    const id = ++noticeKey.current;
    setNotices((xs) => [{ ...n, id, clock: clockRef.current, read: false }, ...xs].slice(0, 30));
  }, []);
  const readNotices = useCallback((id?: number) => {
    setNotices((xs) => (xs.some((x) => !x.read && (id == null || x.id === id)) ? xs.map((x) => (id == null || x.id === id ? { ...x, read: true } : x)) : xs));
  }, []);
  const emit = useCallback(
    (f: Fx) => {
      setFx({ key: ++fxKey.current, fx: f });
      // 푸시는 알림 목록에도 남겨요: 친구가 열어 봤다(recv)는 함께 편집, 나머지는 여행 중 안내
      if (f.type === 'push') addNotice({ kind: f.target === 'recv' ? 'co' : 'trip', title: f.title, msg: f.msg, target: f.target });
    },
    [addNotice],
  );
  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms);
    timers.current.push(t);
    return t;
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // 여행 도시 장소 자료를 받아 둬요 (앱을 다시 열어도 일정이 비지 않게)
  const tripCities = (s.setup?.days ?? []).flat().filter((c, i, a) => a.indexOf(c) === i).join(',');
  useEffect(() => {
    if (tripCities) ensureCities(tripCities.split(','));
  }, [tripCities]);
  // 서버에서 도시 장소 자료를 새로 받으면(cityRev) 카드 글·좌표를 다시 만들어요
  const cityRev = useCityRev();
  const [taste] = useTaste();
  const { plans, content } = useMemo(() => buildPlans(s), [s.sel, s.extra, s.legOv, s.setup, s.edits, cityRev, taste]); // eslint-disable-line react-hooks/exhaustive-deps
  const contentOf = useCallback(
    (id: string): StopContent => {
      const c = content[id] ?? CONTENT[id];
      return s.stampOv[id] ? { ...c, stamp: s.stampOv[id] } : c;
    },
    [content, s.stampOv],
  );

  const timelines: Timeline[] = useMemo(
    () => plans.map((p, d) => computeTimeline(p, s.actuals[d], d === s.d ? { now: s.now } : {})),
    [plans, s.actuals, s.d, s.now],
  );

  const plan = plans[s.d];
  const cur = s.finished ? undefined : plan.stops[s.i];
  const curId = cur?.id;
  const stayed = cur && s.here ? Math.max(0, s.now - (s.actuals[s.d]?.[cur.id]?.arrivedAt ?? s.now)) : 0;

  // 샘플 시계: 머무는 동안도 이동하는 동안도 실제처럼 흘러요 (⋯ 메뉴 배속)
  useEffect(() => {
    if (s.finished) return;
    const id = setInterval(() => setS((x) => ({ ...x, now: x.now + 1 })), TICK_MS / speed);
    return () => clearInterval(id);
  }, [s.finished, speed]);

  /** 미리보기 바로가기(?demo=stay:n): 첫째 날 n번째 장소에 막 도착한 상태로 (앞 장소는 완료, 도착 팝업은 이미 답한 걸로) */
  const demoStay = useCallback(
    (n: number) => {
      const p = buildPlans(s).plans[0];
      const i = Math.min(n, p.stops.length - 1);
      const tl = timelines[0];
      const at = tl?.stops[i]?.arrive ?? p.startAt;
      const actuals: Actuals[] = [{}, {}];
      p.stops.slice(0, i + 1).forEach((st, k) => {
        const t = tl?.stops[k];
        actuals[0][st.id] = k < i ? { arrivedAt: t?.arrive ?? at, leftAt: t?.end ?? at } : { arrivedAt: at };
      });
      setAnswered(Object.fromEntries(p.stops.map((st) => [`0${st.id}`, true as const])));
      setS((x) => ({ ...x, d: 0, i, here: true, now: at, arriveAt: null, actuals }));
    },
    [s, timelines],
  );

  /** GPS(또는 버튼)로 도착 확인 */
  const arrive = useCallback(
    (manual: boolean) => {
      if (travelT.current) clearTimeout(travelT.current);
      setS((x) => {
        if (x.here || x.finished) return x;
        const p = buildPlans(x).plans[x.d];
        const stop = p.stops[x.i];
        // 샘플이라 직접 '도착했어요'를 누르면 남은 이동 시간만큼 시계를 넘겨요
        const now = Math.max(x.now, x.i === 0 ? p.startAt : manual ? (x.arriveAt ?? x.now) : x.now);
        const actuals = padA(x.actuals, x.d).map((a, d) => (d === x.d ? { ...a, [stop.id]: { arrivedAt: now } } : a));
        return { ...x, here: true, now, actuals, arriveAt: null };
      });
      emit({ type: 'pill', text: manual ? L('到着を確認', '도착 확인') : L('GPS確認済み', 'GPS 확인됨') });
    },
    [emit],
  );

  // 이동 중: 시계가 도착 시각에 닿으면 GPS 자동 도착
  useEffect(() => {
    if (!s.here && !s.finished && s.arriveAt !== null && s.now >= s.arriveAt) arrive(false);
  }, [s.here, s.finished, s.arriveAt, s.now, arrive]);

  /** 완료 버튼: 도장 쾅 → 다음 장소로 이동 시작 */
  const done = useCallback(() => {
    if (s.finished) {
      setPassport(true);
      return;
    }
    if (!s.here) {
      arrive(true);
      return;
    }
    if (!cur) return;
    {
      const c = contentOf(cur.id);
      emit({
        type: 'toast',
        content: c,
        date: dates[s.d],
        sk: stampKindOf(cur.id, cur.kind, c.name.ja + c.name.ko + c.stamp.ja + c.stamp.ko),
      });
      // 로그인 + 서버 연결돼 있으면 도장 기록을 저장 (아니면 아무 일 없음)
      addStamp({
        kind: stampKindOf(cur.id, cur.kind, c.name.ja + c.name.ko + c.stamp.ja + c.stamp.ko),
        place_id: KNOWN_PLACES.has(cur.id) ? cur.id : null,
        gps_verified: s.here,
      });
    }
    const leftAt = s.now;
    const legMin = plan.stops[s.i]?.legToNext?.minutes ?? 0;
    const lastOfDay = s.i >= plan.stops.length - 1;
    const lastDay = s.d >= plans.length - 1;
    setS((x) => {
      const actuals = padA(x.actuals, x.d).map((a, d) => (d === x.d ? { ...a, [cur.id]: { ...a[cur.id], leftAt } } : a));
      const base = { ...x, actuals, popped: `${x.d}-${cur.id}`, flash: null };
      if (!lastOfDay) return { ...base, i: x.i + 1, here: false, arriveAt: leftAt + legMin };
      if (!lastDay) return { ...base, d: x.d + 1, i: 0, here: false, ...nextDayAt(plans[x.d + 1]) };
      return { ...base, finished: true };
    });
    if (lastOfDay && lastDay) {
      later(() => setPassport(true), 1400);
    } else {
      if (travelT.current) clearTimeout(travelT.current);
      if (lastOfDay && startsAtHotel(plans[s.d + 1])) travelT.current = setTimeout(() => arrive(false), 300);
    }
  }, [s, cur, plan, plans, dates, contentOf, emit, arrive, later]);

  // 건너뛰기 되돌리기: 건너뛰기 직전 상태로 (민 2026-12-19)
  const skipSnap = useRef<State | null>(null);
  const undoSkip = useCallback(() => {
    const snap = skipSnap.current;
    skipSnap.current = null;
    if (!snap) return;
    if (travelT.current) clearTimeout(travelT.current);
    setS(snap);
  }, []);

  // ⋯ 메뉴 → 이번 장소 건너뛰기: 도장 없이 다음 장소로 (처음부터 버튼 D안, 2026-12-15)
  const skip = useCallback((): boolean => {
    if (s.finished || !cur) return false;
    const lastOfDay = s.i >= plan.stops.length - 1;
    const lastDay = s.d >= plans.length - 1;
    if (lastOfDay && lastDay) return false;
    const leftAt = s.now;
    const legMin = plan.stops[s.i]?.legToNext?.minutes ?? 0;
    skipSnap.current = s;
    setS((x) => {
      const actuals = padA(x.actuals, x.d).map((a, d) => (d === x.d ? { ...a, [cur.id]: { ...a[cur.id], leftAt } } : a));
      const base = { ...x, actuals, skipped: { ...x.skipped, [`${x.d}-${cur.id}`]: true as const }, flash: null };
      if (!lastOfDay) return { ...base, i: x.i + 1, here: false, arriveAt: leftAt + legMin };
      return { ...base, d: x.d + 1, i: 0, here: false, ...nextDayAt(plans[x.d + 1]) };
    });
    if (travelT.current) clearTimeout(travelT.current);
    if (lastOfDay && startsAtHotel(plans[s.d + 1])) travelT.current = setTimeout(() => arrive(false), 300);
    return true;
  }, [s, cur, plan, plans, arrive]);

  // GPS 도착 확인 창 (입국·체크인·숙소·출국)
  const askOk = useRef(false);
  // 물어보기 전에 이미 그 장소를 마쳤으면 묻지 않아요.
  const curKey = useRef('');
  curKey.current = s.here ? `${s.d}${curId}` : '';
  const askFor = useCallback(
    (live: boolean, busy: boolean) => {
      askOk.current = live && !busy;
      if (!curId || !s.here || !live || busy || !ASK[curId]) return;
      const key = `${s.d}${curId}`;
      if (asked.current === key) return;
      asked.current = key;
      emit({ type: 'pill', text: L('GPSで位置を確認中…', 'GPS로 위치 확인 중…'), tone: 'check' });
      later(() => {
        // 그사이 시트를 열었거나 다른 날을 보고 있으면, 닫힌 뒤 다시 물어봐요.
        if (askOk.current && curKey.current === key) setAsk((a) => a ?? curId);
        else asked.current = '';
      }, ASK_DELAY_MS);
    },
    [curId, s.here, s.d, emit, later],
  );

  const answerAsk = useCallback(
    (k: 'y' | 'a' | 'n') => {
      const id = ask;
      setAsk(null);
      if (!id) return;
      setAnswered((m) => ({ ...m, [`${s.d}${id}`]: true }));
      const a = ASK[id];
      if (k === 'n') {
        emit({ type: 'snack', text: a.no[1] });
        later(() => {
          asked.current = '';
        }, 15000);
        return;
      }
      const stamp = k === 'a' && a.alt ? a.alt[1] : a.yes[1];
      setS((x) => ({ ...x, stampOv: { ...x.stampOv, [id]: stamp } }));
      later(() => doneRef.current(), 250);
    },
    [ask, s.d, emit, later],
  );
  const askPending = !!(s.here && curId && ASK[curId] && !answered[`${s.d}${curId}`]);
  const doneRef = useRef(done);
  doneRef.current = done;

  // AI가 먼저 말 걸기 (도착 1.4초 뒤 푸시)
  useEffect(() => {
    if (!s.here || !curId) return;
    const ctx = CTX[curId];
    const key = `${s.d}${curId}`;
    if (!ctx || pushed.current === key) return;
    if (!ctx.ai && !ctx.alert) return;
    pushed.current = key;
    const t = setTimeout(() => {
      if (ctx.ai)
        emit({
          type: 'push',
          title: L('AIが次を準備しました', 'AI가 다음을 준비했어요'),
          msg: ctx.ai.msg,
          target: 'ai',
        });
      else if (ctx.alert) emit({ type: 'push', title: L('お知らせ', '알림'), msg: ctx.alert.text, target: 'ai' });
    }, PUSH_DELAY_MS);
    return () => clearTimeout(t);
  }, [s.here, s.d, curId, emit]);

  // 늦어질 때 푸시
  useEffect(() => {
    if (!s.here || !cur || cur.stayMin <= 0) return;
    const key = `${s.d}${cur.id}`;
    if (stayed > cur.stayMin && latePushed.current !== key) {
      latePushed.current = key;
      const name = contentOf(cur.id).name;
      emit({
        type: 'push',
        title: L('少し遅れ気味です', '조금 늦어지고 있어요'),
        msg: L(
          `${name.ja}で予定より長く滞在しています。この後の予定を再計算しました。`,
          `${name.ko}에서 예정보다 오래 머물고 있어요. 다음 일정을 다시 계산했어요.`,
        ),
      });
    }
  }, [stayed, cur, s.here, s.d, contentOf, emit]);

  /** AI 제안 누르기 (다시 누르면 취소) */
  const choose = useCallback(
    (ctxId: string, v: string) => {
      const on = s.sel[ctxId] === v;
      const a = optionOf(ctxId, v)?.action;
      const flash = on || !a ? null : a.kind === 'insert' ? a.block.id : a.kind === 'replace' ? a.target : null;
      setS((x) => ({ ...x, sel: { ...x.sel, [ctxId]: on ? null : v }, flash }));
      if (on) emit({ type: 'snack', text: L('提案を取り消しました', '제안을 취소했어요') });
      else if (a?.kind === 'insert')
        emit({
          type: 'snack',
          text: L(
            `予定に「${a.block.content.name.ja}」を追加しました`,
            `타임라인에 '${a.block.content.name.ko}' 넣었어요`,
          ),
        });
      else if (a?.kind === 'replace') {
        const n = a.content.name ?? L('', '');
        const strip = (t: string) => t.replace(/^(夕食・|저녁 · )/, '');
        emit({
          type: 'snack',
          text: L(`夕食を「${strip(n.ja)}」に変えました`, `저녁을 '${strip(n.ko)}'(으)로 바꿨어요`),
        });
      } else emit({ type: 'snack', text: L('今の予定のまま行きます', '지금 일정 그대로 갈게요') });
      return flash;
    },
    [s.sel, emit],
  );

  /** 내 주변 · 직접 찾기에서 고른 곳을 지금 장소 바로 다음에 넣기 */
  const addNear = useCallback(
    (p: NearPlace, at?: { day: number; after: string }) => {
      if (!at && !curId) return null;
      const id = `near-${Date.now()}`;
      const block: NewBlock = {
        id,
        stop: { kind: NEAR_KIND[p.cat], stayMin: 30, hours: p.close ? { close: p.close } : undefined },
        content: {
          name: p.name,
          note: L(`${p.dist.ja}・${p.hours.ja}`, `${p.dist.ko} · ${p.hours.ko}`),
          stamp: L('寄った！', '들렀다!'),
          stampColor: '#0b6e69',
          evidence: p.curators ? { curators: p.curators, editorPick: false, media: ['blog'] } : undefined,
        },
        legIn: p.leg,
      };
      setS((x) => {
        // 빈 자리 채우기: 쉬기로 바꾼 자리(rest-x)는 원래 id(x) 뒤에 넣어요
        const after = at ? (at.after.startsWith('rest-') ? at.after.slice(5) : at.after) : curId!;
        return { ...x, extra: [...x.extra, { day: at ? at.day : x.d, after, block }], flash: id };
      });
      emit({ type: 'snack', text: L(`「${p.name.ja}」を寄り道に追加しました`, `'${p.name.ko}' 들르기로 넣었어요`) });
      return id;
    },
    [curId, emit],
  );

  // ── 만들어진 일정 손보기 (민 2026-12-17): 길게 눌러 삭제 · 숙소에서 쉬기 · 바꾸기, 끌어서 옮기기 ──
  /** 손보기 전 상태를 남기고 바꿔요 (되돌리기 한 번) */
  const editWith = useCallback((d: number, fn: (e: Edits, x: State) => Partial<State> & { edits: Edits }, act?: Act) => {
    setS((x) => {
      const r = fn(x.edits ?? noEdits(), x);
      const acts = x.acts ?? [];
      return {
        ...x,
        ...r,
        acts: act ? [...acts, act].slice(-MAX_ACTS) : acts,
        prevEdits: { edits: x.edits ?? noEdits(), extra: x.extra, acts },
        editDay: d,
      };
    });
  }, []);
  /** 기록용: 그 일정의 이름 · 종류 */
  const actOf = useCallback(
    (d: number, id: string, act: Act['act'], to?: Localized): Act | undefined => {
      const st = plans[d]?.stops.find((x) => x.id === id);
      const c = content[id] ?? CONTENT[id];
      if (!st || !c) return undefined;
      return { day: d, act, name: c.name, kind: st.kind, ...(to ? { to } : {}) };
    },
    [plans, content],
  );
  /** 다시 짤 범위: 손본 그날의 몇 번째 일정부터 (나머지 날 · 앞쪽 일정은 그대로) */
  const replanScope = useMemo(() => {
    const d = s.editDay;
    if (d == null || !s.prevEdits) return null;
    const before = buildPlans({ ...s, edits: s.prevEdits.edits, extra: s.prevEdits.extra }).plans[d];
    const after = plans[d];
    if (!before || !after) return null;
    const from = editScope(before, after);
    return from < 0 ? null : { day: d, from };
  }, [s.editDay, s.prevEdits, plans]); // eslint-disable-line react-hooks/exhaustive-deps

  /** 일정 지우기 */
  const removeAt = useCallback(
    (d: number, id: string) => {
      const p = plans[d];
      if (!p || isLocked(p, id)) return false;
      const base = id.startsWith('rest-') ? id.slice(5) : id;
      editWith(d, (e) => ({ edits: { ...e, removed: { ...e.removed, [editKey(d, base)]: true } } }), actOf(d, id, 'removed'));
      return true;
    },
    [plans, editWith, actOf],
  );

  /** 그 시간에 숙소에서 쉬기 */
  const restAt = useCallback(
    (d: number, id: string) => {
      const p = plans[d];
      if (!p || isLocked(p, id) || id.startsWith('rest-')) return false;
      editWith(d, (e) => ({ edits: { ...e, rested: { ...e.rested, [editKey(d, id)]: true } } }), actOf(d, id, 'rested'));
      return true;
    },
    [plans, editWith, actOf],
  );

  /** 끌어서 옮기기 전에: 옮겨도 되는지 (규칙 엔진) */
  const checkMoveAt = useCallback(
    (d: number, id: string, to: number): MoveCheck => {
      const p = plans[d];
      if (!p) return { ok: false, why: 'locked', shifted: 0 };
      return checkMove(p, s.actuals[d], d === s.d && s.here ? s.now : undefined, id, to);
    },
    [plans, s.actuals, s.d, s.here, s.now],
  );

  /** 끌어서 옮기기: 되는 자리면 옮기고, 바뀐 일정 수를 돌려줘요 */
  const moveStopTo = useCallback(
    (d: number, id: string, to: number) => {
      const p = plans[d];
      if (!p) return null;
      const c = checkMoveAt(d, id, to);
      if (!c.ok) return c;
      const ids = movedIds(p, id, to);
      if (ids.every((x, i) => x === p.stops[i].id)) return c;
      editWith(d, (e) => ({ edits: { ...e, order: { ...e.order, [String(d)]: ids } }, flash: id }), actOf(d, id, 'moved'));
      return c;
    },
    [plans, checkMoveAt, editWith, actOf],
  );

  /** 다른 일정으로 바꾸기: 고른 곳을 그 자리에 넣고 원래 일정은 빼요 */
  const replaceAt = useCallback(
    (d: number, id: string, p: NearPlace) => {
      const plan = plans[d];
      if (!plan || isLocked(plan, id)) return null;
      const nid = `near-${Date.now()}`;
      const block: NewBlock = {
        id: nid,
        stop: { kind: NEAR_KIND[p.cat], stayMin: 45, hours: p.close ? { close: p.close } : undefined },
        content: {
          name: p.name,
          note: L(`${p.dist.ja}・${p.hours.ja}`, `${p.dist.ko} · ${p.hours.ko}`),
          stamp: L('寄った！', '들렀다!'),
          stampColor: '#0b6e69',
          evidence: p.curators ? { curators: p.curators, editorPick: false, media: ['blog'] } : undefined,
        },
        legIn: p.leg,
      };
      const base = id.startsWith('rest-') ? id.slice(5) : id;
      editWith(d, (e, x) => ({
        edits: { ...e, removed: { ...e.removed, [editKey(d, base)]: true } },
        extra: [...x.extra, { day: d, after: id.startsWith('rest-') ? base : id, block }],
        flash: nid,
      }), actOf(d, id, 'swapped', p.name));
      return nid;
    },
    [plans, editWith, actOf],
  );

  /** AI 추천에 넘길 행동 기록 (설정 언어 이름 한 줄씩) */
  const behaviorFor = useCallback(
    (lang: Lang) =>
      behaviorNotes({
        plans,
        actuals: s.actuals,
        acts: s.acts ?? [],
        skipped: s.skipped,
        nameOf: (id) => (content[id] ?? CONTENT[id])?.name,
        lang,
      }),
    [plans, s.actuals, s.acts, s.skipped, content],
  );
  /** 지금 때 (여행 중 오늘만): 많이 걸은 오후 · 해 질 무렵 · 밤. 비는 날씨를 붙이면 들어가요 */
  const moment: MomentTag[] = useMemo(() => {
    const tl = timelines[s.d];
    if (!tl || !s.here) return [];
    const iso = dates[s.d] ? isoDate(dates[s.d]) : null;
    const day = iso ? new Date(`${iso}T12:00:00+09:00`) : new Date();
    return momentOf({ now: s.now, walkedMin: walkedToday(tl), sunset: sunsetMin(day) });
  }, [timelines, s.d, s.here, s.now, dates]); // eslint-disable-line react-hooks/exhaustive-deps

  /** 바로 전 손보기 되돌리기 */
  const undoEdit = useCallback(() => {
    setS((x) => (x.prevEdits ? { ...x, edits: x.prevEdits.edits, extra: x.prevEdits.extra, acts: x.prevEdits.acts, prevEdits: null } : x));
  }, []);

  const setLeg = useCallback(
    (id: string, leg: Leg, name: Localized) => {
      setS((x) => ({ ...x, legOv: { ...x.legOv, [id]: leg } }));
      emit({
        type: 'snack',
        text: L(`${name.ja}に変えました・この後を再計算`, `${name.ko}(으)로 바꿨어요 · 뒤 일정 다시 계산`),
      });
    },
    [emit],
  );

  // ── 이 기기에도 저장 (민 2026-12-20 오프라인 보강): 서버에 못 올려도 앱을 껐다 켜면 그대로 남아요 ──
  // 로그인한 사람은 "아직 서버에 못 올린 변경(dirty)"을 같이 적어 두고, 연결되면 다시 올려요.
  const localReady = useRef<Promise<void>>(Promise.resolve());
  const localOk = useRef(false); // 이 기기 저장본을 읽기 전엔 쓰지 않아요 (처음 상태로 덮어쓰기 방지)
  const dirtyRef = useRef(false);
  const localRec = useRef<LocalTrip | null>(null);
  const latestSave = useRef<Record<string, unknown>>({});
  const tripIdRef = useRef<string | null>(null);
  const prevKey = useRef<string | null>(null);
  const [retry, setRetry] = useState(0);
  const persistLocal = useCallback(async () => {
    if (!localOk.current) return;
    const rec: LocalTrip = {
      v: 1,
      state: latestSave.current,
      dirty: dirtyRef.current,
      uid: dirtyRef.current ? await currentUserId().catch(() => null) : null,
      tripId: tripIdRef.current,
    };
    AsyncStorage.setItem(LOCAL_TRIP, JSON.stringify(rec)).catch(() => {});
  }, []);
  useEffect(() => {
    let alive = true;
    localReady.current = AsyncStorage.getItem(LOCAL_TRIP)
      .then((raw) => {
        const rec = raw ? (JSON.parse(raw) as LocalTrip) : null;
        if (!rec || rec.v !== 1 || !rec.state || typeof rec.state !== 'object') return;
        localRec.current = rec;
        dirtyRef.current = !!rec.dirty;
        if (alive) applyLocal(rec.state as Partial<State>);
      })
      .catch(() => {})
      .finally(() => {
        localOk.current = true;
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── 서버 저장 · 불러오기 (민 2026-12-16): 로그인하면 내 최근 여행을 불러오고, 바뀔 때마다 2초 뒤 저장 ──
  // 함께 편집 (민 2026-12-16): 초대 링크로 들어온 여행도 같은 방법으로 열고, 다른 사람이 고치면 실시간으로 받아요
  const [synced, setSynced] = useState(false);
  const [localTick, setLocalTick] = useState(0);
  const [loadFail, setLoadFail] = useState(0);
  const [loadTick, setLoadTick] = useState(0);
  const [tripId, setTripId] = useState<string | null>(null);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  // 서버에서 받은 내용의 저장 열쇠: 이것과 같으면 다시 올리지 않아요 (주고받기 반복 방지)
  const remoteKey = useRef('');
  const applyRemote = useCallback((saved: Partial<State>) => {
    const { _client, ...rest } = saved as Partial<State> & { _client?: string };
    void _client;
    setS((x) => {
      const m = { ...x, ...rest, popped: null, flash: null };
      remoteKey.current = JSON.stringify({ ...Object.fromEntries(SAVE_KEYS.map((k) => [k, m[k]])), now: 0 });
      return m;
    });
  }, []);
  /** 이 기기 저장본 복원: 서버에 올릴 일이 아니니 remoteKey 를 맞춰 둬요 (안 올린 변경이 있으면 아래서 다시 올려요) */
  const applyLocal = useCallback((saved: Partial<State>) => {
    setS((x) => {
      const m = { ...x, ...saved, popped: null, flash: null };
      prevKey.current = JSON.stringify({ ...Object.fromEntries(SAVE_KEYS.map((k) => [k, m[k]])), now: 0 });
      if (!dirtyRef.current) {
        remoteKey.current = JSON.stringify({ ...Object.fromEntries(SAVE_KEYS.map((k) => [k, m[k]])), now: 0 });
      }
      return m;
    });
  }, []);
  const openServerTrip = useCallback(
    async (prefer?: string | null, quiet?: boolean) => {
      await localReady.current;
      const t = await loadMyTrip(prefer); // 못 읽으면 던져요 (오프라인이면 아래 effect 가 연결 뒤에 다시 해요)
      if (!t) return null;
      setTripId(t.id);
      setOwnerId(t.owner_id);
      await AsyncStorage.setItem('activeTrip', t.id).catch(() => {});
      // 이 기기에 아직 서버에 못 올린 변경이 있으면(같은 계정·같은 여행) 서버 것으로 덮지 않고 그걸 올려요
      const rec = localRec.current;
      const keepLocal =
        dirtyRef.current && !!rec && (rec.tripId == null || rec.tripId === t.id) && rec.uid === (await currentUserId().catch(() => null));
      if (!keepLocal) dirtyRef.current = false;
      if (t.app_state && !keepLocal) {
        applyRemote(t.app_state as Partial<State>);
        if (!quiet) emit({ type: 'snack', text: L('保存した旅程を読み込みました', '저장된 일정을 불러왔어요') });
      }
      return t.id;
    },
    [applyRemote, emit],
  );
  useEffect(() => {
    if (!user) {
      forgetServerTrip();
      setSynced(false);
      setTripId(null);
      setOwnerId(null);
      setMembers([]);
      return;
    }
    let alive = true;
    AsyncStorage.getItem('activeTrip')
      .then((prefer) => openServerTrip(prefer))
      .then(
        () => alive && setSynced(true),
        () => {
          // 서버에서 못 읽었어요 (오프라인): 저장은 보류하고(새 여행을 또 만들지 않게), 연결되면 다시 불러와요
          if (alive) setLoadFail((n) => n + 1);
        },
      );
    return () => {
      alive = false;
    };
  }, [user, openServerTrip, loadTick]);
  useEffect(() => {
    if (!loadFail) return;
    return onReconnect(() => setLoadTick((n) => n + 1));
  }, [loadFail]);
  /** 초대 링크로 친구 여행에 들어가요. 성공하면 그 여행 id */
  const joinByToken = useCallback(
    async (token: string) => {
      const id = await joinTrip(token);
      if (!id) return null;
      setSynced(false);
      await openServerTrip(id, true);
      setSynced(true);
      return id;
    },
    [openServerTrip],
  );
  useEffect(() => {
    if (!tripId) return;
    let known = -1;
    const refresh = () =>
      tripMembers(tripId)
        .then((ms) => {
          // 누가 새로 들어오면 알려 줘요 (처음 불러올 때는 조용히)
          if (known >= 0 && ms.length > known) {
            const nw = ms.filter((m) => !m.me).slice(-1)[0];
            const nm = nw?.name ?? '';
            addNotice({
              kind: 'co',
              title: L(
                nm ? `${nm}さんが旅程に参加しました` : '友だちが旅程に参加しました',
                nm ? `${nm} 님이 일정에 합류했어요` : '친구가 일정에 합류했어요',
              ),
            });
            emit({
              type: 'snack',
              text: L(
                nm ? `${nm}さんが旅程に参加しました` : '友だちが旅程に参加しました',
                nm ? `${nm} 님이 일정에 합류했어요` : '친구가 일정에 합류했어요',
              ),
            });
          }
          known = ms.length;
          setMembers(ms);
        })
        .catch(() => {});
    refresh();
    const stop = watchTrip(tripId, {
      onState: (st) => {
        applyRemote(st as Partial<State>);
        emit({ type: 'snack', text: L('一緒に旅する人が旅程を更新しました', '함께 여행하는 사람이 일정을 고쳤어요') });
        addNotice({ kind: 'co', title: L('一緒に旅する人が旅程を更新しました', '함께 여행하는 사람이 일정을 고쳤어요') });
      },
      onMembers: refresh,
    });
    return stop;
  }, [tripId, applyRemote, emit, addNotice]);
  const saveState = useMemo(() => Object.fromEntries(SAVE_KEYS.map((k) => [k, s[k]])), [s]);
  // 시계(now)만 바뀐 건 저장 이유가 아니에요: now 를 뺀 내용이 바뀌었을 때만
  const saveKey = useMemo(() => JSON.stringify({ ...saveState, now: 0 }), [saveState]);
  const latest = useRef({ saveState, plans, timelines, contentOf });
  latest.current = { saveState, plans, timelines, contentOf };
  latestSave.current = saveState;
  tripIdRef.current = tripId;
  const userRef = useRef(user);
  userRef.current = user;
  // 이 기기에 저장: 바뀐 뒤 0.5초 (처음 읽기 전엔 안 해요)
  useEffect(() => {
    if (!localOk.current) {
      // 아직 저장본을 읽는 중: 다 읽으면 한 번 더 확인해요
      let alive = true;
      localReady.current.then(() => alive && setLocalTick((n) => n + 1));
      return () => {
        alive = false;
      };
    }
    // 로그인한 채로 사용자가 바꾼 변경(서버에서 받은 것 · 저장본 복원 · 첫 상태는 제외)이면 "아직 서버에 못 올림"으로 표시.
    // 서버 읽기가 끝났거나 실패했을 때만: 읽는 중의 첫 상태가 서버 여행을 덮지 않게
    const changed = prevKey.current !== null && prevKey.current !== saveKey;
    prevKey.current = saveKey;
    if (changed && userRef.current && (synced || loadFail > 0) && saveKey !== remoteKey.current) dirtyRef.current = true;
    const t = setTimeout(() => void persistLocal(), 500);
    return () => clearTimeout(t);
  }, [saveKey, localTick, persistLocal]); // eslint-disable-line react-hooks/exhaustive-deps
  // 연결이 돌아오면 못 올린 변경을 다시 올려요
  useEffect(() => onReconnect(() => dirtyRef.current && setRetry((n) => n + 1)), []);
  useEffect(() => {
    if (!synced) return;
    // 방금 서버에서 받은 내용이면 다시 올리지 않아요 (못 올린 변경이 남아 있으면 올려요)
    if (saveKey === remoteKey.current && !dirtyRef.current) return;
    const t = setTimeout(() => {
      const { saveState: st, plans: ps, timelines: tls, contentOf: cOf } = latest.current;
      const items: ItemInput[] = ps.flatMap((p, d) =>
        (tls[d]?.stops ?? []).map((ts, k) => {
          const c = cOf(ts.stop.id);
          return {
            day: d + 1,
            position: k,
            start_min: ts.start,
            stay_min: ts.stop.stayMin,
            fixed: ts.stop.fixedStart !== undefined || ts.stop.arriveBy !== undefined,
            status: (st.skipped as State['skipped'])[`${d}-${ts.stop.id}`] ? 'skipped' : ts.status,
            leg: ts.legIn ? { ...ts.legIn.leg } : null,
            app_key: ts.stop.id,
            detail: {
              kind: ts.stop.kind,
              place_id: KNOWN_PLACES.has(ts.stop.id) ? ts.stop.id : null,
              name: { ...c.name },
              note: c.note?.ko ?? null,
            },
          };
        }),
      );
      void saveMyTrip(
        {
          title: generated ? tripTitle(s.setup?.days ?? []).ja : TRIP_TITLE.ja,
          regions: generated ? [...new Set((s.setup?.days ?? []).flat())] : ['daegu'],
          start_date: isoDate(generated ? dates[0] : TRIP_DATES[0]),
          end_date: isoDate(generated ? dates[dates.length - 1] : TRIP_DATES[TRIP_DATES.length - 1]),
        },
        st as Record<string, unknown>,
        items,
      ).then((ok) => {
        if (ok === true) {
          // 이 사이에 또 바뀌었으면(saveKey 가 달라졌으면) 그 변경은 다음 저장이 챙겨요
          if (JSON.stringify({ ...latest.current.saveState, now: 0 }) === JSON.stringify({ ...st, now: 0 })) dirtyRef.current = false;
        } else if (ok === false) dirtyRef.current = true;
        void persistLocal();
      });
    }, 2000);
    return () => clearTimeout(t);
  }, [saveKey, synced, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * 여행을 지운 뒤: 화면을 빈 처음 상태로 돌리고 서버 여행과 끊어요.
   * 처음 상태는 다시 올리지 않고, 새 여행을 만들면 그때 새로 저장돼요.
   */
  const clearTrip = useCallback(() => {
    forgetServerTrip();
    AsyncStorage.removeItem('activeTrip').catch(() => {});
    setTripId(null);
    setOwnerId(null);
    setMembers([]);
    dirtyRef.current = false;
    localRec.current = null;
    AsyncStorage.removeItem(LOCAL_TRIP).catch(() => {});
    const fresh = initial();
    remoteKey.current = JSON.stringify({ ...Object.fromEntries(SAVE_KEYS.map((k) => [k, fresh[k]])), now: 0 });
    setS(fresh);
    setNotices([]);
  }, []);

  const setD3 = useCallback((fn: (d: D3State) => D3State) => setS((x) => ({ ...x, d3: fn(x.d3) })), []);

  const reset = useCallback(() => {
    if (travelT.current) clearTimeout(travelT.current);
    timers.current.forEach(clearTimeout);
    timers.current = [];
    asked.current = '';
    pushed.current = '';
    latePushed.current = '';
    setAsk(null);
    setAnswered({});
    setPassport(false);
    // 숙소 · 꼭 지킬 일정은 처음부터 다시 해도 남겨요
    dirtyRef.current = false; // 이 기기의 안 올린 변경도 함께 버려요 (다른 계정에 섞이지 않게)
    localRec.current = null;
    setS((x) => ({ ...initial(), setup: x.setup }));
  }, []);

  /** 온보딩 4단계 결과를 일정에 넣어요 (숙소 이름·좌표, 꼭 지킬 일정 블록) */
  const applySetup = useCallback(
    (setup: TripSetup | null) =>
      setS((x) => {
        // 아직 시작 전이면 시계도 실제 도착 시각에 맞춰요
        const at = setup?.fin?.at;
        if (at == null || x.d !== 0 || x.i !== 0) return { ...x, setup };
        const actuals = [...x.actuals];
        actuals[0] = { ...actuals[0], ap: { arrivedAt: at } };
        return { ...x, setup, now: at, actuals };
      }),
    [],
  );

  /**
   * 날짜 메뉴에서 날 지우기 · 다음 날 더하기 (민 2026-12-17).
   * 바뀐 날부터 뒤는 새로 짜요: 그 뒤 날의 손보기 · 들르기 · 건너뛰기는 지워요. 앞날은 그대로예요.
   * 이미 지난 날과 오늘은 지울 수 없어요 (여행 시작 전이면 첫날도 지울 수 있어요).
   */
  const changeDay = useCallback(
    (kind: 'del' | 'add', k: number): boolean => {
      const n0 = dates.length;
      const started = s.d > 0 || s.i > 0 || s.finished;
      if (kind === 'del' && (n0 <= 1 || (started && k <= s.d))) return false;
      if (kind === 'add' && started && k < s.d) return false;
      setS((x) => {
        const st: TripSetup = x.setup ?? { fixed: [] };
        const days0 = st.days?.length === n0 ? st.days : dates.map(() => ['daegu']);
        const n = days0.length;
        const days =
          kind === 'del'
            ? days0.filter((_, i) => i !== k)
            : [...days0.slice(0, k + 1), [days0[k][days0[k].length - 1]], ...days0.slice(k + 1)];
        const start = kind === 'del' && k === 0 ? dates[1] : dates[0];
        const nd = days.map((_, i) => shiftMD(start, i));
        // 밤마다 숙소 (밤 i = i일과 i+1일 사이)
        const h0 = [...(st.hotels ?? Array.from({ length: n - 1 }, () => st.hotel ?? null))];
        if (kind === 'del') h0.splice(k === n - 1 ? k - 1 : k, 1);
        else h0.splice(Math.min(k, h0.length), 0, h0[k] ?? h0[k - 1] ?? st.hotel ?? null);
        const fixed = st.fixed
          .filter((f) => !(kind === 'del' && f.day === k))
          .map((f) => (f.day > k ? { ...f, day: f.day + (kind === 'del' ? -1 : 1) } : f));
        // 바뀐 날부터 새로 짜요
        const m = kind === 'del' ? k : k + 1;
        const keep = (key: string, sep: string) => Number(key.split(sep)[0]) < m;
        const pickKeys = <T,>(r: Record<string, T>, sep: string) =>
          Object.fromEntries(Object.entries(r).filter(([key]) => keep(key, sep)));
        return {
          ...x,
          setup: { ...st, days, dates: nd, hotels: h0, fixed, gen: true },
          extra: x.extra.filter((e) => e.day < m),
          skipped: pickKeys(x.skipped, '-'),
          edits: {
            removed: pickKeys(x.edits.removed, ':'),
            rested: pickKeys(x.edits.rested, ':'),
            order: Object.fromEntries(Object.entries(x.edits.order).filter(([key]) => Number(key) < m)),
          },
          actuals: x.actuals.slice(0, Math.max(m, x.d + 1)),
          prevEdits: null,
          editDay: null,
        };
      });
      return true;
    },
    [dates, s.d, s.i, s.finished],
  );

  const clearFlash = useCallback(() => setS((x) => (x.flash ? { ...x, flash: null } : x)), []);

  const stampCount = plans.reduce(
    (n, p, d) =>
      n +
      p.stops.filter((st, k) => (s.finished || d < s.d || (d === s.d && k < s.i)) && !s.skipped[`${d}-${st.id}`])
        .length,
    0,
  );

  return {
    ...s,
    generated,
    dates,
    plans,
    timelines,
    contentOf,
    cur,
    stayed,
    stampCount,
    fx,
    emit,
    notices,
    addNotice,
    readNotices,
    title: generated ? tripTitle(s.setup?.days ?? []) : TRIP_TITLE,
    ask,
    askFor,
    answerAsk,
    user,
    setUser,
    tripId,
    ownerId,
    changeDay,
    clearTrip,
    members,
    joinByToken,
    applySetup,
    setup: s.setup,
    passport,
    setPassport,
    done,
    skip,
    arrive,
    demoStay,
    choose,
    addNear,
    removeAt,
    restAt,
    checkMoveAt,
    moveStopTo,
    replaceAt,
    undoEdit,
    undoSkip,
    canUndo: !!s.prevEdits,
    behaviorFor,
    moment,
    replanScope,
    isLockedAt: (d: number, id: string) => !plans[d] || isLocked(plans[d], id),
    setLeg,
    setD3,
    reset,
    clearFlash,
    speed,
    askPending,
    nextSpeed: () => setSpeed((v) => SPEEDS[(SPEEDS.indexOf(v) + 1) % SPEEDS.length]),
  };
}

export type Trip = ReturnType<typeof useTrip>;
