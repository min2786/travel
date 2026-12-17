import AsyncStorage from '@react-native-async-storage/async-storage';
/**
 * 여행 모드 메인 화면. 아이폰 시뮬레이터(시안)의 모든 동작을 옮겼어요.
 *
 * 타이틀바(D안): 로고 · 날짜 캡슐(누르면 날짜 띠) · 들르기 · 계정(로그인/메뉴, 공유는 여기 안)
 * 머문 시간 박스 → 타임라인(도장·AI 제안·후기·이동 방법) → 아래 버튼
 * 왼쪽으로 밀면 일러스트 지도, 마지막 "出国！" 다음엔 여권 도장 페이지.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  AccessibilityInfo,
  Animated,
  Easing,
  LayoutAnimation,
  Dimensions,
  Image,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TRIP_DATES, TRIP_TITLE } from '../data/daegu';
import {
  copyText,
  inviteLink,
  itineraryHtml,
  lineShareUrl,
  preopenWindow,
  shareOther,
  sharePdf,
  shareToLine,
} from '../lib/share';
import { DETAILS, type PlaceDetail } from '../data/daeguDetails';
import { ASK, CTX, NEAR_KIND, areaOf, greetAsk, routePoint, type Ask, type NearPlace } from '../data/scenario';
import { fmt, mustLeaveBy, type StopKind, type TimelineStop } from '../engine';
import { useI18n, type Lang, type Localized, type StringKey } from '../i18n';
import { PlaceSheet } from '../ui/PlaceSheet';
import { LegRow, StopCard, navStepCount } from '../ui/StopCard';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Onboarding, REGIONS, regionName } from './Region';
import { colors } from '../ui/theme';
import { Day3List, Day3Picker } from './Day3';
import { FxLayer } from './Feedback';
import {
  AsFriendBar,
  FriendLocLine,
  IosLocAlert,
  PrivateBlock,
  PvTag,
  BusChip,
  CoToast,
  Crew,
  FaceStack,
  FriendQuote,
  FriendTag,
  GROUP_SIZE,
  MineBadge,
  TeamStrip,
  typeForSize,
  type TripType,
} from './Group';
import { CORAL_DEPTH, NAVY_DEPTH, depthStyle } from '../ui/depth';
import { AiBox, AlertBox, MyReview, Reviews, type ReviewState } from './Inline';
import { EmptyGallery } from './EmptyStates';
import { FoodCard, FoodSheet, FriendsCard, foodState, type FoodState } from './Food';
import { MapOverlay } from './MapOverlay';
import { currentProvider, signIn, signOut } from '../lib/auth';
import { registerPush } from '../lib/push';
import { createInvite, loadLang, saveLang } from '../lib/sync';
import { supabase } from '../lib/supabase';
import { AskDialog, LoginOverlay, Passport, providerColor, type PassStamp, type Provider } from './Overlays';
import {
  LocPermSheet,
  PrivacySheet,
  JoinSheet,
  LegSheet,
  NearSheet,
  SearchSheet,
  ShareSheet,
  type ShareRow,
} from './Sheets';
import { useTrip } from './useTrip';
import { useTaste } from './tasteStore';
import { LangSheet } from './LangSheet';
import { SettingsScreen, defaultNotif, type NotifPrefs } from './Settings';
import { AppGates, TopBanner } from './RemoteBits';
import { openRoute } from '../lib/route';
import { getPrefs } from './prefsStore';
import { transitKind, transitLines, useTransit } from '../lib/transit';

// 차례가 된 카드 위 여백: 도착 = 상자 바로 아래 12px, 이동 중 = 위 이동 줄(길찾기)까지 보이게
const CARD_GAP_HERE = 12;
const CARD_GAP_MOVING = 60;
const NO_STOPS: never[] = [];

/** GPS 도착 팝업 v2 머리 그림 (민 2026-12-15) */
const ASK_PIC: Record<string, number> = {
  ap: require('../../assets/ask/ap.jpg'),
  lug: require('../../assets/ask/lug.jpg'),
  h1: require('../../assets/ask/h1.jpg'),
  co: require('../../assets/ask/co.jpg'),
  fly: require('../../assets/ask/fly.jpg'),
  mrn: require('../../assets/ask/mrn.jpg'),
};

const DATES = [...TRIP_DATES, '12.23'];
const WEEK: Localized[] = [
  { ja: '月', ko: '월' },
  { ja: '火', ko: '화' },
  { ja: '水', ko: '수' },
];

/** 지금 있는 곳을 마칠 때 버튼 문구 (시안 규칙) */
function doneLabel(kind: StopKind): StringKey {
  switch (kind) {
    case 'must':
      return 'doneSight';
    case 'cafe':
      return 'doneRest';
    case 'shop':
      return 'doneShop';
    case 'eat':
      return 'doneEnjoy';
    case 'end':
      return 'doneDepart';
    default:
      return 'arrived';
  }
}

type Menu = 'days' | 'br' | 'acc' | null;
type SheetState =
  | { type: 'near' }
  | { type: 'search' }
  | { type: 'leg'; id: string }
  | { type: 'share'; view?: 'share' | 'pdf' | 'recv' }
  | { type: 'place'; id: string }
  | { type: 'nearPlace'; p: NearPlace }
  | { type: 'd3'; pos: number }
  | { type: 'join' }
  | { type: 'pv'; id: string; isNew?: boolean }
  | { type: 'food' }
  | { type: 'loc' }
  | null;

const FALLBACK: PlaceDetail = {
  desc: {
    ja: '地元の人のおすすめ情報を集めています。もうすぐ詳しい情報をお見せします。',
    ko: '현지인 추천 정보를 모으고 있어요. 곧 자세한 정보를 보여드릴게요.',
  },
  reviews: [],
};

