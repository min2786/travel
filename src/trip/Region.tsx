/**
 * 첫 실행 온보딩 (민 2026-12-17 새 흐름): 1 여행하는 도시 모두 고르기 → 2 날짜 → (화면이 올라가며) 날짜마다 도시
 * (처음 고른 도시 = 입국 도시, 마지막에 고른 도시 = 출국 도시 · 비행기표 사진 인식) → 3 밤마다 숙소 → 4 취향 → 스택 확인.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { ClipPath, Defs, Ellipse, G, Image as SvgImage, Line, Rect } from 'react-native-svg';

import { tasteCards } from './Taste';
import {
  AIRPORTS,
  ARRIVAL_BUFFER,
  CHECK_IN,
  CHECK_OUT,
  DEPART_BEFORE,
  FIX_DUR,
  airportName,
  type SetupFixed,
  type SetupFlight,
  type SetupHotel,
  type TripSetup,
} from './setup';
import { ocrSupported, pickFile, readText } from '../lib/ocr';
import { KOREA_AIRPORTS, parseFlights, parseHotel, pickInOut } from '../lib/ticketParse';
import { liveQuery, searchPlaces, type FoundPlace } from '../lib/placeSearch';
import { fmt as fmtHM, hm } from '../engine';
import { LIKE_SHORT, MOVE_SHORT, PACE_SHORT, WHO_SHORT, useTaste } from './tasteStore';
import { useI18n, type Localized } from '../i18n';
import { mergeCities, RCBoundary, useRC, type RemoteCity, type Txt } from '../lib/remoteConfig';
import { ensureCities } from '../lib/cityData';

const NAVY = '#102F5A';
/* eslint-disable @typescript-eslint/no-require-imports */
const REGION_ART: Record<string, number> = {
  // 서울 그림은 임시 (민이 나중에 진짜 그림을 줄 수 있어요)
  seoul: require('../../assets/regions/seoul.jpg'),
  daegu: require('../../assets/regions/daegu.jpg'),
  gyeongju: require('../../assets/regions/gyeongju.jpg'),
  busan: require('../../assets/regions/busan.jpg'),
  daejeon: require('../../assets/regions/daejeon.jpg'),
};
/* eslint-enable @typescript-eslint/no-require-imports */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TASTE_POP = require('../../assets/taste-pop.jpg');
const L = (ja: string, ko: string): Localized => ({ ja, ko });

export const REGIONS: {
  id: string;
  name: Localized;
  kana: string;
  kanji: string;
  a: string;
  b: string;
  d1: Localized;
  d2: Localized;
  chip: Localized;
  /** 곧 추가: 회색 카드, 못 골라요 */
  soon?: boolean;
  /** 관리자 사이트에서 올린 대표 사진 (없으면 앱에 든 그림) */
  img?: string;
}[] = [
  {
    id: 'seoul',
    name: L('ソウル', '서울'),
    kana: 'Seoul',
    kanji: 'ソウル',
    a: '#FC573F',
    b: '#ffe3d6',
    d1: L('景福宮・明洞・聖水洞', '경복궁 · 명동 · 성수동'),
    d2: L('', ''),
    chip: L('✈ 仁川・金浦空港へ直行便', '✈ 인천·김포공항 직항'),
  },
  {
    id: 'daegu',
    name: L('大邱', '대구'),
    kana: 'テグ',
    kanji: '大邱',
    a: '#FC573F',
    b: '#ffe3d6',
    d1: L('近代路地・西門市場・83タワー', '근대골목 · 서문시장 · 83타워'),
    d2: L('マクチャン・ナプチャクマンドゥ', '막창 · 납작만두'),
    chip: L('✈ 大邱空港へ直行便', '✈ 대구공항 직항'),
  },
  {
    id: 'gyeongju',
    name: L('慶州', '경주'),
    kana: 'キョンジュ',
    kanji: '慶州',
    a: '#7a5cc2',
    b: '#ece5fb',
    d1: L('仏国寺・瞻星台・皇理団ギル', '불국사 · 첨성대 · 황리단길'),
    d2: L('韓屋ステイ・慶州パン', '한옥 숙소 · 경주빵'),
    chip: L('🚗 釜山・大邱から約1時間', '🚗 부산·대구에서 약 1시간'),
  },
  {
    id: 'busan',
    name: L('釜山', '부산'),
    kana: 'プサン',
    kanji: '釜山',
    a: '#1f7fc4',
    b: '#dcefff',
    d1: L('海雲台・甘川文化村・チャガルチ', '해운대 · 감천마을 · 자갈치'),
    d2: L('テジクッパ・ミルミョン', '돼지국밥 · 밀면'),
    chip: L('✈ 金海空港へ直行便', '✈ 김해공항 직항'),
  },
  {
    id: 'daejeon',
    name: L('大田', '대전'),
    kana: 'テジョン',
    kanji: '大田',
    a: '#8a939c',
    b: '#f4f5f7',
    d1: L('聖心堂・エキスポ・儒城温泉', '성심당 · 엑스포 · 유성온천'),
    d2: L('', ''),
    chip: L('🕒 まもなく追加', '🕒 곧 추가돼요'),
    soon: true,
  },
];

type RegionT = (typeof REGIONS)[number];
const locT = (t: Txt | undefined, fb: Localized): Localized =>
  t ? { ja: t.ja, ko: t.ko || t.ja, ...(t.en ? { en: t.en } : {}) } : fb;
const fromRemote = (c: RemoteCity, b: RegionT | undefined): RegionT => ({
  ...(b ?? { kana: c.en || '', kanji: c.ja, a: '#8a939c', b: '#f4f5f7' }),
  id: c.id,
  name: { ja: c.ja, ko: c.ko || c.ja, ...(c.en ? { en: c.en } : {}) },
  d1: locT(c.d1, b?.d1 ?? L('', '')),
  d2: locT(c.d2, b?.d2 ?? L('', '')),
  chip: locT(c.chip, b?.chip ?? L('', '')),
  soon: !!c.soon,
  img: c.img || undefined,
});
/**
 * 도시 카드 목록 (앱 연동 ②, 민 2026-12-16): 관리자 사이트 "앱 관리 > 도시 고르기"에서 게시한 순서 · 이름 · 설명 · 사진 · 곧 추가 · 숨기기.
 * 게시본이 없거나 이상하면 앱에 든 목록 그대로예요. 앱에 자료가 없는 새 도시는 "곧 추가"로만 보여요.
 */
export function useRegions(): RegionT[] {
  const rc = useRC<unknown>('region.cities');
  return useMemo(() => mergeCities(REGIONS, rc, fromRemote), [rc]);
}
/** 고른 도시 이름 (관리자 목록에 없어진 도시여도 안 깨지게) */
export const regionName = (list: RegionT[], id: string): Localized =>
  (list.find((g) => g.id === id) ?? REGIONS.find((g) => g.id === id))?.name ?? L(id, id);

/** 오른쪽 56% 그림, 왼쪽 가장자리는 큰 타원 곡선(가운데 오른쪽 끝·60% 아래, 반지름 0.845w × 0.825h) */
const ART_ANCHOR: Record<string, number> = { daegu: 0.8, seoul: 0.84, daejeon: 0.84 };
function RegionArt({ id, img, dim }: { id: string; img?: string; dim?: boolean }) {
  const [sz, setSz] = useState({ w: 0, h: 0 });
  const { w, h } = sz;
  const iw = (h * 760) / 240;
  const x = (w - iw) * (ART_ANCHOR[id] ?? 1);
  const cid = `rgclip-${id}`;
  return (
    <View
      style={[r.artWrap, dim && { opacity: 0.55 }]}
      pointerEvents="none"
      onLayout={(e) => setSz({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {w > 0 ? (
        <Svg width={w} height={h}>
          <Defs>
            <ClipPath id={cid}>
              <Ellipse cx={w} cy={h * 0.6} rx={w * 0.845} ry={h * 0.825} />
            </ClipPath>
          </Defs>
          {img ? (
            // 관리자가 올린 사진: 비율이 제각각이라 카드 오른쪽을 꽉 채우게 잘라요
            <SvgImage
              href={{ uri: img }}
              x={w * 0.3}
              y={0}
              width={w * 0.7}
              height={h}
              preserveAspectRatio="xMidYMid slice"
              clipPath={`url(#${cid})`}
            />
          ) : (
            <SvgImage
              href={REGION_ART[id]}
              x={x}
              y={0}
              width={iw}
              height={h}
              preserveAspectRatio="none"
              clipPath={`url(#${cid})`}
            />
          )}
        </Svg>
      ) : null}
    </View>
  );
}

/** 곧 추가 카드의 그림 자리: 빗금 */
function SoonArt() {
  const [sz, setSz] = useState({ w: 0, h: 0 });
  const { w, h } = sz;
  return (
    <View
      style={r.artWrap}
      pointerEvents="none"
      onLayout={(e) => setSz({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {w > 0 ? (
        <Svg width={w} height={h}>
          <Defs>
            <ClipPath id="rgclip-soon">
              <Ellipse cx={w} cy={h * 0.6} rx={w * 0.845} ry={h * 0.825} />
            </ClipPath>
          </Defs>
          <G clipPath="url(#rgclip-soon)">
            <Rect x={0} y={0} width={w} height={h} fill="#eceef1" />
            {Array.from({ length: Math.ceil((w + h) / 14) }, (_, i) => (
              <Line key={i} x1={i * 14} y1={0} x2={i * 14 - h} y2={h} stroke="#e0e3e8" strokeWidth={5} />
            ))}
          </G>
        </Svg>
      ) : null}
    </View>
  );
}

interface OB {
  d0: number;
  d1: number;
  pick: 0 | 1;
  fin?: SetupFlight;
  fout?: SetupFlight;
  /** 날짜마다 머무는 도시 (고른 순서). 비어 있으면 도시가 하나일 때 그 도시 */
  days: string[][];
  /** 밤마다 숙소 (0 = 도착일 밤) */
  hotels: (SetupHotel | undefined)[];
  fx: SetupFixed[];
}

/** 비행기표 공항 → 도시 (첫날·마지막 날 도시를 비어 있으면 채워요) */
const AP_CITY: Record<string, string> = { TAE: 'daegu', PUS: 'busan', ICN: 'seoul', GMP: 'seoul' };
/** 입국·출국 도시 → 기본 국제선 공항 (직접 넣기에서 미리 골라 둬요 · 민 2026-12-17) */
const CITY_AP: Record<string, string> = { daegu: 'TAE', busan: 'PUS', gyeongju: 'PUS', seoul: 'ICN', daejeon: 'ICN' };

/** 아이폰 메시지 말풍선 같은 입국 · 출국 표시 (민 2026-12-17) */
function Bubble({ t, out }: { t: string; out?: boolean }) {
  const bg = out ? '#3A3A3C' : '#0A84FF';
  return (
    // 칩보다 넓은 바깥 틀에 담아 글씨가 한 줄로 보여요 (민 2026-12-17)
    <View style={r.bubBox} pointerEvents="none">
      <View style={[r.bub, { backgroundColor: bg }]}>
        <View style={[r.bubTail, { backgroundColor: bg }]} />
        <Text style={r.bubT} numberOfLines={1}>
          {t}
        </Text>
      </View>
    </View>
  );
}

function Check({ on, label, onPress, testID }: { on: boolean; label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      style={r.chk}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      testID={testID}
    >
      <View style={[r.chkBox, on && r.chkBoxOn]}>{on ? <Ionicons name="checkmark" size={15} color="#fff" /> : null}</View>
      <Text style={r.chkT}>{label}</Text>
    </Pressable>
  );
}

/** 줄마다 위에서 살짝 떨어지며 나타나요 (rowDrop .4s) */
function Drop({ i, children }: { i: number; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 400,
      delay: i * 60,
      easing: Easing.bezier(0.2, 0.9, 0.3, 1),
      useNativeDriver: true,
    }).start();
  }, [v, i]);
  return (
    <Animated.View
      style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] }}
    >
      {children}
    </Animated.View>
  );
}

/* eslint-disable @typescript-eslint/no-require-imports */
const OB_ART = {
  air: require('../../assets/ob-air.jpg'),
  hotel: require('../../assets/ob-hotel.jpg'),
  ticket: require('../../assets/ob-ticket.jpg'),
  pk: require('../../assets/ob-package.jpg'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** 흰 카드: 위에 머리 줄(오른쪽에 연한 그림이 왼쪽으로 사라짐) + 내용 */
function Badge({ n, on, color }: { n: number; on: boolean; color: string }) {
  const s = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(s, { toValue: on ? 1 : 0, useNativeDriver: true, speed: 22, bounciness: 12 }).start();
  }, [on, s]);
  return (
    <Animated.View style={[r.badge, { backgroundColor: color, transform: [{ scale: s }] }]}>
      {/* 도시는 순서 없이 모두 골라요 (민 2026-12-17) · 번호 대신 체크 */}
      {n ? <Ionicons name="checkmark" size={17} color="#fff" /> : null}
    </Animated.View>
  );
}

