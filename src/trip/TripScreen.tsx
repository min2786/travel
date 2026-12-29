import AsyncStorage from '@react-native-async-storage/async-storage';
/**
 * 여행 모드 메인 화면. 아이폰 시뮬레이터(시안)의 모든 동작을 옮겼어요.
 *
 * 타이틀바(D안): 로고 · 날짜 캡슐(누르면 날짜 띠) · 들르기 · 계정(로그인/메뉴, 공유는 여기 안)
 * 머문 시간 박스 → 타임라인(도장·AI 제안·후기·이동 방법) → 아래 버튼
 * 왼쪽으로 밀면 일러스트 지도, 마지막 "出国！" 다음엔 여권 도장 페이지.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image as CachedImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AccessibilityInfo, Animated, Easing, Dimensions, useWindowDimensions, Image, PanResponder, Platform, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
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
import { brandName, isRenamed, useI18n, type Lang, type Localized, type StringKey } from '../i18n';
import { PlaceSheet } from '../ui/PlaceSheet';
import { LegRow, StopCard, navStepCount } from '../ui/StopCard';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Onboarding, REGIONS, regionName } from './Region';
import { cityLabel, isGenerated, weekdayOf } from '../lib/cityPlan';
import { DEMO } from '../lib/demoLink';
import { cityPlaces, ensureCities } from '../lib/cityData';
import { festivalsOn, isoOfMD, useFestivals } from '../lib/festival';
import { FestivalCards, FestivalSource } from './FestivalCard';
import { CrowdChip, CrowdSource } from './CrowdCard';
import { useCrowd } from '../lib/crowd';
import { useWeather } from '../lib/weather';
import { WeatherCard, WeatherSource } from './WeatherCard';
import { colors } from '../ui/theme';
import { Day3List, Day3Picker } from './Day3';
import { FxLayer } from './Feedback';
import {
  AsFriendBar,
  FriendGlow,
  FriendLocLine,
  IosLocAlert,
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
  type Person,
  type TripType,
} from './Group';
import { CORAL_DEPTH, NAVY_DEPTH, depthStyle } from '../ui/depth';
import { AiBox, AlertBox, MyReview, Reviews, type ReviewState } from './Inline';
import { EmptyGallery } from './EmptyStates';
import { FoodCard, FoodSheet, FriendsCard, foodState, type FoodState } from './Food';
import { MapOverlay } from './MapOverlay';
import { currentProvider, signIn, signOut } from '../lib/auth';
import { registerPush } from '../lib/push';
import {
  createInvite,
  deleteOrLeaveTrip,
  hasMyTrip,
  loadLang,
  loadProfile,
  saveAvatarEmoji,
  saveDisplayName,
  saveLang,
  saveTaste,
  type MyProfile,
} from '../lib/sync';
import { Avatar } from '../ui/Avatar';
import { supabase } from '../lib/supabase';
import { AskDialog, LoginOverlay, Passport, providerColor, type PassStamp, type Provider } from './Overlays';
import {
  LocPermSheet,
  PrivacySheet,
  JoinSheet,
  QrInviteSheet,
  LegSheet,
  NearSheet,
  SearchSheet,
  ShareSheet,
  type ShareRow,
} from './Sheets';
import { useTrip } from './useTrip';
import { EditRail, DropSlot, SLOT_H, SLOT_MS, GapCard, InlineEditPanel, MoveDialog, SwapSheet, UndoToast, usePicks } from './EditUI';
import type { MoveCheck } from './edits';
import { adoptTaste, getTaste, resetTasteLocal, useTaste, type Taste } from './tasteStore';
import { NoticePanel } from './Notices';
import { trackScreen } from '../lib/analytics';
import { SettingsScreen, defaultNotif, type NotifPrefs } from './Settings';
import { QuickExpense } from './QuickExpense';
import { SettleAsk, SettleScreen } from './Settle';
import { AppGates, TopBanner } from './RemoteBits';
import { OfflineBar } from './OfflineBar';
import { openRoute } from '../lib/route';
import { getPrefs, resetPrefsLocal, usePrefs } from './prefsStore';
import { haptic } from '../ui/feedback';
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
/** 프로필 동그라미에 넣을 첫 글자 (이름이 없으면 ?) */
const initialOf = (name?: string | null) => (name ? Array.from(name.trim())[0]?.toUpperCase() ?? '?' : '?');
/** 요일 (일요일부터) · 날짜로 계산해요 (날을 더하고 지울 수 있어서) */
const WEEK: Localized[] = [
  { ja: '日', ko: '일' },
  { ja: '月', ko: '월' },
  { ja: '火', ko: '화' },
  { ja: '水', ko: '수' },
  { ja: '木', ko: '목' },
  { ja: '金', ko: '금' },
  { ja: '土', ko: '토' },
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
/** 내 주변 · 직접 찾기에서 고른 곳을 넣을 자리: 빈 자리 채우기(fill) 또는 바꾸기(swap) */
type EditTarget = { mode: 'fill' | 'swap'; d: number; id: string };
type SheetState =
  | { type: 'near'; target?: EditTarget }
  | { type: 'search'; target?: EditTarget }
  | { type: 'swap'; d: number; id: string }
  | { type: 'leg'; id: string }
  | { type: 'share'; view?: 'share' | 'pdf' | 'recv' }
  | { type: 'qr' }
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
  const { t, pick, tx, lang, setLang, resetLang } = useI18n();
  const trip = useTrip(DATES);
  // 날짜 · 3일차 자유 일정 칸 (샘플 대구 여행에만 있어요. 새로 짠 여행은 고른 날짜 그대로)
  const dates = trip.dates;
  const D3 = trip.generated ? -1 : 2;
  // 여행 날짜에 열리는 근처 축제 (민 2026-12-19): 그 날 머무는 도시 것만, 없으면 아무것도 안 보여요
  const allFest = useFestivals(dates, trip.setup?.days);
  // 머문 시간 박스 접힘 상태 기억 (시안 A안)
  const [nowFolded, setNowFolded] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem('nowFolded').then((v) => v === '1' && setNowFolded(true));
  }, []);
  // 스크롤 따라 자동 접기 (민 2026-12-15): 목록을 올리면 접고, 지금 카드 끝이 다시 보이면 펼쳐요. 저장은 안 해요
  const [autoFold, setAutoFold] = useState(false);
  // 직접 펼친 뒤에는 카드가 박스 밑으로 돌아올 때까지 자동 접기를 쉬어요 (민 2026-12-20: 접힌 뒤 안 펴짐 수정)
  const userOpenRef = useRef(false);
  const toggleNow = useCallback(() => {
    if (autoFold || nowFolded) {
      // 접혀 있으면 (자동이든 직접이든) 무조건 펼쳐요
      userOpenRef.current = autoFold;
      autoFoldRef.current = false;
      setAutoFold(false);
      if (nowFolded) {
        setNowFolded(false);
        AsyncStorage.setItem('nowFolded', '0');
      }
      return;
    }
    setNowFolded(true);
    AsyncStorage.setItem('nowFolded', '1');
  }, [autoFold, nowFolded]);
  const [menu, setMenu] = useState<Menu>(null);
  // 종을 누르면 뜨는 알림 창 (민 2026-12-17): 메뉴가 닫히면 같이 닫고, 닫을 때 다 읽음으로
  const [noticeOpen, setNoticeOpen] = useState(false);
  useEffect(() => {
    if (menu !== 'acc') setNoticeOpen(false);
  }, [menu]);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !noticeOpen) trip.readNotices();
    wasOpen.current = noticeOpen;
  }, [noticeOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // 로그인하면 프로필을 읽고, 계정에 저장된 취향이 있으면 이 기기로 받아요 (없으면 지금 취향을 계정에 올려요)
  useEffect(() => {
    if (!trip.user) return setMe(null);
    let alive = true;
    loadProfile()
      .then((p) => {
        if (!alive || !p) return;
        setMe(p);
        if (p.taste) adoptTaste(p.taste as Partial<Taste>);
        else saveTaste(getTaste() as unknown as Record<string, unknown>);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [trip.user]);
  // 로그인한 사람의 프로필 (이름 · 메일). 로그인할 때마다 서버에서 읽어요 (민 2026-12-17 "내 정보랑 연동")
  const [me, setMe] = useState<MyProfile | null>(null);
  const [viewDay, setViewDay] = useState<number | null>(DEMO?.day ?? null);
  const [sheet, setSheet] = useState<SheetState>(null);
  // 미리보기 주소 바로가기 (?demo=…, src/lib/demoLink.ts): PR 미리보기 주소에서만, 처음 한 번만 그 화면을 열어요
  useEffect(() => {
    if (!DEMO) return;
    if (DEMO.trip) trip.applySetup(DEMO.trip);
    if (DEMO.stay !== undefined) trip.demoStay(DEMO.stay);
    if (DEMO.friend) setAsFr(true);
    if (DEMO.place) {
      const { city, id } = DEMO.place;
      ensureCities([city]).finally(() => setSheet({ type: 'place', id }));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [qrLink, setQrLink] = useState<string | null>(null);
  const [qrBusy, setQrBusy] = useState(false);
  const [editingStack, setEditingStack] = useState<{ d: number; id: string } | null>(null);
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
          // 저장된 여행이 있으면 지역 고르기를 건너뛰고 그 일정으로 (민 2026-12-17)
          if (v !== '1' && (await hasMyTrip().catch(() => false))) {
            AsyncStorage.setItem('firstRunDone', '1').catch(() => {});
          } else if (v !== '1') {
            firstRun.current = true;
            setRegion(true);
          }
          note(
            `${prov === 'mail' ? 'メール' : prov}でログインしました`,
            `${prov === 'mail' ? '메일' : prov}(으)로 로그인했어요`,
          );
        } else if (v !== '1' && !DEMO) startFirstRun(); // 미리보기 바로가기(?demo)는 로그인·지역 고르기를 건너뛰어요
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
  // ⋯ → 처음부터 다시 (개발·데모용): 이 기기를 앱을 처음 깐 상태로 돌려요 → 로그인 → 지역 고르기부터.
  // 서버(계정·저장된 여행)는 건드리지 않아요: 로그아웃만 하고, 이 기기에 둔 값만 지워요.
  const fullReset = async () => {
    // 먼저 로그아웃해서 아래 초기화가 서버에 저장되지 않게 해요
    trip.setUser(null);
    await signOut().catch(() => {});
    await AsyncStorage.multiRemove(['firstRunDone', 'pendingJoin', 'activeTrip', 'nowFolded', 'avatarEmoji']).catch(() => {});
    trip.clearTrip();
    resetTasteLocal();
    resetPrefsLocal();
    resetLang();
    setMe(null);
    setMenu(null);
    setSettings(false);
    setSheet(null);
    setRegion(false);
    afterLogin.current = null;
    relogin.current = false;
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
  // 만들어진 일정 손보기 (민 2026-12-17): 지운 자리 추천 · 끌어서 옮기기 · 되돌리기
  const [gap, setGap] = useState<{ d: number; after: string | null; name: string; id?: string; add?: { id: string; side: 'top' | 'bottom' } } | null>(null);
  const [drag, setDrag] = useState<{ d: number; id: string; from: number; to: number; checks: MoveCheck[] } | null>(
    null,
  );
  const [moveAsk, setMoveAsk] = useState<{ d: number; id: string; to: number; check: MoveCheck } | null>(null);
  const [undo, setUndo] = useState<{ text: string; k: number; skip?: boolean } | null>(null);
  const showUndo = (ja: string, ko: string, en: string) => setUndo((u) => ({ text: tx(ja, ko, en), k: (u?.k ?? 0) + 1 }));
  // 추천 3곳 (AI 연결 전: 취향 + 영업 중, 이미 일정에 있는 곳은 빼요)
  const planNames = useMemo(
    () => trip.plans.flatMap((p) => p.stops.map((x) => trip.contentOf(x.id).name.ko)),
    [trip.plans, trip.contentOf],
  );
  // 오늘 일정 장소들의 첫 사진을 미리 받아 두기: 세부창을 열 때 바로 떠요
  const todayFirstPhotos = (trip.plans[trip.d]?.stops ?? []).map((x) => DETAILS[x.id]?.photos?.[0]).filter(Boolean).join('|');
  useEffect(() => {
    if (todayFirstPhotos) CachedImage.prefetch(todayFirstPhotos.split('|'), 'memory-disk').catch(() => {});
  }, [todayFirstPhotos]);
  const gapPicks = usePicks(areaOf(gap?.after ?? 'town'), planNames, trip.moment, gap?.id ?? gap?.after);
  const swapPicks = usePicks(areaOf(sheet?.type === 'swap' ? sheet.id : 'town'), planNames, trip.moment, sheet?.type === 'swap' ? sheet.id : null);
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
  // 설정 → 이 여행 삭제 / 여행에서 나가기 (민 2026-12-17)
  const [confirmTrip, setConfirmTrip] = useState(false);
  // 날짜 메뉴에서 꾹 누른 날 → 지우기 · 다음 날 더하기 (민 2026-12-17)
  const [dayAct, setDayAct] = useState<number | null>(null);
  useEffect(() => {
    if (menu !== 'days') setDayAct(null);
  }, [menu]);
  const [prefs, setPrefs] = usePrefs();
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
  // 실제로 함께 여행하는 사람 (나 빼고): 고른 이모지 캐릭터와 닉네임으로 보여요 (민 2026-12-17)
  const others = useMemo(
    () => (memberCount > 1 ? trip.members.filter((m) => !m.me).map((m) => ({ id: m.id, name: m.name, emoji: m.emoji })) : undefined),
    [trip.members, memberCount],
  );
  useEffect(() => {
    if (memberCount > 1) joinShared(memberCount);
  }, [memberCount]); // eslint-disable-line react-hooks/exhaustive-deps
  const [legPick, setLegPick] = useState<Record<string, number>>({});
  const [rv, setRv] = useState<ReviewState>({ open: {}, mine: {} });
  const [mapOpen, setMapOpen] = useState(false);
  const [headerH, setHeaderH] = useState(100);
  const { width: winW } = useWindowDimensions();
  const [settings, setSettings] = useState(!!DEMO?.settings);
  // 여행정산 (여행 경비 정산, 민 2026-12-19)
  const [settle, setSettle] = useState(false);
  /** 일정 설정 패널 "경비"로 열 때 미리 채울 일정 이름·날짜 */
  const [settleQuick, setSettleQuick] = useState<{ title: string; date?: string; private?: boolean } | null>(null);
  /** 일정 설정 패널 "경비": 금액 + 무엇에만 적는 간단입력 팝업 */
  const [quickExp, setQuickExp] = useState<{ title: string; date?: string; private?: boolean } | null>(null);
  const [settleAsk, setSettleAsk] = useState(false);
  useEffect(() => {
    if (!settleAsk) return;
    const tm = setTimeout(() => setSettleAsk(false), 12000);
    return () => clearTimeout(tm);
  }, [settleAsk]);
  const [notif, setNotif] = useState<NotifPrefs>(defaultNotif);
  // 익명 화면 기록 (민 2026-12-16): 지금 보이는 화면 이름만 보내요
  const screenName = login !== null ? 'login' : region ? 'onboarding' : settle ? 'settle' : settings ? 'settings' : sheet ? sheet.type : mapOpen ? 'map' : 'trip';
  useEffect(() => trackScreen(screenName, lang), [screenName, lang]);

  const note = useCallback((ja: string, ko: string) => trip.emit({ type: 'snack', text: { ja, ko } }), [trip]);
  // 공유 ④ A안: 친구가 들어와서 다음 일정에 장소를 넣음 → 이름 태그 + 되돌리기 토스트
  const startCo = () => {
    joinShared(2);
    setTimeout(() => {
      const nx = trip.timelines[trip.d]?.stops[trip.i + 1];
      if (!nx) return;
      setFriendAt(nx.stop.id);
      setCoToast(pick(trip.contentOf(nx.stop.id).name));
      const nm = trip.contentOf(nx.stop.id).name;
      trip.addNotice({
        kind: 'co',
        title: { ja: `ミキが「${nm.ja}」を旅程に入れました`, ko: `미키가 '${nm.ko}'을(를) 일정에 넣었어요` },
      });
    }, 1800);
  };

  // ⋯ → 공유예시작동 (개발·데모용): 다른 사람이 공유 활동을 했을 때 내 화면에 뜨는 모습을 순서대로 재생해요.
  // 서버에는 아무것도 쓰지 않고 이 기기 안에서만 보여줘요.
  const shareDemoTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => shareDemoTimers.current.forEach(clearTimeout), []);
  const runShareDemo = () => {
    shareDemoTimers.current.forEach(clearTimeout);
    shareDemoTimers.current = [];
    const at = (ms: number, fn: () => void) => shareDemoTimers.current.push(setTimeout(fn, ms));
    joinShared(2);
    note('共有例の再生を始めます', '공유 예시를 시작해요');
    at(1500, () =>
      trip.emit({
        type: 'push',
        title: { ja: 'ユイが旅程を開きました', ko: '유이가 일정을 열어 봤어요' },
        msg: { ja: '友だちが招待から参加しました', ko: '친구가 초대로 들어왔어요' },
        target: 'recv',
      }),
    );
    at(5500, () => {
      const nx = trip.timelines[trip.d]?.stops[trip.i + 1];
      if (!nx) return note('追加できる次の予定がありません', '넣을 다음 일정이 없어요');
      const nm = trip.contentOf(nx.stop.id).name;
      setFriendAt(nx.stop.id);
      setCoToast(pick(nm));
      trip.addNotice({
        kind: 'co',
        title: { ja: `ミキが「${nm.ja}」を旅程に入れました`, ko: `미키가 '${nm.ko}'을(를) 일정에 넣었어요` },
      });
    });
    at(13000, () =>
      trip.emit({
        type: 'push',
        title: { ja: 'ミキが到着しました', ko: '미키가 도착했어요' },
        msg: { ja: 'ミキが今の場所に着きました・一緒に楽しみましょう', ko: '미키가 지금 장소에 도착했어요 · 같이 즐겨요' },
        target: 'recv',
      }),
    );
    at(17000, () => {
      trip.addNotice({
        kind: 'co',
        title: { ja: 'ミキがレビューを書きました', ko: '미키가 후기를 남겼어요' },
        msg: { ja: '「また行きたい！」★★★★★', ko: '“또 가고 싶어요!” ★★★★★' },
      });
      note('ミキがレビューを書きました・お知らせで見られます', '미키가 후기를 남겼어요 · 알림에서 볼 수 있어요');
    });
  };

  // ?demo=share: 화면이 준비되면 공유예시작동을 한 번 바로 재생
  const shareDemoRan = useRef(false);
  useEffect(() => {
    if (!DEMO?.share || shareDemoRan.current || booting || !trip.timelines[trip.d]) return;
    shareDemoRan.current = true;
    runShareDemo();
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const shownDay = viewDay ?? trip.d;
  const live = shownDay === trip.d;
  const dayFest = dates[shownDay]
    ? festivalsOn(allFest, isoOfMD(dates[shownDay]), trip.setup?.days?.[shownDay] ?? ['daegu'])
    : [];
  const dayWeather = useWeather(
    dates[shownDay] ? (trip.setup?.days?.[shownDay]?.[0] ?? 'daegu') : undefined,
    dates[shownDay] ? isoOfMD(dates[shownDay]) : undefined,
  );
  // 그날 일정의 '꼭 가기'(관광지) 이름으로 붐빔 예측 (서울만, 맞는 곳이 없으면 안 보임)
  const crowdNames = useMemo(
    () =>
      shownDay !== D3
        ? (trip.timelines[shownDay]?.stops ?? []).filter((x) => x.stop.kind === 'must').map((x) => trip.contentOf(x.stop.id).name.ko)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trip.timelines, shownDay],
  );
  const dayCrowd = useCrowd(
    trip.setup?.days?.[shownDay]?.[0],
    dates[shownDay] ? isoOfMD(dates[shownDay]) : undefined,
    crowdNames,
  );
  const busy = !!sheet || editingStack !== null || quickExp !== null || login !== null || region || trip.passport || mapOpen || settings;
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
    // 머문 자리 박스는 목록 위에 떠 있어서(겹침), 박스 자리만큼 더 내려서 맞춰요
    const box = stayResH.current;
    const g = gap ?? (key.startsWith('card-') ? CARD_GAP_MOVING : (viewH.current - box) * 0.28);
    scroll.current?.scrollTo({ y: Math.max(0, p.y - g - box), animated: true });
  }, []);
  // 목록 맨 위 박스 자리(애니메이션 중인 빈 칸) 때문에 카드 y가 변해도 onLayout은 위치만 바뀔 땐 다시 안 와요(웹).
  // 그래서 y는 '박스 자리가 다 벌어졌을 때' 기준으로 맞춰 저장하고, 자리가 바뀌면 저장된 y를 같이 옮겨요 (민 2026-12-20 도착 위치 수정)
  const spacerNow = useRef(0);
  const at = (key: string) => (e: LayoutChangeEvent) => {
    ys.current[key] = {
      y: e.nativeEvent.layout.y - spacerNow.current + stayResH.current,
      h: e.nativeEvent.layout.height,
    };
  };
  const pendingScroll = useRef<string | null>(null);
  const lastY = useRef(0);
  // ---- 머문 자리 박스 자리 (민 2026-12-19 버벅임 수정) ----
  // 박스는 목록 위에 겹쳐 떠 있고, 목록 맨 위에는 박스 '기본 높이'만큼 빈 자리를 둬요.
  // 스크롤 때문에 자동으로 접히거나 90%에 잠깐 펴질 땐 이 자리를 바꾸지 않아서
  // 목록 높이·스크롤 위치가 전혀 안 움직여요 (전에는 박스 높이가 목록을 밀어 경계를 다시 넘는 되먹임 + 손가락과 싸우는 보정 스크롤이 있었어요).
  // 자리는 사용자가 직접 접기/펴기를 누를 때만 바뀌고, 그때는 카드가 화면에서 제자리에 있게 스크롤을 같이 옮겨요.
  const stayRes = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const id = stayRes.addListener(({ value }) => (spacerNow.current = value));
    return () => stayRes.removeListener(id);
  }, [stayRes]);
  const stayResH = useRef(0);
  const setStayReserve = useCallback(
    (h: number) => {
      const prev = stayResH.current;
      if (Math.abs(h - prev) < 1) return;
      stayResH.current = h;
      for (const k of Object.keys(ys.current)) ys.current[k] = { ...ys.current[k], y: ys.current[k].y + (h - prev) };
      stayRes.stopAnimation();
      if (h === 0) return stayRes.setValue(0);
      if (prev === 0) {
        // 도착해서 박스가 처음 나올 때는 박스가 내려오는 것(750ms)과 같이 자리를 벌려요
        Animated.timing(stayRes, {
          toValue: h,
          duration: 750,
          easing: Easing.bezier(0.2, 0.9, 0.3, 1),
          useNativeDriver: false,
        }).start();
        return;
      }
      if (lastY.current <= 2) {
        // 목록이 맨 위에 있을 땐 박스와 같은 스프링으로 목록이 박스를 따라가요
        Animated.spring(stayRes, { toValue: h, tension: 150, friction: 19, useNativeDriver: false }).start();
        return;
      }
      // 내려가 있을 땐 자리만 바꾸고 스크롤을 같이 옮겨서 카드가 화면에서 그대로 있게 (박스만 그 위에서 늘고 줄어요)
      stayRes.setValue(h);
      const ny = Math.max(0, lastY.current + (h - prev));
      lastY.current = ny;
      scroll.current?.scrollTo({ y: ny, animated: false });
    },
    [stayRes],
  );
  const contentH = useRef(0);
  const onListScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y;
      const prev = lastY.current + stayResH.current;
      lastY.current = y;
      const c = trip.cur && ys.current[`card-${trip.cur.id}`];
      if (!c || !trip.here) return;
      // 자동 접기 규칙 (민 2026-12-19 버벅임 수정): 스크롤 방향이 아니라 '경계를 넘는 순간'에만 바뀌어요.
      //  · 지금 카드 윗부분이 박스 밑으로 24px 들어가는 순간 접고, 카드가 박스 아래로 다 돌아오면(8px 여유) 펴요.
      //  · 카드를 완전히 지나갔다가 카드 끝이 다시 보이기 시작하는 순간 펴고, 다시 지나가면 접어요.
      //  · 그 사이(카드가 걸쳐 있는 구간)에서는 위아래로 조금씩 움직여도 그대로 둬요. 전에는 여기서 방향만 바뀌어도 접혔다 펴졌다 했어요.
      // 박스는 목록 위에 겹쳐 떠 있어서 접고 펴도 y·c 값이 안 바뀌어요 (되먹임 없음). top = 펼친 박스 아랫변의 목록 좌표.
      const top = y + stayResH.current;
      const foldAt = c.y + 24;
      const backAt = Math.max(c.y + c.h - 24, foldAt + 16);
      let next = autoFoldRef.current;
      if (top <= c.y - 8) {
        next = false;
        userOpenRef.current = false;
      } else if (userOpenRef.current) next = false;
      else if (top >= backAt + 32) next = true;
      else if (prev <= foldAt && top > foldAt) next = true;
      else if (prev >= backAt && top < backAt) next = false;
      if (next !== autoFoldRef.current) {
        autoFoldRef.current = next;
        setAutoFold(next);
      }
    },
    [trip.cur, trip.here],
  );
  const autoFoldRef = useRef(false);
  autoFoldRef.current = autoFold;
  // 다른 장소로 바뀌면 자동 접힘은 풀어요
  useEffect(() => {
    userOpenRef.current = false;
    setAutoFold(false);
  }, [trip.cur?.id]);
  // 도착해서 머문 시간 상자가 나오면 지금 카드를 상자 바로 아래로 (민 2026-12-15 스크린샷)
  const stayShown = live && trip.here && !trip.finished && !trip.askPending;
  useEffect(() => {
    if (!stayShown) setStayReserve(0);
  }, [stayShown, setStayReserve]);
  const curCardId = trip.cur?.id;
  useEffect(() => {
    if (!stayShown || !curCardId) return;
    // 도착 (민 2026-12-20): 카드가 박스 밑 남은 화면의 가운데쯤 오게. 카드가 더 크면 박스 바로 아래 12px
    // 카드가 펼쳐지고 박스 자리가 벌어지는 동안 목록 길이가 늘어서, 첫 스크롤은 끝자리에서 잘릴 수 있어요 → 안정될 때까지 세 번 맞춰요
    const go = () => {
      const c = ys.current[`card-${curCardId}`];
      const room = viewH.current - stayResH.current;
      const gap = c ? Math.max(CARD_GAP_HERE, Math.round((room - c.h) / 2)) : CARD_GAP_HERE;
      scrollTo(`card-${curCardId}`, gap);
    };
    const ids = [450, 1000, 1700].map((ms) => setTimeout(go, ms));
    return () => ids.forEach(clearTimeout);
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
    if (live && shownDay === D3) return;
    haptic.success();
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
    const tl = trip.timelines[d]?.stops.filter((x) => !/^co\d*$/.test(x.stop.id)) ?? [];
    if (!tl.length) return;
    const first = tl[0];
    const last = tl[tl.length - 1];
    if (!force && (/^co\d*$/.test(trip.plans[d].stops[0]?.id ?? '') || ASK[first.stop.id])) return;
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
  const tl = shownDay !== D3 ? trip.timelines[shownDay] : undefined;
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
        : /^co\d*$/.test(trip.cur?.id ?? '')
          ? tx('チェックアウトしました', '체크아웃했어요')
          : trip.cur
            ? t(doneLabel(trip.cur.kind))
            : '';
  let mainDisabled = false;
  if (shownDay === D3) {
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
  if (asFr) {
    mainLabel = tx('自分の予定に戻る', '내 일정으로 돌아가기');
    mainDisabled = false;
  }
  const onMain = () => {
    if (asFr) {
      setAsFr(false);
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    if (shownDay === D3) {
      if (mainDisabled) return;
      haptic.success();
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
      if (!stop) {
        // 미리보기 바로가기(?demo=place:…): 일정에 없는 장소도 서버 장소 자료로 바로 보여줘요
        const cp = DEMO?.place?.id === s.id ? cityPlaces(DEMO.place.city).find((x) => x.id === s.id) : undefined;
        return cp?.content
          ? { kind: cp.kind as StopKind, content: cp.content, detail: DETAILS[s.id] ?? FALLBACK }
          : null;
      }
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

  // ---- 만들어진 일정 손보기 (민 2026-12-17) ----
  const dragRef = useRef(drag);
  dragRef.current = drag;
  // 끌고 가장자리로 가면 목록이 그 방향으로 저절로 스크롤돼요 (민 2026-12-19)
  const dragFinger = useRef({ dy: 0, y: 0, startScroll: 0, winTop: 0, inZone: false });
  const dragTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopAutoScroll = () => {
    if (dragTimer.current) clearInterval(dragTimer.current);
    dragTimer.current = null;
  };
  useEffect(() => stopAutoScroll, []);
  // 끄는 동안: 놓을 자리가 벌어지면 카드들 위치가 바뀌니, 잡은 순간의 위치(snap)로 계산해요.
  // 끄는 카드는 손가락을 따라가고(dragDy), 놓을 자리가 원래 자리보다 위에서 벌어지면 그만큼 밀려 내려간 걸 빼 줘요(dragShift).
  const dragSnap = useRef<Record<string, { y: number; h: number }>>({});
  const dragDy = useRef(new Animated.Value(0)).current;
  const dragShift = useRef(new Animated.Value(0)).current;
  const dragAbove = useRef(false);
  const dragY = useMemo(() => Animated.subtract(dragDy, dragShift), [dragDy, dragShift]);
  const startDrag = (d: number, id: string) => {
    const stops = trip.timelines[d]?.stops ?? [];
    const from = stops.findIndex((x) => x.stop.id === id);
    if (from < 0) return;
    dragSnap.current = { ...ys.current };
    dragDy.setValue(0);
    dragShift.setValue(0);
    dragAbove.current = false;
    // 놓을 수 있는 자리를 미리 다 계산해요 (규칙 엔진: 영업시간 · 고정 시각 · 출국)
    const checks = stops.map((_, to) => trip.checkMoveAt(d, id, to));
    dragFinger.current = { dy: 0, y: -1, startScroll: lastY.current, winTop: 0, inZone: false };
    (scroll.current as unknown as { measureInWindow?: (cb: (x: number, y: number) => void) => void } | null)?.measureInWindow?.(
      (_x, y) => (dragFinger.current.winTop = y),
    );
    setDrag({ d, id, from, to: from, checks });
    stopAutoScroll();
    dragTimer.current = setInterval(() => {
      const f = dragFinger.current;
      if (f.y < 0) return;
      const EDGE = 90;
      const top = f.winTop;
      const bottom = f.winTop + viewH.current;
      const maxY = Math.max(0, contentH.current - viewH.current);
      let v = 0;
      if (f.y < top + EDGE) v = -Math.min(1, (top + EDGE - f.y) / EDGE);
      else if (f.y > bottom - EDGE) v = Math.min(1, (f.y - (bottom - EDGE)) / EDGE);
      const zone = v !== 0;
      if (zone && !f.inZone) haptic.select();
      f.inZone = zone;
      if (!zone) return;
      const ny = Math.min(maxY, Math.max(0, lastY.current + v * 16));
      if (ny === lastY.current) return; // 맨 위·맨 아래에선 더 안 가요
      lastY.current = ny;
      scroll.current?.scrollTo({ y: ny, animated: false });
      applyDrag();
    }, 16);
  };
  const moveDrag = (dy: number, pageY: number) => {
    dragFinger.current.dy = dy;
    dragFinger.current.y = pageY;
    applyDrag();
  };
  // 손가락 이동 + 스크롤로 밀린 만큼을 합쳐서 카드 위치와 놓을 자리를 계산
  const applyDrag = () => {
    const f = dragFinger.current;
    const dy = f.dy + (lastY.current - f.startScroll);
    dragDy.setValue(dy);
    setDrag((g) => {
      if (!g) return g;
      const snap = dragSnap.current;
      const me = snap[`card-${g.id}`];
      if (!me) return g;
      const y = me.y + me.h / 2 + dy;
      // 지금 벌어진 자리 아래 카드는 SLOT_H 만큼 내려가 보이니 그만큼 더해서 비교 (자연스러운 여유 구간이 생겨 자리가 왔다 갔다 안 해요)
      const stops = trip.timelines[g.d]?.stops ?? [];
      const openAt = g.to === g.from ? Infinity : g.to < g.from ? g.to : g.to + 1;
      let to = 0;
      stops.forEach((x, j) => {
        if (x.stop.id === g.id) return;
        const p = snap[`card-${x.stop.id}`];
        if (p && p.y + p.h / 2 + (j >= openAt ? SLOT_H : 0) < y) to++;
      });
      if (to === g.to) return g;
      const above = to < g.from;
      if (above !== dragAbove.current) {
        dragAbove.current = above;
        Animated.timing(dragShift, {
          toValue: above ? SLOT_H : 0,
          duration: SLOT_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }).start();
      }
      return { ...g, to };
    });
  };
  const endDrag = (cancel: boolean) => {
    const g = dragRef.current;
    stopAutoScroll();
    setDrag(null);
    if (!g || cancel || g.to === g.from) return;
    setMoveAsk({ d: g.d, id: g.id, to: g.to, check: g.checks[g.to] ?? { ok: false, why: 'locked', shifted: 0 } });
  };
  const dropLabel = (c?: MoveCheck) =>
    !c || c.ok
      ? tx('ここに入れる', '여기에 넣기', 'Drop here')
      : c.why === 'time'
        ? tx('時間が合いません', '시간이 안 맞아요', "Times don't fit")
        : tx('ここは動かせません', '여기는 안 돼요', 'Not here');
  const slotFor = (d: number, to: number) => {
    if (!drag || drag.d !== d || to === drag.from) return null;
    const c = drag.checks[to];
    return <DropSlot key={`slot-${to}`} state={c?.ok ? 'ok' : 'bad'} here={drag.to === to} label={dropLabel(c)} />;
  };
  const editLocked = (d: number, id: string) => {
    const k = trip.timelines[d]?.stops.findIndex((x) => x.stop.id === id) ?? -1;
    const st = k >= 0 ? statusOf(d, k) : 'done';
    return trip.isLockedAt(d, id) || st === 'done' || (st === 'current' && trip.here) || trip.finished;
  };
  const toggleInlineEdit = (d: number, id: string) =>
    setEditingStack((open) => (open?.d === d && open.id === id ? null : { d, id }));
  /** 카드 레일의 + : 그 자리(after 카드 바로 뒤)에 새 일정 고르기 칸을 열어요. 같은 버튼을 다시 누르면 닫혀요 */
  const openAddSlot = (d: number, after: string, cardId: string, side: 'top' | 'bottom') => {
    if (gap?.add?.id === cardId && gap.add.side === side) return setGap(null);
    haptic.select();
    setGap({ d, after, name: '', add: { id: cardId, side } });
    pendingScroll.current = `card-${after}`;
  };
  const fillGap = (p: NearPlace) => {
    if (!gap) return;
    const after = gap.after ?? trip.timelines[gap.d]?.stops[0]?.stop.id;
    if (!after) return;
    const nid = trip.addNear(p, { day: gap.d, after });
    setGap(null);
    if (nid) pendingScroll.current = `card-${nid}`;
  };
  const swapTo = (d: number, id: string, p: NearPlace) => {
    const was = pick(trip.contentOf(id).name);
    const nid = trip.replaceAt(d, id, p);
    setSheet(null);
    if (!nid) return;
    pendingScroll.current = `card-${nid}`;
    showUndo(`「${was}」を「${p.name.ja}」に変えました`, `'${was}' 대신 '${p.name.ko}'(으)로 바꿨어요`, `Swapped ${was} for ${p.name.en ?? p.name.ja}`);
  };

  /** 내 주변 · 직접 찾기에서 고른 곳: 바꾸기 · 빈 자리 채우기 · 지금 장소 다음에 들르기 */
  const addPicked = (p: NearPlace, target?: EditTarget) => {
    if (target?.mode === 'swap') return swapTo(target.d, target.id, p);
    if (target?.mode === 'fill') {
      const nid = trip.addNear(p, { day: target.d, after: target.id });
      setGap(null);
      setSheet(null);
      if (nid) pendingScroll.current = `card-${nid}`;
      return;
    }
    setViewDay(null);
    const id = trip.addNear(p);
    setSheet(id && crew > 0 ? { type: 'pv', id, isNew: true } : null);
    if (id) pendingScroll.current = `card-${id}`;
  };

  // ---- 그리기 ----
  const renderDay = (d: number) => {
    const timeline = trip.timelines[d];
    const items: TimelineStop[] = timeline.stops;
    const dragging = drag && drag.d === d ? drag : null;
    const cards = items.map((item, k) => {
      const id = item.stop.id;
      const st = statusOf(d, k);
      const isCur = st === 'current';
      const done = st === 'done';
      const c = trip.contentOf(id);
      const isAiAdded = Object.entries(trip.sel).some(([ctxId, selected]) => {
        if (!selected) return false;
        const [group, option] = selected.split('-').map(Number);
        const action = CTX[ctxId]?.ai?.groups[group]?.options[option]?.action;
        return action?.kind === 'insert' && action.block.id === id;
      });
      const isExtraAdded = trip.extra.some((entry) => entry.block.id === id);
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
      // 친구 화면 보기: 그 사람이 '나만'으로 한 일정은 아예 안 보여요 (민 2026-12-19)
      if (asFr && pv[id]) return <Fragment key={id} />;
      const isDragged = dragging?.id === id;
      const movable = !asFr && !editLocked(d, id);
      return (
        <Fragment key={id}>
          {dragging ? slotFor(d, k <= dragging.from ? k : k - 1) : null}
          {!asFr && gap && gap.d === d && gap.after === null && k === 0 ? (
            <GapCard
              moment={trip.moment}
              name={gap.name}
              picks={gapPicks}
              canUndo={trip.canUndo}
              adding={!!gap.add}
              onPick={fillGap}
              onNear={() => setSheet({ type: 'near', target: { mode: 'fill', d, id: items[0].stop.id } })}
              onSearch={() => setSheet({ type: 'search', target: { mode: 'fill', d, id: items[0].stop.id } })}
              onOpen={(p) => setSheet({ type: 'nearPlace', p })}
              onLeave={() => {
                setGap(null);
                if (gap.add) return;
                note('空けておきます・この時間は自由時間です', '비워 둘게요 · 그 시간은 자유 시간이에요');
              }}
              onUndo={() => {
                trip.undoEdit();
                setGap(null);
                setUndo(null);
              }}
            />
          ) : null}
          {/* 끄는 카드의 원래 자리는 옅은 칸 배경으로 남겨 둬요 (민 2026-12-19) */}
          <View onLayout={at(`card-${id}`)} style={isDragged ? styles.dragHome : undefined}>
          <Animated.View
            style={
              isDragged
                ? {
                    transform: [{ translateY: dragY }, { scale: 1.02 }],
                    opacity: 0.95,
                    shadowColor: '#000',
                    shadowOpacity: 0.18,
                    shadowRadius: 12,
                    shadowOffset: { width: 0, height: 6 },
                    elevation: 8,
                  }
                : undefined
            }
          >
          <Pressable
            style={({ pressed }) => [{ marginBottom: 0 }, pressed && !isDragged && { transform: [{ scale: 0.99 }] }]}
          >
            {(
              <StopCard
                item={item}
                content={c}
                date={dates[d]}
                status={st}
                moving={isCur && !trip.here}
                popped={trip.popped === `${d}-${id}`}
                flash={trip.flash === id}
                modified={isExtraAdded || isAiAdded}
                aiAdded={isAiAdded || trip.extra.some((entry) => entry.block.id === id && entry.block.origin === 'ai')}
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
                crowd={<CrowdChip crowd={dayCrowd.find((x) => x.name === c.name.ko)} />}
                panel={
                  !asFr && editingStack?.d === d && editingStack.id === id ? (
                    <InlineEditPanel
                      name={pick(c.name)}
                      time={`${dates[d]} · ${fmt(item.start)}`}
                      locked={editLocked(d, id)}
                      rested={id.startsWith('rest-')}
                      onClose={() => setEditingStack(null)}
                      onRemove={() => {
                        const k = items.findIndex((x) => x.stop.id === id);
                        const prevId = k > 0 ? items[k - 1].stop.id : null;
                        if (!trip.removeAt(d, id)) return;
                        haptic.warning();
                        setEditingStack(null);
                        setGap({ d, after: prevId, name: pick(c.name), id });
                        if (prevId) pendingScroll.current = `card-${prevId}`;
                        showUndo(`「${c.name.ja}」を外しました`, `'${c.name.ko}' 일정을 뺐어요`, `Removed ${pick(c.name)}`);
                      }}
                      onRest={() => {
                        if (!trip.restAt(d, id)) return;
                        setEditingStack(null);
                        pendingScroll.current = `card-rest-${id}`;
                        showUndo('この時間は宿でひと休みにしました', `'${pick(c.name)}' 대신 숙소에서 쉬기로 바꿨어요`, `Resting at the hotel instead of ${pick(c.name)}`);
                      }}
                      onSwap={() => {
                        setEditingStack(null);
                        setSheet({ type: 'swap', d, id });
                      }}
                      onPrivacy={() => {
                        setEditingStack(null);
                        setSheet({ type: 'pv', id });
                      }}
                      onExpense={() => {
                        setEditingStack(null);
                        needLogin(tx('割り勘を使うにはログインが必要です。', '여행정산을 쓰려면 로그인이 필요해요.'), () => {
                          setQuickExp({ title: pick(c.name), date: dates[d], private: mine || !!pv[id] });
                        });
                      }}
                    />
                  ) : null
                }
                onLong={asFr ? undefined : () => toggleInlineEdit(d, id)}
                grip={
                  movable ? (
                    <EditRail
                      onStart={() => startDrag(d, id)}
                      onMove={moveDrag}
                      onEnd={endDrag}
                      topActive={gap?.add?.id === id && gap.add.side === 'top'}
                      bottomActive={gap?.add?.id === id && gap.add.side === 'bottom'}
                      onTop={k > 0 ? () => openAddSlot(d, items[k - 1].stop.id, id, 'top') : undefined}
                      onBottom={() => openAddSlot(d, id, id, 'bottom')}
                    />
                  ) : undefined
                }
                onOpen={() => {
                  if (!/^(ap|lug|co|bag|fly)$/.test(id)) setSheet({ type: 'place', id });
                }}
                footer={
                  !asFr && (done || isCur) && !/^(ap|lug|co|bag|fly)$/.test(id) ? (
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
          </Animated.View>
          </View>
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
          {!asFr && gap && gap.d === d && gap.after === id ? (
            <GapCard
              moment={trip.moment}
              name={gap.name}
              picks={gapPicks}
              canUndo={trip.canUndo}
              adding={!!gap.add}
              onPick={fillGap}
              onNear={() => setSheet({ type: 'near', target: { mode: 'fill', d, id } })}
              onSearch={() => setSheet({ type: 'search', target: { mode: 'fill', d, id } })}
              onOpen={(p) => setSheet({ type: 'nearPlace', p })}
              onLeave={() => {
                setGap(null);
                if (gap.add) return;
                note('空けておきます・この時間は自由時間です', '비워 둘게요 · 그 시간은 자유 시간이에요');
              }}
              onUndo={() => {
                trip.undoEdit();
                setGap(null);
                setUndo(null);
              }}
            />
          ) : null}
          {next && !(asFr && pv[next.stop.id]) ? (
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
    // 맨 끝 자리
    return (
      <>
        {cards}
        {dragging ? slotFor(d, items.length - 1) : null}
      </>
    );
  };

  const legInfo = sheet?.type === 'leg' ? legSheetFor(sheet.id) : null;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      {asFr ? <FriendGlow /> : null}
      <SafeAreaView edges={['top']} style={styles.headerWrap} onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}>
        <View style={styles.bar}>
          {/* 시연용: 로고를 길게 누르면 첫 실행(로그인 → 지역 고르기)을 다시 보여 줘요 */}
          <Pressable onLongPress={asFr ? undefined : startFirstRun} delayLongPress={700}>
            {isRenamed(lang) ? (
              <View style={styles.brandNew} accessible accessibilityLabel={brandName(lang)}>
                <Image source={require('../../assets/brand/mark.png')} style={styles.brandMark} resizeMode="contain" />
                <Text style={styles.brandText} numberOfLines={1}>
                  Local-<Text style={styles.brandPicks}>Picks</Text>
                </Text>
              </View>
            ) : (
              <Image
                source={require('../../assets/brand/wordmark.png')}
                style={styles.brand}
                resizeMode="contain"
                accessibilityLabel={brandName(lang)}
              />
            )}
          </Pressable>
          <Pressable style={styles.dateCap} onPress={() => setMenu((m) => (m === 'days' ? null : 'days'))}>
            <Text style={styles.dateCapText} numberOfLines={1}>
              {t('dayN', { n: shownDay + 1 })} · {dates[shownDay]}
            </Text>
            <Ionicons name={menu === 'days' ? 'chevron-up' : 'chevron-down'} size={14} color={colors.navy} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {crew > 0 ? <FaceStack n={crew} online={1} count={tripType === 'team'} people={others} compact={winW < 380} /> : null}
          <Pressable
            style={[styles.iconBtn, menu === 'br' && styles.iconBtnOn]}
            disabled={asFr}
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
                {me?.emoji ? (
                  <Avatar emoji={me.emoji} size={36} />
                ) : (
                  <Text style={styles.accIn}>{initialOf(me?.name)}</Text>
                )}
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
        <OfflineBar />
        {menu === 'days' ? (
          <View style={styles.dayStrip}>
            {dates.map((date, d) => {
              const empty = d === D3 && !trip.d3.items.length && !trip.d3.arrival;
              const on = d === shownDay;
              const past = d < trip.d;
              return (
                <Pressable
                  key={date}
                  testID={`dch-${d}`}
                  style={[
                    styles.dch,
                    on && styles.dchOn,
                    empty && !on && styles.dchEmpty,
                    dayAct === d && { borderColor: colors.coral, borderWidth: 2 },
                  ]}
                  delayLongPress={450}
                  haptic="select"
                  onLongPress={asFr ? undefined : () => setDayAct(d)}
                  onPress={() => {
                    if (dayAct !== null) return setDayAct(null);
                    setViewDay(d === trip.d ? null : d);
                    setMenu(null);
                    scroll.current?.scrollTo({ y: 0, animated: false });
                  }}
                >
                  <Text style={[styles.dchW, on && { color: '#fff' }]}>{pick(WEEK[weekdayOf(date)])}</Text>
                  <Text style={[styles.dchD, on && { color: '#fff' }, past && !on && { color: '#9aa3ad' }]}>
                    {date.split('.')[1]}
                  </Text>
                  <Text style={[styles.dchA, on && { color: '#fff' }]} numberOfLines={1}>
                    {empty
                      ? '+'
                      : trip.generated && trip.setup?.days?.[d]?.length
                        ? pick(cityLabel(trip.setup.days[d][0]))
                        : tx('大邱', '대구')}
                  </Text>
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
        {menu === 'days' && dayAct !== null && dates[dayAct] ? (
          <DayActions
            date={dates[dayAct]}
            canDel={dates.length > 1 && !((trip.d > 0 || trip.i > 0 || trip.finished) && dayAct <= trip.d)}
            canAdd={!((trip.d > 0 || trip.i > 0 || trip.finished) && dayAct < trip.d)}
            onClose={() => setDayAct(null)}
            onDel={() => {
              const k = dayAct;
              const date = dates[k];
              if (!trip.changeDay('del', k)) return;
              setDayAct(null);
              setViewDay(null);
              note(`${date}を旅程から削除しました`, `${date} 일정을 지웠어요`);
            }}
            onAdd={() => {
              const k = dayAct;
              if (!trip.changeDay('add', k)) return;
              setDayAct(null);
              note('次の日を追加して、その日から旅程を作り直しました', '다음 날을 더하고 그날부터 일정을 새로 짰어요');
            }}
          />
        ) : null}
      </SafeAreaView>

      <View style={{ flex: 1 }} {...(prefs.swipeMap ? swipe.panHandlers : {})}>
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

        <View style={{ flex: 1 }}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.list}
          onLayout={(e) => {
            viewH.current = e.nativeEvent.layout.height;
          }}
          onContentSizeChange={(_w, h) => (contentH.current = h)}
          onScroll={onListScroll}
          scrollEventThrottle={32}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={!drag}
        >
          {/* 머문 자리 박스 자리 (박스는 아래에서 목록 위에 겹쳐 떠 있어요) */}
          <Animated.View style={{ height: stayRes }} />
          {shownDay === D3 ? (
            <View pointerEvents={asFr ? 'none' : 'auto'}>
            <Day3List
              d3={trip.d3}
              setD3={trip.setD3}
              date={dates[D3]}
              onPick={(pos) => setSheet({ type: 'd3', pos })}
              onNote={note}
            />
            </View>
          ) : (
            <>
              <View style={styles.listHead}>
                <Text style={styles.listTitle}>
                  {t('dayN', { n: shownDay + 1 })} · {dates[shownDay]}
                </Text>
                <View style={styles.stampPill}>
                  <Ionicons name="star-outline" size={13} color={colors.coral} />
                  <Text style={styles.stampPillText}>{t('stamps', { n: trip.stampCount })}</Text>
                </View>
              </View>
              {asFr ? <AsFriendBar onExit={() => setAsFr(false)} /> : null}
              <WeatherCard data={dayWeather} />
              <FestivalCards items={dayFest} />
              {tl ? renderDay(shownDay) : null}
              <FestivalSource show={dayFest.length > 0} />
              <WeatherSource show={!!dayWeather} />
              <CrowdSource show={dayCrowd.length > 0} />
            </>
          )}
        </ScrollView>
        {stayShown ? (
          <View style={styles.nowFloat}>
            <NowPanel
              trip={trip}
              collapsed={nowFolded || autoFold}
              baseFolded={nowFolded}
              onToggle={toggleNow}
              onReserve={setStayReserve}
            />
          </View>
        ) : null}
        </View>

        {!mapOpen && prefs.swipeMap ? (
          <Pressable style={styles.edgeHint} onPress={openMap} accessibilityLabel="map">
            <Ionicons name="chevron-back" size={14} color={colors.navy} />
            <Ionicons name="map-outline" size={16} color={colors.navy} />
          </Pressable>
        ) : null}
      </View>

      {moreOpen ? <Pressable style={StyleSheet.absoluteFill} onPress={() => setMoreOpen(false)} /> : null}
      {/* 웹(홈 화면 앱): 홈 인디케이터와 겹치지 않게 아래 여백을 넉넉히 (민 2026-12-16) */}
      <SafeAreaView edges={Platform.OS === 'web' ? [] : ['bottom']} style={[styles.foot, WEB_FOOT]}>
        {moreOpen && !asFr ? (
          <View style={styles.moreMenu}>
            {(
              [
                ['play-skip-forward-outline', tx('この場所をスキップ', '이번 장소 건너뛰기'), 'skip'],
                ['create-outline', tx('予定を直す', '일정 고치기'), 'edit'],
                ['speedometer-outline', `${tx('サンプル時間', '샘플 시간')} ×${trip.speed}`, 'speed'],
                ['people-outline', tx('共有例を再生', '공유예시작동'), 'share'],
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
                  if (k === 'share') return runShareDemo();
                  if (k === 'edit')
                    return note(
                      '予定を直す・カードを長押しすると順番を変えたり外したりできます',
                      '일정 고치기 · 카드를 길게 누르면 순서를 바꾸거나 뺄 수 있어요',
                    );
                  const name = curName;
                  const curId = trip.cur?.id;
                  if (viewDay !== null && viewDay !== trip.d) setViewDay(null);
                  if (!trip.skip()) return note('いまはスキップできる場所がありません', '지금은 건너뛸 장소가 없어요');
                  setUndo((u) => ({
                    text: tx(
                      `「${name}」をスキップしました・次の予定を計算し直しました`,
                      `'${name}' 건너뛰었어요 · 다음 일정 다시 계산했어요`,
                      `Skipped ${name} · next stops recalculated`,
                    ),
                    k: (u?.k ?? 0) + 1,
                    skip: true,
                  }));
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
            disabled={asFr}
            onPress={() => setMoreOpen((o) => !o)}
            // 개발용: 길게 누르면 빈 화면 · 오류 화면 6종. 출시용 빌드에서는 숨겨요 (민 2026-12-17)
            onLongPress={__DEV__ ? () => setEsDemo(true) : undefined}
            delayLongPress={600}
            style={({ pressed }) => [styles.moreBtn, depthStyle(NAVY_DEPTH, 3, 1)(pressed)]}
            accessibilityLabel={tx('その他', '더보기')}
            testID="more"
          >
            <Ionicons name="ellipsis-horizontal" size={22} color={colors.navy} />
          </Pressable>
          <Pressable
            testID="main"
            haptic="none"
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
            stops={shownDay !== D3 ? (trip.plans[shownDay]?.stops ?? NO_STOPS) : NO_STOPS}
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
          <View style={[styles.menu, styles.quickMenu]}>
            <View style={styles.quickHead}>
              <View style={styles.quickBadge}>
                <Image source={require('../../assets/ai-icon.png')} style={{ width: 25, height: 25 }} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickTitle}>{tx('旅をお手伝い', '여행 도우미')}</Text>
                <Text style={styles.quickSub}>{tx('今の旅程から選べます', '지금 일정에 맞춰 찾아볼게요')}</Text>
              </View>
            </View>
            {(
              [
                ['ai', 'sparkles-outline', tx('AIおすすめ', 'AI 추천'), tx('いまの状況に合わせて', '현재 일정과 취향에 맞춰'), '#fff0e9', colors.coralDark],
                ['near', 'locate-outline', tx('周辺から探す', '주변에서 찾기'), tx('今いる場所の近く', '지금 위치 가까운 곳'), '#eaf4f3', '#237b73'],
                ['search', 'search-outline', tx('名前で探す', '이름으로 찾기'), tx('場所やジャンルから', '장소명이나 종류로'), '#eef2fb', '#456ba5'],
              ] as const
            ).map(([k, icon, label, sub, bg, fg]) => (
              <Pressable
                key={k}
                style={({ pressed }) => [styles.quickRow, pressed && styles.quickRowPressed]}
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
                <View style={[styles.quickIcon, { backgroundColor: bg }]}>
                  <Ionicons name={icon} size={19} color={fg} />
                </View>
                <View style={styles.quickCopy}>
                  <Text style={styles.quickLabel}>{label}</Text>
                  <Text style={styles.quickDetail}>{sub}</Text>
                </View>
                {k === 'ai' ? (
                  <View style={styles.quickAiTag}><Text style={styles.quickAiTagText}>AI</Text></View>
                ) : null}
                <Ionicons name="chevron-forward" size={17} color="#a4adb7" />
              </Pressable>
            ))}
          </View>
        </SafeAreaView>
      ) : null}
      {menu === 'acc' ? (
        <SafeAreaView edges={['top']} style={styles.menuWrap} pointerEvents="box-none">
          <AccountMenu
            name={me?.name ?? null}
            emoji={me?.emoji ?? null}
            title={trip.title}
            unread={trip.notices.filter((n) => !n.read).length}
            onBell={() => setNoticeOpen((o) => !o)}
            user={trip.user as Provider | null}
            food={prefs.showFood ? food : null}
            onFoodDismiss={() => setPrefs({ ...prefs, showFood: false })}
            crew={crew}
            people={others}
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
            onSettle={() => {
              setMenu(null);
              needLogin(tx('割り勘を使うにはログインが必要です。', '여행정산을 쓰려면 로그인이 필요해요.'), () => setSettle(true));
            }}
            onLogout={logout}
          />
        </SafeAreaView>
      ) : null}
      {menu === 'acc' && noticeOpen ? (
        <>
          <Pressable style={[StyleSheet.absoluteFill, { zIndex: 11 }]} onPress={() => setNoticeOpen(false)} />
          <SafeAreaView edges={['top']} style={[styles.menuWrap, { top: 118, right: 22, zIndex: 12 }]} pointerEvents="box-none">
            <NoticePanel
              notices={trip.notices}
              onOpen={(n) => {
                trip.readNotices(n.id);
                setMenu(null);
                if (n.target === 'recv') setSheet({ type: 'share', view: 'recv' });
                else if (n.target === 'ai') openAi();
              }}
            />
          </SafeAreaView>
        </>
      ) : null}

      {/* 시트 */}
      {sheet?.type === 'food' ? <FoodSheet st={food} onClose={() => setSheet(null)} /> : null}
      {sheet?.type === 'near' && (sheet.target || trip.cur) ? (
        <NearSheet
          area={areaOf(sheet.target ? sheet.target.id : trip.cur!.id)}
          hereName={sheet.target ? pick(trip.contentOf(sheet.target.id).name) : curName}
          onClose={() => setSheet(null)}
          onOpen={(p) => setSheet({ type: 'nearPlace', p })}
          onAdd={(p) => addPicked(p, sheet.target)}
        />
      ) : null}
      {sheet?.type === 'search' ? (
        <SearchSheet onClose={() => setSheet(null)} onAdd={(p) => addPicked(p, sheet.target)} />
      ) : null}
      {sheet?.type === 'swap' ? (
        <SwapSheet
          moment={trip.moment}
          name={pick(trip.contentOf(sheet.id).name)}
          picks={swapPicks}
          onPick={(p) => swapTo(sheet.d, sheet.id, p)}
          onNear={() => setSheet({ type: 'near', target: { mode: 'swap', d: sheet.d, id: sheet.id } })}
          onSearch={() => setSheet({ type: 'search', target: { mode: 'swap', d: sheet.d, id: sheet.id } })}
          onOpen={(p) => setSheet({ type: 'nearPlace', p })}
          onClose={() => setSheet(null)}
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
                      ? `「${nm}」を自分だけに変えました・ミキには見えません`
                      : `「${nm}」をミキと一緒に見るに変えました`,
                    v
                      ? `'${nm}' 나만 보기로 바꿨어요 · 미키에겐 안 보여요`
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
      {sheet?.type === 'qr' ? (
        <QrInviteSheet link={qrLink} coEdit={coEdit} loading={qrBusy} onClose={() => setSheet(null)} />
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
          onQr={() => {
            // 같이 가기 QR 초대 (민 2026-12-19): 진짜 초대 링크를 만들어 QR 로 보여줘요
            setSheet({ type: 'qr' });
            setQrLink(null);
            setQrBusy(true);
            const real = !!trip.user && !!supabase;
            (real ? createInvite(coEdit ? 'editor' : 'viewer') : Promise.resolve(null))
              .then((tk) => setQrLink(inviteLink(tk)))
              .catch(() => setQrLink(null))
              .finally(() => setQrBusy(false));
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
                    `${tt} 일정 같이 짜요! Local-Picks에서 참가 → ${link}`,
                  )
                : tx(
                    `${tt}の旅程を一緒に見よう！ミチクサ韓国で開く→ ${link}`,
                    `${tt} 일정 같이 봐요! Local-Picks에서 열기 → ${link}`,
                  );
              // 웹은 미리 열어 둔 창으로 LINE 먼저 (PDF 인쇄 창이 뜨면 팝업이 막혀요)
              if (pre) pre.go(lineShareUrl(msg));
              // 링크 복사는 PDF 없이 링크만 (웹은 PDF = 인쇄 창이라 브라우저가 팝업 차단 안내를 띄워요)
              if (pdf && ch)
                await sharePdf(
                  itineraryHtml(
                    tt,
                    shareRows.map((r) => ({
                      day: r.day,
                      date: dates[r.day] ?? '',
                      time: fmt(r.time),
                      name: pick(r.name),
                      note: pick(r.note),
                    })),
                    tx(
                      'ミチクサ韓国アプリなら、GPSスタンプ・AIのおすすめ・一緒に編集が使えます。',
                      'Local-Picks 앱에서는 GPS 도장·AI 추천·함께 편집을 쓸 수 있어요.',
                    ),
                    brandName(lang),
                  ),
                  tt,
                ).catch(() => {});
              if (pre) return;
              if (ch?.ja === 'LINE') await shareToLine(msg);
              else if (ch) await shareOther(msg);
              else {
                const ok = await copyText(link);
                if (ok) note('リンクをコピーしました', '링크를 복사했어요');
                else note('コピーできませんでした・もう一度お試しください', '복사하지 못했어요 · 다시 시도해 주세요');
              }
            })();
            if (!ch) return;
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
          credit={sheet?.type === 'place' && !rv.mine[sheet.id]?.photos?.length ? DETAILS[sheet.id]?.photoCredit : undefined}
          photos={
            sheet?.type === 'place' ? [...(DETAILS[sheet.id]?.photos ?? []), ...(rv.mine[sheet.id]?.photos ?? [])] : []
          }
          mine={
            sheet?.type === 'place' ? (
              <MyReview id={sheet.id} canWrite={reviewable(sheet.id)} state={rv} setState={setRv} onNote={note} />
            ) : undefined
          }
        />
      ) : null}

      {trip.ask && ASK[trip.ask] && !DEMO ? (
        <AskDialog
          a={ASK[trip.ask]}
          color={trip.contentOf(trip.ask).stampColor}
          date={dates[trip.d]}
          day={trip.d + 1}
          pic={ASK_PIC[trip.ask]}
          onAnswer={answer}
        />
      ) : greet ? (
        <AskDialog
          a={greet}
          color={colors.coral}
          date={dates[trip.d]}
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
          dates={dates}
          onClose={() => trip.setPassport(false)}
          onShare={() => {
            trip.setPassport(false);
            setSheet({ type: 'share' });
          }}
          onNote={note}
        />
      ) : null}

      {settleAsk && !settle && !region ? (
        <SettleAsk
          onYes={() => {
            setSettleAsk(false);
            needLogin(tx('割り勘を使うにはログインが必要です。', '여행정산을 쓰려면 로그인이 필요해요.'), () => setSettle(true));
          }}
          onNo={() => setSettleAsk(false)}
        />
      ) : null}
      {quickExp && !settle ? (
        <QuickExpense
          place={quickExp.title}
          date={quickExp.date}
          isPrivate={!!quickExp.private}
          tripId={trip.tripId}
          members={trip.members}
          myName={me?.name ?? null}
          dates={dates}
          onClose={() => setQuickExp(null)}
          onMore={() => {
            setSettleQuick(quickExp);
            setQuickExp(null);
            setSettle(true);
          }}
          note={(ja, ko, en) => trip.emit({ type: 'snack', text: { ja, ko, en } })}
        />
      ) : null}
      {settle ? (
        <SettleScreen
          onClose={() => {
            setSettle(false);
            setSettleQuick(null);
          }}
          quick={settleQuick}
          tripId={trip.tripId}
          members={trip.members}
          myName={me?.name ?? null}
          dates={dates}
          note={(ja, ko, en) => trip.emit({ type: 'snack', text: { ja, ko, en } })}
        />
      ) : null}
      {settings ? (
        <SettingsScreen
          initialSub={typeof DEMO?.settings === 'string' ? DEMO.settings : undefined}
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
          me={me}
          lang={lang}
          setLang={setLang}
          notif={notif}
          setNotif={setNotif}
          onLogin={() => setLogin('')}
          onLogout={logout}
          onDeleted={logout}
          trip={
            trip.user && trip.tripId
              ? { name: pick(trip.title), role: !trip.ownerId || !me || trip.ownerId === me.id ? 'owner' : 'member' }
              : null
          }
          onTrip={() => setConfirmTrip(true)}
          onProfile={(p) => {
            // 닉네임 · 이모지 캐릭터 (민 2026-12-17): 화면은 바로 바꾸고 서버 저장은 뒤에서
            setMe((m) => (m ? { ...m, ...(p.name !== undefined && { name: p.name }), ...(p.emoji !== undefined && { emoji: p.emoji }) } : m));
            if (p.name !== undefined) saveDisplayName(p.name);
            if (p.emoji !== undefined) saveAvatarEmoji(p.emoji);
          }}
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
              else if (r.error === 'offline')
                note(
                  'ネットにつながっていません・つながってからログインしてください',
                  '인터넷에 연결되지 않았어요 · 연결된 뒤에 로그인해 주세요',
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
            // 계정에 저장된 여행이 있으면 새 기기 · 새 브라우저여도 지역 고르기 없이 그 일정을 열어요
            // (지역을 다시 고르면 저장된 일정을 덮어썼어요. 민 2026-12-17 "내 아이디로 접속하면 그 일정이 떠야")
            if (firstRun.current && !r.demo && (await hasMyTrip().catch(() => false))) {
              firstRun.current = false;
              AsyncStorage.setItem('firstRunDone', '1').catch(() => {});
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
            note('ログインしていません・保存するにはログインしてください', '로그인하지 않았어요 · 저장하려면 로그인해 주세요');
          }}
        />
      ) : null}

      {region ? (
        <Onboarding
          onDone={(ids, setup) => {
            setRegion(false);
            // 동행이 2명 이상인 여행(친구·가족)이면 한 줄로 여행정산 권유 (여행 만들기 단계는 늘리지 않아요)
            if (taste.who === 'friends' || taste.who === 'family') setTimeout(() => setSettleAsk(true), 1800);
            // 숙소 · 꼭 지킬 일정을 실제 일정에 넣어요 (서버 저장은 app_state 와 함께)
            trip.applySetup(setup.hotel || setup.fixed.length || setup.days?.length ? setup : null);
            firstRun.current = false;
            AsyncStorage.setItem('firstRunDone', '1');
            const nm = ids.map((id) => regionName(REGIONS, id));
            // 대구 말고 다른 도시가 있으면 고른 도시의 장소로 날짜마다 새로 짜요
            if (isGenerated(setup.days))
              return note(
                `${nm.map((x) => x.ja).join(' → ')}の旅程を、選んだ都市の場所で日ごとに作りました`,
                `${nm.map((x) => x.ko).join(' → ')} 여행 일정을 고른 도시의 장소로 날짜마다 짰어요`,
              );
            const late = setup.fixed.filter((f) => f.day >= trip.plans.length).length;
            if (late)
              return note(
                `2日目までの旅程なので、3日目以降の外せない予定${late}件はまだ入りません`,
                `2일차까지의 일정이라 3일차 이후 꼭 지킬 일정 ${late}개는 아직 못 넣어요`,
              );
            note(
              `${nm.map((x) => x.ja).join(' → ')}の旅程をAIが埋めました`,
              `${nm.map((x) => x.ko).join(' → ')} 여행 일정을 AI가 채웠어요`,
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
              `ミキと位置共有をオンにしました・${dates[trip.plans.length - 1]}の夜に自動でオフになります`,
              `미키와 위치 공유를 켰어요 · ${dates[trip.plans.length - 1]} 밤에 자동으로 꺼져요`,
            );
          }}
        />
      ) : null}
      {confirmReset ? (
        <View style={styles.cfWrap}>
          <View style={styles.cfBox}>
            <Text style={styles.cfTitle}>{tx('最初からやり直しますか？', '처음부터 다시 할까요?')}</Text>
            <Text style={styles.cfBody}>
              {tx(
                'ログイン状態・地域・日程・好みなど、この端末の内容がすべて消えて、最初の画面に戻ります（サーバーのデータは消えません）。',
                '로그인 상태·지역·일정·취향 등 이 기기의 내용이 모두 지워지고 처음 화면으로 돌아가요 (서버 데이터는 지워지지 않아요).',
                'Login, region, dates, tastes and everything on this device are cleared and you return to the very first screen. Server data is not deleted.',
              )}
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
                  void fullReset();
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
      {confirmTrip ? (
        <View style={[styles.cfWrap, { zIndex: 120 }]}>
          <View style={styles.cfBox}>
            {(() => {
              const own = !trip.ownerId || !me || trip.ownerId === me.id;
              const nm = pick(trip.title);
              return (
                <>
                  <Text style={styles.cfTitle}>
                    {own ? tx(`「${nm}」を削除しますか？`, `'${nm}' 여행을 지울까요?`) : tx('この旅から抜けますか？', '이 여행에서 나갈까요?')}
                  </Text>
                  <Text style={styles.cfBody}>
                    {own
                      ? tx(
                          '旅程とこの旅で押したスタンプが消え、元に戻せません。一緒に旅する人の旅程からも消えます。',
                          '일정과 이 여행에서 찍은 도장이 지워지고 되돌릴 수 없어요. 함께 여행하는 사람의 일정에서도 사라져요.',
                        )
                      : tx(
                          '自分の画面からだけ消えます。友だちの旅程はそのまま残ります。',
                          '내 화면에서만 사라지고 친구 일정은 그대로 남아요.',
                        )}
                  </Text>
                  <View style={styles.cfBtns}>
                    <Pressable
                      style={({ pressed }) => [styles.cfBtn, styles.cfBtnNo, depthStyle(NAVY_DEPTH, 4, 1)(pressed)]}
                      onPress={() => setConfirmTrip(false)}
                    >
                      <Text style={styles.cfNo}>{tx('キャンセル', '취소')}</Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [styles.cfBtn, styles.cfBtnYes, depthStyle(CORAL_DEPTH)(pressed)]}
                      testID="trip-del-yes"
                      onPress={async () => {
                        const id = trip.tripId;
                        setConfirmTrip(false);
                        if (!id) return;
                        const r = await deleteOrLeaveTrip(id).catch(() => null);
                        if (!r) {
                          note('うまくいきませんでした・もう一度お試しください', '지우지 못했어요 · 다시 시도해 주세요');
                          return;
                        }
                        setSettings(false);
                        setMenu(null);
                        trip.clearTrip();
                        setViewDay(null);
                        setRv({ open: {}, mine: {} });
                        setLegPick({});
                        setFriendAt(null);
                        scroll.current?.scrollTo({ y: 0, animated: false });
                        // 새 여행 만들기: 어디로 가요부터
                        firstRun.current = true;
                        setRegion(true);
                        note(
                          r === 'deleted' ? `「${nm}」を削除しました` : '旅から抜けました',
                          r === 'deleted' ? `'${nm}' 여행을 지웠어요` : '여행에서 나왔어요',
                        );
                      }}
                    >
                      <Text style={styles.cfYes}>{own ? tx('削除', '삭제') : tx('抜ける', '나가기')}</Text>
                    </Pressable>
                  </View>
                </>
              );
            })()}
          </View>
        </View>
      ) : null}
      {moveAsk ? (
        <MoveDialog
          name={pick(trip.contentOf(moveAsk.id).name)}
          check={moveAsk.check}
          badName={moveAsk.check.bad ? pick(trip.contentOf(moveAsk.check.bad.id).name) : undefined}
          onClose={() => setMoveAsk(null)}
          onYes={() => {
            const { d, id, to } = moveAsk;
            const nm = pick(trip.contentOf(id).name);
            setMoveAsk(null);
            const c = trip.moveStopTo(d, id, to);
            if (!c?.ok) return;
            haptic.success();
            setGap(null);
            pendingScroll.current = `card-${id}`;
            showUndo(
              c.shifted ? `「${nm}」を動かし、ほかの予定${c.shifted}件の時間を合わせました` : `「${nm}」を動かしました`,
              c.shifted ? `'${nm}' 일정을 옮기고 다른 일정 ${c.shifted}개 시간을 맞췄어요` : `'${nm}' 일정을 옮겼어요`,
              c.shifted ? `Moved ${nm} and adjusted ${c.shifted} other stop${c.shifted > 1 ? 's' : ''}` : `Moved ${nm}`,
            );
          }}
        />
      ) : null}
      {undo && (undo.skip || trip.canUndo) ? (
        <UndoToast
          text={undo.text}
          k={undo.k}
          onHide={() => setUndo(null)}
          onUndo={() => {
            if (undo.skip) trip.undoSkip();
            else trip.undoEdit();
            setUndo(null);
            setGap(null);
            note('元に戻しました', '되돌렸어요');
          }}
        />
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
      {__DEV__ && esDemo ? <EmptyGallery onClose={() => setEsDemo(false)} /> : null}
    </View>
  );
}

/** 사람 아이콘 메뉴 (B안 프로필 카드, 민 2026-12-15 확정) */
/** 날짜 메뉴에서 꾹 누른 날: 이 날 지우기 · 다음 날 더하기 */
function DayActions({
  date,
  canDel,
  canAdd,
  onDel,
  onAdd,
  onClose,
}: {
  date: string;
  canDel: boolean;
  canAdd: boolean;
  onDel: () => void;
  onAdd: () => void;
  onClose: () => void;
}) {
  const { tx, pick } = useI18n();
  const [m, d] = date.split('.');
  return (
    <View style={styles.dayAct}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={styles.dayActT}>
          {tx(`${m}月${d}日(${pick(WEEK[weekdayOf(date)])})`, `${m}월 ${d}일 (${pick(WEEK[weekdayOf(date)])})`)}
        </Text>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={tx('閉じる', '닫기')}>
          <Ionicons name="close" size={18} color={colors.sub} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          testID="day-add"
          style={[styles.dayActB, !canAdd && { opacity: 0.4 }]}
          disabled={!canAdd}
          onPress={onAdd}
        >
          <Ionicons name="add-circle-outline" size={17} color={colors.navy} />
          <Text style={styles.dayActBT}>{tx('次の日を追加', '다음 날 추가')}</Text>
        </Pressable>
        <Pressable
          testID="day-del"
          style={[styles.dayActB, { borderColor: '#f3c9c4' }, !canDel && { opacity: 0.4 }]}
          disabled={!canDel}
          onPress={onDel}
        >
          <Ionicons name="trash-outline" size={16} color="#d8453b" />
          <Text style={[styles.dayActBT, { color: '#d8453b' }]}>{tx('この日を削除', '이 날 삭제')}</Text>
        </Pressable>
      </View>
      {!canDel ? (
        <Text style={styles.dayActS}>
          {tx('過ぎた日と今日は削除できません', '지난 날과 오늘은 지울 수 없어요')}
        </Text>
      ) : (
        <Text style={styles.dayActS}>
          {tx('変えた日から後ろの旅程は作り直します', '바꾼 날부터 뒤 일정은 새로 짜요')}
        </Text>
      )}
    </View>
  );
}

function AccountMenu({
  user,
  food,
  crew,
  people,
  loc,
  lang,
  setLang,
  onLogin,
  onFood,
  onFoodDismiss,
  onMap,
  onShare,
  onSettings,
  onSettle,
  onLogout,
  name,
  emoji,
  title,
  unread,
  onBell,
}: {
  name: string | null;
  emoji: string | null;
  title: Localized;
  unread: number;
  onBell: () => void;
  user: Provider | null;
  /** null = 설정에서 맛 도감 보기를 끔 */
  food: FoodState | null;
  onFoodDismiss: () => void;
  crew: number;
  /** 실제 함께 여행하는 사람 (없으면 데모 친구) */
  people?: Person[];
  loc: boolean;
  lang: Lang;
  setLang: (l: Lang) => void;
  onLogin: () => void;
  onFood: () => void;
  onMap: () => void;
  onShare: () => void;
  onSettings: () => void;
  onSettle: () => void;
  onLogout: () => void;
}) {
  const { tx, pick } = useI18n();
  const [langOpen, setLangOpen] = useState(false);
  const [foodEdit, setFoodEdit] = useState(false);
  return (
    <View style={[styles.menu, styles.accountMenu, { width: 338, padding: 14, gap: 12, borderRadius: 24 }]}>
      <View style={styles.acP}>
        {user ? (
          <Avatar emoji={emoji} name={name ?? tx('旅人', '여행자')} size={52} />
        ) : (
          <View style={styles.acAv}>
            <Text style={styles.acAvText}>?</Text>
          </View>
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.acName} numberOfLines={1} ellipsizeMode="tail">
            {user ? (name ? tx(`${name}さん`, `${name} 님`) : tx('旅人さん', '여행자 님')) : tx('ゲスト', '게스트')}
          </Text>
          {user ? (
            <Text style={styles.acBy} numberOfLines={1} ellipsizeMode="tail">
              {`${user === 'mail' ? tx('メール', '메일') : user} ${tx('連携', '연동')} · ${pick(title)}`}
            </Text>
          ) : (
            <Pressable onPress={onLogin} hitSlop={6}>
              <Text style={[styles.acBy, { color: colors.coral, fontWeight: '900' }]}>
                {tx('ログイン・新規登録 ›', '로그인 · 가입 ›')}
              </Text>
            </Pressable>
          )}
        </View>
        <Pressable style={styles.bell} onPress={onBell} accessibilityLabel={tx('お知らせ', '알림')}>
          <Ionicons name="notifications-outline" size={21} color={colors.navy} />
          {unread ? <View style={styles.bellDot} /> : null}
        </Pressable>
      </View>
      {/* A안 (민 2026-12-15 확정): 대구 맛 도감 + 함께 여행 중 친구 / 초대 카드 */}
      {food ? (
        <FoodCard st={food} onOpen={onFood} onLongPress={() => setFoodEdit(true)} editMode={foodEdit} onDelete={onFoodDismiss} />
      ) : null}
      <FriendsCard crew={crew} loc={loc} onMap={onMap} onInvite={onShare} people={people} />
      <View style={styles.acG}>
        {(
          [
            ['share', 'share-social-outline', tx('旅程シェア', '일정 공유'), onShare, '#fdeeee', colors.coral],
            ['settle', 'wallet-outline', tx('割り勘', '여행정산', 'Settle up'), onSettle, '#e2f1f0', colors.teal],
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
      {langOpen ? (
        <View style={styles.langPanel}>
          <View style={styles.langPanelHead}>
            <Text style={styles.langPanelTitle}>{tx('言語', '언어')}</Text>
            <Text style={styles.langPanelHint}>{tx('表示言語を選択', '앱에서 사용할 언어')}</Text>
          </View>
          <View style={styles.langChoices}>
            {([
              ['ja', '日本語'], ['ko', '한국어'], ['en', 'English'], ['zh-Hans', '简体中文'], ['zh-Hant', '繁體中文'],
            ] as [Lang, string][]).map(([value, label]) => (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: lang === value }}
                onPress={() => setLang(value)}
                style={[styles.langChoice, lang === value && styles.langChoiceOn]}
              >
                <Text style={[styles.langChoiceText, lang === value && styles.langChoiceTextOn]}>{label}</Text>
                {lang === value ? <Ionicons name="checkmark-circle" size={16} color="#2f6fd6" /> : null}
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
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
  baseFolded,
  onToggle,
  onReserve,
}: {
  trip: ReturnType<typeof useTrip>;
  collapsed: boolean;
  /** 사용자가 직접 접어 둔 상태. 스크롤 자동 접힘·90% 잠깐 펴기는 여기에 안 들어가요 (목록 자리는 이 기준) */
  baseFolded: boolean;
  onToggle: () => void;
  /** 목록 맨 위에 비워 둘 박스 자리(기본 높이)를 알려요 */
  onReserve: (h: number) => void;
}) {
  const { t, pick, lang } = useI18n();
  const cur = trip.cur!;
  // 접기·펴기 모션 (민 2026-12-19 교체): 블라인드처럼 한 번에 이어지는 변형.
  // 박스는 늘 화면 폭을 꽉 채운 채 높이만 바뀌고(그림·배경은 박스에 붙어 같이 늘고 줄어요),
  // 펼친 글자는 위로 접혀 들어가며 흐려지고 접힌 한 줄은 아래에서 올라와요. 그림은 살짝 확대(1→1.06)만 해서 가장자리가 절대 안 보여요.
  // 움직이는 중에 다시 눌러도 그 자리에서 바로 반대로 돌아가요. 동작 줄이기 설정이면 즉시 바뀌어요.
  // fold = 높이(JS), foldN = 글자·그림(네이티브 드라이버). 같은 스프링으로 같이 움직여요.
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

  const fold = useRef(new Animated.Value(shownFolded ? 1 : 0)).current;
  const foldN = useRef(new Animated.Value(shownFolded ? 1 : 0)).current;
  const inn = useRef(new Animated.Value(1)).current;
  const [hExp, setHExp] = useState(0);
  const [hMini, setHMini] = useState(0);
  const reduce = useRef(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((r) => (reduce.current = r));
  }, []);
  const firstFold = useRef(true);
  useEffect(() => {
    if (firstFold.current) {
      firstFold.current = false;
      return;
    }
    const to = shownFolded ? 1 : 0;
    if (reduce.current) {
      fold.setValue(to);
      foldN.setValue(to);
      return;
    }
    const spring = { toValue: to, tension: 150, friction: 19, restDisplacementThreshold: 0.002, restSpeedThreshold: 0.002 };
    Animated.spring(fold, { ...spring, useNativeDriver: false }).start();
    Animated.spring(foldN, { ...spring, useNativeDriver: true }).start();
  }, [shownFolded, fold, foldN]);
  // 목록 맨 위 자리: 직접 접어 둔 상태 기준 높이만 알려요
  const baseH = baseFolded ? hMini : hExp;
  useEffect(() => {
    if (baseH > 0) onReserve(baseH);
  }, [baseH, onReserve]);

  // 도착 때 등장 (민 2026-12-15): 박스가 아래로 750ms 펼쳐지고, 그림은 1.15배·0에서 900ms,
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
  // 다른 장소로 바뀌면 글자가 오른쪽에서 다시 들어와요 (그림은 제자리에서 밝아지며 1.12→1배)
  const firstShow = useRef(true);
  useEffect(() => {
    if (firstShow.current) {
      firstShow.current = false;
      return;
    }
    if (reduce.current) return;
    inn.setValue(0);
    Animated.timing(inn, { toValue: 1, duration: IN_MS, easing: Easing.linear, useNativeDriver: true }).start();
  }, [cur.id, inn]);
  const toggle = () => {
    haptic.select();
    onToggle();
  };
  const easeOut = Easing.bezier(0.2, 0.9, 0.3, 1);
  /** 펼친 줄 i: 접힐 땐 아래 줄부터 흐려지며 위로 접혀 들어가요. 장소가 바뀌면 delay ms 뒤 460ms 동안 오른쪽에서 */
  const rowAnim = (i: number, delay: number) => {
    const f0 = (4 - Math.min(i, 4)) * 0.07;
    const a = delay / IN_MS;
    const b = (delay + 460) / IN_MS;
    const ed = [0, 180, 260, 340, 420, 420][i] / ENT_MS;
    const ee = Math.min(1, ed + 500 / ENT_MS);
    return {
      opacity: Animated.multiply(
        Animated.multiply(
          foldN.interpolate({ inputRange: [f0, f0 + 0.45], outputRange: [1, 0], extrapolate: 'clamp' }),
          inn.interpolate({ inputRange: [0, a, b, 1], outputRange: [0, 0, 1, 1], easing: easeOut, extrapolate: 'clamp' }),
        ),
        ent.interpolate({ inputRange: [0, ed, ee, 1], outputRange: [0, 0, 1, 1], easing: easeOut, extrapolate: 'clamp' }),
      ),
      transform: [
        {
          translateY: Animated.add(
            ent.interpolate({ inputRange: [0, ed, ee, 1], outputRange: [-16, -16, 0, 0], easing: easeOut, extrapolate: 'clamp' }),
            foldN.interpolate({ inputRange: [0, 1], outputRange: [0, -(10 + i * 9)], extrapolate: 'clamp' }),
          ),
        },
        {
          translateX: inn.interpolate({ inputRange: [0, a, b, 1], outputRange: [42, 42, 0, 0], easing: easeOut, extrapolate: 'clamp' }),
        },
      ],
    };
  };
  /** 접힌 한 줄: 아래에서 올라오며 나타나요 */
  const miniAnim = {
    opacity: foldN.interpolate({ inputRange: [0.45, 1], outputRange: [0, 1], extrapolate: 'clamp' as const }),
    transform: [{ translateY: foldN.interpolate({ inputRange: [0.3, 1], outputRange: [16, 0], extrapolate: 'clamp' as const }) }],
  };
  const imgIn = 620 / IN_MS;
  const entImg = 900 / ENT_MS;
  // 그림은 박스에 붙어서 항상 꽉 채워요: 옆·위아래로 밀지 않고 확대(1배 이상)와 밝기만 바꿔요
  const imgAnim = {
    opacity: Animated.multiply(
      inn.interpolate({ inputRange: [0, imgIn, 1], outputRange: [0.2, 1, 1], easing: easeOut }),
      ent.interpolate({ inputRange: [0, entImg, 1], outputRange: [0, 1, 1], easing: easeOut }),
    ),
    transform: [
      {
        scale: Animated.multiply(
          Animated.multiply(
            foldN.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06], extrapolate: 'clamp' }),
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
  const name = pick(trip.contentOf(cur.id).name);
  const bg = STAY_BG[stayBgOf(cur.kind, name + cur.id)];
  // 시안: 힌트 한 줄 (늦으면 "+N 초과 · 다시 계산" 주황, 아니면 출발 시각 안내, 없으면 예정 대비 상태)
  const hintLine = late ? `${right}・${t('recalced')}` : hint || right;
  const units = durParts(trip.stayed, lang);
  const measured = hExp > 0 && hMini > 0;
  return (
    <Animated.View
      style={[
        styles.artBox,
        {
          maxHeight: drop.interpolate({ inputRange: [0, 1], outputRange: [0, 320] }),
          opacity: drop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
          // 스프링이 살짝 넘치면 높이도 같이 조금 넘쳤다 돌아와요 (clamp 안 함)
          height: measured ? fold.interpolate({ inputRange: [0, 1], outputRange: [hExp, hMini] }) : hExp || hMini || 0,
        },
      ]}
    >
      {/* 머문 시간 박스 일러스트 배경 (민 2026-12-15): 장소 종류별 그림, 오른쪽 기준 cover + 왼쪽 크림 워시 */}
      <Animated.Image source={bg} style={[styles.artImg, imgAnim]} resizeMode="cover" />
      <LinearGradient
        colors={['rgba(255,250,246,0.6)', 'rgba(255,250,246,0.35)', 'rgba(255,250,246,0)']}
        locations={[0, 0.48, 0.72]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
      {/* 접히면 글자가 그림 위에 한 줄로 놓이니 워시를 더 진하게 */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: foldN }]} pointerEvents="none">
        <LinearGradient
          colors={['rgba(255,250,246,0.7)', 'rgba(255,250,246,0.5)', 'rgba(255,250,246,0.1)']}
          locations={[0, 0.55, 0.85]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <View
        style={styles.art}
        onLayout={(e) => setHExp(Math.round(e.nativeEvent.layout.height))}
        pointerEvents={shownFolded ? 'none' : 'auto'}
      >
        <Animated.View style={[styles.artR1, rowAnim(0, 80)]}>
          <Ionicons name="locate" size={16} color={colors.coral} />
          <Text style={styles.artR1Text} numberOfLines={1}>
            {t('nowAt', { name })}
          </Text>
        </Animated.View>
        <Animated.View style={[styles.artFold, rowAnim(1, 140)]}>
          <Pressable
            onPress={toggle}
            haptic="none"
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
      <Animated.View
        style={[styles.artMiniWrap, miniAnim]}
        onLayout={(e) => setHMini(Math.round(e.nativeEvent.layout.height))}
        pointerEvents={shownFolded ? 'auto' : 'none'}
      >
        <Pressable
          onPress={toggle}
          haptic="none"
          fx="none"
          accessibilityRole="button"
          style={({ pressed }) => [styles.artMini, pressed && { backgroundColor: 'rgba(255,255,255,0.35)' }]}
          testID="now-expand"
        >
          <View style={styles.nowMiniRow}>
            <View style={styles.artDotRing}>
              <View style={styles.artDot} />
            </View>
            <Text style={styles.artMiniName} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.artMiniStay} numberOfLines={1}>
              {dur(trip.stayed)}
            </Text>
            {late ? <Text style={styles.artMiniLate}>+{dur(trip.stayed - avg)}</Text> : null}
            <View style={styles.artChev}>
              <Ionicons name="chevron-down" size={14} color={ART_NAVY} />
            </View>
          </View>
          {avg > 0 ? (
            <View style={[styles.artTrack, { width: '100%', height: 4 }]}>
              <View style={[styles.artFill, late && styles.artFillLate, { width: `${pct}%` }]} />
            </View>
          ) : null}
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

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
  const zh = lang === 'zh-Hans' || lang === 'zh-Hant';
  const H = lang === 'ja' ? '時間' : lang === 'en' ? 'h' : zh ? (lang === 'zh-Hans' ? '小时' : '小時') : '시간';
  const M = lang === 'ja' ? '分' : lang === 'en' ? 'min' : zh ? (lang === 'zh-Hans' ? '分钟' : '分鐘') : '분';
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
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  brandNew: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 22, flexShrink: 1 },
  brandMark: { width: 20, height: 21 },
  brandText: { fontSize: 17, lineHeight: 22, fontWeight: '900', letterSpacing: -0.3, color: '#1f2d3d', flexShrink: 1 },
  brandPicks: { color: '#FC573F' },
  brand: { width: 110, minWidth: 60, height: 22, marginRight: 0, flexShrink: 1 },
  dateCap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.bg,
    borderRadius: 16,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexShrink: 1,
    minWidth: 0,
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
  dayAct: {
    marginHorizontal: 14,
    marginTop: 8,
    padding: 12,
    gap: 10,
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ece6de',
  },
  dayActT: { flex: 1, fontSize: 14, fontWeight: '900', color: colors.navy },
  dayActB: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#dfe3e8',
    backgroundColor: '#fff',
  },
  dayActBT: { fontSize: 13.5, fontWeight: '800', color: colors.navy },
  dayActS: { fontSize: 11.5, color: colors.sub },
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
  quickMenu: { width: 304, padding: 13, gap: 7, borderRadius: 22 },
  quickHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 3, paddingVertical: 3, marginBottom: 2 },
  quickBadge: { width: 38, height: 38, borderRadius: 14, backgroundColor: '#fff0e9', alignItems: 'center', justifyContent: 'center' },
  quickTitle: { fontSize: 15, fontWeight: '900', color: colors.navy },
  quickSub: { fontSize: 11.5, color: colors.sub, marginTop: 2 },
  quickRow: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 15,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#eef0f3',
  },
  quickRowPressed: { backgroundColor: '#f8f9fb', transform: [{ scale: 0.985 }] },
  quickIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  quickCopy: { flex: 1, gap: 3 },
  quickLabel: { fontSize: 13.5, fontWeight: '900', color: colors.navy },
  quickDetail: { fontSize: 11, color: colors.sub },
  quickAiTag: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3, backgroundColor: '#fff0e9' },
  quickAiTagText: { fontSize: 9, fontWeight: '900', color: colors.coralDark },
  accountMenu: {
    shadowOpacity: 0.34,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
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
  langPanel: {
    padding: 11,
    gap: 9,
    borderRadius: 16,
    backgroundColor: '#f5f8fc',
    borderWidth: 1,
    borderColor: '#e6edf5',
  },
  langPanelHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  langPanelTitle: { fontSize: 14, fontWeight: '900', color: colors.navy },
  langPanelHint: { fontSize: 11, color: colors.sub },
  langChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  langChoice: {
    minWidth: '31%',
    flexGrow: 1,
    paddingHorizontal: 9,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 11,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e7ebf0',
  },
  langChoiceOn: { borderColor: '#8eb5ef', backgroundColor: '#eaf2fd' },
  langChoiceText: { fontSize: 12, fontWeight: '800', color: colors.navy },
  langChoiceTextOn: { color: '#2f6fd6' },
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
  dragHome: { zIndex: 50, borderRadius: 16, backgroundColor: '#e9edf2' },
  nowFloat: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5, elevation: 5 },
  artBox: { overflow: 'hidden', backgroundColor: '#fdf1ea' },
  art: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 24,
    paddingHorizontal: 18,
    paddingBottom: 26,
    gap: 11,
  },
  artMiniWrap: { position: 'absolute', top: 0, left: 0, right: 0 },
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