export function TripScreen() {
  const { t, pick, tx, lang, setLang } = useI18n();
  const trip = useTrip(DATES);
  // 머문 시간 박스 접힘 상태 기억 (시안 A안)
  const [nowFolded, setNowFolded] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem('nowFolded').then((v) => v === '1' && setNowFolded(true));
  }, []);
  // 스크롤 따라 자동 접기 (민 2026-12-15): 목록을 올리면 접고, 지금 카드 끝이 다시 보이면 펼쳐요. 저장은 안 해요
  const [autoFold, setAutoFold] = useState(false);
  const toggleNow = useCallback(() => {
    if (autoFold) return setAutoFold(false);
    setNowFolded((f) => {
      AsyncStorage.setItem('nowFolded', f ? '0' : '1');
      return !f;
    });
  }, [autoFold]);
  const [menu, setMenu] = useState<Menu>(null);
  const [viewDay, setViewDay] = useState<number | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [login, setLogin] = useState<string | null>(null);
  // 첫 실행: 로그인(또는 둘러보기) → 1단계 여행 지역 고르기 (민 2026-12-15)
  const [region, setRegion] = useState(false);
  const firstRun = useRef(false);
  const startFirstRun = () => {
    firstRun.current = true;
    setLogin('');
  };
  // 첫 실행 여부를 읽는 동안은 크림색으로 가려요 (안 가리면 메인 화면이 잠깐 보였다가 로그인이 떠요)
  const [booting, setBooting] = useState(true);
  // 초대 링크로 들어온 여행에 참가 (민 2026-12-16 함께 편집). 성공하면 ③B 참가 시트
  const doJoin = async (token: string) => {
    const id = await trip.joinByToken(token);
    AsyncStorage.removeItem('pendingJoin').catch(() => {});
    if (!id) {
      note('招待リンクの期限が切れたか、正しくありません', '초대 링크가 만료됐거나 올바르지 않아요');
      return;
    }
    AsyncStorage.setItem('firstRunDone', '1').catch(() => {});
    firstRun.current = false;
    setRegion(false);
    setTimeout(() => setSheet({ type: 'join' }), 400);
  };
  useEffect(() => {
    // 웹은 Google·카카오 로그인 화면에 갔다가 돌아오면 페이지가 새로 열려요: 세션이 있으면 로그인 화면은 건너뛰어요
    Promise.all([
      AsyncStorage.getItem('firstRunDone'),
      Promise.race([currentProvider().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 2500))]),
      AsyncStorage.getItem('pendingJoin'),
    ])
      .then(async ([v, prov, pending]) => {
        if (pending) {
          // 친구 초대: 로그인돼 있으면 바로 참가, 아니면 로그인부터 (지역 고르기는 건너뛰어요)
          firstRun.current = false;
          if (prov) {
            await doJoin(pending);
            trip.setUser(prov);
            loadLang().then((l) => (l ? setLang(l) : saveLang(lang)));
          } else {
            afterLogin.current = () => doJoin(pending);
            relogin.current = true;
            setLogin(
              tx(
                '友だちから届いた旅程に参加するにはログインしてください。ログインすると旅程がアプリに入ります。',
                '친구가 보낸 일정에 합류하려면 로그인해 주세요. 로그인하면 일정이 내 앱으로 들어와요.',
              ),
            );
          }
          return;
        }
        if (prov) {
          trip.setUser(prov);
          loadLang().then((l) => (l ? setLang(l) : saveLang(lang)));
          if (v !== '1') {
            firstRun.current = true;
            setRegion(true);
          }
          note(
            `${prov === 'mail' ? 'メール' : prov}でログインしました`,
            `${prov === 'mail' ? '메일' : prov}(으)로 로그인했어요`,
          );
        } else if (v !== '1') startFirstRun();
      })
      .finally(() => setBooting(false));
  }, []);
  // 로그아웃 = 처음 화면(로그인)으로 (민 2026-12-16). 일정도 샘플 처음 상태로 돌려요 (서버 저장본은 그대로)
  const logout = () => {
    signOut();
    setMenu(null);
    setSettings(false);
    setSheet(null);
    trip.setUser(null);
    trip.reset();
    // 처음 화면처럼 로그인을 띄우지만, 다시 로그인하면 지역 고르기 없이 바로 일정으로 (시뮬레이터와 같게)
    relogin.current = true;
    startFirstRun();
  };
  const relogin = useRef(false);
  const afterLogin = useRef<(() => void) | null>(null);
  const [coEdit, setCoEdit] = useState(false);
  // 함께 쓰는 여행: crew = 동행 인원 (0 = 혼자), 여행 형식, 친구가 넣은 일정, 되돌리기 토스트
  const [crew, setCrew] = useState(0);
  const [tripType, setTripTypeRaw] = useState<TripType>('all');
  const [taste] = useTaste();
  const [friendAt, setFriendAt] = useState<string | null>(null);
  const [coToast, setCoToast] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [esDemo, setEsDemo] = useState(false);
  // 나만 일정 + 친구 화면 보기 / 위치 공유 (★ 확정 2026-12-15)
  const [pv, setPv] = useState<Record<string, true>>({});
  const [asFr, setAsFr] = useState(false);
  const [loc, setLoc] = useState(false);
  const [locEx, setLocEx] = useState(false);
  const [locArr, setLocArr] = useState(true);
  const [lpAlert, setLpAlert] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  // 줄 안 미니 길 안내 (민 2026-12-15): 한 번에 한 구간만, 안내 중엔 화면이 꺼지지 않게
  const [nav, setNav] = useState<{ id: string; k: number; n: number } | null>(null);
  const startNav = (id: string, mode: string) => {
    setNav({ id, k: 0, n: navStepCount(mode) });
    note('道案内を始めました・周りに気をつけて進んでください', '길안내를 시작했어요 · 걸으면서 화면을 보세요');
  };
  const stopNav = () => {
    setNav(null);
    note('道案内を終了しました', '길안내를 종료했어요');
  };
  useEffect(() => {
    if (!nav) return;
    activateKeepAwakeAsync('nav').catch(() => {});
    // 시연: 2.6초마다 다음 단계. 실제 앱은 GPS + 경로 API(TMAP 보행자·대중교통 / ODsay) 회전 지점으로
    const tm = setInterval(() => setNav((x) => (x && x.k < x.n - 1 ? { ...x, k: x.k + 1 } : x)), 2600);
    return () => {
      clearInterval(tm);
      deactivateKeepAwake('nav').catch(() => {});
    };
  }, [nav?.id]);
  const setTripType = (tt: TripType) => {
    setTripTypeRaw(tt);
    setCrew((c) => (tt === 'all' ? c || 2 : GROUP_SIZE));
  };
  const joinShared = (n: number) => {
    setCrew((c) => {
      // 여행 취향의 "누구와"가 친구·연인·가족이면 다 같이로 먼저 골라 둬요 (민 2026-12-15)
      if (!c) setTripTypeRaw(taste.who && taste.who !== 'solo' ? 'all' : typeForSize(n));
      return Math.max(c, n);
    });
  };
  // 실제로 함께하는 사람이 들어오면 함께 여행 화면으로 (얼굴·이름 태그). 데모 공유와 같은 모양
  const memberCount = trip.members.length;
  useEffect(() => {
    if (memberCount > 1) joinShared(memberCount);
  }, [memberCount]); // eslint-disable-line react-hooks/exhaustive-deps
  const [legPick, setLegPick] = useState<Record<string, number>>({});
  const [rv, setRv] = useState<ReviewState>({ open: {}, mine: {} });
  const [mapOpen, setMapOpen] = useState(false);
  const [headerH, setHeaderH] = useState(100);
  const [settings, setSettings] = useState(false);
  const [notif, setNotif] = useState<NotifPrefs>(defaultNotif);

  const note = useCallback((ja: string, ko: string) => trip.emit({ type: 'snack', text: { ja, ko } }), [trip]);
  // 공유 ④ A안: 친구가 들어와서 다음 일정에 장소를 넣음 → 이름 태그 + 되돌리기 토스트
  const startCo = () => {
    joinShared(2);
    setTimeout(() => {
      const nx = trip.timelines[trip.d]?.stops[trip.i + 1];
      if (!nx) return;
      setFriendAt(nx.stop.id);
      setCoToast(pick(trip.contentOf(nx.stop.id).name));
    }, 1800);
  };

  const shownDay = viewDay ?? trip.d;
  const live = shownDay === trip.d;
  const busy = !!sheet || login !== null || region || trip.passport || mapOpen || settings;
  // 대구 맛 도감: 일정 순서대로, 마친 음식점은 먹었어요
  const food = useMemo(
    () =>
      foodState(
        trip.timelines.flatMap((tl, d) =>
          tl.stops.map((it, k) => ({
            id: it.stop.id,
            done: trip.finished || d < trip.d || (d === trip.d && k < trip.i),
            time: fmt(it.start),
            place: trip.contentOf(it.stop.id).name,
          })),
        ),
      ),
    [trip.timelines, trip.finished, trip.d, trip.i, trip.contentOf],
  );

  // GPS 도착 확인 (시트가 열려 있으면 닫힌 뒤에)
  useEffect(() => {
    trip.askFor(live && !trip.finished, busy);
  }, [trip.cur?.id, trip.here, live, busy, trip.finished]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- 스크롤: 버튼으로 바뀐 카드를 화면 가운데로 ----
  const scroll = useRef<ScrollViewInstance>(null);
  const viewH = useRef(500);
  const ys = useRef<Record<string, { y: number; h: number }>>({});
  const scrollTo = useCallback((key: string, gap?: number) => {
    const p = ys.current[key];
    if (!p) return;
    // 카드: 머문 시간 상자 바로 아래에 오도록 (gap = 카드 위 여백, 민 2026-12-15)
    // 그 밖: 가운데보다 조금 위 (윗부분이 화면 높이의 약 28% 지점)
    const g = gap ?? (key.startsWith('card-') ? CARD_GAP_MOVING : viewH.current * 0.28);
    scroll.current?.scrollTo({ y: Math.max(0, p.y - g), animated: true });
  }, []);
  const at = (key: string) => (e: LayoutChangeEvent) => {
    ys.current[key] = {
      y: e.nativeEvent.layout.y,
      h: e.nativeEvent.layout.height,
    };
  };
  const pendingScroll = useRef<string | null>(null);
  const lastY = useRef(0);
  const stayPanelHeight = useRef<number | null>(null);
  const suppressAutoFoldUntil = useRef(0);
  const onStayPanelLayout = useCallback((e: LayoutChangeEvent) => {
    const height = e.nativeEvent.layout.height;
    const previous = stayPanelHeight.current;
    stayPanelHeight.current = height;
    if (previous === null || Math.abs(height - previous) < 1 || lastY.current <= 0) return;

    // The panel is above the ScrollView. Its height animation moves the viewport's top edge,
    // so compensate the content offset to keep the visible itinerary anchored.
    const nextY = Math.max(0, lastY.current + height - previous);
    suppressAutoFoldUntil.current = Date.now() + 120;
    lastY.current = nextY;
    scroll.current?.scrollTo({ y: nextY, animated: false });
  }, []);
  const onListScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y;
      if (Date.now() < suppressAutoFoldUntil.current) {
        lastY.current = y;
        return;
      }
      const dy = y - lastY.current;
      lastY.current = y;
      const c = trip.cur && ys.current[`card-${trip.cur.id}`];
      if (!c || !trip.here || Math.abs(dy) < 2) return;
      // 아래로 넘기면(목록이 위로) 지금 카드 윗부분을 지나자마자 접고,
      // 다시 올리다가 지금 카드 끝이 화면 위에 보이기 시작하면 펼쳐요
      if (dy > 0 && y > c.y + 24) setAutoFold(true);
      else if (dy < 0 && y < c.y + c.h - 24) setAutoFold(false);
    },
    [trip.cur, trip.here],
  );
  // 다른 장소로 바뀌면 자동 접힘은 풀어요
  useEffect(() => setAutoFold(false), [trip.cur?.id]);
  // 도착해서 머문 시간 상자가 나오면 지금 카드를 상자 바로 아래로 (민 2026-12-15 스크린샷)
  const stayShown = live && trip.here && !trip.finished && !trip.askPending;
  const curCardId = trip.cur?.id;
  useEffect(() => {
    if (!stayShown) stayPanelHeight.current = null;
  }, [stayShown]);
  useEffect(() => {
    if (!stayShown || !curCardId) return;
    const id = setTimeout(() => scrollTo(`card-${curCardId}`, CARD_GAP_HERE), 450);
    return () => clearTimeout(id);
  }, [stayShown, curCardId, scrollTo]);
  useEffect(() => {
    const k = pendingScroll.current;
    if (!k) return;
    const id = setTimeout(() => {
      scrollTo(k);
      pendingScroll.current = null;
    }, 380);
    return () => clearTimeout(id);
  });

  const press = () => {
    if (live && shownDay === 2) return;
    trip.done();
    setViewDay(null);
    setMenu(null);
    if (!trip.here || trip.finished) return;
    const lastOfDay = trip.i >= trip.plans[trip.d].stops.length - 1;
    if (lastOfDay && trip.d < trip.plans.length - 1) {
      pendingScroll.current = 'top';
      setTimeout(() => scroll.current?.scrollTo({ y: 0, animated: true }), 300);
    } else if (!lastOfDay) pendingScroll.current = `card-${trip.plans[trip.d].stops[trip.i + 1].id}`;
  };
  // GPS 확인창에서 "네"를 누르면 같은 동작
  // 새 날 아침 인사 (체크아웃 없는 날): 하루에 한 번, 첫 일정 약 1시간 전 이내에 앱을 처음 열 때 (시안 2026-12-15)
  const [greet, setGreet] = useState<Ask | null>(null);
  const greeted = useRef<Set<number>>(new Set());
  const showGreet = (force = false) => {
    const d = trip.d;
    if (!force && greeted.current.has(d)) return;
    const tl = trip.timelines[d]?.stops.filter((x) => x.stop.id !== 'co') ?? [];
    if (!tl.length) return;
    const first = tl[0];
    const last = tl[tl.length - 1];
    if (!force && (trip.plans[d].stops[0]?.id === 'co' || ASK[first.stop.id])) return;
    if (!force && (trip.now < first.start - 60 || trip.now > first.start || trip.i > 0)) return;
    greeted.current.add(d);
    setGreet(
      greetAsk(
        { time: fmt(first.start), name: trip.contentOf(first.stop.id).name },
        { time: fmt(last.start), name: trip.contentOf(last.stop.id).name },
        tl.length,
      ),
    );
  };
  const showGreetRef = useRef(showGreet);
  showGreetRef.current = showGreet;
  useEffect(() => {
    showGreetRef.current();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && showGreetRef.current());
    return () => sub.remove();
  }, [trip.d]);

  const answer = (k: 'y' | 'a' | 'n') => {
    if (k !== 'n' && trip.cur) {
      const p = trip.plans[trip.d].stops;
      const next = p[trip.i + 1];
      if (next) setTimeout(() => (pendingScroll.current = `card-${next.id}`), 260);
    }
    trip.answerAsk(k);
  };

  const needLogin = (reason: string, fn: () => void) => {
    if (trip.user) return fn();
    afterLogin.current = fn;
    setLogin(reason);
  };

  const openAi = () => {
    const ctx = trip.cur && CTX[trip.cur.id];
    setViewDay(null);
    if (ctx?.ai || ctx?.alert) scrollTo('ai');
  };

  // ---- 지도: 왼쪽으로 밀면 열림 ----
  const W = Dimensions.get('window').width;
  const mapX = useRef(new Animated.Value(W)).current;
  const openMap = useCallback(() => {
    setMapOpen(true);
    setMenu(null);
    Animated.timing(mapX, {
      toValue: 0,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [mapX]);
  const closeMap = useCallback(() => {
    Animated.timing(mapX, {
      toValue: W,
      duration: 260,
      useNativeDriver: true,
    }).start(() => setMapOpen(false));
  }, [mapX, W]);
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => g.dx < -14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3,
        onMoveShouldSetPanResponder: (_, g) => g.dx < -14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => setMapOpen(true),
        onPanResponderMove: (_, g) => mapX.setValue(Math.max(0, W + g.dx)),
        onPanResponderRelease: (_, g) => {
          if (g.dx < -W * 0.22 || g.vx < -0.6) openMap();
          else closeMap();
        },
        onPanResponderTerminate: (_, g) => {
          if (g.dx < -W * 0.22 || g.vx < -0.6) openMap();
          else closeMap();
        },
      }),
    [mapX, W, openMap, closeMap],
  );

  // ---- 데이터 ----
  const tl = shownDay < 2 ? trip.timelines[shownDay] : undefined;
  const statusOf = (d: number, k: number): 'done' | 'current' | 'upcoming' =>
    trip.finished || d < trip.d || (d === trip.d && k < trip.i)
      ? 'done'
      : d === trip.d && k === trip.i
        ? 'current'
        : 'upcoming';
  const shareRows: ShareRow[] = trip.timelines.flatMap((x, d) =>
    x.stops.map((s) => ({
      day: d,
      time: s.start,
      name: trip.contentOf(s.stop.id).name,
      note: trip.contentOf(s.stop.id).note,
    })),
  );
  const passStamps: PassStamp[] = trip.timelines.flatMap((x, d) =>
    x.stops.flatMap((s, k) =>
      !(trip.finished || d < trip.d || (d === trip.d && k < trip.i)) || trip.skipped[`${d}-${s.stop.id}`]
        ? []
        : [
            {
              id: s.stop.id,
              day: d,
              time: s.start,
              kind: s.stop.kind,
              content: trip.contentOf(s.stop.id),
            },
          ],
    ),
  );
  const curName = trip.cur ? pick(trip.contentOf(trip.cur.id).name) : '';

  const lastStop = trip.d === trip.plans.length - 1 && trip.i === trip.plans[trip.d].stops.length - 1;
  let mainLabel = trip.finished
    ? tx('パスポートのスタンプを見る', '여권 도장 보기')
    : !trip.here
      ? t('arrived')
      : lastStop
        ? t('doneDepart')
        : trip.cur?.id === 'co'
          ? tx('チェックアウトしました', '체크아웃했어요')
          : trip.cur
            ? t(doneLabel(trip.cur.kind))
            : '';
  let mainDisabled = false;
  if (shownDay === 2) {
    if (trip.d3.locked) {
      mainLabel = tx('3日目は12/23に始まります', '3일차는 12.23에 시작돼요');
      mainDisabled = true;
    } else if (!trip.d3.items.length) {
      mainLabel = tx('予定を1つ以上入れてください', '일정을 하나 이상 넣어 주세요');
      mainDisabled = true;
    } else
      mainLabel = trip.d3.editingAgain
        ? tx('修正完了・もう一度確定', '수정 완료 · 다시 확정')
        : tx('スケジュール確定', '스케쥴 확정');
  }
  const onMain = () => {
    if (shownDay === 2) {
      if (mainDisabled) return;
      trip.setD3((x) => ({ ...x, locked: true }));
      note(
        trip.d3.editingAgain ? '修正した予定でもう一度確定しました' : '3日目のスケジュールを確定しました',
        trip.d3.editingAgain ? '수정한 일정으로 다시 확정했어요' : '3일차 스케쥴을 확정했어요',
      );
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    if (!live) setViewDay(null);
    press();
  };

  const legSheetFor = (id: string) => {
    for (const p of trip.plans) {
      const k = p.stops.findIndex((s) => s.id === id);
      if (k >= 0 && p.stops[k].legToNext) {
        const to = p.stops[k + 1];
        return { from: p.stops[k], to, leg: p.stops[k].legToNext! };
      }
    }
    return null;
  };

  const placeFor = (s: SheetState) => {
    if (s?.type === 'place') {
      const stop = trip.plans.flatMap((p) => p.stops).find((x) => x.id === s.id);
      if (!stop) return null;
      return {
        kind: stop.kind,
        content: trip.contentOf(s.id),
        detail: DETAILS[s.id] ?? FALLBACK,
      };
    }
    if (s?.type === 'nearPlace') {
      return {
        kind: NEAR_KIND[s.p.cat],
        content: {
          name: s.p.name,
          note: s.p.hours,
          stamp: { ja: '', ko: '' },
          stampColor: colors.teal,
          evidence: s.p.curators
            ? {
                curators: s.p.curators,
                editorPick: false,
                media: ['blog' as const],
              }
            : undefined,
        },
        detail: { ...FALLBACK, hours: s.p.hours, where: s.p.dist },
      };
    }
    return null;
  };
  const place = placeFor(sheet);
  // 후기를 쓸 수 있는 곳: 지금 머무는 곳 또는 도장 찍은 곳 (민 2026-12-15)
  const reviewable = (id: string) =>
    (trip.cur?.id === id && trip.here) ||
    trip.timelines.some((tl, d) => tl.stops.some((x, k) => x.stop.id === id && statusOf(d, k) === 'done'));

  // 지금 타야 하는 구간 (머무는 중이면 다음으로 가는 구간, 이동 중이면 지금 가는 구간)이
  // 버스·지하철이면 공공데이터 실시간 안내를 이동 줄 자리에 보여 줘요 (민 2026-12-16)
  const actFrom = (() => {
    if (trip.finished) return undefined;
    const stops = trip.timelines[trip.d]?.stops ?? [];
    const k = trip.here ? trip.i : trip.i - 1;
    return k >= 0 && k < stops.length - 1 ? { from: stops[k], to: stops[k + 1] } : undefined;
  })();
  const actKind = transitKind(actFrom?.to.legIn?.leg.mode);
  const actTransit = useTransit(
    actKind,
    actFrom ? routePoint(actFrom.from.stop.id, trip.contentOf(actFrom.from.stop.id).name.ko) : undefined,
    actFrom ? routePoint(actFrom.to.stop.id, trip.contentOf(actFrom.to.stop.id).name.ko) : undefined,
  );
  const actLines = actTransit ? transitLines(actTransit, tx) : null;

  // ---- 그리기 ----
  const renderDay = (d: number) => {
    const timeline = trip.timelines[d];
    const items: TimelineStop[] = timeline.stops;
    return items.map((item, k) => {
      const id = item.stop.id;
      const st = statusOf(d, k);
      const isCur = st === 'current';
      const done = st === 'done';
      const c = trip.contentOf(id);
      const ctx = isCur && trip.here ? CTX[id] : undefined;
      const next = items[k + 1];
      const plain = /^(ap|lug|co|h1|bag|fly)$/.test(id);
      const isMine = (it?: TimelineStop) => !!it && (it.stop.kind === 'shop' || it.stop.kind === 'cafe');
      const sep = crew > 0 && tripType === 'sep';
      const mine = sep && isMine(item);
      const prev = items[k - 1];
      const below = (
        <>
          {friendAt === id ? <FriendQuote /> : null}
          {mine ? (
            <Text style={{ fontSize: 12, color: '#6b4fbf', marginTop: 3 }}>
              {tx(`${fmt(item.end)}までにバスへ戻る`, `${fmt(item.end)}까지 버스로 돌아오기`)}
            </Text>
          ) : null}
          {sep && !mine && !plain && isMine(prev) ? <BusChip time={fmt(item.start)} /> : null}
          {sep && !mine && !plain && !isMine(prev) ? <Crew n={GROUP_SIZE} /> : null}
          {crew > 0 && tripType === 'team' && item.stop.kind === 'eat' ? (
            <Crew n={GROUP_SIZE} note={tx('A・B班 合流', 'A·B팀 합류')} />
          ) : null}
        </>
      );
      return (
        <Fragment key={id}>
          <Pressable
            onLayout={at(`card-${id}`)}
            onLongPress={() => setSheet({ type: 'pv', id })}
            delayLongPress={550}
            style={({ pressed }) => [{ marginBottom: 0 }, pressed && { transform: [{ scale: 0.99 }] }]}
          >
            {asFr && pv[id] ? (
              <PrivateBlock time={fmt(item.start)} min={item.stop.stayMin || 40} />
            ) : (
              <StopCard
                item={item}
                content={c}
                date={DATES[d]}
                status={st}
                moving={isCur && !trip.here}
                popped={trip.popped === `${d}-${id}`}
                flash={trip.flash === id}
                branch={/^(near-|museum|hanokcafe|rest|chungna)/.test(id)}
                mine={mine || !!pv[id]}
                skipped={!!trip.skipped[`${d}-${id}`]}
                nameTag={
                  <>
                    {friendAt === id ? <FriendTag /> : null}
                    {mine ? <MineBadge /> : null}
                    {pv[id] && !mine ? <PvTag /> : null}
                  </>
                }
                below={below}
                onLong={() => setSheet({ type: 'pv', id })}
                onOpen={() => {
                  if (!/^(ap|lug|co|h1|bag|fly)$/.test(id)) setSheet({ type: 'place', id });
                }}
                footer={
                  (done || isCur) && !/^(ap|lug|co|h1|bag|fly)$/.test(id) ? (
                    <Reviews
                      id={id}
                      content={c}
                      reviews={DETAILS[id]?.reviews ?? []}
                      done={done}
                      here={isCur && trip.here}
                      state={rv}
                      setState={setRv}
                      onNote={note}
                    />
                  ) : null
                }
              />
            )}
          </Pressable>
          {ctx && !asFr ? (
            <View onLayout={at('ai')}>
              <AlertBox ctx={ctx} />
              <AiBox
                ctx={ctx}
                selected={trip.sel[id]}
                onChoose={(v) => {
                  const f = trip.choose(id, v);
                  if (f) pendingScroll.current = `card-${f}`;
                }}
              />
            </View>
          ) : null}
          {next ? (
            <LegRow
              item={next}
              // 이동 줄은 아래 카드(목적지)의 것 (민 2026-12-15): 목적지에 도착해야 회색.
              // 가는 중(앞 장소는 끝, 아직 도착 전)에는 초록 그대로 + 길찾기 가능
              done={(() => {
                const ns = statusOf(d, k + 1);
                return ns === 'done' || (ns === 'current' && trip.here);
              })()}
              onPress={() => setSheet({ type: 'leg', id })}
              nav={nav?.id === id ? nav.k : null}
              transit={d === trip.d && actFrom?.from.stop.id === id ? actLines : null}
              toName={pick(trip.contentOf(next.stop.id).name).replace(/^(ランチ|夕食|점심|저녁)\s*[・·]\s*/, '')}
              // 길찾기 = 지도 앱으로 넘기기 (민 2026-12-16). 줄 안 미니 내비(startNav)는 남겨 두지만 여기선 안 불러요
              // 설정 → 길찾기 앱 (민 2026-12-17): 고른 앱으로 열고, '매번 고르기'면 이동 창을 열어 앱을 고르게 해요
              onNav={() => {
                const app = getPrefs().nav;
                if (app === 'ask') return setSheet({ type: 'leg', id });
                openRoute(
                  app,
                  routePoint(id, trip.contentOf(id).name.ko),
                  routePoint(next.stop.id, trip.contentOf(next.stop.id).name.ko),
                  next.legIn?.leg.mode ?? 'walk',
                ).then((w) =>
                  app === 'naver'
                    ? note(
                        w === 'app' ? 'NAVERマップで道案内を開きました' : 'NAVERマップ(Web)で道案内を開きました',
                        w === 'app' ? '네이버 지도로 길찾기를 열었어요' : '네이버 지도(웹)로 길찾기를 열었어요',
                      )
                    : app === 'kakao'
                      ? note('カカオマップで道案内を開きました', '카카오맵으로 길찾기를 열었어요')
                      : note('Googleマップで道案内を開きました', 'Google 지도로 길찾기를 열었어요'),
                );
              }}
              onNavEnd={() => stopNav()}
            />
          ) : null}
        </Fragment>
      );
    });
  };

  const legInfo = sheet?.type === 'leg' ? legSheetFor(sheet.id) : null;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.headerWrap} onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}>
        <View style={styles.bar}>
          {/* 시연용: 로고를 길게 누르면 첫 실행(로그인 → 지역 고르기)을 다시 보여 줘요 */}
          <Pressable onLongPress={startFirstRun} delayLongPress={700}>
            <Image
              source={require('../../assets/brand/wordmark.png')}
              style={styles.brand}
              resizeMode="contain"
              accessibilityLabel="ミチクサ韓国"
            />
          </Pressable>
          <Pressable style={styles.dateCap} onPress={() => setMenu((m) => (m === 'days' ? null : 'days'))}>
            <Text style={styles.dateCapText} numberOfLines={1}>
              {t('dayN', { n: shownDay + 1 })} · {DATES[shownDay]}
            </Text>
            <Ionicons name={menu === 'days' ? 'chevron-up' : 'chevron-down'} size={14} color={colors.navy} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {crew > 0 ? <FaceStack n={crew} online={1} count={tripType === 'team'} /> : null}
          <Pressable
            style={[styles.iconBtn, menu === 'br' && styles.iconBtnOn]}
            onPress={() => {
              if (mapOpen) closeMap();
              setMenu((m) => (m === 'br' ? null : 'br'));
            }}
            accessibilityLabel={t('yorimichi')}
          >
            {/* 들르기 아이콘: 3D 그라데이션 이미지 (민 2026-12-15) */}
            <Image source={require('../../assets/yori-icon.png')} style={{ width: 24, height: 24 }} />
          </Pressable>
          <Pressable
            style={[styles.accBtn, trip.user && { borderWidth: 0, backgroundColor: '#e8784f' }]}
            onPress={() => {
              setMenu((m) => (m === 'acc' ? null : 'acc'));
            }}
            accessibilityLabel={t('account')}
          >
            {trip.user ? (
              <>
                <Text style={styles.accIn}>{tx('ユ', '유')}</Text>
                <View
                  style={[
                    styles.acDot,
                    {
                      width: 11,
                      height: 11,
                      right: -2,
                      bottom: -2,
                      backgroundColor: providerColor[trip.user as Provider],
                    },
                  ]}
                />
              </>
            ) : (
              <Ionicons name="person-outline" size={18} color={colors.navy} />
            )}
          </Pressable>
        </View>
        <TopBanner />
        {menu === 'days' ? (
          <View style={styles.dayStrip}>
            {DATES.map((date, d) => {
              const empty = d === 2 && !trip.d3.items.length && !trip.d3.arrival;
              const on = d === shownDay;
              const past = d < trip.d;
              return (
                <Pressable
                  key={date}
                  style={[styles.dch, on && styles.dchOn, empty && !on && styles.dchEmpty]}
                  onPress={() => {
                    setViewDay(d === trip.d ? null : d);
                    setMenu(null);
                    scroll.current?.scrollTo({ y: 0, animated: false });
                  }}
                >
                  <Text style={[styles.dchW, on && { color: '#fff' }]}>{pick(WEEK[d])}</Text>
                  <Text style={[styles.dchD, on && { color: '#fff' }, past && !on && { color: '#9aa3ad' }]}>
                    {date.split('.')[1]}
                  </Text>
                  <Text style={[styles.dchA, on && { color: '#fff' }]}>{empty ? '+' : tx('大邱', '대구')}</Text>
                  {d === trip.d ? (
                    <View style={styles.today}>
                      <Text style={styles.todayText}>{tx('今日', '오늘')}</Text>
                    </View>
                  ) : null}
                  {past ? <View style={styles.pastDot} /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </SafeAreaView>

      <View style={{ flex: 1 }} {...swipe.panHandlers}>
        {live && crew > 0 && loc && trip.cur ? (
          <FriendLocLine
            where={
              crew > 2
                ? tx(
                    `ほか${crew - 2}人も付近・${pick(trip.contentOf(trip.timelines[trip.d].stops[Math.min(trip.i + 1, trip.timelines[trip.d].stops.length - 1)].stop.id).name)}`,
                    `외 ${crew - 2}명도 근처 · ${pick(trip.contentOf(trip.timelines[trip.d].stops[Math.min(trip.i + 1, trip.timelines[trip.d].stops.length - 1)].stop.id).name)}`,
                  )
                : pick(
                    trip.contentOf(
                      trip.timelines[trip.d].stops[Math.min(trip.i + 1, trip.timelines[trip.d].stops.length - 1)].stop
                        .id,
                    ).name,
                  ).replace(/^(ランチ・|夕食・|점심 · |저녁 · )/, '')
            }
            exact={locEx}
            onMap={openMap}
          />
        ) : null}
        {live && crew > 0 && tripType === 'team' && trip.cur ? (
          <TeamStrip
            here={curName}
            other={pick(
              trip.contentOf(
                trip.timelines[trip.d].stops[Math.min(trip.i + 2, trip.timelines[trip.d].stops.length - 1)].stop.id,
              ).name,
            )}
          />
        ) : null}
        {live && trip.here && !trip.finished && !trip.askPending ? (
          <NowPanel trip={trip} collapsed={nowFolded || autoFold} onToggle={toggleNow} onLayout={onStayPanelLayout} />
        ) : null}
        {live && trip.finished ? (
          <View style={styles.now}>
            <View style={styles.nowR1}>
              <Ionicons name="ribbon-outline" size={15} color="#fff" />
              <Text style={styles.nowR1Text}>{tx('旅行完了', '여행 완료')}</Text>
            </View>
            <Text style={styles.nowStay}>{tx(`スタンプ ${trip.stampCount}個`, `여권 도장 ${trip.stampCount}개`)}</Text>
            <Text style={styles.nowHint}>{tx('また会おうね、大邱！', '또 만나요, 대구!')}</Text>
          </View>
        ) : null}

        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.list}
          onLayout={(e) => (viewH.current = e.nativeEvent.layout.height)}
          onScroll={onListScroll}
          scrollEventThrottle={32}
          keyboardShouldPersistTaps="handled"
        >
          {shownDay === 2 ? (
            <Day3List
              d3={trip.d3}
              setD3={trip.setD3}
              date={DATES[2]}
              onPick={(pos) => setSheet({ type: 'd3', pos })}
              onNote={note}
            />
          ) : (
            <>
              <View style={styles.listHead}>
                <Text style={styles.listTitle}>
                  {t('dayN', { n: shownDay + 1 })} · {DATES[shownDay]}
                </Text>
                <View style={styles.stampPill}>
                  <Ionicons name="star-outline" size={13} color={colors.coral} />
                  <Text style={styles.stampPillText}>{t('stamps', { n: trip.stampCount })}</Text>
                </View>
              </View>
              {asFr ? <AsFriendBar onExit={() => setAsFr(false)} /> : null}
              {tl ? renderDay(shownDay) : null}
              <Text style={styles.sample}>{t('sample')}</Text>
            </>
          )}
        </ScrollView>

        {!mapOpen ? (
          <Pressable style={styles.edgeHint} onPress={openMap} accessibilityLabel="map">
            <Ionicons name="chevron-back" size={14} color={colors.navy} />
            <Ionicons name="map-outline" size={16} color={colors.navy} />
          </Pressable>
        ) : null}
      </View>

      {moreOpen ? <Pressable style={StyleSheet.absoluteFill} onPress={() => setMoreOpen(false)} /> : null}
      {/* 웹(홈 화면 앱): 홈 인디케이터와 겹치지 않게 아래 여백을 넉넉히 (민 2026-12-16) */}
      <SafeAreaView edges={Platform.OS === 'web' ? [] : ['bottom']} style={[styles.foot, WEB_FOOT]}>
        {moreOpen ? (
          <View style={styles.moreMenu}>
            {(
              [
                ['play-skip-forward-outline', tx('この場所をスキップ', '이번 장소 건너뛰기'), 'skip'],
                ['create-outline', tx('予定を直す', '일정 고치기'), 'edit'],
                ['speedometer-outline', `${tx('サンプル時間', '샘플 시간')} ×${trip.speed}`, 'speed'],
                ['refresh-outline', tx('最初からやり直す', '처음부터 다시'), 'reset'],
              ] as const
            ).map(([ic, label, k]) => (
              <Pressable
                key={k}
                testID={`more-${k}`}
                style={({ pressed }) => [styles.moreItem, pressed && { backgroundColor: '#f2f4f6' }]}
                onPress={() => {
                  // 배속은 메뉴를 연 채로 여러 번 눌러 올릴 수 있게
                  if (k === 'speed') return trip.nextSpeed();
                  setMoreOpen(false);
                  if (k === 'reset') return setConfirmReset(true);
                  if (k === 'edit')
                    return note(
                      '予定を直す・カードを長押しすると順番を変えたり外したりできます',
                      '일정 고치기 · 카드를 길게 누르면 순서를 바꾸거나 뺄 수 있어요',
                    );
                  const name = curName;
                  const curId = trip.cur?.id;
                  if (viewDay !== null && viewDay !== trip.d) setViewDay(null);
                  if (!trip.skip()) return note('いまはスキップできる場所がありません', '지금은 건너뛸 장소가 없어요');
                  note(
                    `「${name}」をスキップしました・次の予定を計算し直しました`,
                    `'${name}' 건너뛰었어요 · 다음 일정 다시 계산했어요`,
                  );
                  if (curId) {
                    const nx = trip.timelines[trip.d].stops[trip.i + 1];
                    if (nx) pendingScroll.current = `card-${nx.stop.id}`;
                  }
                }}
              >
                <Ionicons name={ic} size={19} color={k === 'reset' ? colors.coralDark : colors.navy} />
                <Text style={[styles.moreText, k === 'reset' && { color: colors.coralDark }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={styles.footRow}>
          <Pressable
            onPress={() => setMoreOpen((o) => !o)}
            // 시연용: 길게 누르면 빈 화면 · 오류 화면 6종
            onLongPress={() => setEsDemo(true)}
            delayLongPress={600}
            style={({ pressed }) => [styles.moreBtn, depthStyle(NAVY_DEPTH, 3, 1)(pressed)]}
            accessibilityLabel={tx('その他', '더보기')}
            testID="more"
          >
            <Ionicons name="ellipsis-horizontal" size={22} color={colors.navy} />
          </Pressable>
          <Pressable
            testID="main"
            onPress={onMain}
            style={({ pressed }) => [
              styles.btn,
              mainDisabled ? [styles.btnOff, { boxShadow: '0 5px 0 #9aa1a9' }] : depthStyle(CORAL_DEPTH)(pressed),
            ]}
            disabled={mainDisabled}
          >
            <Text style={styles.btnText} numberOfLines={1} adjustsFontSizeToFit>
              {mainLabel}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>

      {/* 지도: 아래 버튼까지 덮어서 지도에서는 메인 버튼이 안 눌려요 */}
      {mapOpen ? (
        <Animated.View style={[styles.mapLayer, { top: headerH, transform: [{ translateX: mapX }] }]}>
          <MapOverlay
            stops={shownDay < 2 ? trip.plans[shownDay].stops : NO_STOPS}
            contentOf={trip.contentOf}
            curIndex={
              shownDay === trip.d
                ? trip.finished
                  ? trip.plans[trip.d].stops.length
                  : trip.i
                : shownDay < trip.d
                  ? 999
                  : -1
            }
            moving={live && !trip.here}
            isToday={live && !trip.finished}
            friend={crew > 0 && loc}
            onClose={closeMap}
            onRoute={() => {
              const st = trip.plans[trip.d].stops;
              const from = !trip.here ? st[trip.i - 1] : st[trip.i];
              if (from?.legToNext) setSheet({ type: 'leg', id: from.id });
              else note('地図アプリで道案内を開きます', '지도 앱으로 길찾기를 열어요');
            }}
          />
        </Animated.View>
      ) : null}

      {/* 메뉴 */}
      {menu === 'br' || menu === 'acc' ? (
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenu(null)} />
      ) : null}
      {menu === 'br' ? (
        <SafeAreaView edges={['top']} style={styles.menuWrap} pointerEvents="box-none">
          <View style={styles.menu}>
            {(
              [
                ['ai', 'sparkles-outline', tx('AIおすすめ', 'AI 추천'), tx('いまの状況に合わせて', '지금 상황에 맞춰')],
                ['near', 'locate-outline', tx('周辺', '내 주변'), tx('いま営業中の所', '지금 영업 중인 곳')],
                ['search', 'search-outline', tx('直接さがす', '직접 찾기'), tx('名前・ジャンルで', '이름·종류로')],
              ] as const
            ).map(([k, icon, label, sub]) => (
              <Pressable
                key={k}
                style={styles.brItem}
                onPress={() => {
                  setMenu(null);
                  if (k === 'near') setSheet({ type: 'near' });
                  else if (k === 'search') setSheet({ type: 'search' });
                  else {
                    const ctx = trip.cur && trip.here ? CTX[trip.cur.id] : undefined;
                    if (ctx?.ai?.groups.length) openAi();
                    else {
                      note(
                        'いまはAIのおすすめがありません・周辺を開きます',
                        '지금은 AI 추천이 없어요 · 내 주변을 열어 볼게요',
                      );
                      setTimeout(() => setSheet({ type: 'near' }), 600);
                    }
                  }
                }}
              >
                <Ionicons name={icon} size={19} color={colors.coral} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuItemText}>{label}</Text>
                  <Text style={styles.menuItemSub}>{sub}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#9aa3ad" />
              </Pressable>
            ))}
          </View>
        </SafeAreaView>
      ) : null}
      {menu === 'acc' ? (
        <SafeAreaView edges={['top']} style={styles.menuWrap} pointerEvents="box-none">
          <AccountMenu
            user={trip.user as Provider | null}
            food={food}
            crew={crew}
            loc={loc}
            lang={lang}
            setLang={setLang}
            onLogin={() => {
              setMenu(null);
              setLogin(
                tx(
                  'ログインすると友だちへの旅程シェア、パスポートのスタンプ、旅程の保存が使えます。',
                  '로그인하면 친구에게 일정 공유, 여권 도장, 일정 저장을 쓸 수 있어요.',
                ),
              );
            }}
            onFood={() => {
              setMenu(null);
              needLogin(tx('グルメ図鑑を使うにはログインが必要です。', '맛 도감을 쓰려면 로그인이 필요해요.'), () =>
                setSheet({ type: 'food' }),
              );
            }}
            onMap={() => {
              setMenu(null);
              openMap();
            }}
            onShare={() => {
              setMenu(null);
              needLogin(tx('旅程をシェアするにはログインが必要です。', '일정을 공유하려면 로그인이 필요해요.'), () =>
                setSheet({ type: 'share' }),
              );
            }}
            onSettings={() => {
              setMenu(null);
              setSettings(true);
            }}
            onLogout={logout}
          />
        </SafeAreaView>
      ) : null}

      {/* 시트 */}
      {sheet?.type === 'food' ? <FoodSheet st={food} onClose={() => setSheet(null)} /> : null}
      {sheet?.type === 'near' && trip.cur ? (
        <NearSheet
          area={areaOf(trip.cur.id)}
          hereName={curName}
          onClose={() => setSheet(null)}
          onOpen={(p) => setSheet({ type: 'nearPlace', p })}
          onAdd={(p) => {
            setViewDay(null);
            const id = trip.addNear(p);
            setSheet(id && crew > 0 ? { type: 'pv', id, isNew: true } : null);
            if (id) pendingScroll.current = `card-${id}`;
          }}
        />
      ) : null}
      {sheet?.type === 'search' ? (
        <SearchSheet
          onClose={() => setSheet(null)}
          onAdd={(p) => {
            setViewDay(null);
            const id = trip.addNear(p);
            setSheet(id && crew > 0 ? { type: 'pv', id, isNew: true } : null);
            if (id) pendingScroll.current = `card-${id}`;
          }}
        />
      ) : null}
      {sheet?.type === 'leg' && legInfo ? (
        <LegSheet
          fromName={pick(trip.contentOf(legInfo.from.id).name)}
          toName={legInfo.to ? pick(trip.contentOf(legInfo.to.id).name) : ''}
          from={routePoint(legInfo.from.id, trip.contentOf(legInfo.from.id).name.ko)}
          to={legInfo.to ? routePoint(legInfo.to.id, trip.contentOf(legInfo.to.id).name.ko) : { name: '' }}
          leg={legInfo.leg}
          chosen={legPick[sheet.id] ?? 0}
          toAirport={legInfo.to?.id === 'fly' || legInfo.from.id === 'ap'}
          onPick={(i, leg, name) => {
            if (i === (legPick[sheet.id] ?? 0) && legPick[sheet.id] !== undefined) return;
            setLegPick((x) => ({ ...x, [sheet.id]: i }));
            trip.setLeg(sheet.id, leg, name);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.type === 'loc' ? (
        <LocPermSheet
          onClose={() => setSheet(null)}
          onGo={() => {
            setSheet(null);
            setTimeout(() => setLpAlert(true), 250);
          }}
        />
      ) : null}
      {sheet?.type === 'pv'
        ? (() => {
            const pid = sheet.id;
            const it = trip.timelines.flatMap((x) => x.stops).find((x) => x.stop.id === pid);
            if (!it) return null;
            const nm = pick(trip.contentOf(pid).name);
            return (
              <PrivacySheet
                name={nm}
                time={fmt(it.start)}
                min={it.stop.stayMin || 40}
                mine={!!pv[pid]}
                shared={crew > 0}
                setMine={(v) => {
                  setPv((o) => {
                    const n = { ...o };
                    if (v) n[pid] = true;
                    else delete n[pid];
                    return n;
                  });
                  note(
                    v
                      ? `「${nm}」を自分だけに変えました・ミキには自由時間と見えます`
                      : `「${nm}」をミキと一緒に見るに変えました`,
                    v
                      ? `'${nm}' 나만 보기로 바꿨어요 · 미키에겐 개인 시간으로 보여요`
                      : `'${nm}' 미키와 함께 보기로 바꿨어요`,
                  );
                }}
                onFriendView={() => {
                  setSheet(null);
                  setAsFr(true);
                  scroll.current?.scrollTo({ y: 0, animated: true });
                }}
                onClose={() => setSheet(null)}
              />
            );
          })()
        : null}
      {sheet?.type === 'join' ? (
        <JoinSheet
          onStart={(p) => {
            setSheet(null);
            if (p.list) joinShared(2);
            if (p.loc) setTimeout(() => setSheet({ type: 'loc' }), 900);
            note(
              `友だちの旅程に参加しました・一緒に編集中${p.loc ? '・位置共有オン' : ''}`,
              `친구 일정에 합류했어요 · 함께 편집 중${p.loc ? ' · 위치 공유 켜짐' : ''}`,
            );
          }}
          onLater={() => {
            setSheet(null);
            note(
              'あとでアカウントメニュー → 自分の旅からオンにできます',
              '나중에 계정 메뉴 → 내 여행에서 켤 수 있어요',
            );
          }}
        />
      ) : null}
      {sheet?.type === 'share' ? (
        <ShareSheet
          rows={shareRows}
          view={sheet.view}
          coEdit={coEdit}
          setCoEdit={(on) => {
            if (on && !trip.user) {
              setSheet(null);
              needLogin(
                tx(
                  '友だちと一緒に編集するにはログインが必要です。旅程がアカウントに保存され、友だちを招待できます。',
                  '친구와 함께 편집하려면 로그인이 필요해요. 일정이 계정에 저장되고 친구를 초대할 수 있어요.',
                ),
                () => {
                  setCoEdit(true);
                  setSheet({ type: 'share' });
                },
              );
              return;
            }
            setCoEdit(on);
          }}
          onSend={(ch, pdf) => {
            setSheet(null);
            // 실제 보내기: 일정표 PDF(공유 시트) → LINE 글+링크 / 그 밖의 앱은 시스템 공유
            // 로그인했으면 진짜 초대 링크(보기만/함께 편집) (민 2026-12-16), 데모면 앱 열기 링크
            const tt = pick(TRIP_TITLE);
            const real = !!trip.user && !!supabase;
            const pre = real && ch?.ja === 'LINE' ? preopenWindow() : null;
            (async () => {
              const token = real ? await createInvite(coEdit ? 'editor' : 'viewer') : null;
              if (real && !token)
                note(
                  '招待リンクを作れませんでした・もう一度お試しください',
                  '초대 링크를 만들지 못했어요 · 다시 시도해 주세요',
                );
              const link = inviteLink(token);
              const msg = coEdit
                ? tx(
                    `${tt}の旅程を一緒に作ろう！ミチクサ韓国で参加→ ${link}`,
                    `${tt} 일정 같이 짜요! 미치쿠사 칸코쿠에서 참가 → ${link}`,
                  )
                : tx(
                    `${tt}の旅程を一緒に見よう！ミチクサ韓国で開く→ ${link}`,
                    `${tt} 일정 같이 봐요! 미치쿠사 칸코쿠에서 열기 → ${link}`,
                  );
              // 웹은 미리 열어 둔 창으로 LINE 먼저 (PDF 인쇄 창이 뜨면 팝업이 막혀요)
              if (pre) pre.go(lineShareUrl(msg));
              if (pdf)
                await sharePdf(
                  itineraryHtml(
                    tt,
                    shareRows.map((r) => ({
                      day: r.day,
                      date: DATES[r.day] ?? '',
                      time: fmt(r.time),
                      name: pick(r.name),
                      note: pick(r.note),
                    })),
                    tx(
                      'ミチクサ韓国アプリなら、GPSスタンプ・AIのおすすめ・一緒に編集が使えます。',
                      '미치쿠사 칸코쿠 앱에서는 GPS 도장·AI 추천·함께 편집을 쓸 수 있어요.',
                    ),
                  ),
                  tt,
                ).catch(() => {});
              if (pre) return;
              if (ch?.ja === 'LINE') await shareToLine(msg);
              else if (ch) await shareOther(msg);
              else await copyText(link);
            })();
            if (!ch) return note('リンクをコピーしました', '링크를 복사했어요');
            note(`${ch.ja}で送りました${pdf ? '・PDF添付' : ''}`, `${ch.ko}(으)로 보냈어요${pdf ? ' · PDF 첨부' : ''}`);
            // 진짜 초대면 친구가 들어올 때 실시간으로 얼굴이 생겨요. 데모만 가짜 친구 흐름
            if (real) return;
            if (coEdit) setTimeout(startCo, 4000);
            setTimeout(
              () =>
                trip.emit({
                  type: 'push',
                  title: {
                    ja: 'ユイが旅程を開きました',
                    ko: '유이가 일정을 열어 봤어요',
                  },
                  msg: {
                    ja: '押して友だちが受け取った画面を確認してみましょう',
                    ko: '눌러서 친구가 받은 화면을 확인해 보세요',
                  },
                  target: 'recv',
                }),
              1600,
            );
          }}
          onJoin={() => {
            setSheet(null);
            afterLogin.current = () => setTimeout(() => setSheet({ type: 'join' }), 350);
            setTimeout(
              () =>
                setLogin(
                  tx(
                    '友だちから届いた「大邱 1泊2日」に参加するにはログインしてください。ログインすると旅程がアプリに入ります。',
                    `친구가 보낸 "대구 1박 2일" 일정에 합류하려면 로그인해 주세요. 로그인하면 일정이 내 앱으로 들어와요.`,
                  ),
                ),
              300,
            );
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.type === 'd3' ? (
        <Day3Picker pos={sheet.pos} d3={trip.d3} setD3={trip.setD3} onClose={() => setSheet(null)} onNote={note} />
      ) : null}
      {place ? (
        <PlaceSheet
          visible
          kind={place.kind}
          content={place.content}
          detail={place.detail}
          onClose={() => setSheet(null)}
          photos={sheet?.type === 'place' ? (rv.mine[sheet.id]?.photos ?? []) : []}
          mine={
            sheet?.type === 'place' ? (
              <MyReview id={sheet.id} canWrite={reviewable(sheet.id)} state={rv} setState={setRv} onNote={note} />
            ) : undefined
          }
        />
      ) : null}

      {trip.ask && ASK[trip.ask] ? (
        <AskDialog
          a={ASK[trip.ask]}
          color={trip.contentOf(trip.ask).stampColor}
          date={DATES[trip.d]}
          day={trip.d + 1}
          pic={ASK_PIC[trip.ask]}
          onAnswer={answer}
        />
      ) : greet ? (
        <AskDialog
          a={greet}
          color={colors.coral}
          date={DATES[trip.d]}
          day={trip.d + 1}
          pic={ASK_PIC.mrn}
          onAnswer={(k) => {
            setGreet(null);
            if (k === 'n') note(greet.no[1].ja, greet.no[1].ko);
            else if (trip.cur) scrollTo(`card-${trip.cur.id}`);
          }}
        />
      ) : null}

      {trip.passport ? (
        <Passport
          stamps={passStamps}
          dates={DATES}
          onClose={() => trip.setPassport(false)}
          onShare={() => {
            trip.setPassport(false);
            setSheet({ type: 'share' });
          }}
          onNote={note}
        />
      ) : null}

      {settings ? (
        <SettingsScreen
          loc={loc}
          locEx={locEx}
          locArr={locArr}
          setLocEx={setLocEx}
          setLocArr={setLocArr}
          onLocOn={() => {
            setSettings(false);
            setTimeout(() => setSheet({ type: 'loc' }), 300);
          }}
          onLocOff={() => setLoc(false)}
          tripType={tripType}
          setTripType={setTripType}
          user={trip.user as Provider | null}
          lang={lang}
          setLang={setLang}
          notif={notif}
          setNotif={setNotif}
          onLogin={() => setLogin('')}
          onLogout={logout}
          onDeleted={logout}
          onClose={() => setSettings(false)}
          onNote={note}
        />
      ) : null}

      {login !== null ? (
        <LoginOverlay
          instant={firstRun.current}
          reason={login || undefined}
          onLogin={async (p, email, done) => {
            const r = done ? { ok: true as const } : await signIn(p, email);
            if (!r.ok) {
              if (r.error === 'sent')
                note(
                  'ログインリンクをメールで送りました・メールのリンクを開いてください',
                  '로그인 링크를 메일로 보냈어요 · 메일 속 링크를 눌러 주세요',
                );
              else if (!r.cancelled)
                note('ログインできませんでした・もう一度お試しください', '로그인하지 못했어요 · 다시 시도해 주세요');
              return;
            }
            // 웹 소셜 로그인: 곧 로그인 사이트로 넘어가요. 여기서 화면을 바꾸면 넘어가기 전 잠깐
            // 지역 고르기·메인 화면이 비쳐 보였어요 (민 2026-12-16). 돌아오면 부팅 때 로그인을 이어 받아요
            if (r.redirecting) return;
            if (!r.demo) {
              registerPush();
              // 계정 언어가 있으면 그걸로, 처음 가입이면 지금 언어를 계정에 저장
              loadLang().then((l) => (l ? setLang(l) : saveLang(lang)));
            }
            trip.setUser(p);
            if (relogin.current) {
              relogin.current = false;
              firstRun.current = false;
            }
            // 첫 실행: 지역 고르기를 바로 위에 띄우고, 로그인 화면은 그 밑에서 조금 뒤에 닫아요
            // (먼저 닫으면 0.5초 동안 메인 일정 화면이 비쳐 보였어요)
            if (firstRun.current) {
              setRegion(true);
              setTimeout(() => setLogin(null), 450);
            } else setLogin(null);
            note(
              `${p === 'mail' ? 'メール' : p}でログインしました・旅程を保存しました`,
              `${p === 'mail' ? '메일' : p}(으)로 로그인했어요 · 일정이 저장됐어요`,
            );
            const f = afterLogin.current;
            afterLogin.current = null;
            if (f) setTimeout(f, 500);
          }}
          onSkip={() => {
            afterLogin.current = null;
            if (relogin.current) {
              relogin.current = false;
              firstRun.current = false;
            }
            if (firstRun.current) {
              setRegion(true);
              setTimeout(() => setLogin(null), 450);
            } else setLogin(null);
            note('おためしモード・保存するにはログインしてください', '둘러보기 모드 · 저장하려면 로그인해 주세요');
          }}
        />
      ) : null}

      {region ? (
        <Onboarding
          onDone={(ids, setup) => {
            setRegion(false);
            // 숙소 · 꼭 지킬 일정을 실제 일정에 넣어요 (서버 저장은 app_state 와 함께)
            trip.applySetup(setup.hotel || setup.fixed.length ? setup : null);
            firstRun.current = false;
            AsyncStorage.setItem('firstRunDone', '1');
            const nm = ids.map((id) => regionName(REGIONS, id));
            const late = setup.fixed.filter((f) => f.day >= trip.plans.length).length;
            if (late)
              return note(
                `サンプルは2日目までなので、3日目以降の外せない予定${late}件はまだ入りません`,
                `샘플은 2일차까지라 3일차 이후 꼭 지킬 일정 ${late}개는 아직 못 넣어요`,
              );
            note(
              `${nm.map((x) => x.ja).join(' → ')}の旅程をAIが埋めました・サンプルは大邱1泊2日です`,
              `${nm.map((x) => x.ko).join(' → ')} 여행 일정을 AI가 채웠어요 · 샘플은 대구 1박 2일이에요`,
            );
          }}
        />
      ) : null}

      {booting ? <View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff7f2', zIndex: 999 }]} /> : null}
      {/* 관리자 게시본: 점검 안내 · 새 버전 안내 (앱 연동 ①) */}
      <AppGates />

      {lpAlert ? (
        <IosLocAlert
          onPick={(l) => {
            setLpAlert(false);
            if (l === 0)
              return note(
                '位置共有はオンにしませんでした・設定 → 位置情報からいつでもオンにできます',
                '위치 공유를 켜지 않았어요 · 설정 → 위치 정보에서 언제든 켤 수 있어요',
              );
            joinShared(2);
            setLoc(true);
            note(
              `ミキと位置共有をオンにしました・${DATES[1]}の夜に自動でオフになります`,
              `미키와 위치 공유를 켰어요 · ${DATES[1]} 밤에 자동으로 꺼져요`,
            );
          }}
        />
      ) : null}
      {confirmReset ? (
        <View style={styles.cfWrap}>
          <View style={styles.cfBox}>
            <Text style={styles.cfTitle}>{tx('最初からやり直しますか？', '처음부터 다시 할까요?')}</Text>
            <Text style={styles.cfBody}>
              {tx('押したスタンプと進み具合がすべて消えます。', '찍은 도장과 진행 상황이 모두 지워져요.')}
            </Text>
            <View style={styles.cfBtns}>
              <Pressable
                style={({ pressed }) => [styles.cfBtn, styles.cfBtnNo, depthStyle(NAVY_DEPTH, 4, 1)(pressed)]}
                onPress={() => setConfirmReset(false)}
              >
                <Text style={styles.cfNo}>{tx('キャンセル', '취소')}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.cfBtn, styles.cfBtnYes, depthStyle(CORAL_DEPTH)(pressed)]}
                testID="reset-yes"
                onPress={() => {
                  setConfirmReset(false);
                  trip.reset();
                  setViewDay(null);
                  setRv({ open: {}, mine: {} });
                  setLegPick({});
                  setFriendAt(null);
                  scroll.current?.scrollTo({ y: 0, animated: true });
                  note('最初からやり直します', '처음부터 다시 시작해요');
                }}
              >
                <Text style={styles.cfYes}>{tx('最初から', '처음부터')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
      {coToast ? (
        <CoToast
          place={coToast}
          onHide={() => setCoToast(null)}
          onUndo={() => {
            setFriendAt(null);
            setCoToast(null);
            note('元に戻しました・ミキにも知らせます', '되돌렸어요 · 미키에게도 알려줄게요');
          }}
        />
      ) : null}
      <FxLayer
        ev={!notif.push && trip.fx?.fx.type === 'push' ? null : trip.fx}
        curName={curName}
        onPushTap={(target) => {
          if (target === 'recv') setSheet({ type: 'share', view: 'recv' });
          else if (target === 'ai') openAi();
        }}
      />
      {esDemo ? <EmptyGallery onClose={() => setEsDemo(false)} /> : null}
    </View>
  );
}

/** 사람 아이콘 메뉴 (B안 프로필 카드, 민 2026-12-15 확정) */
function AccountMenu({
  user,
  food,
  crew,
  loc,
  lang,
  setLang,
  onLogin,
  onFood,
  onMap,
  onShare,
  onSettings,
  onLogout,
}: {
  user: Provider | null;
  food: FoodState;
  crew: number;
  loc: boolean;
  lang: Lang;
  setLang: (l: Lang) => void;
  onLogin: () => void;
  onFood: () => void;
  onMap: () => void;
  onShare: () => void;
  onSettings: () => void;
  onLogout: () => void;
}) {
  const { tx } = useI18n();
  const [langOpen, setLangOpen] = useState(false);
  return (
    <View style={[styles.menu, { width: 338, padding: 14, gap: 12, borderRadius: 24 }]}>
      <View style={styles.acP}>
        <View style={styles.acAv}>
          <Text style={styles.acAvText}>{user ? tx('ユ', '유') : '?'}</Text>
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.acName}>{user ? tx('ユイさん', '유이 님') : tx('ゲスト', '게스트')}</Text>
          {user ? (
            <Text style={styles.acBy}>
              {`${user === 'mail' ? tx('メール', '메일') : user} ${tx('連携', '연동')} · ${tx('大邱 1泊2日', '대구 1박 2일')}`}
            </Text>
          ) : (
            <Pressable onPress={onLogin} hitSlop={6}>
              <Text style={[styles.acBy, { color: colors.coral, fontWeight: '900' }]}>
                {tx('ログイン・新規登録 ›', '로그인 · 가입 ›')}
              </Text>
            </Pressable>
          )}
        </View>
        <Pressable style={styles.bell} onPress={onSettings} accessibilityLabel={tx('お知らせ', '알림')}>
          <Ionicons name="notifications-outline" size={21} color={colors.navy} />
          <View style={styles.bellDot} />
        </Pressable>
      </View>
      {/* A안 (민 2026-12-15 확정): 대구 맛 도감 + 함께 여행 중 친구 / 초대 카드 */}
      <FoodCard st={food} onOpen={onFood} />
      <FriendsCard crew={crew} loc={loc} onMap={onMap} onInvite={onShare} />
      <View style={styles.acG}>
        {(
          [
            ['share', 'share-social-outline', tx('旅程シェア', '일정 공유'), onShare, '#fdeeee', colors.coral],
            ['lang', 'globe-outline', tx('言語', '언어'), () => setLangOpen((o) => !o), '#eaf2fd', '#2f6fd6'],
            ['set', 'settings-outline', tx('設定', '설정'), onSettings, '#f3effc', '#7a5cc2'],
          ] as const
        ).map(([k, icon, label, fn, bg, fg]) => (
          <Pressable
            key={k}
            style={[
              styles.acGb,
              { backgroundColor: bg },
              k === 'lang' && langOpen && { borderWidth: 1.5, borderColor: fg },
            ]}
            onPress={fn}
          >
            <Ionicons name={icon} size={22} color={fg} />
            <Text style={styles.acGt}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {langOpen ? <LangSheet onClose={() => setLangOpen(false)} /> : null}
      {user ? (
        <Pressable
          onPress={onLogout}
          style={{ alignSelf: 'center', padding: 4, flexDirection: 'row', gap: 6, alignItems: 'center' }}
        >
          <Ionicons name="log-out-outline" size={17} color={colors.sub} />
          <Text style={styles.acOut}>{tx('ログアウト', '로그아웃')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function NowPanel({
  trip,
  collapsed,
  onToggle,
  onLayout,
}: {
  trip: ReturnType<typeof useTrip>;
  collapsed: boolean;
  onToggle: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
}) {
  const { t, pick, lang } = useI18n();
  const cur = trip.cur!;
  // 접기·펴기 모션 (민 2026-12-15): 그림과 글자가 따로 움직여요.
  // out 200ms: 글자줄은 왼쪽 28px로 빠지며 사라지고(30ms 간격), 그림은 오른쪽 18%·1.06배·35%로.
  // 높이 420ms 바뀐 뒤 in: 그림은 왼쪽 22%·1.12배·0.2에서 620ms, 줄마다 오른쪽 42px에서 460ms(80/140/200/260/300ms),
  // 진행 막대는 200ms 뒤 700ms 동안 scaleX 0→1. 움직이는 동안 탭 무시, 동작 줄이기 설정 존중.
  const out = useRef(new Animated.Value(0)).current;
  const inn = useRef(new Animated.Value(1)).current;
  // 도착 때 등장 (민 2026-12-15): 박스가 아래로 750ms 펼쳐지고, 그림은 위에서 -35%·1.15배·0에서 900ms,
  // 줄은 -16px 위에서 500ms (180/260/340/420ms), 막대는 450ms 뒤 700ms.
  const drop = useRef(new Animated.Value(0)).current;
  const ent = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((rm) => {
      if (rm) {
        drop.setValue(1);
        ent.setValue(1);
        return;
      }
      const e = Easing.bezier(0.2, 0.9, 0.3, 1);
      Animated.timing(drop, { toValue: 1, duration: 750, easing: e, useNativeDriver: false }).start();
      Animated.timing(ent, { toValue: 1, duration: ENT_MS, easing: Easing.linear, useNativeDriver: true }).start();
    });
  }, [drop, ent]);
  const busy = useRef(false);
  const reduce = useRef(false);
  const [boxW, setBoxW] = useState(Dimensions.get('window').width);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((r) => (reduce.current = r));
  }, []);
  const runIn = () => {
    if (reduce.current) {
      inn.setValue(1);
      out.setValue(0);
      busy.current = false;
      return;
    }
    out.setValue(0);
    inn.setValue(0);
    Animated.timing(inn, { toValue: 1, duration: IN_MS, easing: Easing.linear, useNativeDriver: true }).start(() => {
      busy.current = false;
    });
  };
  const firstShow = useRef(true);
  useEffect(() => {
    if (firstShow.current) {
      firstShow.current = false;
      return;
    }
    runIn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur.id]);
  const animToggle = () => {
    if (busy.current) return;
    busy.current = true;
    if (reduce.current) {
      onToggle();
      busy.current = false;
      return;
    }
    Animated.timing(out, { toValue: 1, duration: OUT_MS, easing: Easing.linear, useNativeDriver: true }).start(() => {
      LayoutAnimation.configureNext(LayoutAnimation.create(420, 'easeInEaseOut', 'scaleY'));
      onToggle();
    });
  };
  const easeOut = Easing.bezier(0.2, 0.9, 0.3, 1);
  /** 줄 i: 나갈 때 30ms 간격, 들어올 때 delay ms 뒤 460ms */
  const rowAnim = (i: number, delay: number) => {
    const o0 = (i * 30) / OUT_MS;
    const o1 = Math.min(1, (i * 30 + 200) / OUT_MS);
    const a = delay / IN_MS;
    const b = (delay + 460) / IN_MS;
    const ed = [0, 180, 260, 340, 420, 420][i] / ENT_MS;
    const ee = Math.min(1, ed + 500 / ENT_MS);
    return {
      opacity: Animated.multiply(
        Animated.multiply(
          out.interpolate({
            inputRange: [0, o0, Math.max(o0 + 0.01, o1)],
            outputRange: [1, 1, 0],
            extrapolate: 'clamp',
          }),
          inn.interpolate({
            inputRange: [0, a, b, 1],
            outputRange: [0, 0, 1, 1],
            easing: easeOut,
            extrapolate: 'clamp',
          }),
        ),
        ent.interpolate({
          inputRange: [0, ed, ee, 1],
          outputRange: [0, 0, 1, 1],
          easing: easeOut,
          extrapolate: 'clamp',
        }),
      ),
      transform: [
        {
          translateY: ent.interpolate({
            inputRange: [0, ed, ee, 1],
            outputRange: [-16, -16, 0, 0],
            easing: easeOut,
            extrapolate: 'clamp',
          }),
        },
        {
          translateX: Animated.add(
            out.interpolate({
              inputRange: [0, o0, Math.max(o0 + 0.01, o1)],
              outputRange: [0, 0, -28],
              extrapolate: 'clamp',
            }),
            inn.interpolate({
              inputRange: [0, a, b, 1],
              outputRange: [42, 42, 0, 0],
              easing: easeOut,
              extrapolate: 'clamp',
            }),
          ),
        },
      ],
    };
  };
  const imgIn = 620 / IN_MS;
  const dropStyle = {
    overflow: 'hidden' as const,
    maxHeight: drop.interpolate({ inputRange: [0, 1], outputRange: [0, 320] }),
    opacity: drop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
  };
  const entImg = 900 / ENT_MS;
  const imgAnim = {
    opacity: Animated.multiply(
      Animated.multiply(
        out.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }),
        inn.interpolate({ inputRange: [0, imgIn, 1], outputRange: [0.2, 1, 1], easing: easeOut }),
      ),
      ent.interpolate({ inputRange: [0, entImg, 1], outputRange: [0, 1, 1], easing: easeOut }),
    ),
    transform: [
      { translateY: ent.interpolate({ inputRange: [0, entImg, 1], outputRange: [-68, 0, 0], easing: easeOut }) },
      {
        translateX: Animated.add(
          out.interpolate({ inputRange: [0, 1], outputRange: [0, boxW * 0.18] }),
          inn.interpolate({ inputRange: [0, imgIn, 1], outputRange: [-boxW * 0.22, 0, 0], easing: easeOut }),
        ),
      },
      {
        scale: Animated.multiply(
          Animated.multiply(
            out.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }),
            inn.interpolate({ inputRange: [0, imgIn, 1], outputRange: [1.12, 1, 1], easing: easeOut }),
          ),
          ent.interpolate({ inputRange: [0, entImg, 1], outputRange: [1.15, 1, 1], easing: easeOut }),
        ),
      },
    ],
  };
  const fillAnim = {
    transform: [
      {
        scaleX: Animated.multiply(
          inn.interpolate({ inputRange: [0, 200 / IN_MS, 1], outputRange: [0, 0, 1], easing: easeOut }),
          ent.interpolate({ inputRange: [0, 450 / ENT_MS, 1], outputRange: [0, 0, 1], easing: easeOut }),
        ),
      },
    ],
  };
  const dur = (m: number) =>
    m < 60
      ? t('min', { n: m })
      : m % 60
        ? t('hourMin', { h: Math.floor(m / 60), m: m % 60 })
        : t('hourOnly', { h: m / 60 });
  const tlNow = trip.timelines[trip.d];
  const avg = cur.stayMin;
  const late = avg > 0 && trip.stayed > avg;
  const pct = avg > 0 ? Math.min(100, Math.round((trip.stayed / avg) * 100)) : 100;
  const leaveBy = mustLeaveBy(tlNow);
  const nextItem = tlNow.stops[trip.i + 1];
  const nextDelta = nextItem?.deltaVsPlan ?? 0;
  const right = late
    ? t('overBy', { d: dur(trip.stayed - avg) })
    : nextDelta < 0
      ? t('ahead', { n: -nextDelta })
      : nextDelta > 0
        ? t('behind', { n: nextDelta })
        : t('onTime');
  const hint = late ? t('lateHint') : leaveBy !== undefined ? t('leaveBy', { t: fmt(leaveBy) }) : '';
  // 시안 접기·펴기 A안: 접힌 상태에서 진행 90%가 되면 장소마다 한 번 5초 펼쳐 보여 줌
  const [peek, setPeek] = useState(false);
  const peeked = useRef('');
  const nearEnd = avg > 0 && pct >= 90;
  useEffect(() => {
    const key = `${trip.d}-${cur.id}`;
    if (!collapsed || !nearEnd || peeked.current === key) return;
    peeked.current = key;
    setPeek(true);
    const tm = setTimeout(() => setPeek(false), 5000);
    return () => clearTimeout(tm);
  }, [collapsed, nearEnd, trip.d, cur.id]);
  useEffect(() => {
    if (!collapsed) setPeek(false);
  }, [collapsed]);
  const shownFolded = collapsed && !peek;
  const firstFold = useRef(true);
  useEffect(() => {
    if (firstFold.current) {
      firstFold.current = false;
      return;
    }
    runIn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownFolded]);
  const name = pick(trip.contentOf(cur.id).name);
  const bg = STAY_BG[stayBgOf(cur.kind, name + cur.id)];
  // 시안: 힌트 한 줄 (늦으면 "+N 초과 · 다시 계산" 주황, 아니면 출발 시각 안내, 없으면 예정 대비 상태)
  const hintLine = late ? `${right}・${t('recalced')}` : hint || right;
  const units = durParts(trip.stayed, lang);
  if (collapsed && !peek) {
    return (
      <Animated.View style={dropStyle} onLayout={onLayout}>
        <Pressable
          onPress={animToggle}
          accessibilityRole="button"
          style={styles.artMini}
          testID="now-expand"
          onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}
        >
          <Animated.Image source={bg} style={[styles.artImg, imgAnim]} resizeMode="cover" />
          <LinearGradient
            colors={['rgba(255,250,246,0.82)', 'rgba(255,250,246,0.6)', 'rgba(255,250,246,0.1)']}
            locations={[0, 0.55, 0.85]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.nowMiniRow}>
            <Animated.View style={[styles.artDotRing, rowAnim(0, 80)]}>
              <View style={styles.artDot} />
            </Animated.View>
            <Animated.Text style={[styles.artMiniName, rowAnim(1, 140)]} numberOfLines={1}>
              {name}
            </Animated.Text>
            <Animated.Text style={[styles.artMiniStay, rowAnim(2, 200)]} numberOfLines={1}>
              {dur(trip.stayed)}
            </Animated.Text>
            {late ? (
              <Animated.Text style={[styles.artMiniLate, rowAnim(3, 260)]}>+{dur(trip.stayed - avg)}</Animated.Text>
            ) : null}
            <Animated.View style={[styles.artChev, rowAnim(4, 300)]}>
              <Ionicons name="chevron-down" size={14} color={ART_NAVY} />
            </Animated.View>
          </View>
          {avg > 0 ? (
            <View style={[styles.artTrack, { width: '100%', height: 4 }]}>
              <Animated.View style={[styles.artFill, late && styles.artFillLate, { width: `${pct}%` }, fillAnim]} />
            </View>
          ) : null}
        </Pressable>
      </Animated.View>
    );
  }
  return (
    <Animated.View style={dropStyle} onLayout={onLayout}>
      <View style={styles.art} onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}>
        {/* 머문 시간 박스 일러스트 배경 (민 2026-12-15): 장소 종류별 그림, 오른쪽 기준 cover + 왼쪽 크림 워시 */}
        <Animated.Image source={bg} style={[styles.artImg, imgAnim]} resizeMode="cover" />
        <LinearGradient
          colors={['rgba(255,250,246,0.6)', 'rgba(255,250,246,0.35)', 'rgba(255,250,246,0)']}
          locations={[0, 0.48, 0.72]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View style={[styles.artR1, rowAnim(0, 80)]}>
          <Ionicons name="locate" size={16} color={colors.coral} />
          <Text style={styles.artR1Text} numberOfLines={1}>
            {t('nowAt', { name })}
          </Text>
        </Animated.View>
        <Animated.View style={[styles.artFold, rowAnim(1, 140)]}>
          <Pressable
            onPress={animToggle}
            hitSlop={10}
            style={styles.artFoldIn}
            accessibilityRole="button"
            testID="now-fold"
          >
            <Text style={styles.artFoldText}>{t('fold')}</Text>
            <Ionicons name="chevron-up" size={13} color={ART_NAVY} />
          </Pressable>
        </Animated.View>
        <Animated.View style={[styles.artStay, rowAnim(2, 200)]}>
          <Text style={styles.artStayLabel}>{t('stayLabel')}</Text>
          {units.map(([n, u]) => (
            <Fragment key={u}>
              <Text style={styles.artNum}>{n}</Text>
              <Text style={styles.artUnit}>{u}</Text>
            </Fragment>
          ))}
        </Animated.View>
        {avg > 0 ? (
          <Animated.View style={[styles.artTrack, rowAnim(3, 260)]}>
            <Animated.View style={[styles.artFill, late && styles.artFillLate, { width: `${pct}%` }, fillAnim]} />
          </Animated.View>
        ) : null}
        {hintLine ? (
          <Animated.Text style={[styles.artHint, late && { color: '#a35400' }, rowAnim(4, 300)]} numberOfLines={2}>
            {hintLine}
          </Animated.Text>
        ) : null}
      </View>
    </Animated.View>
  );
}

const OUT_MS = 320;
const IN_MS = 900;
const ENT_MS = 1150;

const ART_NAVY = '#102F5A';
const STAY_BG = {
  sight: require('../../assets/stay/sight.jpg'),
  food: require('../../assets/stay/food.jpg'),
  cafe: require('../../assets/stay/cafe.jpg'),
  shop: require('../../assets/stay/shop.jpg'),
  hotel: require('../../assets/stay/hotel.jpg'),
  air: require('../../assets/stay/air.jpg'),
};
/** 시안 규칙: 카페 이름이면 cafe, must = sight, eat = food, shop, stay = hotel, fixed·end = 공항 */
function stayBgOf(kind: StopKind, names: string): keyof typeof STAY_BG {
  if (kind === 'cafe' || /カフェ|카페|cafe|커피|コーヒー/i.test(names)) return 'cafe';
  if (kind === 'must') return 'sight';
  if (kind === 'eat') return 'food';
  if (kind === 'shop') return 'shop';
  if (kind === 'stay') return 'hotel';
  return 'air';
}
/** 숫자와 단위를 나눠요: 12 시간 59 분 */
function durParts(m: number, lang: string): [string, string][] {
  const H = lang === 'ja' ? '時間' : lang === 'en' ? 'h' : '시간';
  const M = lang === 'ja' ? '分' : lang === 'en' ? 'min' : '분';
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (!h) return [[String(mm), M]];
  return mm
    ? [
        [String(h), H],
        [String(mm), M],
      ]
    : [[String(h), H]];
}

const WEB_FOOT =
  Platform.OS === 'web'
    ? ({ paddingBottom: 'max(14px, calc(env(safe-area-inset-bottom, 0px) + 10px))' } as object)
    : null;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  headerWrap: { backgroundColor: '#fff', zIndex: 2 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  brand: { width: 110, height: 22, marginRight: 4, flexShrink: 0 },
  dateCap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.bg,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexShrink: 0,
  },
  dateCapText: { fontSize: 12.5, fontWeight: '800', color: colors.navy },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fde6e1',
  },
  iconBtnOn: { backgroundColor: '#f9c9be' },
  accBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#cfd4da',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  accIn: { color: '#fff', fontWeight: '900', fontSize: 14 },
  dayStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  dch: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 14,
    paddingVertical: 8,
    backgroundColor: colors.bg,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  dchOn: { backgroundColor: colors.navy },
  dchEmpty: {
    borderStyle: 'dashed',
    borderColor: '#c9ced4',
    backgroundColor: '#fff',
  },
  dchW: { fontSize: 10.5, fontWeight: '700', color: colors.sub },
  dchD: { fontSize: 19, fontWeight: '900', color: colors.navy },
  dchA: { fontSize: 10.5, fontWeight: '800', color: colors.sub },
  today: {
    position: 'absolute',
    top: -7,
    right: 6,
    backgroundColor: colors.coral,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  todayText: { color: '#fff', fontSize: 9.5, fontWeight: '900' },
  pastDot: {
    position: 'absolute',
    bottom: 5,
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.teal,
  },
  menuWrap: {
    position: 'absolute',
    top: 48,
    right: 12,
    left: 12,
    zIndex: 10,
    alignItems: 'flex-end',
  },
  menu: {
    width: 240,
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 10,
    gap: 6,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  brItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    minHeight: 48,
  },
  acP: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  acAv: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#ffe3d8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  acAvText: { color: colors.coral, fontWeight: '900', fontSize: 22 },
  bell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 8px rgba(16,47,90,0.12)',
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FC573F',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  acDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#fff',
  },
  acName: { fontSize: 17, fontWeight: '900', color: colors.navy },
  acBy: { fontSize: 12, color: '#8a939c' },
  acPass: {
    backgroundColor: colors.navy,
    borderRadius: 16,
    padding: 12,
    gap: 6,
  },
  acPt: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  acPtText: { color: '#fff', fontSize: 13, fontWeight: '900' },
  acPtMore: { color: 'rgba(255,255,255,0.8)', fontSize: 11 },
  acBar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
  acBarFill: { height: '100%', backgroundColor: '#ffb4a3', borderRadius: 3 },
  acNx: { color: 'rgba(255,255,255,0.85)', fontSize: 10.5 },
  acG: { flexDirection: 'row', gap: 8 },
  acGb: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: '#f2f4f6',
  },
  acGt: { fontSize: 13, fontWeight: '900', color: colors.navy },
  acOut: { fontSize: 13, color: colors.sub },
  menuItemText: { fontSize: 14, fontWeight: '800', color: colors.navy },
  menuItemSub: { fontSize: 11, color: colors.sub },
  menuHead: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.sub,
    paddingHorizontal: 8,
    paddingTop: 4,
  },
  langRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 4 },
  langBtn: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 10,
    paddingVertical: 8,
    backgroundColor: colors.bg,
  },
  langOn: { backgroundColor: colors.navy },
  langText: { fontSize: 13, fontWeight: '800', color: colors.navy },
  langTextOn: { color: '#fff' },
  // 시안 .now 최신값 (2026-12-15 02:01): padding 32/22/34, gap 14, 위 줄 17px(오른쪽 15px), 머문 시간 50px, 진행바 9px, 힌트 14.5px
  now: { backgroundColor: colors.teal, paddingTop: 32, paddingHorizontal: 22, paddingBottom: 34, gap: 14 },
  nowLate: { backgroundColor: '#8a5f00' },
  nowR1: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nowR1Text: { fontSize: 17, fontWeight: '700', color: '#fff', flexShrink: 1, minWidth: '38%' },
  nowRight: { marginLeft: 'auto', fontSize: 15, fontWeight: '700', color: '#fff', textAlign: 'right', flexShrink: 1 },
  nowStay: { fontSize: 50, lineHeight: 53, fontWeight: '900', color: '#fff' },
  track: { height: 9, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  trackFill: { height: '100%', backgroundColor: '#fff', borderRadius: 5 },
  nowMini: { backgroundColor: colors.teal, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 9, gap: 7 },
  nowMiniRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nowDotRing: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(127,240,200,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#7ff0c8' },
  nowMiniName: { maxWidth: '45%', fontSize: 14, fontWeight: '800', color: '#fff' },
  nowMiniStay: { flex: 1, fontSize: 19, fontWeight: '900', color: '#fff' },
  nowMiniRight: { fontSize: 12.5, fontWeight: '700', color: 'rgba(255,255,255,0.92)' },
  miniTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  foldBtn: {
    marginLeft: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  foldText: { fontSize: 12, fontWeight: '900', color: '#fff' },
  nowHint: { fontSize: 14.5, color: 'rgba(255,255,255,0.95)' },
  art: {
    paddingTop: 24,
    paddingHorizontal: 18,
    paddingBottom: 26,
    gap: 11,
    overflow: 'hidden',
    backgroundColor: '#fdf1ea',
  },
  artImg: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    height: '100%',
    aspectRatio: 722 / 300,
    minWidth: '100%',
  },
  artR1: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingRight: 70 },
  artR1Text: { fontSize: 14, fontWeight: '800', color: ART_NAVY, flexShrink: 1 },
  artFold: { position: 'absolute', top: 20, right: 14 },
  artFoldIn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  artFoldText: { fontSize: 12, fontWeight: '900', color: ART_NAVY },
  artStay: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'nowrap' },
  artStayLabel: { fontSize: 15, fontWeight: '800', color: ART_NAVY, opacity: 0.8, marginRight: 8 },
  artNum: { fontSize: 48, lineHeight: 50, fontWeight: '900', letterSpacing: -1.6, color: ART_NAVY },
  artUnit: { fontSize: 19, fontWeight: '800', color: ART_NAVY, marginLeft: 2, marginRight: 6 },
  artTrack: { width: '60%', height: 7, borderRadius: 99, backgroundColor: 'rgba(252,87,63,0.18)', overflow: 'hidden' },
  artFill: { height: '100%', borderRadius: 99, backgroundColor: '#FC573F', transformOrigin: 'left' },
  artFillLate: { backgroundColor: '#e58a00' },
  artHint: {
    maxWidth: '62%',
    fontSize: 13,
    lineHeight: 17.5,
    fontWeight: '700',
    color: '#33476a',
    textShadowColor: 'rgba(255,250,246,0.9)',
    textShadowRadius: 6,
  },
  artMini: {
    paddingTop: 10,
    paddingHorizontal: 14,
    paddingBottom: 9,
    gap: 6,
    overflow: 'hidden',
    backgroundColor: '#fdf1ea',
  },
  artDotRing: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(252,87,63,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  artDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FC573F' },
  artMiniName: { maxWidth: '45%', fontSize: 14, fontWeight: '800', color: ART_NAVY },
  artMiniStay: { flex: 1, fontSize: 19, fontWeight: '900', color: ART_NAVY },
  artMiniLate: { fontSize: 12.5, fontWeight: '800', color: '#a35400' },
  artChev: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { padding: 14, paddingBottom: 120 },
  listHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 2,
  },
  listTitle: { fontSize: 15, fontWeight: '800', color: colors.sub },
  stampPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fde7e2',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stampPillText: { fontSize: 12, fontWeight: '800', color: colors.coral },
  sample: { fontSize: 11, color: colors.sub, marginTop: 18, lineHeight: 16 },
  mapLayer: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 5 },
  edgeHint: {
    position: 'absolute',
    right: 0,
    top: '46%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderTopLeftRadius: 14,
    borderBottomLeftRadius: 14,
    paddingVertical: 10,
    paddingLeft: 6,
    paddingRight: 4,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  // 하단 버튼 줄은 목록 위에 떠 있고 배경이 투명해요 (민 2026-12-15)
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'transparent' },
  footRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  moreBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  moreMenu: {
    position: 'absolute',
    left: 14,
    bottom: '100%',
    marginBottom: 8,
    width: 220,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 6,
    shadowColor: '#1f2d3d',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  moreItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  moreText: { fontSize: 14, fontWeight: '700', color: colors.navy },
  cfWrap: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15,23,32,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
  },
  cfBox: { width: 290, backgroundColor: '#fff', borderRadius: 18, paddingTop: 20 },
  cfTitle: { fontSize: 16.5, fontWeight: '900', color: colors.navy, textAlign: 'center', paddingHorizontal: 18 },
  cfBody: {
    fontSize: 13.5,
    color: colors.sub,
    textAlign: 'center',
    marginTop: 8,
    paddingHorizontal: 18,
    lineHeight: 19,
  },
  cfBtns: { flexDirection: 'row', gap: 8, marginTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
  cfBtn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cfBtnNo: { backgroundColor: '#fff', borderWidth: 2, borderColor: colors.navy },
  cfBtnYes: { backgroundColor: colors.coralDark },
  cfNo: { fontSize: 15, fontWeight: '700', color: colors.navy },
  cfYes: { fontSize: 15, fontWeight: '900', color: '#fff' },
  btn2: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 26,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d5dae0',
  },
  btn2Text: { fontSize: 13, fontWeight: '800', color: colors.navy },
  clock: { alignItems: 'center', minWidth: 76 },
  clockLabel: { fontSize: 9, fontWeight: '700', color: colors.sub },
  clockTime: {
    fontSize: 13,
    fontWeight: '900',
    color: colors.navy,
    fontVariant: ['tabular-nums'],
  },
  btn: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 10,
    borderRadius: 28,
    backgroundColor: colors.coral,
    alignItems: 'center',
    marginBottom: 5,
  },
  btnOff: { backgroundColor: '#b9c0c8' },
  btnText: { fontSize: 16, fontWeight: '900', color: '#fff' },
});