function FCard({
  head,
  art,
  artAr,
  tall,
  fade = [0.4, 0.75],
  children,
}: {
  head: React.ReactNode;
  art: number;
  artAr: number;
  tall?: boolean;
  fade?: [number, number];
  children: React.ReactNode;
}) {
  return (
    <View style={r.fc}>
      <View style={[r.fh, { height: tall ? 54 : 46 }]}>
        <View style={[r.fhArt, { aspectRatio: artAr }]} pointerEvents="none">
          <Image source={art} style={{ width: '100%', height: '100%' }} />
        </View>
        <LinearGradient
          colors={['#fff', '#fff', 'rgba(255,255,255,0)']}
          locations={[0, fade[0], fade[1]]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {head}
      </View>
      {children}
    </View>
  );
}

/**
 * 입력하는 대로 찾기 (민 2026-12-16): 한 글자부터, 0.25초 쉬면 검색.
 * 예전 결과는 새 결과가 올 때까지 그대로 둬서 깜빡이지 않고, 늦게 온 옛 결과는 버려요.
 */
function useLiveSearch(
  q: string,
  on: boolean,
  kind: 'hotel' | 'any',
  setHits: (h: FoundPlace[] | null) => void,
  setBusy: (b: boolean) => void,
) {
  useEffect(() => {
    if (!on) return;
    const t = liveQuery(q);
    if (!t) {
      setHits(null);
      return;
    }
    let live = true;
    const id = setTimeout(async () => {
      setBusy(true);
      const hits = await searchPlaces(t, kind);
      if (!live) return;
      setBusy(false);
      setHits(hits);
    }, 250);
    return () => {
      live = false;
      clearTimeout(id);
      setBusy(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, on]);
}

function Field({
  icon,
  ph,
  value,
  onFind,
  label,
  onChange,
  testID,
}: {
  icon: React.ReactNode;
  ph: string;
  value: string;
  onFind: (t: string) => void;
  label: string;
  onChange?: (t: string) => void;
  testID?: string;
}) {
  const [t, setT] = useState(value);
  useEffect(() => setT(value), [value]);
  return (
    <View style={r.in2}>
      <View style={r.in2L}>
        {icon}
        <TextInput
          style={r.in2I}
          placeholder={ph}
          placeholderTextColor="#9aa3ad"
          value={t}
          onChangeText={(x) => {
            setT(x);
            onChange?.(x);
          }}
          onSubmitEditing={() => onFind(t)}
          returnKeyType="search"
          testID={testID}
        />
      </View>
      <Pressable style={r.in2B} onPress={() => onFind(t)} testID={testID ? `${testID}-find` : undefined}>
        <Text style={r.in2BT}>{label}</Text>
      </Pressable>
    </View>
  );
}

function Chip({ icon, label, fit, keep }: { icon?: React.ReactNode; label: string; fit?: boolean; keep?: boolean }) {
  return (
    <Pressable
      style={[r.chip2, fit ? { flexGrow: 0 } : { flexGrow: 1 }, keep && { flexShrink: 0, paddingHorizontal: 12 }]}
    >
      {icon}
      <Text style={r.chip2T} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function Pill({ label, onPress }: { label: string; onPress?: () => void }) {
  return (
    <Pressable style={r.pill} onPress={onPress}>
      <Text style={r.pillText}>{label}</Text>
    </Pressable>
  );
}

/** 검색 결과 목록 (탭해서 고르기) + 입력한 이름 그대로 쓰기 */
function Hits({
  hits,
  onPick,
  none,
  typed,
  useTyped,
}: {
  hits: FoundPlace[];
  onPick: (p: { name: string; addr?: string; lat?: number; lng?: number }) => void;
  none: string;
  typed?: string;
  useTyped?: (q: string) => string;
}) {
  return (
    <View style={r.hits} testID="hits">
      {hits.length === 0 ? <Text style={r.hitNone}>{none}</Text> : null}
      {hits.slice(0, 5).map((h, i) => (
        <Pressable key={i} style={r.hit} onPress={() => onPick(h)} testID="hit">
          <Ionicons name="location-outline" size={16} color="#FC573F" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={r.hitN} numberOfLines={1}>
              {h.name}
            </Text>
            {h.addr ? (
              <Text style={r.hitA} numberOfLines={1}>
                {h.addr}
              </Text>
            ) : null}
          </View>
        </Pressable>
      ))}
      {typed && useTyped && typed.trim().length >= 2 ? (
        <Pressable style={r.hit} onPress={() => onPick({ name: typed.trim() })} testID="hit-typed">
          <Ionicons name="create-outline" size={16} color="#7a8794" />
          <Text style={[r.hitN, { color: '#5b6876' }]} numberOfLines={1}>
            {useTyped(typed.trim())}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * 시각·머무는 시간을 손으로 맞추는 작은 창 (민 2026-12-16).
 * 숫자만 넣어도 돼요 (1830 → 18:30, 130 → 1:30). − / + 는 5분씩.
 */
function TimePop({
  title,
  value,
  min,
  max,
  dur,
  onDone,
  onClose,
}: {
  title: string;
  value: number;
  min: number;
  max: number;
  /** 머무는 시간 (시간:분) — 아니면 시각 */
  dur?: boolean;
  onDone: (v: number) => void;
  onClose: () => void;
}) {
  const { tx } = useI18n();
  const [v, setV] = useState(value);
  const show = (m: number) =>
    `${dur ? Math.floor(m / 60) : String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const [t, setT] = useState(show(value));
  const clamp = (m: number) => Math.min(max, Math.max(min, m));
  const bump = (d: number) => {
    const n = clamp(v + d);
    setV(n);
    setT(show(n));
  };
  const typed = (x: string) => {
    const keep = x.replace(/[^\d:]/g, '').slice(0, 5);
    setT(keep);
    const d = keep.replace(/\D/g, '');
    if (d.length < 3) return;
    const h = Number(d.slice(0, d.length - 2));
    const m = Number(d.slice(-2));
    if (m <= 59) setV(clamp(h * 60 + m));
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={r.popDim} onPress={onClose}>
        <Pressable style={r.pop} onPress={() => {}}>
          <Text style={r.popH}>{title}</Text>
          <View style={r.popRow}>
            <Pressable style={r.popStep} onPress={() => bump(-5)} testID="pop-minus">
              <Ionicons name="remove" size={22} color={NAVY} />
            </Pressable>
            <TextInput
              style={r.popIn}
              value={t}
              onChangeText={typed}
              onBlur={() => setT(show(v))}
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              selectTextOnFocus
              testID="pop-input"
            />
            <Pressable style={r.popStep} onPress={() => bump(5)} testID="pop-plus">
              <Ionicons name="add" size={22} color={NAVY} />
            </Pressable>
          </View>
          {dur ? <Text style={r.popS}>{tx('時間:分', '시간:분')}</Text> : null}
          <View style={r.popRow}>
            <Pressable style={[r.fBtn, r.fBtnGhost]} onPress={onClose}>
              <Text style={[r.fBtnT, { color: NAVY }]}>{tx('やめる', '취소')}</Text>
            </Pressable>
            <Pressable
              style={r.fBtn}
              onPress={() => {
                onDone(v);
                onClose();
              }}
              testID="pop-ok"
            >
              <Text style={r.fBtnT}>{tx('決定', '확인')}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** 체크인·체크아웃 시각 칩 + 맨 오른쪽 '직접' (누르면 시각을 직접 입력 · 민 2026-12-16) */
function TimeChips({
  label,
  opts,
  val,
  onPick,
}: {
  label: string;
  opts: number[];
  val: number;
  onPick: (v: number) => void;
}) {
  const { tx } = useI18n();
  const custom = !opts.includes(val);
  const [open, setOpen] = useState(false);
  const [t, setT] = useState('');
  // 숫자만 넣어도 돼요: 1430 → 14:30, 930 → 09:30
  const parse = (x: string): number | null => {
    const d = x.replace(/\D/g, '');
    if (d.length < 3) return null;
    const h = Number(d.slice(0, d.length - 2));
    const m = Number(d.slice(-2));
    return h <= 23 && m <= 59 ? h * 60 + m : null;
  };
  const v = parse(t);
  const done = () => {
    if (v === null) return;
    onPick(v);
    setOpen(false);
  };
  return (
    <>
      <View style={[r.fRow, { alignItems: 'center', paddingHorizontal: 12 }]}>
        <Text style={r.fLab}>{label}</Text>
        {opts.map((o) => (
          <Pressable key={o} style={[r.tChip, val === o && r.tChipOn]} onPress={() => onPick(o)}>
            <Text style={[r.tChipT, val === o && r.tChipTOn]}>{fmtHM(o)}</Text>
          </Pressable>
        ))}
        <Pressable
          style={[r.tChip, custom && r.tChipOn, open && !custom && r.tChipSoft]}
          onPress={() => {
            setT(custom ? fmtHM(val) : '');
            setOpen((x) => !x);
          }}
          testID={`time-custom-${label}`}
        >
          <Text style={[r.tChipT, custom && r.tChipTOn]}>
            {custom ? `${tx('手入力', '직접')} ${fmtHM(val)}` : tx('手入力', '직접')}
          </Text>
        </Pressable>
      </View>
      {open ? (
        <View style={[r.in2, { alignItems: 'center' }]}>
          <View style={r.in2L}>
            <Ionicons name="time-outline" size={18} color="#7a8794" />
            <TextInput
              style={r.in2I}
              value={t}
              onChangeText={(x) => {
                // 숫자 4개면 가운데에 : 를 넣어 보여 줘요
                const d = x.replace(/[^\d:]/g, '').slice(0, 5);
                setT(/^\d{4}$/.test(d) ? `${d.slice(0, 2)}:${d.slice(2)}` : d);
              }}
              placeholder={tx('例: 14:30', '예: 14:30')}
              placeholderTextColor="#9aa3ad"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              autoFocus
              onSubmitEditing={done}
              testID={`time-input-${label}`}
            />
          </View>
          <Pressable style={[r.in2B, v === null && { opacity: 0.4 }]} disabled={v === null} onPress={done}>
            <Text style={r.in2BT}>{tx('決定', '확인')}</Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );
}

function Res({ title, sub, fixed }: { title: string; sub: string; fixed?: boolean }) {
  return (
    <View style={[r.res, fixed && r.resFx]}>
      <Text style={r.resT}>{title}</Text>
      <Text style={[r.resS, fixed && { color: '#5d4a94' }]}>{sub}</Text>
    </View>
  );
}

function Find({ ph, value, onFind, label }: { ph: string; value: string; onFind: () => void; label: string }) {
  const [t, setT] = useState(value);
  useEffect(() => setT(value), [value]);
  return (
    <View style={r.in}>
      <TextInput style={r.input} placeholder={ph} placeholderTextColor="#9aa3ad" value={t} onChangeText={setT} />
      <Pressable style={r.findBtn} onPress={onFind}>
        <Text style={r.findText}>{label}</Text>
      </Pressable>
    </View>
  );
}

const HEAD: Record<number, [Localized, Localized]> = {
  1: [
    L('旅行する都市をすべて選んでください', '여행하는 도시를 모두 골라 주세요'),
    L('選んだ都市は、次の画面で日ごとに分けます。', '고른 도시는 다음 화면에서 날짜마다 나눠요.'),
  ],
  2: [
    L('旅行の日程を選んでください', '여행 날짜를 골라 주세요'),
    L(
      '到着する日と帰る日をタップしてください。日帰りは同じ日を2回タップします。',
      '도착하는 날과 떠나는 날을 눌러 주세요. 당일치기는 같은 날을 두 번 눌러요.',
    ),
  ],
  // 2단계 뒤쪽: 날짜마다 도시
  20: [
    L('日ごとに泊まる都市を選んでください', '날짜마다 머무는 도시를 골라 주세요'),
    L(
      '最初に選んだ都市が入国都市、最後に選んだ都市が出国都市になります。',
      '처음 고른 도시가 입국 도시, 마지막에 고른 도시가 출국 도시가 돼요.',
    ),
  ],
  3: [
    L('どこに泊まりますか？', '어디서 자요?'),
    L('夜ごとに宿を検索すると、場所が旅程に入ります。', '밤마다 숙소를 검색하면 위치가 스택에 들어가요.'),
  ],
  4: [
    L('どんな旅が好き？', '어떤 여행 좋아하세요?'),
    L(
      'いくつか選ぶだけで、空き時間を好みに合わせて埋めます。',
      '몇 가지만 골라 주시면 빈 시간을 취향대로 채워 드릴게요.',
    ),
  ],
  5: [
    L('旅のブロックができました', '여행 스택이 생겼어요'),
    L(
      '外せない予定だけ先に置きました。空き時間は好みに合わせて、私たちにおまかせください。',
      '꼭 지킬 일정만 먼저 놓았어요. 빈 시간은 취향대로, 저희에게 맡겨 주세요.',
    ),
  ],
};

/**
 * 첫 실행 온보딩 (민 2026-12-17): 1 도시 → 2 날짜 · 날짜마다 도시(비행기표 사진) → 3 밤마다 숙소·꼭 지킬 일정 → 4 여행 취향 → 5 스택 확인.
 * 모든 단계는 건너뛸 수 있어요. 시간·편명은 샘플.
 */
export function Onboarding({ onDone }: { onDone: (ids: string[], setup: TripSetup) => void }) {
  const { tx, pick, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(1);
  const [toast, setToast] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [ob, setOb] = useState<OB>({ d0: 21, d1: 22, pick: 1, days: [], hotels: [], fx: [] });
  /** 2단계: 0 달력 · 1 날짜마다 도시 (화면이 위로 올라가요) */
  const [dp, setDp] = useState<0 | 1>(0);
  /** 2단계 안에서 다음을 누르면 화면이 위로 슈르륵 올라가고 아래 내용이 올라와요 (민 2026-12-17) */
  const { height: winH } = useWindowDimensions();
  const pg = useRef(new Animated.Value(0)).current;
  const sliding = useRef(false);
  const slideTo = (next: 0 | 1) => {
    if (sliding.current) return;
    sliding.current = true;
    const dir = next === 1 ? -1 : 1;
    Animated.timing(pg, { toValue: dir, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(
      () => {
        setDp(next);
        pg.setValue(-dir);
        Animated.timing(pg, {
          toValue: 0,
          duration: 480,
          easing: Easing.bezier(0.2, 0.9, 0.3, 1),
          useNativeDriver: true,
        }).start(() => {
          sliding.current = false;
        });
      },
    );
  };
  const pgMove = (dist: number) => ({
    opacity: pg.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
    transform: [{ translateY: pg.interpolate({ inputRange: [-1, 0, 1], outputRange: [-dist, 0, dist] }) }],
  });
  /** 비행기 시간 직접 넣기 칸 열기 (사진 인식이 안 되는 폰에서도 넣을 수 있게) */
  const [fMan, setFMan] = useState(false);
  /** 직접 넣기에서 공항 바꾸기 칩을 연 칸 */
  const [apMore, setApMore] = useState<'' | 'fin' | 'fout'>('');
  /** 3단계: 검색 중인 밤 · 모든 밤 같은 숙소 */
  const [hAt, setHAt] = useState(-1);
  const [sameAll, setSameAll] = useState(false);
  // 3단계: 사진·e티켓 인식 상태 ('' | 'read' 읽는 중 | 'done' 읽음, 확인 필요)
  const [ocr, setOcr] = useState<'' | 'read' | 'done' | 'hread' | 'hdone'>('');
  /** 사진에서 읽은 항공편이 이미 채운 칸과 다를 때: 바로 덮어쓰지 않고 물어봐요 (민 2026-12-16) */
  const [tAsk, setTAsk] = useState<Partial<OB> | null>(null);
  // 4단계: 숙소 검색 · 꼭 지킬 일정 추가 폼
  const [hHits, setHHits] = useState<FoundPlace[] | null>(null);
  const [hText, setHText] = useState('');
  const [busy, setBusy] = useState<'' | 'h' | 'f'>('');
  const [fOpen, setFOpen] = useState(false);
  const [fName, setFName] = useState('');
  const [fPlace, setFPlace] = useState<{ name: string; addr?: string; lat?: number; lng?: number } | null>(null);
  const [fHits, setFHits] = useState<FoundPlace[] | null>(null);
  const [fDay, setFDay] = useState(0);
  const [fAt, setFAt] = useState(hm('18:00'));
  const [fDur, setFDur] = useState(60);
  /** 꼭 지킬 일정: 시각 · 머무는 시간 손으로 맞추는 창 */
  const [fPop, setFPop] = useState<'' | 'at' | 'dur'>('');
  /** 고치는 중인 꼭 지킬 일정 id */
  const [fEdit, setFEdit] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const bar = useRef(new Animated.Value(20)).current;
  const [taste, setTaste] = useTaste();
  // 5단계에서 하나라도 눌렀는지 (기본값만으로는 안 쳐요) · 안 눌렀으면 6단계에서 "아직 취향을 몰라요" 팝업
  const [touched, setTouched] = useState(false);
  const [tastePop, setTastePop] = useState(false);
  useEffect(() => {
    Animated.timing(bar, {
      toValue: Math.min(100, step === 2 && dp === 1 ? 37 : step * 25),
      duration: 400,
      useNativeDriver: false,
    }).start();
    scroll.current?.scrollTo({ y: 0, animated: false });
    setToast('');
  }, [step, dp, bar]);
  // 도시를 고르고 다음 단계로 넘어가면 그 도시 장소 자료를 미리 받아 둬요 (고른 도시만 · 서버에서)
  useEffect(() => {
    if (step === 2 && sel.length) ensureCities(sel);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toast]);
  // 지역 여러 곳 (민 2026-12-15 다시 복수 선택): 고른 순서대로 이어서 일정
  const toggle = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const regions = useRegions();
  const rcHead = useRC<{ title?: Txt; sub?: Txt }>('region.head');
  const rcSoon = useRC<Txt>('region.soon_line');
  const names = sel.map((id) => pick(regionName(regions, id)));
  const up = (p: Partial<OB>) => setOb((o) => ({ ...o, ...p }));
  // 4단계 숙소 · 꼭 지킬 일정: 입력하는 대로 후보를 보여 줘요 (한 글자부터)
  useLiveSearch(hText, step === 3 && hAt >= 0 && !ob.hotels[hAt], 'hotel', setHHits, (b) =>
    setBusy((x) => (b ? 'h' : x === 'h' ? '' : x)),
  );
  useLiveSearch(fName, step === 3 && fOpen && !fPlace, 'any', setFHits, (b) =>
    setBusy((x) => (b ? 'f' : x === 'f' ? '' : x)),
  );
  const nights = ob.d1 - ob.d0;
  const ja = lang === 'ja';
  // 날짜마다 도시 (도시가 하나면 그 도시로 미리 채워 둬요)
  const dayC = (k: number) => ob.days[k] ?? (sel.length === 1 ? [sel[0]] : []);
  const allDays = Array.from({ length: nights + 1 }, (_, k) => dayC(k));
  const entryC = allDays[0][0];
  const exitC = allDays[nights][allDays[nights].length - 1];
  const cityNm = (id?: string) => (id ? pick(regionName(regions, id)) : '');
  const tripIds = [...new Set(allDays.flat())];
  const route = (tripIds.length ? tripIds : sel).map(cityNm).join(' → ') || tx('大邱', '대구');
  const hotelAt = (k: number) => (k >= nights ? undefined : sameAll ? ob.hotels[0] : ob.hotels[k]);
  const setupOut = (): TripSetup => {
    const hs = Array.from({ length: nights }, (_, k) => hotelAt(k) ?? null);
    // 날짜 (12월 기준 · 31일을 넘으면 1월로)
    const dates = Array.from({ length: nights + 1 }, (_, k) => {
      const d = ob.d0 + k;
      return d > 31 ? `1.${d - 31}` : `12.${d}`;
    });
    return {
      hotel: hs.find((h) => h) ?? undefined,
      hotels: hs,
      days: allDays,
      dates,
      fixed: ob.fx,
      fin: ob.fin,
      fout: ob.fout,
    };
  };
  const finish = () => onDone(tripIds.length ? tripIds : sel, setupOut());

  let body: React.ReactNode[] = [];
  let summary = '';
  let goLabel = '';
  let goOff = false;

  if (step === 1) {
    body = regions.map((g) => {
      const k = sel.indexOf(g.id);
      const on = k >= 0;
      if (g.soon)
        return (
          // 곧 추가될 지역 (민 2026-12-15 대전): 회색, 눌러도 안 골라지고 안내만
          <Pressable
            key={g.id}
            onPress={() =>
              setToast(
                tx(
                  `${pick(g.name)}はまもなく追加・少々お待ちください`,
                  `${pick(g.name)}은 곧 추가돼요 · 조금만 기다려 주세요`,
                ),
              )
            }
            style={[r.card, r.cardSoon]}
            accessibilityState={{ disabled: true }}
            testID={`region-${g.id}`}
          >
            {g.img || REGION_ART[g.id] ? <RegionArt id={g.id} img={g.img} dim /> : <SoonArt />}
            <Text style={[r.name, { color: '#8a939c' }]}>
              {pick(g.name)}
              {'  '}
              <Text style={r.kana}>{tx(g.kana, g.kana, g.name.ko)}</Text>
            </Text>
            <Text style={[r.desc, { color: '#8a939c' }]} numberOfLines={1}>
              {pick(g.d1)}
            </Text>
            <View style={[r.chip, r.chipSoon]}>
              <Text style={[r.chipText, { color: '#8a939c' }]}>{pick(g.chip)}</Text>
            </View>
          </Pressable>
        );
      return (
        <Pressable
          key={g.id}
          onPress={() => toggle(g.id)}
          style={({ pressed }) => [r.card, pressed && { transform: [{ scale: 0.98 }] }]}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: on }}
          testID={`region-${g.id}`}
        >
          {/* 지역 그림 (민 2026-12-15 v2): 오른쪽 56%만, 왼쪽은 크게 둥근 곡선으로 잘라요. 글씨 쪽엔 그라데이션 없음 */}
          {g.img || REGION_ART[g.id] ? <RegionArt id={g.id} img={g.img} /> : <SoonArt />}
          {/* 고른 카드만 2px 코랄 테두리 + 고른 순서 번호 */}
          {on ? <View style={r.ring} pointerEvents="none" /> : null}
          <Badge n={k + 1} on={on} color="#FC573F" />
          <Text style={r.name}>
            {pick(g.name)}
            {'  '}
            <Text style={r.kana}>{tx(g.kana, g.kana, g.name.ko)}</Text>
          </Text>
          <Text style={r.desc} numberOfLines={1}>
            {pick(g.d1)}
          </Text>
          <View style={[r.chip, g.id === 'gyeongju' ? r.chipNavy : r.chipCoral]}>
            <Text style={[r.chipText, { color: g.id === 'gyeongju' ? NAVY : '#e5533d' }]}>{pick(g.chip)}</Text>
          </View>
        </Pressable>
      );
    });
    body.push(
      <View key="soon" style={r.soonRow}>
        <View style={r.rule} />
        <Text style={r.soon}>
          {rcSoon ? pick(locT(rcSoon, L('', ''))) : tx('全州・済州もまもなく追加', '전주 · 제주도 곧 추가돼요')}
        </Text>
        <View style={r.rule} />
      </View>,
    );
    summary = sel.length ? names.join(' · ') : tx('都市を選んでください', '도시를 골라 주세요');
    goLabel = tx('次へ ›', '다음 ›');
    goOff = !sel.length;
  } else if (step === 2 && dp === 0) {
    // 날짜 v2 (민 2026-12-15): 흰 달력 카드, 일요일 빨강·토요일 파랑, 시작·끝 코랄 원 + 사이 연한 띠
    const W = tx('日月火水木金土', '일월화수목금토');
    const wd = (d: number) => W[(d + 1) % 7];
    const days: React.ReactNode[] = [];
    for (let i = 0; i < 2; i++) days.push(<View key={`e${i}`} style={r.dayCell} />);
    for (let d = 1; d <= 31; d++) {
      const col = (d + 1) % 7;
      const inR = d >= ob.d0 && d <= ob.d1;
      const st = d === ob.d0;
      const en = d === ob.d1;
      const ed = st || en;
      const past = d < 15;
      const one = ob.d0 === ob.d1;
      days.push(
        <Pressable
          key={d}
          disabled={past}
          style={r.dayCell}
          onPress={() =>
            setOb((o) =>
              o.pick === 1
                ? { ...o, d0: d, d1: d, pick: 0 }
                : d < o.d0
                  ? { ...o, d0: d, d1: o.d0, pick: 1 }
                  : { ...o, d1: d, pick: 1 },
            )
          }
        >
          {inR && !one ? (
            <View
              style={[
                r.band,
                st && { left: '50%' },
                en && { right: '50%' },
                !ed && col === 0 && { borderTopLeftRadius: 20, borderBottomLeftRadius: 20 },
                !ed && col === 6 && { borderTopRightRadius: 20, borderBottomRightRadius: 20 },
              ]}
            />
          ) : null}
          {ed ? <View style={r.dayEd} /> : null}
          <Text style={[r.dayText, past && r.dayPast, ed && { color: '#fff' }]}>{d}</Text>
        </Pressable>,
      );
    }
    body = [
      <View key="cal" style={r.cal}>
        <View style={r.mh2}>
          <View style={r.mBtn}>
            <Text style={r.mBtnText}>‹</Text>
          </View>
          <Text style={r.mTitle}>{tx('2026年12月', '2026년 12월')}</Text>
          <View style={r.mBtn}>
            <Text style={r.mBtnText}>›</Text>
          </View>
        </View>
        <View style={r.grid}>
          {W.split('').map((w, i) => (
            <Text key={w} style={[r.dayCell, r.wk, i === 0 && { color: '#e5533d' }, i === 6 && { color: '#2f6fd0' }]}>
              {w}
            </Text>
          ))}
          {days}
        </View>
      </View>,
      <View key="n" style={r.note2}>
        <Ionicons name="calendar-outline" size={18} color="#e5533d" />
        <Text style={r.note2Text}>
          {tx(
            '日帰りは同じ日を2回タップ。帰国便に合わせて最終日は空港から逆算します。',
            '당일치기는 같은 날을 두 번 눌러요. 마지막 날은 출국 시간에서 거꾸로 계산해요.',
          )}
        </Text>
      </View>,
      <View key="sum" style={r.sumPill}>
        <Ionicons name="airplane" size={20} color="#FC573F" />
        <Text style={r.sumText}>
          <Text style={{ fontWeight: '900' }}>12.{ob.d0}</Text>
          <Text style={r.sumSmall}> ({wd(ob.d0)})</Text>
          {nights ? '  ~  ' : ''}
          {nights ? <Text style={{ fontWeight: '900' }}>12.{ob.d1}</Text> : null}
          {nights ? <Text style={r.sumSmall}> ({wd(ob.d1)})</Text> : null}
          {'  ·'}
        </Text>
        <Text style={r.sumChip}>
          {nights ? tx(`${nights}泊${nights + 1}日`, `${nights}박 ${nights + 1}일`) : tx('日帰り', '당일치기')}
        </Text>
      </View>,
    ];
    summary = '';
    goLabel = tx('次へ ›', '다음 ›');
  } else if (step === 2) {
    // 2단계 뒤쪽 (민 2026-12-17): 화면이 위로 올라가 날짜마다 도시 고르기 + 비행기표 사진 인식
    const W = tx('日月火水木金土', '일월화수목금토');
    const wd = (d: number) => W[(d + 1) % 7];
    const def = (k: 'fin' | 'fout'): SetupFlight =>
      ob[k] ?? {
        no: '',
        airport: CITY_AP[k === 'fin' ? entryC : exitC] ?? 'TAE',
        at: k === 'fin' ? hm('11:05') : hm('18:30'),
      };
    const set = (k: 'fin' | 'fout', p: Partial<SetupFlight>) => up({ [k]: { ...def(k), ...p } });
    const readTicket = async () => {
      if (!ocrSupported)
        return setToast(
          tx(
            '写真の読み取りは次のアプリ版で使えます・いまは手入力してください',
            '사진 인식은 다음 앱 버전에서 돼요 · 지금은 직접 입력해 주세요',
          ),
        );
      const f = await pickFile();
      if (!f) return;
      setOcr('read');
      try {
        const { inb, out } = pickInOut(parseFlights(await readText(f, ['eng', 'jpn', 'kor'])));
        const m = (x?: string) => (x ? hm(x) : undefined);
        const p: Partial<OB> = {};
        if (inb && (inb.arr || inb.to))
          p.fin = {
            no: inb.no,
            airport: inb.to && KOREA_AIRPORTS.has(inb.to) ? inb.to : def('fin').airport,
            at: m(inb.arr) ?? def('fin').at,
          };
        if (out && (out.dep || out.from))
          p.fout = {
            no: out.no,
            airport: out.from && KOREA_AIRPORTS.has(out.from) ? out.from : def('fout').airport,
            at: m(out.dep) ?? def('fout').at,
          };
        if (!p.fin && !p.fout) {
          setOcr('');
          return setToast(tx('読み取れませんでした・手入力してください', '읽지 못했어요 · 직접 입력해 주세요'));
        }
        // 빈 칸(또는 같은 내용)은 바로 채우고, 이미 다른 항공편이 들어 있는 칸은 물어봐요
        const same = (a: SetupFlight, b: SetupFlight) => a.no === b.no && a.airport === b.airport && a.at === b.at;
        const fresh: Partial<OB> = {};
        const clash: Partial<OB> = {};
        for (const k of ['fin', 'fout'] as const) {
          const nv = p[k];
          if (!nv) continue;
          const cur = ob[k];
          if (cur && !same(cur, nv)) clash[k] = nv;
          else fresh[k] = nv;
        }
        // 비행기표 공항으로 첫날·마지막 날 도시를 비어 있으면 채워요 (민 2026-12-17)
        const dz = Array.from({ length: nights + 1 }, (_, i) => [...dayC(i)]);
        const cIn = p.fin ? AP_CITY[p.fin.airport] : undefined;
        const cOut = p.fout ? AP_CITY[p.fout.airport] : undefined;
        if (cIn && sel.includes(cIn) && !dz[0].length) dz[0] = [cIn];
        if (cOut && sel.includes(cOut) && !dz[nights].length) dz[nights] = [cOut];
        up({ ...fresh, days: dz });
        setTAsk(clash.fin || clash.fout ? clash : null);
        setOcr('done');
      } catch {
        setOcr('');
        setToast(tx('読み取れませんでした・手入力してください', '읽지 못했어요 · 직접 입력해 주세요'));
      }
    };
    const flight = (k: 'fin' | 'fout') => {
      const arr = k === 'fin';
      const d = arr ? ob.d0 : ob.d1;
      const v = def(k);
      const on = !!ob[k];
      return (
        <FCard
          key={k}
          art={OB_ART.air}
          artAr={372 / 88}
          head={
            <>
              <Ionicons
                name="airplane"
                size={20}
                color="#2f6fd0"
                style={{ transform: [{ rotate: arr ? '-30deg' : '30deg' }] }}
              />
              <Text style={r.fhT}>
                {arr ? tx('到着', '도착') : tx('出国', '출국')}
                <Text style={r.fhS}>{` · 12.${d} (${wd(d)})`}</Text>
              </Text>
            </>
          }
        >
          {/* 공항은 입국·출국 도시에 맞춰 미리 골라 둬요. 시각만 넣으면 돼요 (민 2026-12-17) */}
          <View style={[r.fRow, { alignItems: 'center' }]}>
            <Text style={r.fLab}>{tx('空港', '공항')}</Text>
            <Text style={r.apFixed} testID={`${k}-airport`}>
              {tx(`${airportName(v.airport).ja}空港`, `${airportName(v.airport).ko}공항`)}
            </Text>
            {apMore !== k ? (
              <Pressable onPress={() => setApMore(k)} hitSlop={6} testID={`${k}-airport-change`}>
                <Text style={r.apChg}>{tx('変更', '바꾸기')}</Text>
              </Pressable>
            ) : null}
          </View>
          {apMore === k ? (
            <View style={[r.fRow, { alignItems: 'center' }]}>
              {AIRPORTS.map((a) => (
                <Pressable
                  key={a.code}
                  style={[r.tChip, v.airport === a.code && r.tChipOn]}
                  onPress={() => {
                    set(k, { airport: a.code });
                    setApMore('');
                  }}
                >
                  <Text style={[r.tChipT, v.airport === a.code && r.tChipTOn]}>{tx(a.ja, a.ko)}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={[r.fRow, { alignItems: 'center' }]}>
            <Text style={r.fLab}>{arr ? tx('到着時刻', '도착 시각') : tx('出発時刻', '출발 시각')}</Text>
            <Pressable style={r.step} onPress={() => set(k, { at: Math.max(0, v.at - 30) })}>
              <Ionicons name="remove" size={18} color={NAVY} />
            </Pressable>
            <Text style={[r.stepT, !on && { color: '#9aa3ad' }]} testID={`${k}-time`}>
              {fmtHM(v.at)}
            </Text>
            <Pressable
              style={r.step}
              onPress={() => set(k, { at: Math.min(hm('23:55'), v.at + 30) })}
              testID={`${k}-plus`}
            >
              <Ionicons name="add" size={18} color={NAVY} />
            </Pressable>
            <Pressable style={r.step} onPress={() => set(k, { at: Math.min(hm('23:55'), v.at + 5) })}>
              <Text style={r.stepS}>+5</Text>
            </Pressable>
          </View>
          {on ? (
            <Res
              title={
                arr
                  ? tx(
                      `✈ ${v.no ? `${v.no}・` : ''}${airportName(v.airport).ja} ${fmtHM(v.at)}着`,
                      `✈ ${v.no ? `${v.no} · ` : ''}${airportName(v.airport).ko} ${fmtHM(v.at)} 도착`,
                    )
                  : tx(
                      `✈ ${v.no ? `${v.no}・` : ''}${airportName(v.airport).ja} ${fmtHM(v.at)}発`,
                      `✈ ${v.no ? `${v.no} · ` : ''}${airportName(v.airport).ko} ${fmtHM(v.at)} 출발`,
                    )
              }
              sub={
                arr
                  ? tx(
                      `入国審査・荷物・SIM/両替 → ${fmtHM(v.at + ARRIVAL_BUFFER)} 空港出発にしました`,
                      `입국 심사·짐·유심/환전 → ${fmtHM(v.at + ARRIVAL_BUFFER)} 공항 출발로 잡았어요`,
                    )
                  : tx(
                      `2時間前の${fmtHM(v.at - DEPART_BEFORE)}までに空港へ・最終日はここから逆算`,
                      `2시간 전 ${fmtHM(v.at - DEPART_BEFORE)}까지 공항 도착 · 마지막 날은 여기서 거꾸로 계산`,
                    )
              }
            />
          ) : null}
        </FCard>
      );
    };
    // 날짜마다 도시 고르기 (민 2026-12-17): 고른 도시가 날짜마다 칩으로 떠요. 다시 누르면 취소
    const toggleDay = (k: number, c: string) => {
      const dz = Array.from({ length: nights + 1 }, (_, i) => [...dayC(i)]);
      dz[k] = dz[k].includes(c) ? dz[k].filter((x) => x !== c) : [...dz[k], c];
      up({ days: dz });
    };
    const flLine = (k: 'fin' | 'fout') => {
      const f = ob[k];
      if (!f) return null;
      const a = airportName(f.airport);
      return (
        <View style={r.flLine} testID={`${k}-line`}>
          <Ionicons
            name="airplane"
            size={15}
            color="#1f4f8f"
            style={{ transform: [{ rotate: k === 'fin' ? '-30deg' : '30deg' }] }}
          />
          <Text style={r.flLineT}>
            {k === 'fin'
              ? tx(`${fmtHM(f.at)} ${a.ja}空港 到着`, `${fmtHM(f.at)} ${a.ko}공항 도착`)
              : tx(`${fmtHM(f.at)} ${a.ja}空港 出発`, `${fmtHM(f.at)} ${a.ko}공항 출발`)}
            {f.no ? <Text style={r.flLineS}>{`  ${f.no}`}</Text> : null}
          </Text>
        </View>
      );
    };
    const dayRows = allDays.map((cs, k) => {
      const d = ob.d0 + k;
      return (
        <View key={`d${k}`} style={r.dRow} testID={`day-${k}`}>
          <Text style={r.dLab}>
            {tx(`${k + 1}日目`, `${k + 1}일차`)}
            <Text style={r.dLabS}>{`  12.${d} (${wd(d)})`}</Text>
          </Text>
          <View style={[r.dChips, (k === 0 || k === nights) && cs.length > 0 && r.dChipsB]}>
            {sel.map((c) => {
              const on = cs.includes(c);
              const isIn = on && k === 0 && c === entryC;
              const isOut = on && k === nights && c === exitC;
              return (
                <Pressable
                  key={c}
                  onPress={() => toggleDay(k, c)}
                  style={[r.cChip, on && r.cChipOn]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  testID={`day-${k}-${c}`}
                >
                  <Text style={[r.cChipT, on && r.cChipTOn]}>{cityNm(c)}</Text>
                  {isIn ? <Bubble t={tx('入国都市', '입국 도시')} /> : null}
                  {isOut && !isIn ? <Bubble t={tx('出国都市', '출국 도시')} out /> : null}
                  {isOut && isIn ? <Bubble t={tx('入国・出国', '입국·출국')} out /> : null}
                </Pressable>
              );
            })}
          </View>
          {k === 0 ? flLine('fin') : null}
          {k === nights ? flLine('fout') : null}
        </View>
      );
    });
    body = [
      <Pressable key="bar" style={r.sumPill} onPress={() => slideTo(0)} testID="date-change">
        <Ionicons name="airplane" size={18} color="#FC573F" />
        <Text style={r.sumText}>
          <Text style={{ fontWeight: '900' }}>12.{ob.d0}</Text>
          <Text style={r.sumSmall}> ({wd(ob.d0)})</Text>
          {nights ? '  ~  ' : ''}
          {nights ? <Text style={{ fontWeight: '900' }}>12.{ob.d1}</Text> : null}
          {nights ? <Text style={r.sumSmall}> ({wd(ob.d1)})</Text> : null}
        </Text>
        <Text style={r.sumChip}>
          {nights ? tx(`${nights}泊${nights + 1}日`, `${nights}박 ${nights + 1}일`) : tx('日帰り', '당일치기')}
        </Text>
        <Text style={r.dChg}>{tx('変える', '바꾸기')}</Text>
      </Pressable>,
      <Pressable key="ocr" style={r.ocrBtn} onPress={readTicket} disabled={ocr === 'read'} testID="ticket-read">
        <View style={r.ocrIc}>
          <Ionicons name={ocr === 'read' ? 'hourglass-outline' : 'scan-outline'} size={20} color="#FC573F" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={r.ocrT}>
            {ocr === 'read' ? tx('読み取り中…', '읽는 중…') : tx('航空券の写真をアップ', '비행기표 사진 올리기')}
          </Text>
          <Text style={r.ocrS}>
            {ocr === 'read'
              ? tx('はじめてのときは10秒ほどかかります', '처음엔 10초쯤 걸려요')
              : tx('日付に合わせて到着・出発の時間が出ます', '날짜에 맞춰 도착·출발 시간이 나와요')}
          </Text>
        </View>
        {ocr === 'read' ? null : <Ionicons name="chevron-forward" size={18} color="#aab4c0" />}
      </Pressable>,
      tAsk ? (
        <View key="ask" style={r.tAsk} testID="ticket-ask">
          {(['fin', 'fout'] as const).map((k) => {
            const nv = tAsk[k];
            const cur = ob[k];
            if (!nv || !cur) return null;
            const show = (f: SetupFlight) => `${f.no ? `${f.no} · ` : ''}${fmtHM(f.at)}`;
            return (
              <Text key={k} style={r.tAskT}>
                {k === 'fin'
                  ? tx(
                      `到着の便はもう入っています (${show(cur)})。写真の ${show(nv)} に変えますか？`,
                      `도착 항공편이 이미 들어 있어요 (${show(cur)}). 사진의 ${show(nv)}로 바꿀까요?`,
                    )
                  : tx(
                      `出国の便はもう入っています (${show(cur)})。写真の ${show(nv)} に変えますか？`,
                      `출국 항공편이 이미 들어 있어요 (${show(cur)}). 사진의 ${show(nv)}로 바꿀까요?`,
                    )}
              </Text>
            );
          })}
          <View style={r.tAskRow}>
            <Pressable style={[r.tAskBtn, r.tAskKeep]} onPress={() => setTAsk(null)} testID="ticket-keep">
              <Text style={r.tAskKeepT}>{tx('そのままにする', '그대로 두기')}</Text>
            </Pressable>
            <Pressable
              style={[r.tAskBtn, r.tAskGo]}
              onPress={() => {
                up(tAsk);
                setTAsk(null);
              }}
              testID="ticket-replace"
            >
              <Text style={r.tAskGoT}>{tx('変える', '바꾸기')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null,
      ocr === 'done' ? (
        <View key="ok" style={r.ocrOk} testID="ticket-done">
          <Ionicons name="alert-circle-outline" size={18} color="#a8730c" />
          <Text style={r.ocrOkT}>
            {tx('写真から読み取りました・合っているか確認してください', '사진에서 읽었어요 · 맞는지 확인해 주세요')}
          </Text>
        </View>
      ) : null,
      ...dayRows,
      fMan ? (
        <View key="man" style={{ gap: 12 }}>
          {flight('fin')}
          {flight('fout')}
        </View>
      ) : (
        <Pressable key="man" style={r.manLink} onPress={() => setFMan(true)} testID="flight-manual">
          <Text style={r.manLinkT}>{tx('飛行機の時間を手で入れる ›', '비행기 시간 직접 넣기 ›')}</Text>
        </Pressable>
      ),
      <View key="n" style={r.note2}>
        <Ionicons name="information-circle-outline" size={18} color="#7a8794" />
        <Text style={r.note2Text}>
          {tx(
            '選んだ都市をもう一度押すと取り消せます。1日に2都市選ぶと、その日に移動します。',
            '고른 도시를 다시 누르면 취소돼요. 하루에 두 도시를 고르면 그날 이동해요.',
          )}
        </Text>
      </View>,
    ].filter(Boolean) as React.ReactNode[];
    summary = '';
    goOff = allDays.some((x) => !x.length);
    goLabel = goOff ? tx('日ごとに都市を選んでください', '날짜마다 도시를 골라 주세요') : tx('次へ ›', '다음 ›');
  } else if (step === 3) {
    // 3단계 숙소 (민 2026-12-17): 밤마다 검색창 · '모든 밤 같은 숙소' · '다른 밤도 이 숙소로 통일'. 꼭 지킬 일정은 아래에 그대로
    const findHotel = async (q: string, k: number) => {
      if (!q.trim()) return setToast(tx('宿の名前を入れてください', '숙소 이름을 넣어 주세요'));
      setHAt(k);
      setBusy('h');
      const hits = await searchPlaces(q, 'hotel');
      setBusy('');
      setHHits(hits);
    };
    const putHotel = (k: number, h: SetupHotel | undefined) => {
      const hs = [...ob.hotels];
      hs[k] = h;
      up({ hotels: hs });
    };
    const pickHotel = (k: number, p: { name: string; addr?: string; lat?: number; lng?: number }) => {
      const old = ob.hotels[k];
      putHotel(k, { ...p, checkIn: old?.checkIn ?? hm('15:00'), checkOut: old?.checkOut ?? hm('11:00') });
      setHHits(null);
      setHText('');
      setHAt(-1);
    };
    // 숙소 예약 확인 화면 캡처로 채우기: 쓰고 있던 밤, 없으면 첫 빈 밤에 넣어요
    const readHotel = async () => {
      if (!ocrSupported)
        return setToast(
          tx(
            '写真の読み取りは次のアプリ版で使えます・いまは名前で検索してください',
            '사진 인식은 다음 앱 버전에서 돼요 · 지금은 이름으로 찾아 주세요',
          ),
        );
      const f = await pickFile();
      if (!f) return;
      setOcr('hread');
      try {
        const h = parseHotel(await readText(f, ['jpn', 'kor', 'eng']));
        if (!h.name) {
          setOcr('');
          return setToast(
            tx(
              '宿の名前を読み取れませんでした・名前で検索してください',
              '숙소 이름을 읽지 못했어요 · 이름으로 찾아 주세요',
            ),
          );
        }
        const hits = await searchPlaces(h.name, 'hotel');
        const best = hits[0];
        let k = sameAll ? 0 : hAt >= 0 && !ob.hotels[hAt] ? hAt : -1;
        if (k < 0) for (let i = 0; i < nights && k < 0; i++) if (!ob.hotels[i]) k = i;
        if (k < 0) k = 0;
        putHotel(k, {
          name: best?.name ?? h.name,
          addr: best?.addr,
          lat: best?.lat,
          lng: best?.lng,
          checkIn: h.checkIn ? hm(h.checkIn) : hm('15:00'),
          checkOut: h.checkOut ? hm(h.checkOut) : hm('11:00'),
        });
        setHHits(null);
        setOcr('hdone');
      } catch {
        setOcr('');
        setToast(tx('読み取れませんでした・名前で検索してください', '읽지 못했어요 · 이름으로 찾아 주세요'));
      }
    };
    const findFixed = async (q: string) => {
      if (!q.trim()) return;
      setBusy('f');
      const hits = await searchPlaces(q);
      setBusy('');
      setFHits(hits);
    };
    const days = Array.from({ length: nights + 1 }, (_, k) => k);
    const addFixed = () => {
      const name = (fPlace?.name ?? fName).trim();
      if (!name) return setToast(tx('予定の名前を入れてください', '일정 이름을 넣어 주세요'));
      const f: SetupFixed = {
        id: fEdit ?? `fx${Date.now().toString(36)}`,
        day: fDay,
        at: fAt,
        name,
        dur: fDur,
        addr: fPlace?.addr,
        lat: fPlace?.lat,
        lng: fPlace?.lng,
      };
      up({ fx: [...ob.fx.filter((y) => y.id !== f.id), f].sort((x, y) => x.day - y.day || x.at - y.at) });
      closeFixed();
    };
    const closeFixed = () => {
      setFOpen(false);
      setFEdit(null);
      setFName('');
      setFPlace(null);
      setFHits(null);
    };
    const editFixed = (x: SetupFixed) => {
      setFEdit(x.id);
      setFOpen(true);
      setFName(x.name);
      setFPlace(x.lat != null ? { name: x.name, addr: x.addr, lat: x.lat, lng: x.lng } : null);
      setFHits(null);
      setFDay(x.day);
      setFAt(x.at);
      setFDur(x.dur);
    };
    const durLabel = (m: number) => {
      const h = Math.floor(m / 60);
      const mm = m % 60;
      if (!h) return tx(`${mm}分`, `${mm}분`);
      return mm ? tx(`${h}時間${mm}分`, `${h}시간 ${mm}분`) : tx(`${h}時間`, `${h}시간`);
    };
    // 꼭 지킬 일정 입력 · 수정 칸 (새로 추가할 때는 아래에, 고칠 때는 그 일정 자리에)
    const fForm = (
      <View style={r.fForm} testID="fixed-form">
        {fPlace ? (
          <View style={r.res}>
            <Text style={r.resT}>{`📍 ${fPlace.name}`}</Text>
            {fPlace.addr ? <Text style={r.resS}>{fPlace.addr}</Text> : null}
            <Pressable onPress={() => setFPlace(null)} hitSlop={8} style={r.resX}>
              <Ionicons name="close" size={16} color="#7a8794" />
            </Pressable>
          </View>
        ) : (
          <>
            <Field
              icon={<Ionicons name="pencil" size={17} color="#7a8794" />}
              ph={tx('予定・場所 (例: 安芝廊コプチャン通り)', '일정·장소 (예: 안지랑 곱창골목)')}
              value={fName}
              onChange={setFName}
              onFind={findFixed}
              label={busy === 'f' ? '…' : tx('検索', '찾기')}
              testID="fixed-q"
            />
            {fHits ? (
              <Hits
                hits={fHits}
                onPick={(p) => {
                  setFPlace(p);
                  setFHits(null);
                }}
                none={tx(
                  '見つかりませんでした・名前だけで追加できます',
                  '찾지 못했어요 · 이름만으로도 추가할 수 있어요',
                )}
              />
            ) : null}
          </>
        )}
        <View style={r.fRow}>
          {days.map((k) => (
            <Pressable
              key={k}
              style={[r.tChip, fDay === k && r.tChipOn]}
              onPress={() => setFDay(k)}
              testID={`fixed-day-${k}`}
            >
              <Text style={[r.tChipT, fDay === k && r.tChipTOn]}>
                {tx(`${k + 1}日目 12/${ob.d0 + k}`, `${k + 1}일차 12.${ob.d0 + k}`)}
              </Text>
            </Pressable>
          ))}
        </View>
        {/* 시각: − / + 는 5분씩, 가운데 시각을 누르면 손으로 맞추는 창 (민 2026-12-16) */}
        <View style={[r.fRow, { alignItems: 'center' }]}>
          <Text style={r.fLab}>{tx('時間', '시간')}</Text>
          <Pressable style={r.step} onPress={() => setFAt((t) => Math.max(hm('05:00'), t - 5))} testID="fixed-minus">
            <Ionicons name="remove" size={18} color={NAVY} />
          </Pressable>
          <Pressable onPress={() => setFPop('at')} style={r.stepTap} testID="fixed-time">
            <Text style={r.stepT}>{fmtHM(fAt)}</Text>
          </Pressable>
          <Pressable style={r.step} onPress={() => setFAt((t) => Math.min(hm('23:55'), t + 5))} testID="fixed-plus">
            <Ionicons name="add" size={18} color={NAVY} />
          </Pressable>
        </View>
        {/* 머무는 시간: 지금 값(누르면 손으로) + 10분 / 30분 / 1시간 더하기 */}
        <View style={[r.fRow, { alignItems: 'center' }]}>
          <Text style={r.fLab}>{tx('滞在', '머무는 시간')}</Text>
          <Pressable style={[r.tChip, r.tChipOn]} onPress={() => setFPop('dur')} testID="fixed-dur">
            <Text style={[r.tChipT, r.tChipTOn]}>{durLabel(fDur)}</Text>
          </Pressable>
          {[10, 30, 60].map((m) => (
            <Pressable
              key={m}
              style={r.tChip}
              onPress={() => setFDur((d) => Math.min(12 * 60, d + m))}
              testID={`fixed-dur-plus-${m}`}
            >
              <Text style={r.tChipT}>{m < 60 ? tx(`+${m}分`, `+${m}분`) : tx('+1時間', '+1시간')}</Text>
            </Pressable>
          ))}
        </View>
        {fPop ? (
          <TimePop
            title={fPop === 'at' ? tx('時間', '시간') : tx('滞在', '머무는 시간')}
            value={fPop === 'at' ? fAt : fDur}
            min={fPop === 'at' ? hm('05:00') : 5}
            max={fPop === 'at' ? hm('23:55') : 12 * 60}
            dur={fPop === 'dur'}
            onDone={(v) => (fPop === 'at' ? setFAt(v) : setFDur(v))}
            onClose={() => setFPop('')}
          />
        ) : null}
        <View style={r.fRow}>
          {fEdit ? (
            <Pressable
              style={[r.fBtn, r.fBtnDel]}
              onPress={() => {
                up({ fx: ob.fx.filter((y) => y.id !== fEdit) });
                closeFixed();
              }}
              testID="fixed-del"
            >
              <Text style={[r.fBtnT, { color: '#cc3a1f' }]}>{tx('削除', '삭제')}</Text>
            </Pressable>
          ) : null}
          <Pressable style={[r.fBtn, r.fBtnGhost]} onPress={closeFixed}>
            <Text style={[r.fBtnT, { color: NAVY }]}>{tx('やめる', '취소')}</Text>
          </Pressable>
          <Pressable style={r.fBtn} onPress={addFixed} testID="fixed-add">
            <Text style={r.fBtnT}>{fEdit ? tx('保存', '저장') : tx('追加', '추가')}</Text>
          </Pressable>
        </View>
      </View>
    );
    const nightRow = (k: number) => {
      const h = ob.hotels[k];
      const d = ob.d0 + k;
      const label = sameAll
        ? tx('すべての夜', '모든 밤')
        : k === 0
          ? tx('到着日の夜', '도착일 밤')
          : tx(`${k + 1}日目の夜`, `${k + 1}일차 밤`);
      const sub = sameAll
        ? `12.${ob.d0} ~ 12.${ob.d1 - 1}`
        : `12.${d} · ${cityNm(allDays[k][allDays[k].length - 1])}`;
      const uni = !!h && Array.from({ length: nights }, (_, i) => ob.hotels[i]).every((x) => x?.name === h.name);
      return (
        <FCard
          key={`h${k}`}
          art={OB_ART.hotel}
          artAr={412 / 88}
          tall
          head={
            <>
              <View style={r.obIc}>
                <Ionicons name="bed-outline" size={19} color="#FC573F" />
              </View>
              <Text style={r.fhT}>
                {label}
                <Text style={r.fhSmall}>{`  ${sub}`}</Text>
              </Text>
            </>
          }
        >
          {h ? (
            <>
              <View style={r.res}>
                <Text style={r.resT}>{`🏨 ${h.name}`}</Text>
                {h.addr ? <Text style={r.resS}>{h.addr}</Text> : null}
                <Pressable
                  onPress={() => {
                    putHotel(k, undefined);
                    setHHits(null);
                    setOcr('');
                  }}
                  hitSlop={8}
                  style={r.resX}
                  testID={`hotel-clear-${k}`}
                >
                  <Ionicons name="close" size={16} color="#7a8794" />
                </Pressable>
              </View>
              <TimeChips
                label={tx('チェックイン', '체크인')}
                opts={CHECK_IN}
                val={h.checkIn}
                onPick={(v) => putHotel(k, { ...h, checkIn: v })}
              />
              <TimeChips
                label={tx('チェックアウト', '체크아웃')}
                opts={CHECK_OUT}
                val={h.checkOut}
                onPick={(v) => putHotel(k, { ...h, checkOut: v })}
              />
              {nights >= 2 && !sameAll ? (
                <Check
                  on={uni}
                  label={tx('ほかの夜もこの宿にそろえる', '다른 밤도 이 숙소로 통일')}
                  onPress={() =>
                    up({
                      hotels: uni
                        ? Array.from({ length: nights }, (_, i) => (i === k ? h : undefined))
                        : Array.from({ length: nights }, () => h),
                    })
                  }
                  testID={`hotel-uni-${k}`}
                />
              ) : null}
            </>
          ) : (
            <>
              <Field
                icon={<Ionicons name="search" size={18} color="#7a8794" />}
                ph={tx('宿の名前 (例: ノボテル大邱)', '숙소 이름 (예: 노보텔 대구)')}
                value={hAt === k ? hText : ''}
                onChange={(x) => {
                  setHAt(k);
                  setHText(x);
                }}
                onFind={(q) => findHotel(q, k)}
                label={busy === 'h' && hAt === k ? '…' : tx('検索', '찾기')}
                testID={`hotel-q-${k}`}
              />
              {hHits && hAt === k ? (
                <Hits
                  hits={hHits}
                  typed={hText}
                  onPick={(p) => pickHotel(k, p)}
                  none={tx('見つかりませんでした', '찾지 못했어요')}
                  useTyped={(q) => tx(`「${q}」のまま使う`, `"${q}" 그대로 쓰기`)}
                />
              ) : null}
            </>
          )}
        </FCard>
      );
    };
    body = [];
    if (!nights)
      body.push(
        <View key="dt" style={r.note2}>
          <Ionicons name="sunny-outline" size={18} color="#e5533d" />
          <Text style={r.note2Text}>
            {tx('日帰りなので宿はいりません。', '당일치기라 숙소가 필요 없어요.')}
          </Text>
        </View>,
      );
    else {
      if (nights >= 2)
        body.push(
          <View key="same" style={r.chkCard}>
            <Check
              on={sameAll}
              label={tx('すべての夜おなじ宿です', '모든 밤 같은 숙소예요')}
              onPress={() => {
                if (!sameAll && !ob.hotels[0]) {
                  const any = ob.hotels.slice(0, nights).find(Boolean);
                  if (any) putHotel(0, any);
                }
                setSameAll(!sameAll);
              }}
              testID="hotel-same"
            />
          </View>,
        );
      for (let k = 0; k < (sameAll ? 1 : nights); k++) body.push(nightRow(k));
      body.push(
        <Pressable key="hread" style={r.ocrBtn} onPress={readHotel} disabled={ocr === 'hread'} testID="hotel-read">
          <View style={[r.ocrIc, { width: 34, height: 34 }]}>
            <Ionicons name={ocr === 'hread' ? 'hourglass-outline' : 'scan-outline'} size={18} color="#FC573F" />
          </View>
          <Text style={[r.ocrT, { fontSize: 14, flex: 1 }]}>
            {ocr === 'hread'
              ? tx('読み取り中…', '읽는 중…')
              : tx('予約確認画面のスクショで入力', '예약 확인 화면 캡처로 채우기')}
          </Text>
        </Pressable>,
      );
      if (ocr === 'hdone')
        body.push(
          <View key="hdone" style={r.ocrOk}>
            <Ionicons name="alert-circle-outline" size={18} color="#a8730c" />
            <Text style={r.ocrOkT}>
              {tx(
                'スクショから読み取りました・合っているか確認してください',
                '캡처에서 읽었어요 · 맞는지 확인해 주세요',
              )}
            </Text>
          </View>,
        );
      body.push(
        <Text key="hint" style={r.hint}>
          {tx(
            '検索した宿の場所が旅程に入ります・見つからなければ名前だけでも大丈夫です',
            '검색한 숙소 위치가 스택에 들어가요 · 못 찾으면 이름만 넣어도 괜찮아요',
          )}
        </Text>,
      );
    }
    body.push(
      <FCard
        key="fx"
        art={OB_ART.ticket}
        artAr={232 / 96}
        tall
        fade={[0.55, 0.85]}
        head={
          <>
            <View style={r.obIc}>
              <Ionicons name="calendar-outline" size={19} color="#FC573F" />
            </View>
            <Text style={r.fhT}>
              {tx('外せない予定', '꼭 지킬 일정')}
              <Text style={r.fhSmall}>{`  ${tx('公演・レストラン予約・ツアー', '공연 · 식당 예약 · 투어')}`}</Text>
            </Text>
          </>
        }
      >
        {/* 추가한 일정을 누르면 그 자리에서 펼쳐져 바로 고쳐요 (민 2026-12-16) */}
        {ob.fx.map((x) =>
          x.id === fEdit ? (
            <View key={x.id}>{fForm}</View>
          ) : (
            <Pressable key={x.id} style={[r.res, r.resFx]} onPress={() => editFixed(x)} testID="fixed-item">
              <Text
                style={r.resT}
              >{`🔒 ${tx(`${x.day + 1}日目`, `${x.day + 1}일차`)} ${fmtHM(x.at)} · ${x.name}`}</Text>
              <Text style={[r.resS, { color: '#5d4a94' }]}>
                {tx(
                  `${durLabel(x.dur)}・前後の予定はこの時間に合わせます`,
                  `${durLabel(x.dur)} · 앞뒤 일정은 이 시간에 맞춰요`,
                )}
              </Text>
              <Pressable onPress={() => up({ fx: ob.fx.filter((y) => y.id !== x.id) })} hitSlop={8} style={r.resX}>
                <Ionicons name="close" size={16} color="#7a8794" />
              </Pressable>
            </Pressable>
          ),
        )}
        {fEdit ? null : fOpen ? (
          fForm
        ) : (
          <Pressable style={r.add2} onPress={() => setFOpen(true)} testID="fixed-open">
            <Text style={r.add2Text}>{tx('＋ 外せない予定を追加', '＋ 꼭 지킬 일정 추가')}</Text>
          </Pressable>
        )}
      </FCard>,
    );
    summary = '';
    const hn = Array.from({ length: nights }, (_, i) => (sameAll ? ob.hotels[0] : ob.hotels[i])).filter(Boolean).length;
    goLabel =
      hn || ob.fx.length
        ? tx('入力を終えて次へ ›', '입력 완료하고 다음 ›')
        : tx('いったんスキップして次へ ›', '일단 건너뛰고 다음 ›');
  } else if (step === 4) {
    // 5단계 여행 취향 (민 2026-12-15): 답은 바로 저장돼서 AI 추천 순서에 쓰여요
    body = tasteCards(
      taste,
      (t) => {
        setTouched(true);
        setTaste(t);
      },
      tx,
      ja,
    );
    summary = '';
    goLabel = taste.likes.length ? tx('次へ ›', '다음 ›') : tx('いったんスキップして次へ ›', '일단 건너뛰고 다음 ›');
  } else {
    const n = nights + 1;
    const likesJa = taste.likes.map((k) => LIKE_SHORT[k][0]).join('・') || 'おまかせ';
    const likesKo = taste.likes.map((k) => LIKE_SHORT[k][1]).join('·') || '무난하게';
    const moveJa = MOVE_SHORT[taste.move ?? 'transit'][0];
    const moveKo = MOVE_SHORT[taste.move ?? 'transit'][1];
    body = Array.from({ length: n }, (_, k) => {
      const first = k === 0;
      const last = k === n - 1;
      const cs0 = allDays[k] ?? [];
      // 전날 밤 머문 도시에서 아침을 시작해요 (다르면 아침 이동을 넣어요)
      const from = k > 0 ? allDays[k - 1][allDays[k - 1].length - 1] : undefined;
      const cs = from && cs0.length && cs0[0] !== from ? [from, ...cs0] : cs0;
      const rows: [string, string, string][] = [];
      if (first)
        rows.push(
          ob.fin
            ? [
                fmtHM(ob.fin.at),
                tx(
                  `${airportName(ob.fin.airport).ja}空港 到着${ob.fin.no ? ` (${ob.fin.no})` : ''}`,
                  `${airportName(ob.fin.airport).ko}공항 도착${ob.fin.no ? ` (${ob.fin.no})` : ''}`,
                ),
                '#102F5A',
              ]
            : ['11:05', tx(`${cityNm(cs[0] ?? '')}に到着・時間未定`, `${cityNm(cs[0] ?? '')} 도착 · 시간 미정`), '#102F5A'],
        );
      const prev = k > 0 ? hotelAt(k - 1) : undefined;
      const tonight = hotelAt(k);
      if (k > 0 && prev)
        rows.push([
          '09:40',
          tx(`${prev.name} チェックアウト (${fmtHM(prev.checkOut)}まで)`, `${prev.name} 체크아웃 (${fmtHM(prev.checkOut)}까지)`),
          '#2f6f9f',
        ]);
      if (first && tonight)
        rows.push(['13:10', tx(`${tonight.name}に荷物を預ける`, `${tonight.name}에 짐 맡기기`), '#2f6f9f']);
      cs.slice(1).forEach((c, i) =>
        rows.push([
          ['10:30', '14:00', '17:00'][Math.min(i + (cs.length > 2 ? 0 : 1), 2)],
          tx(`${cityNm(cs[i])} → ${cityNm(c)} 移動 (${moveJa})`, `${cityNm(cs[i])} → ${cityNm(c)} 이동 (${moveKo})`),
          '#5a6b7d',
        ]),
      );
      ob.fx.filter((f) => f.day === k).forEach((f) => rows.push([fmtHM(f.at), `🔒 ${f.name}`, '#7a5cc2']));
      if (!last && tonight) rows.push(['22:00', tx(`${tonight.name}へ`, `${tonight.name}로`), '#2f6f9f']);
      if (last)
        rows.push(
          ob.fout
            ? [
                fmtHM(ob.fout.at - DEPART_BEFORE),
                tx(
                  `${airportName(ob.fout.airport).ja}空港・${fmtHM(ob.fout.at)}発${ob.fout.no ? ` (${ob.fout.no})` : ''}`,
                  `${airportName(ob.fout.airport).ko}공항 · ${fmtHM(ob.fout.at)} 출발${ob.fout.no ? ` (${ob.fout.no})` : ''}`,
                ),
                '#102F5A',
              ]
            : ['16:30', tx(`${cityNm(cs[cs.length - 1] ?? '')}から出国・時間未定`, `${cityNm(cs[cs.length - 1] ?? '')}에서 출국 · 시간 미정`), '#102F5A'],
        );
      rows.sort((a, b) => a[0].localeCompare(b[0]));
      return (
        <View key={k} style={r.blk}>
          <Text style={r.lb}>
            {tx(
              `${k + 1}日目・12/${ob.d0 + k}・${cs.map((c) => cityNm(c)).join(' → ')}`,
              `${k + 1}일차 · 12.${ob.d0 + k} · ${cs.map((c) => cityNm(c)).join(' → ')}`,
            )}
          </Text>
          {rows.map(([tm, label, c], i) => (
            <View key={i} style={r.row}>
              <Text style={r.rowT}>{tm}</Text>
              <View style={[r.rowDot, { backgroundColor: c }]} />
              <Text style={r.rowL}>{label}</Text>
            </View>
          ))}
          <Text style={r.gap}>{tx('✨ 空き時間 約6時間・この予定は私たちにおまかせ', '✨ 빈 시간 약 6시간 · 이 일정 저희에게 맡겨 두세요')}</Text>
        </View>
      );
    });
    body.push(
      <Text key="n" style={r.note}>
        {tx(
          `${route}・外せない予定だけ先に置きました。空き時間は選んだ好み(${likesJa} · ${PACE_SHORT[taste.pace][0]}${taste.who ? ` · ${WHO_SHORT[taste.who][0]}` : ''})で埋めます。移動は${moveJa}を優先します。`,
          `${route} · 꼭 지킬 일정만 먼저 놓았어요. 빈 시간은 고른 취향(${likesKo} · ${PACE_SHORT[taste.pace][1]}${taste.who ? ` · ${WHO_SHORT[taste.who][1]}` : ''})대로 채워요. 이동은 ${moveKo} 먼저 찾아요.`,
        )}
      </Text>,
    );
    summary = tx(`空き時間 約${n * 6}時間`, `빈 시간 약 ${n * 6}시간`);
    goLabel = tx('✨ この一日、おまかせください', '✨ 이 하루, 저희에게 맡기기');
  }

  const hk = step === 2 && dp === 1 ? 20 : step;
  return (
    <View style={[StyleSheet.absoluteFill, r.wrap]} testID="region">
      <View style={[r.head, { paddingTop: insets.top > 0 ? insets.top + 44 : 52 }]}>
        {step > 1 ? (
          <Pressable
            style={[r.back, { top: insets.top > 0 ? insets.top + 4 : 10 }]}
            onPress={() => (step === 2 && dp === 1 ? slideTo(0) : setStep((x) => x - 1))}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={26} color={NAVY} />
          </Pressable>
        ) : null}
        <Text style={r.kicker}>{step < 5 ? `STEP ${step} / 4` : tx('確認', '확인')}</Text>
        <Animated.View style={pgMove(36)}>
          <Text style={r.title}>
            {pick(step === 1 && rcHead?.title ? locT(rcHead.title, HEAD[1][0]) : HEAD[hk][0])}
          </Text>
          <Text style={r.sub}>{pick(step === 1 && rcHead?.sub ? locT(rcHead.sub, HEAD[1][1]) : HEAD[hk][1])}</Text>
        </Animated.View>
        <View style={r.bar}>
          <Animated.View
            style={[r.barFill, { width: bar.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }]}
          />
        </View>
      </View>
      <Animated.View style={[{ flex: 1 }, pgMove(Math.round(winH * 0.55))]}>
        <ScrollView ref={scroll} contentContainerStyle={r.list} keyboardShouldPersistTaps="handled">
        {/* 1단계 도시 카드는 관리자 게시본을 써서, 그리다 멈추면 이전 게시본으로 되돌려요 */}
        {step === 1 ? (
          <RCBoundary name="region">
            {body.map((el, i) => (
              <Drop key={`${step}${dp}-${i}`} i={i}>
                {el}
              </Drop>
            ))}
          </RCBoundary>
        ) : (
          body.map((el, i) => (
            <Drop key={`${step}${dp}-${i}`} i={i}>
              {el}
            </Drop>
          ))
        )}
        </ScrollView>
      </Animated.View>
      {tastePop ? (
        <TastePop
          onPick={() => {
            setTastePop(false);
            setStep(4);
          }}
          onSkip={() => {
            setTastePop(false);
            finish();
          }}
        />
      ) : null}
      {toast ? (
        <View style={r.toast} pointerEvents="none">
          <Text style={r.toastText}>{toast}</Text>
        </View>
      ) : null}
      <View style={[r.foot, { paddingBottom: insets.bottom + 16 }]}>
        {summary ? <Text style={r.sel}>{summary}</Text> : null}
        <Pressable
          disabled={goOff}
          onPress={() =>
            step === 2 && dp === 0
              ? slideTo(1)
              : step < 5
                ? setStep(step + 1)
                : touched
                  ? finish()
                  : setTastePop(true)
          }
          style={({ pressed }) => [
            r.go,
            goOff
              ? r.goOff
              : {
                  boxShadow: pressed ? '0 1px 0 #c43a26' : '0 4px 0 #c43a26',
                  transform: [{ translateY: pressed ? 3 : 0 }],
                },
          ]}
          testID="region-go"
        >
          <Text style={r.goText}>{goLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** 취향을 하나도 안 고르고 채우려 할 때 (민 2026-12-15 v2: 선글라스 시바 + 과녁 그림) */
function TastePop({ onPick, onSkip }: { onPick: () => void; onSkip: () => void }) {
  const { tx } = useI18n();
  const sc = useRef(new Animated.Value(0.6)).current;
  const op = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(sc, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
      Animated.timing(op, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [sc, op]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, r.tpBg, { opacity: op }]}>
      <Animated.View style={[r.tp, { transform: [{ scale: sc }] }]} testID="taste-pop">
        <View style={r.tpArt}>
          <Image source={TASTE_POP} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          <LinearGradient
            colors={['rgba(255,255,255,0)', '#fff']}
            locations={[0.72, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        </View>
        <Text style={r.tpT}>
          {tx('まだあなたの旅の', '아직 당신의 여행 ')}
          <Text style={r.tpHl}>{tx('好み', '취향')}</Text>
          {tx('を知りません…', '을 몰라요…')}
        </Text>
        <Text style={r.tpB}>
          {tx('このままだと', '이대로면 ')}
          <Text style={{ color: NAVY, fontWeight: '900' }}>{tx('誰にでも無難な旅', '누구에게나 무난한 여행')}</Text>
          {tx('に。', '이 돼요.')}
        </Text>
        <View style={r.tpPill}>
          <Text style={r.tpB}>
            <Text style={{ color: '#e5533d', fontWeight: '900' }}>{tx('10秒だけ', '딱 10초만')}</Text>
            {tx('教えてくれたら、', ' 알려 주시면,')}
          </Text>
        </View>
        <Text style={r.tpB}>
          {tx('あなたの好みにドンピシャな旅程を作ります！', '당신만의 취향 저격 여행 일정을 만들어 드릴게요!')}
        </Text>
        <Pressable
          onPress={onPick}
          style={({ pressed }) => [
            r.tpGo,
            {
              boxShadow: pressed ? '0 1px 0 #c43a26' : '0 4px 0 #c43a26',
              transform: [{ translateY: pressed ? 3 : 0 }],
            },
          ]}
          testID="taste-pick"
        >
          <Ionicons name="sparkles" size={20} color="#fff" />
          <Text style={r.tpGoT}>{tx('好みを選びに行く', '취향 고르러 가기')}</Text>
          <Text style={[r.tpGoT, { fontSize: 22 }]}>›</Text>
        </Pressable>
        <Pressable onPress={onSkip} style={r.tpSk} testID="taste-skip">
          <Text style={r.tpSkT}>{tx('大丈夫、無難でいいです', '괜찮아요, 무난하게 갈게요')}</Text>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const r = StyleSheet.create({
  tpBg: { backgroundColor: 'rgba(16,47,90,0.42)', alignItems: 'center', justifyContent: 'center', zIndex: 20 },
  tp: {
    width: 330,
    backgroundColor: '#fff',
    borderRadius: 28,
    paddingHorizontal: 18,
    paddingBottom: 18,
    alignItems: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  tpArt: { alignSelf: 'stretch', marginHorizontal: -18, height: 126, marginBottom: 4 },
  tpT: { fontSize: 17, fontWeight: '900', color: NAVY, textAlign: 'center' },
  tpHl: { backgroundColor: 'rgba(252,87,63,0.28)' },
  tpB: { fontSize: 13.5, lineHeight: 21, color: '#5b6876', textAlign: 'center' },
  tpPill: { backgroundColor: '#fdeee9', borderRadius: 999, paddingHorizontal: 10 },
  tpGo: {
    alignSelf: 'stretch',
    height: 52,
    borderRadius: 999,
    backgroundColor: '#FC573F',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  tpGoT: { color: '#fff', fontSize: 16, fontWeight: '900' },
  tpSk: {
    alignSelf: 'stretch',
    height: 46,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#aab4c0',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  tpSkT: { fontSize: 13.5, fontWeight: '800', color: '#5b6876' },
  wrap: { backgroundColor: '#fff7f2', zIndex: 89 },
  head: { paddingHorizontal: 22, paddingBottom: 10 },
  kicker: { fontSize: 11, fontWeight: '900', letterSpacing: 0.9, color: '#FC573F' },
  title: { marginTop: 6, marginBottom: 6, fontSize: 25, fontWeight: '900', color: NAVY },
  sub: { fontSize: 13, color: '#5b6876' },
  list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 12 },
  card: {
    overflow: 'hidden',
    borderRadius: 18,
    minHeight: 156,
    paddingVertical: 18,
    paddingHorizontal: 20,
    gap: 8,
    justifyContent: 'center',
    backgroundColor: '#fff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e6e9ee',
    boxShadow: '0 2px 10px rgba(16,47,90,0.07)',
  },
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 2,
    borderRadius: 18,
    borderColor: '#FC573F',
  },
  artWrap: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '56%' },
  kanji: {
    position: 'absolute',
    right: 12,
    bottom: -14,
    fontSize: 76,
    lineHeight: 80,
    fontWeight: '900',
    opacity: 0.12,
  },
  badge: {
    position: 'absolute',
    right: 14,
    top: 14,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  name: { fontSize: 26, fontWeight: '900', color: NAVY },
  kana: { fontSize: 14, fontWeight: '800', color: '#8a939c' },
  desc: { fontSize: 12, color: '#33476a', maxWidth: '54%' },
  chip: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 4,
    marginTop: 2,
  },
  chipCoral: { borderColor: '#f6c3b8' },
  chipNavy: { borderColor: '#d5dae0' },
  chipSoon: { borderColor: '#dfe2e6', backgroundColor: '#f4f5f7' },
  cardSoon: { backgroundColor: '#f4f5f7', boxShadow: 'none' },
  chipText: { fontSize: 11.5, fontWeight: '900' },
  soonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, paddingHorizontal: 4 },
  rule: { flex: 1, height: 1, backgroundColor: '#e3e6ea' },
  soon: { textAlign: 'center', fontSize: 12, color: '#8a939c' },
  foot: { paddingHorizontal: 16, paddingTop: 10, gap: 8 },
  sel: { textAlign: 'center', fontSize: 13, fontWeight: '800', color: NAVY },
  go: { minHeight: 50, borderRadius: 14, backgroundColor: '#FC573F', alignItems: 'center', justifyContent: 'center' },
  goOff: { backgroundColor: '#d5dae0' },
  goText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  back: {
    position: 'absolute',
    left: 8,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  bar: { height: 4, borderRadius: 4, backgroundColor: '#f1dcd3', marginTop: 12, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#FC573F', borderRadius: 4 },
  blk: { backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 9 },
  mh: { fontWeight: '900', color: NAVY, textAlign: 'center', marginBottom: 2, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  dayCell: { width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' },
  cal: {
    backgroundColor: '#fff',
    borderRadius: 22,
    paddingTop: 16,
    paddingHorizontal: 12,
    paddingBottom: 14,
    boxShadow: '0 2px 12px rgba(16,47,90,0.07)',
  },
  mh2: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 2,
    marginBottom: 10,
  },
  mBtn: {
    width: 34,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#f1f3f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mBtnText: { color: '#7a8794', fontSize: 16, fontWeight: '900' },
  mTitle: { fontSize: 18, fontWeight: '900', color: NAVY },
  band: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#fde8e1' },
  dayPast: { color: '#c3c8cf', fontWeight: '700' },
  note2: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 6, marginTop: 4 },
  note2Text: { flex: 1, fontSize: 12.5, color: '#5b6876' },
  sumPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fdeee9',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  sumText: { fontSize: 15, color: NAVY },
  sumSmall: { fontSize: 13, fontWeight: '700', color: '#5b6876' },
  sumChip: {
    color: '#e5533d',
    fontWeight: '900',
    fontSize: 14,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#f6b4a8',
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 11,
    overflow: 'hidden',
  },
  fc: {
    backgroundColor: '#fff',
    borderRadius: 22,
    boxShadow: '0 2px 12px rgba(16,47,90,0.07)',
    paddingBottom: 14,
    overflow: 'hidden',
    gap: 10,
  },
  fh: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, overflow: 'hidden' },
  fhArt: { position: 'absolute', right: 0, top: 0, bottom: 0 },
  fhT: { fontSize: 16, fontWeight: '900', color: NAVY },
  fhS: { fontWeight: '800' },
  fhSmall: { fontSize: 11.5, fontWeight: '700', color: '#5b6876' },
  obIc: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fdeee9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  in2: { flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  in2L: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderWidth: 1.5,
    borderColor: '#e2e6ea',
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  in2I: { flex: 1, minWidth: 0, fontSize: 14.5, color: NAVY, outlineStyle: 'none' } as object,
  in2B: { height: 44, borderRadius: 14, backgroundColor: NAVY, paddingHorizontal: 16, justifyContent: 'center' },
  in2BT: { color: '#fff', fontWeight: '900', fontSize: 15 },
  ch: { flexDirection: 'row', gap: 6, paddingHorizontal: 10 },
  chip2: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 34,
    borderWidth: 1.5,
    borderColor: '#eef0f3',
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 8,
    boxShadow: '0 1px 3px rgba(16,47,90,0.06)',
  },
  chip2T: { fontSize: 11, fontWeight: '800', color: NAVY, flexShrink: 1 },
  bk: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#1f5fd0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bkT: { color: '#fff', fontSize: 10, fontWeight: '900' },
  note3: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 6, marginTop: 4 },
  note3Text: { flex: 1, fontSize: 11.5, color: '#5b6876', letterSpacing: -0.2 },
  add2: {
    marginHorizontal: 12,
    height: 50,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#f6b4a8',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add2Text: { fontSize: 15, fontWeight: '900', color: NAVY },
  pk: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 4, marginTop: 2 },
  pkText: { flex: 1, fontSize: 11.5, lineHeight: 17, color: '#5b6876' },
  pkImg: { width: 88, height: 56, resizeMode: 'contain' },
  toast: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 140,
    backgroundColor: 'rgba(31,45,61,0.94)',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 14,
    zIndex: 5,
  },
  toastText: { color: '#fff', fontSize: 13, fontWeight: '800', textAlign: 'center' },
  wk: { height: 24, textAlign: 'center', fontSize: 12.5, color: '#5b6876', fontWeight: '800', paddingTop: 4 },
  dayIn: { backgroundColor: '#ffe3d9' },
  dayDot: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayEd: { position: 'absolute', top: 0, bottom: 0, left: 3, right: 3, borderRadius: 20, backgroundColor: '#FC573F' },
  dayText: { fontSize: 15, fontWeight: '900', color: NAVY },
  note: { fontSize: 12, lineHeight: 19, color: '#5b6876', marginHorizontal: 4 },
  lb: { fontWeight: '900', color: NAVY, fontSize: 14.5 },
  lbSub: { fontSize: 11, color: '#8a939c', fontWeight: '700' },
  in: { flexDirection: 'row', gap: 6 },
  input: {
    flex: 1,
    minWidth: 0,
    height: 42,
    borderWidth: 1.5,
    borderColor: '#e2e6ea',
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
    color: NAVY,
  },
  findBtn: { height: 42, borderRadius: 12, backgroundColor: NAVY, paddingHorizontal: 14, justifyContent: 'center' },
  findText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  alt: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    borderWidth: 1.5,
    borderColor: '#e2e6ea',
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillText: { fontSize: 11.5, fontWeight: '800', color: '#33476a' },
  res: {
    backgroundColor: '#eef8f2',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 2,
    marginHorizontal: 12,
  },
  hint: { fontSize: 11.5, color: '#7a8794', paddingHorizontal: 14, lineHeight: 16 },
  hits: {
    marginHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e6e9ee',
    overflow: 'hidden',
  },
  hit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e6e9ee',
  },
  hitN: { fontSize: 14, fontWeight: '800', color: NAVY },
  hitA: { fontSize: 11.5, color: '#7a8794', marginTop: 1 },
  hitNone: { fontSize: 12.5, color: '#7a8794', padding: 12 },
  resX: { position: 'absolute', right: 8, top: 8, padding: 4 },
  fForm: { gap: 10 },
  fRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12 },
  fLab: { fontSize: 12.5, fontWeight: '800', color: '#5b6876', marginRight: 2, minWidth: 52 },
  tChip: {
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#dfe3e8',
    backgroundColor: '#fff',
    justifyContent: 'center',
  },
  tChipOn: { borderColor: NAVY, backgroundColor: NAVY },
  tChipSoft: { borderColor: '#aab4c0' },
  // 사진·e티켓으로 채우기: 아래 도착·출국 카드와 같은 폭·모서리·그림자 (민 2026-12-16)
  ocrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: '#fff',
    boxShadow: '0 2px 12px rgba(16,47,90,0.07)',
  },
  ocrIc: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fdeee9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ocrT: { fontSize: 16, fontWeight: '900', color: NAVY },
  ocrS: { fontSize: 11.5, color: '#7a8794', marginTop: 2 },
  ocrOk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#fff4d6',
  },
  ocrOkT: { fontSize: 12.5, fontWeight: '800', color: '#7a5408', flex: 1 },
  tAsk: {
    gap: 10,
    padding: 14,
    borderRadius: 22,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#fbd3c8',
  },
  tAskT: { fontSize: 13.5, fontWeight: '800', color: NAVY, lineHeight: 19 },
  tAskRow: { flexDirection: 'row', gap: 8 },
  tAskBtn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tAskKeep: { borderWidth: 1.5, borderColor: '#dfe3e8', backgroundColor: '#fff' },
  tAskKeepT: { fontSize: 14, fontWeight: '800', color: NAVY },
  tAskGo: { backgroundColor: NAVY },
  tAskGoT: { fontSize: 14, fontWeight: '800', color: '#fff' },
  tChipT: { fontSize: 12.5, fontWeight: '800', color: NAVY },
  tChipTOn: { color: '#fff' },
  step: {
    width: 36,
    height: 32,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#dfe3e8',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepT: { fontSize: 18, fontWeight: '900', color: NAVY, minWidth: 58, textAlign: 'center' },
  stepS: { fontSize: 11.5, fontWeight: '900', color: '#5b6876' },
  stepTap: { borderBottomWidth: 1.5, borderBottomColor: '#cfd6de', borderStyle: 'dashed' },
  popDim: {
    flex: 1,
    backgroundColor: 'rgba(15,22,30,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  pop: { width: '100%', maxWidth: 320, backgroundColor: '#fff', borderRadius: 22, padding: 18, gap: 14 },
  popH: { fontSize: 16, fontWeight: '900', color: NAVY, textAlign: 'center' },
  popS: { fontSize: 12, color: '#7a8794', textAlign: 'center', marginTop: -8 },
  popRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  popStep: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#dfe3e8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  popIn: {
    width: 120,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#aab4c0',
    textAlign: 'center',
    fontSize: 26,
    fontWeight: '900',
    color: NAVY,
    outlineStyle: 'none',
  } as object,
  fBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FC573F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fBtnGhost: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#dfe3e8' },
  fBtnDel: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#f3c4b9' },
  fBtnT: { color: '#fff', fontWeight: '900', fontSize: 15 },
  resFx: { backgroundColor: '#f1ecfb' },
  resT: { fontSize: 13, fontWeight: '900', color: NAVY },
  resS: { fontSize: 11.5, color: '#3d6b52' },
  add: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#c9ced4',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  addText: { fontWeight: '900', color: '#5b6876', fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowT: { width: 42, fontSize: 13, fontWeight: '900', color: '#5b6876' },
  rowDot: { width: 10, height: 10, borderRadius: 5 },
  rowL: { flex: 1, fontSize: 13, fontWeight: '700', color: NAVY },
  gap: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#ffb9a8',
    backgroundColor: '#fff4ef',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
    fontWeight: '800',
    color: '#d0461e',
    overflow: 'hidden',
  },
  // 새 여행 만들기 (민 2026-12-17): 날짜마다 도시 칩 · 입국/출국 말풍선 · 숙소 통일 체크
  bubBox: {
    position: 'absolute',
    bottom: '100%',
    left: 4,
    right: -120,
    marginBottom: 7,
    alignItems: 'flex-start',
    zIndex: 2,
  },
  bub: {
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  bubTail: { position: 'absolute', bottom: -3, left: 10, width: 10, height: 10, borderRadius: 2, transform: [{ rotate: '45deg' }] },
  bubT: { color: '#fff', fontSize: 11.5, fontWeight: '800', ...({ whiteSpace: 'nowrap' } as object) },
  chk: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 6 },
  chkBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#c3cad3',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chkBoxOn: { borderColor: '#FC573F', backgroundColor: '#FC573F' },
  chkT: { flex: 1, fontSize: 14, fontWeight: '700', color: NAVY },
  chkCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    boxShadow: '0 2px 12px rgba(16,47,90,0.07)',
  },
  dRow: {
    backgroundColor: '#fff',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    boxShadow: '0 2px 12px rgba(16,47,90,0.07)',
  },
  dLab: { fontSize: 15, fontWeight: '900', color: NAVY },
  dLabS: { fontSize: 12.5, fontWeight: '700', color: '#7a8794' },
  dChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dChipsB: { paddingTop: 30 },
  cChip: {
    height: 38,
    paddingHorizontal: 15,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: '#dfe3e8',
    backgroundColor: '#fff',
    justifyContent: 'center',
  },
  cChipOn: { borderColor: '#FC573F', backgroundColor: '#FC573F' },
  cChipT: { fontSize: 14, fontWeight: '800', color: NAVY },
  cChipTOn: { color: '#fff' },
  apFixed: { fontSize: 14, fontWeight: '800', color: '#1f4f8f' },
  apChg: { fontSize: 12.5, fontWeight: '700', color: '#7a8794', textDecorationLine: 'underline', marginLeft: 6 },
  flLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#eaf2f9',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  flLineT: { fontSize: 13, fontWeight: '800', color: '#1f4f8f' },
  flLineS: { fontSize: 12, fontWeight: '700', color: '#5b7da3' },
  dChg: { fontSize: 12.5, fontWeight: '800', color: '#e5533d', textDecorationLine: 'underline' },
  manLink: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  manLinkT: { fontSize: 13.5, fontWeight: '700', color: '#5b6876', textDecorationLine: 'underline' },
});
