/**
 * 첫 실행 온보딩 (민 2026-12-17 새 흐름): 1 여행하는 도시 모두 고르기 → 2 날짜 → (화면이 올라가며) 날짜마다 도시
 * (처음 고른 도시 = 입국 도시, 마지막에 고른 도시 = 출국 도시 · 비행기표 사진 인식) → 3 밤마다 숙소 → 4 취향 → 스택 확인.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Animated, Easing, Image, Modal, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { ClipPath, Defs, Ellipse, G, Image as SvgImage, Line, Rect } from 'react-native-svg';

import { useServerChoices } from '../lib/engineConfig';
import { ServerGroupCard, visibleGroups } from './ServerGroups';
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
import { toEn, useI18n, type Localized } from '../i18n';
import { mergeCities, RCBoundary, useRC, type RemoteCity, type Txt } from '../lib/remoteConfig';
import { ensureCities } from '../lib/cityData';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { interMin } from '../lib/cityPlan';
import { cityMap, hasDistrictMap } from '../lib/districts';
import { DistrictMap } from './DistrictMap';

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
const L = (ja: string, ko: string, en?: string): Localized => (en === undefined ? { ja, ko } : { ja, ko, en });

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

/** 달력(2026년 12월 샘플)에서 오늘 날짜. 다른 달이면 15일 */
const TODAY_D = (() => {
  const n = new Date();
  return n.getFullYear() === 2026 && n.getMonth() === 11 ? n.getDate() : 15;
})();

/** 비행기표 공항 → 도시 (첫날·마지막 날 도시를 비어 있으면 채워요) */
const AP_CITY: Record<string, string> = { TAE: 'daegu', PUS: 'busan', ICN: 'seoul', GMP: 'seoul' };
/** 입국·출국 도시 → 기본 국제선 공항 (직접 넣기에서 미리 골라 둬요 · 민 2026-12-17) */
const CITY_AP: Record<string, string> = { daegu: 'TAE', busan: 'PUS', gyeongju: 'PUS', seoul: 'ICN', daejeon: 'ICN' };

/** 아이폰 메시지 말풍선 같은 입국 · 출국 표시 (민 2026-12-17) */
function Bubble({ t, out }: { t: string; out?: boolean }) {
  const bg = out ? '#FC573F' : '#0066CC';
  return (
    // 칩보다 넓은 바깥 틀에 담아 글씨가 한 줄로 보여요 (민 2026-12-17)
    <View style={r.bubBox} pointerEvents="none">
      <View style={[r.bub, { backgroundColor: bg }]}>
        <View style={[r.bubTail, { backgroundColor: bg }]} />
        <Ionicons
          name="airplane"
          size={11}
          color="#fff"
          style={{ transform: [{ rotate: out ? '30deg' : '-30deg' }] }}
        />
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
  on,
  children,
}: {
  head: React.ReactNode;
  art?: number;
  artAr?: number;
  tall?: boolean;
  fade?: [number, number];
  on?: boolean;
  children: React.ReactNode;
}) {
  // 시안대로 그림 없는 흰 카드 · 테두리 (민 2026-12-17). 쓰고 있는 카드는 코랄 테두리
  return (
    <View style={[r.fc, on && r.fcOn]}>
      <View style={r.fh}>{head}</View>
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
      {/* 입력하는 대로 찾아서 찾기 버튼은 없어요 (시안 2026-12-17). 엔터로도 찾아요 */}
      {label === '…' ? <Text style={r.in2Busy}>…</Text> : null}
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
    L('旅行する都市をすべて選んでください', '여행하는 도시를 모두 골라 주세요', 'Pick every city on your trip'),
    L('選んだ都市は、次の画面で日ごとに分けます。', '고른 도시는 다음 화면에서 날짜마다 나눠요.', 'On the next screen you split them by day.'),
  ],
  2: [
    L('旅行の日程を選んでください', '여행 날짜를 골라 주세요', 'Pick your travel dates'),
    L('来る日、帰る日の順にタップしてください。', '오는 날, 가는 날을 차례로 눌러요.', 'Tap the day you arrive, then the day you leave.'),
  ],
  // 2단계 뒤쪽: 날짜마다 도시
  10: [
    L('旅したいエリアを詳しく選んでください', '여행하고 싶은 자세한 구역을 선택해 주세요', 'Choose the areas you want to explore'),
    L(
      '区をタップするといくつでも選べます。選んだエリアを中心におすすめします。',
      '구를 눌러 여러 곳 고를 수 있어요. 고른 구역 위주로 추천해 드려요.',
      'Tap as many districts as you like. We will recommend places there first.',
    ),
  ],
  20: [
    L('日ごとに泊まる都市を選んでください', '날짜마다 머무는 도시를 골라 주세요', 'Pick the cities for each day'),
    L('', ''),
  ],
  3: [
    L('どこに泊まりますか？', '어디서 자요?', 'Where are you staying?'),
    L('夜ごとに宿を検索すると、場所が旅程に入ります。', '밤마다 숙소를 검색하면 위치가 스택에 들어가요.', 'Search a hotel for each night and it goes into your plan.'),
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
  // 여행 날짜는 처음엔 오늘 하루만 골라 둬요 (민 2026-12-17). 달력은 아직 2026년 12월 샘플이에요
  const [ob, setOb] = useState<OB>(() => ({ d0: TODAY_D, d1: TODAY_D, pick: 0, days: [], hotels: [], fx: [] }));
  /** 2단계: 0 달력 · 1 날짜마다 도시 (화면이 위로 올라가요) */
  const [dp, setDp] = useState<0 | 1>(0);
  /** 1단계: 0 도시 고르기 · 1 자세한 구역 지도 (민 2026-12-19, 다음을 누르면 화면이 위로 올라가요) */
  const [rp, setRp] = useState<0 | 1>(0);
  /** 도시마다 고른 구 · 지금 지도에 보이는 도시 */
  const [areas, setAreas] = useState<Record<string, string[]>>({});
  const [mapCity, setMapCity] = useState('');
  /** 2단계 안에서 다음을 누르면 화면이 위로 슈르륵 올라가고 아래 내용이 올라와요 (민 2026-12-17) */
  const { height: winH } = useWindowDimensions();
  const pg = useRef(new Animated.Value(0)).current;
  const sliding = useRef(false);
  const slideTo = (next: 0 | 1, set: (v: 0 | 1) => void = setDp) => {
    if (sliding.current) return;
    sliding.current = true;
    const dir = next === 1 ? -1 : 1;
    Animated.timing(pg, { toValue: dir, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(
      () => {
        set(next);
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
  const [askFixedDel, setAskFixedDel] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const bar = useRef(new Animated.Value(20)).current;
  const [taste, setTaste] = useTaste();
  const serverChoices = useServerChoices();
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
  }, [step, dp, rp, bar]);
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
      areas: areasOut(),
    };
  };
  // 고른 도시의 고른 구만 (빈 도시는 빼요)
  function areasOut() {
    const out: Record<string, string[]> = {};
    for (const c of sel) if (areas[c]?.length) out[c] = areas[c];
    return Object.keys(out).length ? out : undefined;
  }
  const mapCities = sel.filter(hasDistrictMap);
  const curMap = mapCities.includes(mapCity) ? mapCity : mapCities[0];
  const toggleArea = (c: string, id: string) =>
    setAreas((a) => {
      const cur = a[c] ?? [];
      return { ...a, [c]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] };
    });
  // 도시를 고르고 다음: 지도가 있는 도시면 화면이 위로 올라가 구역 지도, 없으면 바로 날짜
  const afterCities = () => {
    if (mapCities.length) {
      setMapCity(mapCities[0]);
      slideTo(1, setRp);
    } else setStep(2);
  };
  const { width: winW } = useWindowDimensions();
  const finish = () => onDone(tripIds.length ? tripIds : sel, setupOut());

  // 날짜 글자 (시안 2026-12-17): 12월 21일 (월)
  const W7 = lang === 'en' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : [...tx('日月火水木金土', '일월화수목금토')];
  const apNm = (code: string) => pick({ ja: airportName(code).ja, ko: airportName(code).ko });
  const wdOf = (d: number) => W7[(d + 1) % 7];
  const dLong = (d: number) => tx(`12月${d}日 (${wdOf(d)})`, `12월 ${d}일 (${wdOf(d)})`, `${wdOf(d)}, Dec ${d}`);
  const dShort = (d: number) => tx(`${d}日 (${wdOf(d)})`, `${d}일 (${wdOf(d)})`, `${wdOf(d)} ${d}`);
  const nightsLb = nights ? tx(`${nights}泊${nights + 1}日`, `${nights}박 ${nights + 1}일`, `${nights + 1} days, ${nights} night${nights > 1 ? 's' : ''}`) : tx('日帰り', '당일치기', 'Day trip');
  // 꼭 지킬 일정(예약)은 시안대로 마지막 스택 화면에서 날짜마다 넣어요 (민 2026-12-17)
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
            onPress={() => setAskFixedDel(true)}
            testID="fixed-del"
          >
            <Text style={[r.fBtnT, { color: '#cc3a1f' }]}>{tx('削除', '삭제')}</Text>
          </Pressable>
        ) : null}
        <ConfirmDialog
          open={askFixedDel}
          title={tx('この予定を削除しますか？', '이 일정을 지울까요?', 'Delete this item?')}
          onYes={() => {
            setAskFixedDel(false);
            up({ fx: ob.fx.filter((y) => y.id !== fEdit) });
            closeFixed();
          }}
          onNo={() => setAskFixedDel(false)}
          testID="fixed-del-ask"
        />
        <Pressable style={[r.fBtn, r.fBtnGhost]} onPress={closeFixed}>
          <Text style={[r.fBtnT, { color: NAVY }]}>{tx('やめる', '취소')}</Text>
        </Pressable>
        <Pressable style={r.fBtn} onPress={addFixed} testID="fixed-add">
          <Text style={r.fBtnT}>{fEdit ? tx('保存', '저장') : tx('追加', '추가')}</Text>
        </Pressable>
      </View>
    </View>
  );
  let body: React.ReactNode[] = [];
  let summary = '';
  let goLabel = '';
  let goOff = false;

  if (step === 1 && rp === 1) {
    const cm = curMap ? cityMap(curMap) : undefined;
    const picked = (curMap && areas[curMap]) || [];
    const totalPicked = sel.reduce((n, c) => n + (areas[c]?.length ?? 0), 0);
    body = [];
    if (mapCities.length > 1)
      body.push(
        // 여러 도시를 골랐으면 도시마다 바꿔 가며 골라요
        <View key="cities" style={r.dTabs}>
          {mapCities.map((c) => {
            const on = c === curMap;
            const n = areas[c]?.length ?? 0;
            return (
              <Pressable key={c} style={[r.dTab, on && r.dTabOn]} onPress={() => setMapCity(c)} testID={`dcity-${c}`}>
                <Text style={[r.dTabT, on && r.dTabTOn]}>
                  {cityNm(c)}
                  {n ? ` ${n}` : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>,
      );
    if (curMap)
      body.push(
        <DistrictMap
          key={`map-${curMap}`}
          city={curMap}
          width={Math.min(winW, 520) - 40}
          maxHeight={Math.max(300, winH * 0.52)}
          picked={picked}
          onToggle={(id) => toggleArea(curMap, id)}
        />,
      );
    body.push(
      <View key="picked" style={r.dPicked}>
        {picked.length && cm ? (
          picked.map((id) => {
            const d = cm.districts.find((x) => x.id === id);
            if (!d) return null;
            return (
              <Pressable key={id} style={r.dChip} onPress={() => toggleArea(curMap!, id)} testID={`dchip-${id}`}>
                <Text style={r.dChipT}>
                  {pick(d.name)}
                  {lang === 'ja' && d.kana ? <Text style={r.dChipK}>{` ${d.kana}`}</Text> : null}
                </Text>
                <Ionicons name="close" size={14} color="#e5533d" />
              </Pressable>
            );
          })
        ) : (
          <Text style={r.dHint}>
            {tx(
              '地図の区をタップすると選べます・選ばなくても大丈夫です',
              '지도에서 구를 누르면 골라져요 · 안 골라도 괜찮아요',
              'Tap a district on the map to pick it. You can also skip this.',
            )}
          </Text>
        )}
      </View>,
    );
    summary = totalPicked
      ? tx(`${totalPicked}か所を選びました`, `${totalPicked}곳 골랐어요`, `${totalPicked} picked`)
      : '';
    goLabel = tx('次へ ›', '다음 ›');
  } else if (step === 1) {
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
    summary = sel.length ? names.join(' · ') : tx('都市を選んでください', '도시를 골라 주세요', 'Pick a city');
    goLabel = tx('次へ ›', '다음 ›');
    goOff = !sel.length;
  } else if (step === 2 && dp === 0) {
    // 날짜 v2 (민 2026-12-15): 흰 달력 카드, 일요일 빨강·토요일 파랑, 시작·끝 코랄 원 + 사이 연한 띠
    const wd = wdOf;
    const days: React.ReactNode[] = [];
    for (let i = 0; i < 2; i++) days.push(<View key={`e${i}`} style={r.dayCell} />);
    for (let d = 1; d <= 31; d++) {
      const inR = d >= ob.d0 && d <= ob.d1;
      const st = d === ob.d0;
      const en = d === ob.d1;
      const ed = st || en;
      const past = d < TODAY_D;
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
          {inR ? <View style={[r.dayPill, ed ? r.dayPillEd : r.dayPillMid]} /> : null}
          <Text style={[r.dayText, past && r.dayPast, inR && !ed && r.dayTextMid, ed && r.dayTextEd]}>{d}</Text>
        </Pressable>,
      );
    }
    body = [
      <View key="sum" style={r.sumBox} testID="date-sum">
        <Text style={r.sumBoxT}>{nights ? `${dLong(ob.d0)} → ${dLong(ob.d1)}` : dLong(ob.d0)}</Text>
        <Text style={r.sumBoxN}>{nightsLb}</Text>
      </View>,
      <View key="cal" style={r.cal}>
        <Text style={r.mTitle}>{tx('2026年12月', '2026년 12월')}</Text>
        <View style={r.grid}>
          {W7.map((w) => (
            <Text key={w} style={[r.dayCell, r.wk]}>
              {w}
            </Text>
          ))}
          {days}
        </View>
      </View>,
      <View key="n" style={r.tipBox}>
        <Text style={r.tipT}>
          {tx('同じ日を2回タップすると', '같은 날을 두 번 누르면 ', 'Tap the same day twice for a ')}
          <Text style={{ fontWeight: '900' }}>{tx('日帰り', '당일치기', 'day trip')}</Text>
          {tx('です。', '예요.', '.')}
        </Text>
      </View>,
    ];
    summary = '';
    goLabel = tx('次へ', '다음');
  } else if (step === 2) {
    // 2단계 뒤쪽 (민 2026-12-17): 화면이 위로 올라가 날짜마다 도시 고르기 + 비행기표 사진 인식
    const wd = wdOf;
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
              {tx(`${airportName(v.airport).ja}空港`, `${airportName(v.airport).ko}공항`, `${apNm(v.airport)} Airport`)}
            </Text>
            {apMore !== k ? (
              <Pressable onPress={() => setApMore(k)} hitSlop={6} testID={`${k}-airport-change`}>
                <Text style={r.apChg}>{tx('変更', '바꾸기', 'Change')}</Text>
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
                      `✈ ${v.no ? `${v.no} · ` : ''}${apNm(v.airport)} arrive ${fmtHM(v.at)}`,
                    )
                  : tx(
                      `✈ ${v.no ? `${v.no}・` : ''}${airportName(v.airport).ja} ${fmtHM(v.at)}発`,
                      `✈ ${v.no ? `${v.no} · ` : ''}${airportName(v.airport).ko} ${fmtHM(v.at)} 출발`,
                      `✈ ${v.no ? `${v.no} · ` : ''}${apNm(v.airport)} leave ${fmtHM(v.at)}`,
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
            size={16}
            color="#2F6F9F"
            style={{ transform: [{ rotate: k === 'fin' ? '-30deg' : '30deg' }] }}
          />
          <Text style={r.flLineT}>
            {k === 'fin'
              ? tx(`${fmtHM(f.at)} ${a.ja}空港 到着`, `${fmtHM(f.at)} ${a.ko}공항 도착`, `${fmtHM(f.at)} arrive at ${pick(a)} Airport`)
              : tx(`${fmtHM(f.at)} ${a.ja}空港 出発`, `${fmtHM(f.at)} ${a.ko}공항 출발`, `${fmtHM(f.at)} leave from ${pick(a)} Airport`)}
          </Text>
          {f.no ? <Text style={r.flLineS}>{f.no}</Text> : null}
        </View>
      );
    };
    const dayRows = allDays.map((cs, k) => {
      const d = ob.d0 + k;
      return (
        <View key={`d${k}`} style={r.dRow} testID={`day-${k}`}>
          <Text style={r.dLab}>
            {tx(`${d}日`, `${d}일`, `Dec ${d}`)}
            <Text style={r.dLabS}>
              {`  ${wd(d)}`}
              {!nights
                ? tx(' · 日帰り', ' · 당일치기', ' · day trip')
                : k === 0
                  ? tx(' · 到着日', ' · 도착일', ' · arrival day')
                  : k === nights
                    ? tx(' · 帰る日', ' · 가는 날', ' · leaving day')
                    : ''}
            </Text>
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
                  {isIn ? <Bubble t={tx('入国都市', '입국 도시', 'Arrival city')} /> : null}
                  {isOut && !isIn ? <Bubble t={tx('出国都市', '출국 도시', 'Departure city')} out /> : null}
                  {isOut && isIn ? <Bubble t={tx('入国・出国', '입국·출국', 'Arrive & leave')} out /> : null}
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
      <View key="bar" style={r.sumBar}>
        <Text style={r.sumBarT}>
          {nights ? `${dLong(ob.d0)} → ${dShort(ob.d1)}` : dLong(ob.d0)}
        </Text>
        <Text style={r.sumBarN}>{nightsLb}</Text>
        <Pressable onPress={() => slideTo(0)} hitSlop={8} testID="date-change">
          <Text style={r.sumBarC}>{tx('変える', '바꾸기')}</Text>
        </Pressable>
      </View>,
      ocr === 'done' ? null : (
        <Pressable key="ocr" style={r.ocrBtn} onPress={readTicket} disabled={ocr === 'read'} testID="ticket-read">
          <Ionicons name={ocr === 'read' ? 'hourglass-outline' : 'camera-outline'} size={20} color="#C43A26" />
          <Text style={r.ocrT}>
            {ocr === 'read'
              ? tx('読み取り中… 初回は10秒ほど', '읽는 중… 처음엔 10초쯤 걸려요', 'Reading… about 10 seconds the first time')
              : tx('航空券の写真をアップ', '비행기표 사진 올리기', 'Upload a photo of your ticket')}
          </Text>
        </Pressable>
      ),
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
          <Ionicons name="checkmark-circle" size={20} color="#1E6B3A" />
          <Text style={r.ocrOkT}>
            {tx('航空券を読み取りました。時間が合っているか見てください', '비행기표를 읽었어요. 시간이 맞는지 봐 주세요', 'We read your ticket. Please check the times.')}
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
          <Text style={r.manLinkT}>{tx('飛行機の時間を手で入れる ›', '비행기 시간 직접 넣기 ›', 'Enter flight times yourself ›')}</Text>
        </Pressable>
      ),
      <Text key="n" style={r.foot2}>
        {ocr === 'done'
          ? tx(
              '航空券の日付と空港から、入国・出国都市も選んでおきます。',
              '비행기표에서 날짜와 공항을 읽어 입국·출국 도시도 알아서 골라 둬요.',
            )
          : tx(
              // 안내는 한 줄로 (민 2026-12-17)
              '選んだものをもう一度押すと取り消せます。',
              '고른 걸 다시 누르면 취소돼요.',
              'Tap a picked city again to remove it.',
            )}
      </Text>,
    ].filter(Boolean) as React.ReactNode[];
    summary = '';
    goOff = allDays.some((x) => !x.length);
    goLabel = goOff ? tx('日ごとに都市を選んでください', '날짜마다 도시를 골라 주세요', 'Pick cities for each day') : tx('次へ', '다음', 'Next');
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
    const nightRow = (k: number) => {
      const h = ob.hotels[k];
      const d = ob.d0 + k;
      const label = sameAll
        ? tx('すべての夜', '모든 밤', 'Every night')
        : k === 0
          ? tx('到着日の夜', '도착일 밤', 'Arrival night')
          : tx(`${k + 1}日目の夜`, `${k + 1}일차 밤`, `Night ${k + 1}`);
      const sub = sameAll
        ? `${dLong(ob.d0)} → ${dShort(ob.d1 - 1)}`
        : `${dLong(d)} · ${allDays[k].map(cityNm).join('·')}`;
      const uni = !!h && Array.from({ length: nights }, (_, i) => ob.hotels[i]).every((x) => x?.name === h.name);
      return (
        <FCard
          key={`h${k}`}
          on={!h && hAt === k}
          head={
            <Text style={r.fhT}>
              {label}
              <Text style={r.fhSmall}>{`  ${sub}`}</Text>
            </Text>
          }
        >
          {h ? (
            <>
              <View style={r.hRes} testID={`hotel-res-${k}`}>
                <View style={r.hResIc}>
                  <Ionicons name="bed-outline" size={20} color={NAVY} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={r.hResT} numberOfLines={1}>
                    {h.name}
                  </Text>
                  <View style={r.hResSub}>
                    <Ionicons name="location-outline" size={13} color="#5B6876" />
                    <Text style={r.hResS} numberOfLines={1}>
                      {h.addr
                        ? tx(`${h.addr}・旅程に入れました`, `${h.addr} · 스택에 넣었어요`, `${h.addr} · added to your plan`)
                        : tx('旅程に入れました', '스택에 넣었어요', 'Added to your plan')}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => {
                    putHotel(k, undefined);
                    setHHits(null);
                    setOcr('');
                  }}
                  hitSlop={8}
                  testID={`hotel-clear-${k}`}
                >
                  <Text style={r.sumBarC}>{tx('変える', '바꾸기')}</Text>
                </Pressable>
              </View>
              {nights >= 2 && !sameAll ? (
                <Check
                  on={uni}
                  label={tx('ほかの夜もこの宿にそろえる', '다른 밤도 이 숙소로 통일', 'Use this hotel for the other nights too')}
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
        <View key="dt" style={r.tipBox}>
          <Text style={r.tipT}>{tx('日帰りなので宿はいりません。', '당일치기라 숙소가 필요 없어요.', 'It is a day trip, so no hotel needed.')}</Text>
        </View>,
      );
    else {
      if (nights >= 2)
        body.push(
          <View key="same" style={r.chkCard}>
            <Check
              on={sameAll}
              label={tx('すべての夜おなじ宿です', '모든 밤 같은 숙소예요', 'Same hotel every night')}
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
          <Ionicons name={ocr === 'hread' ? 'hourglass-outline' : 'camera-outline'} size={20} color="#C43A26" />
          <Text style={r.ocrT}>
            {ocr === 'hread'
              ? tx('読み取り中…', '읽는 중…')
              : tx('予約確認画面のスクショで入力', '예약 확인 화면 캡처로 채우기')}
          </Text>
        </Pressable>,
      );
      if (ocr === 'hdone')
        body.push(
          <View key="hdone" style={r.ocrOk}>
            <Ionicons name="checkmark-circle" size={20} color="#1E6B3A" />
            <Text style={r.ocrOkT}>
              {tx(
                'スクショから読み取りました・合っているか確認してください',
                '캡처에서 읽었어요 · 맞는지 확인해 주세요',
              )}
            </Text>
          </View>,
        );
      body.push(
        <Text key="hint" style={r.foot2}>
          {tx(
            '見つからなければ名前だけでも大丈夫です。宿が決まっていなくても次へ進めます。',
            '못 찾으면 이름만 넣어도 괜찮아요. 숙소를 몰라도 다음으로 넘어가도 돼요.',
            "If you can't find it, just the name is fine. You can go on even without a hotel yet.",
          )}
        </Text>,
      );
    }
    summary = '';
    const hn = Array.from({ length: nights }, (_, i) => (sameAll ? ob.hotels[0] : ob.hotels[i])).filter(Boolean).length;
    goLabel = hn ? tx('次へ', '다음') : tx('いったんスキップして次へ', '일단 건너뛰고 다음');
  } else if (step === 4) {
    // 5단계 여행 취향 (민 2026-12-15): 답은 바로 저장돼서 AI 추천 순서에 쓰여요
    const setPick = (t: typeof taste) => {
      setTouched(true);
      setTaste(t);
    };
    body = [
      ...tasteCards(taste, setPick, tx, ja, serverChoices, lang),
      ...(serverChoices
        ? visibleGroups(serverChoices, lang).map((g) => (
            <ServerGroupCard key={g.id} g={g} sc={serverChoices} t={taste} set={setPick} lang={lang} />
          ))
        : []),
    ];
    summary = '';
    goLabel = taste.likes.length ? tx('次へ ›', '다음 ›') : tx('いったんスキップして次へ ›', '일단 건너뛰고 다음 ›');
  } else {
    // 여행 스택 (시안 2026-12-17): 남색 요약 카드 · 날짜마다 '+ 예약 넣기' · 빈 시간은 코랄 점선
    const n = nights + 1;
    const likesJa = taste.likes.map((k) => LIKE_SHORT[k][0]).join('・') || 'おまかせ';
    const likesKo = taste.likes.map((k) => LIKE_SHORT[k][1]).join('·') || '무난하게';
    const moveJa = MOVE_SHORT[taste.move ?? 'transit'][0];
    const moveKo = MOVE_SHORT[taste.move ?? 'transit'][1];
    const likesEn = taste.likes.map((k) => toEn(LIKE_SHORT[k][0])).join(' · ') || 'Up to you';
    const moveEn = toEn(MOVE_SHORT[taste.move ?? 'transit'][0]).toLowerCase();
    type SRow = {
      t: number;
      title: string;
      sub?: string;
      ic: keyof typeof Ionicons.glyphMap;
      kind: 'n' | 'mv' | 'free' | 'fx';
      dur: number;
      noTime?: boolean;
      to?: string;
      fx?: SetupFixed;
    };
    const cities = [...new Set(allDays.flat())];
    body = [
      <View key="sum" style={r.stSum} testID="stack-sum">
        <Text style={r.stSumS}>
          {`${cities.map(cityNm).join('·')} ${nightsLb} · 12/${ob.d0}${nights ? ` ~ 12/${ob.d1}` : ''}`}
        </Text>
        <View style={r.stRoute}>
          <Ionicons name="airplane" size={15} color="#fff" style={{ transform: [{ rotate: '-30deg' }] }} />
          <Text style={r.stRouteT}>{tx(`${cityNm(entryC)} 入国`, `${cityNm(entryC)} 입국`, `Arrive in ${cityNm(entryC)}`)}</Text>
          {cities
            .filter((c) => c !== entryC && c !== exitC)
            .map((c) => (
              <Text key={c} style={r.stRouteT}>{`→ ${cityNm(c)}`}</Text>
            ))}
          <Text style={r.stRouteT}>→</Text>
          <Ionicons name="airplane" size={15} color="#fff" style={{ transform: [{ rotate: '30deg' }] }} />
          <Text style={r.stRouteT}>{tx(`${cityNm(exitC)} 出国`, `${cityNm(exitC)} 출국`, `Leave from ${cityNm(exitC)}`)}</Text>
        </View>
      </View>,
    ];
    for (let k = 0; k < n; k++) {
      const first = k === 0;
      const last = k === n - 1;
      const d = ob.d0 + k;
      const cs0 = allDays[k] ?? [];
      // 전날 밤 머문 도시에서 아침을 시작해요 (다르면 아침 이동을 넣어요)
      const from = k > 0 ? allDays[k - 1][allDays[k - 1].length - 1] : undefined;
      const cs = from && cs0.length && cs0[0] !== from ? [from, ...cs0] : cs0;
      const prev = k > 0 ? hotelAt(k - 1) : undefined;
      const tonight = hotelAt(k);
      const rows: SRow[] = [];
      let t0 = hm('10:00');
      if (first) {
        const at = ob.fin ? ob.fin.at : hm('11:05');
        rows.push({
          t: at,
          title: ob.fin
            ? tx(`${airportName(ob.fin.airport).ja}空港 到着`, `${airportName(ob.fin.airport).ko}공항 도착`, `Arrive at ${apNm(ob.fin.airport)} Airport`)
            : tx(`${cityNm(cs[0])}に到着・時間未定`, `${cityNm(cs[0])} 도착 · 시간 미정`, `Arrive in ${cityNm(cs[0])} · time not set`),
          sub: ob.fin?.no || undefined,
          ic: 'airplane-outline',
          kind: 'n',
          dur: ARRIVAL_BUFFER,
        });
        t0 = at + ARRIVAL_BUFFER;
        if (tonight && (cs.length < 2 || cs[0] === cs[cs.length - 1])) {
          rows.push({
            t: t0 + 30,
            title: tx('宿に荷物を預ける', '숙소에 짐 맡기기', 'Drop bags at the hotel'),
            sub: tx(`${tonight.name}・チェックイン前なので荷物だけ`, `${tonight.name} · 체크인 전이라 짐만`, `${tonight.name} · bags only, before check-in`),
            ic: 'briefcase-outline',
            kind: 'n',
            dur: 20,
          });
          t0 += 50;
        }
      } else if (prev) {
        const same = tonight && tonight.name === prev.name;
        rows.push({
          t: t0,
          title: same ? tx('宿から出発', '숙소에서 출발', 'Leave the hotel') : tx('チェックアウト・荷物をまとめる', '체크아웃 · 짐 챙기기', 'Check out · pack your bags'),
          sub: same ? prev.name : tx(`${prev.name}・${fmtHM(prev.checkOut)}まで`, `${prev.name} · ${fmtHM(prev.checkOut)}까지`, `${prev.name} · by ${fmtHM(prev.checkOut)}`),
          ic: 'log-out-outline',
          kind: 'n',
          dur: 20,
        });
        t0 += 30;
      }
      let mt = t0;
      cs.slice(1).forEach((c, i) => {
        const m = interMin(cs[i], c);
        const carry = !first && !!prev && tonight?.name !== prev.name && i === 0;
        rows.push({
          t: mt,
          title: tx(`${cityNm(cs[i])} → ${cityNm(c)} 移動`, `${cityNm(cs[i])} → ${cityNm(c)} 이동`, `${cityNm(cs[i])} → ${cityNm(c)}`),
          sub: tx(
            `約${Math.max(1, Math.round(m / 60))}時間・${moveJa}${carry ? '・荷物を持って' : ''}`,
            `약 ${Math.max(1, Math.round(m / 60))}시간 · ${moveKo}${carry ? ' · 짐 들고 가요' : ''}`,
            `About ${Math.max(1, Math.round(m / 60))} h · ${moveEn}${carry ? ' · with your bags' : ''}`,
          ),
          ic: 'train-outline',
          kind: 'mv',
          dur: m,
          to: c,
        });
        mt += m + (cs.length > 2 ? 180 : 240);
      });
      if (tonight && (first || tonight.name !== prev?.name)) {
        const ci = Math.max(hm('15:00'), tonight.checkIn);
        rows.push({
          t: ci,
          title: cs.length > 1 ? tx(`${cityNm(cs[cs.length - 1])}の宿にチェックイン`, `${cityNm(cs[cs.length - 1])} 숙소 체크인`, `Check in to your ${cityNm(cs[cs.length - 1])} hotel`) : tx('宿にチェックイン', '숙소 체크인', 'Check in to the hotel'),
          sub: tonight.name,
          ic: 'bed-outline',
          kind: 'n',
          dur: 20,
        });
      }
      ob.fx
        .filter((f) => f.day === k)
        .forEach((f) =>
          rows.push({ t: f.at, title: f.name, sub: tx('外せない予定', '꼭 지킬 일정', 'Must-keep plan'), ic: 'lock-closed-outline', kind: 'fx', dur: f.dur, fx: f }),
        );
      const endAt = last && ob.fout ? ob.fout.at - DEPART_BEFORE : last ? hm('16:30') : hm('21:30');
      if (last)
        rows.push({
          t: endAt,
          title: ob.fout
            ? tx(
                `${airportName(ob.fout.airport).ja}空港へ・${fmtHM(ob.fout.at)}発`,
                `${airportName(ob.fout.airport).ko}공항으로 · ${fmtHM(ob.fout.at)} 출발`,
                `To ${apNm(ob.fout.airport)} Airport · leaves ${fmtHM(ob.fout.at)}`,
              )
            : tx(`${cityNm(cs[cs.length - 1])}から出国・時間未定`, `${cityNm(cs[cs.length - 1])}에서 출국 · 시간 미정`, `Leave from ${cityNm(cs[cs.length - 1])} · time not set`),
          sub: ob.fout?.no || undefined,
          ic: 'airplane-outline',
          kind: 'n',
          dur: 0,
        });
      rows.sort((x, y) => x.t - y.t);
      // 사이사이 빈 시간 (1시간 넘으면 코랄 점선 칸)
      const out: SRow[] = [];
      let cur = rows.length ? rows[0].t : hm('10:00');
      let city = cs[0];
      const multi = cs.length > 1;
      const free = (st: number, en: number) => {
        const g = en - st;
        if (g < 60) return;
        const h = Math.max(1, Math.round(g / 60));
        const pre = multi && city !== cs[0] ? tx(`${cityNm(city)}で`, `${cityNm(city)}에서 `, `${cityNm(city)}: `) : '';
        out.push({
          t: st,
          noTime: true,
          // 빈 시간 칸 (민 2026-12-17): 제목이 곧 안내라서 아래 '맡겨 두세요' 줄은 빼요
          title: tx(
            `${pre}この${h}時間の予定、私たちにおまかせください`,
            `${pre}이 ${h}시간의 일정, 저희에게 맡겨 두세요`,
            `${pre}${pre ? 'l' : 'L'}eave these ${h} hour${h > 1 ? 's' : ''} to us`,
          ),
          sub:
            st >= hm('17:00')
              ? tx('夕食・夜景', '저녁·야경', 'Dinner · night views')
              : pre
                ? tx(`${cityNm(city)}の場所で埋めます`, `${cityNm(city)} 장소로 채워요`, `We'll fill it with places in ${cityNm(city)}`)
                : undefined,
          ic: 'sparkles-outline',
          kind: 'free',
          dur: g,
        });
      };
      rows.forEach((x) => {
        free(cur, x.t);
        out.push(x);
        cur = Math.max(cur, x.t + x.dur);
        if (x.to) city = x.to;
      });
      if (!last) free(cur, endAt);
      body.push(
        <View key={`d${k}`} style={r.stDay} testID={`stack-day-${k}`}>
          <View style={r.stHead}>
            <Text style={r.stH}>{tx(`${k + 1}日目`, `${k + 1}일차`, `Day ${k + 1}`)}</Text>
            <Text style={r.stHS} numberOfLines={1}>
              {tx(`12/${d} ${wdOf(d)}・${cs.map(cityNm).join(' → ')}`, `12/${d} ${wdOf(d)} · ${cs.map(cityNm).join(' → ')}`, `${wdOf(d)} 12/${d} · ${cs.map(cityNm).join(' → ')}`)}
            </Text>
            <View style={{ flex: 1 }} />
            <Pressable
              style={r.stAdd}
              onPress={() => {
                setFEdit(null);
                setFName('');
                setFPlace(null);
                setFHits(null);
                setFDay(k);
                setFOpen(true);
              }}
              testID={`stack-add-${k}`}
            >
              <Text style={r.stAddT}>{tx('+ 予約を入れる', '+ 예약 넣기', '+ Add a booking')}</Text>
            </Pressable>
          </View>
          {out.map((x, i) =>
            x.fx && x.fx.id === fEdit ? (
              <View key={x.fx.id} style={r.stForm}>
                {fForm}
              </View>
            ) : (
              <Pressable
                key={i}
                disabled={!x.fx}
                onPress={() => x.fx && editFixed(x.fx)}
                style={[r.stRow, x.kind === 'mv' && r.stRowMv, x.kind === 'free' && r.stRowFree]}
                testID={x.fx ? 'fixed-item' : undefined}
              >
                {x.noTime ? null : <Text style={r.stT}>{fmtHM(x.t)}</Text>}
                <Ionicons
                  name={x.ic}
                  size={20}
                  color={x.kind === 'free' ? '#C43A26' : x.kind === 'mv' ? '#2F6F9F' : x.kind === 'fx' ? '#7a5cc2' : NAVY}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[r.stRT, x.kind === 'free' && { color: '#C43A26' }]} numberOfLines={2}>
                    {x.title}
                  </Text>
                  {x.sub ? (
                    <Text style={r.stRS} numberOfLines={1}>
                      {x.sub}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            ),
          )}
          {fOpen && !fEdit && fDay === k ? <View style={r.stForm}>{fForm}</View> : null}
        </View>,
      );
    }
    body.push(
      <Text key="n" style={r.foot2}>
        {tx(
          `${route}・外せない予定だけ先に置きました。空き時間は選んだ好み(${likesJa} · ${PACE_SHORT[taste.pace][0]}${taste.who ? ` · ${WHO_SHORT[taste.who][0]}` : ''})で埋めます。移動は${moveJa}を優先します。`,
          `${route} · 꼭 지킬 일정만 먼저 놓았어요. 빈 시간은 고른 취향(${likesKo} · ${PACE_SHORT[taste.pace][1]}${taste.who ? ` · ${WHO_SHORT[taste.who][1]}` : ''})대로 채워요. 이동은 ${moveKo} 먼저 찾아요.`,
          `${route} · We placed only your must-keep plans first. We fill the free time to your taste (${likesEn} · ${toEn(PACE_SHORT[taste.pace][0])}${taste.who ? ` · ${toEn(WHO_SHORT[taste.who][0])}` : ''}) and look for ${moveEn} first.`,
        )}
      </Text>,
    );
    summary = '';
    goLabel = tx('✨ この一日、おまかせください', '✨ 이 하루, 저희에게 맡기기', '✨ Leave this day to us');
  }

  const hk = step === 2 && dp === 1 ? 20 : step === 1 && rp === 1 ? 10 : step;
  const back = () => (step === 2 && dp === 1 ? slideTo(0) : step === 1 && rp === 1 ? slideTo(0, setRp) : setStep((x) => x - 1));
  return (
    <View style={[StyleSheet.absoluteFill, r.wrap]} testID="region">
      <View style={[r.head, { paddingTop: insets.top > 0 ? insets.top : 8 }]}>
        {step < 5 ? (
          <>
            <View style={r.segRow}>
              {step > 1 || rp === 1 ? (
                <Pressable
                  style={r.back}
                  onPress={back}
                  hitSlop={8}
                  testID="region-back"
                >
                  <Ionicons name="chevron-back" size={28} color={NAVY} />
                </Pressable>
              ) : (
                <View style={{ width: 0 }} />
              )}
              <View style={r.segs}>
                {[1, 2, 3, 4].map((i) => (
                  <View key={i} style={[r.seg, i <= step && r.segOn]} />
                ))}
              </View>
              {step === 3 || step === 4 || (step === 1 && rp === 1) ? (
                <Pressable
                  style={r.skip}
                  onPress={() => {
                    // 구역 건너뛰기 = 고른 구 없이 날짜로
                    if (step === 1) setAreas({});
                    setStep(step + 1);
                  }}
                  testID="region-skip"
                >
                  <Text style={r.skipT}>{tx('スキップ', '건너뛰기')}</Text>
                </Pressable>
              ) : (
                <View style={{ width: step > 1 || rp === 1 ? 44 : 0 }} />
              )}
            </View>
            <Text style={r.kicker}>{`${step} / 4`}</Text>
            <Animated.View style={pgMove(36)}>
              <Text style={r.title}>
                {pick(hk === 1 && rcHead?.title ? locT(rcHead.title, HEAD[1][0]) : HEAD[hk][0])}
              </Text>
              {(() => {
                const sb = pick(hk === 1 && rcHead?.sub ? locT(rcHead.sub, HEAD[1][1]) : HEAD[hk][1]);
                return sb ? <Text style={r.sub}>{sb}</Text> : null;
              })()}
            </Animated.View>
          </>
        ) : (
          <View style={r.stTop}>
            <Pressable
              style={r.back}
              onPress={back}
              hitSlop={8}
              testID="region-back"
            >
              <Ionicons name="chevron-back" size={28} color={NAVY} />
            </Pressable>
            <Text style={r.stTitle}>{pick(HEAD[5][0])}</Text>
          </View>
        )}
      </View>
      <Animated.View style={[{ flex: 1 }, pgMove(Math.round(winH * 0.55))]}>
        <ScrollView ref={scroll} contentContainerStyle={r.list} keyboardShouldPersistTaps="handled">
        {/* 1단계 도시 카드는 관리자 게시본을 써서, 그리다 멈추면 이전 게시본으로 되돌려요 */}
        {step === 1 && rp === 0 ? (
          <RCBoundary name="region">
            {body.map((el, i) => (
              <Drop key={`${step}${dp}${rp}-${i}`} i={i}>
                {el}
              </Drop>
            ))}
          </RCBoundary>
        ) : (
          body.map((el, i) => (
            <Drop key={`${step}${dp}${rp}-${i}`} i={i}>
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
            step === 1 && rp === 0
              ? afterCities()
              : step === 2 && dp === 0
              ? slideTo(1)
              : step < 5
                ? setStep(step + 1)
                : touched
                  ? finish()
                  : setTastePop(true)
          }
          style={({ pressed }) => [
            r.go,
            goOff ? r.goOff : { opacity: pressed ? 0.85 : 1 },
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
    marginTop: 12,
  },
  tpSkT: { fontSize: 13.5, fontWeight: '800', color: '#5b6876' },
  wrap: { backgroundColor: '#fff7f2', zIndex: 89 },
  head: { paddingHorizontal: 20, paddingBottom: 8 },
  kicker: { marginTop: 14, fontSize: 14, fontWeight: '700', color: '#C43A26' },
  title: { marginTop: 4, fontSize: 30, lineHeight: 38, fontWeight: '900', color: NAVY },
  sub: { marginTop: 6, fontSize: 16, lineHeight: 23, color: '#5B6876' },
  list: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 14 },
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
  foot: { paddingHorizontal: 20, paddingTop: 10, gap: 8 },
  sel: { textAlign: 'center', fontSize: 13, fontWeight: '800', color: NAVY },
  go: { height: 60, borderRadius: 16, backgroundColor: '#FC573F', alignItems: 'center', justifyContent: 'center' },
  goOff: { backgroundColor: '#DFE3E8' },
  goText: { color: '#fff', fontSize: 19, fontWeight: '800' },
  back: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  bar: { height: 4, borderRadius: 4, backgroundColor: '#f1dcd3', marginTop: 12, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#FC573F', borderRadius: 4 },
  blk: { backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 9 },
  mh: { fontWeight: '900', color: NAVY, textAlign: 'center', marginBottom: 2, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  dayCell: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' },
  // 자세한 구역 지도 (민 2026-12-19)
  dTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  dTab: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#e4e8ee' },
  dTabOn: { backgroundColor: NAVY, borderColor: NAVY },
  dTabT: { fontSize: 14, fontWeight: '800', color: NAVY },
  dTabTOn: { color: '#fff' },
  dPicked: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14, minHeight: 34 },
  dChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 12,
    paddingRight: 10,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#fff1ec',
    borderWidth: 1.5,
    borderColor: '#ffc9bc',
  },
  dChipT: { fontSize: 13, fontWeight: '800', color: '#c8432e' },
  dChipK: { fontSize: 11, fontWeight: '600', color: '#e5806e' },
  dHint: { fontSize: 13, color: '#7a8794', lineHeight: 19 },
  cal: { backgroundColor: '#fff', borderRadius: 18, paddingTop: 14, paddingHorizontal: 12, paddingBottom: 10, gap: 10 },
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
  mTitle: { fontSize: 18, fontWeight: '700', color: NAVY, textAlign: 'center' },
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
  fc: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 2, borderColor: '#DFE3E8', paddingTop: 14, paddingBottom: 16, paddingHorizontal: 4, gap: 10 },
  fh: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  fhArt: { position: 'absolute', right: 0, top: 0, bottom: 0 },
  fhT: { fontSize: 18, fontWeight: '900', color: NAVY },
  fhS: { fontWeight: '800' },
  fhSmall: { fontSize: 14, color: '#5B6876' },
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
  wk: { height: 22, textAlign: 'center', fontSize: 13, color: '#5B6876' },
  dayIn: { backgroundColor: '#ffe3d9' },
  dayDot: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayEd: { position: 'absolute', top: 0, bottom: 0, left: 3, right: 3, borderRadius: 20, backgroundColor: '#FC573F' },
  dayText: { fontSize: 16, color: NAVY },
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
  hitN: { fontSize: 15, fontWeight: '700', color: NAVY },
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
  ocrBtn: { height: 60, borderRadius: 16, backgroundColor: '#FDEEE9', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ocrIc: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fdeee9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ocrT: { fontSize: 16, fontWeight: '700', color: '#C43A26' },
  ocrS: { fontSize: 11.5, color: '#7a8794', marginTop: 2 },
  ocrOk: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#E8F5EC', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14 },
  ocrOkT: { flex: 1, fontSize: 15, fontWeight: '700', color: '#1E6B3A' },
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
  // 아이콘과 글씨를 한 줄에 나란히 (세로로 쌓이면 말풍선이 깨져 보여요 · 민 2026-12-17)
  bub: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  bubTail: { position: 'absolute', bottom: -3, left: 10, width: 10, height: 10, borderRadius: 2, transform: [{ rotate: '45deg' }] },
  bubT: { color: '#fff', fontSize: 11.5, fontWeight: '800', ...({ whiteSpace: 'nowrap' } as object) },
  chk: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 6 },
  chkBox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#AAB4C0', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  chkBoxOn: { borderColor: '#FC573F', backgroundColor: '#FC573F' },
  chkT: { flex: 1, fontSize: 16, color: NAVY },
  chkCard: { backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4 },
  dRow: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 2, borderColor: '#DFE3E8', paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, gap: 14 },
  dLab: { fontSize: 18, fontWeight: '900', color: NAVY },
  dLabS: { fontSize: 14, color: '#5B6876' },
  dChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dChipsB: { paddingTop: 30 },
  cChip: { height: 46, paddingHorizontal: 20, borderRadius: 23, borderWidth: 2, borderColor: '#DFE3E8', backgroundColor: '#fff', justifyContent: 'center' },
  cChipOn: { borderColor: NAVY, backgroundColor: NAVY },
  cChipT: { fontSize: 16, fontWeight: '700', color: NAVY },
  cChipTOn: { color: '#fff' },
  apFixed: { fontSize: 14, fontWeight: '800', color: '#1f4f8f' },
  apChg: { fontSize: 12.5, fontWeight: '700', color: '#7a8794', textDecorationLine: 'underline', marginLeft: 6 },
  flLine: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F4F5F7', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  flLineT: { fontSize: 14, fontWeight: '700', color: NAVY },
  flLineS: { fontSize: 14, color: '#5B6876' },
  dChg: { fontSize: 12.5, fontWeight: '800', color: '#e5533d', textDecorationLine: 'underline' },
  manLink: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  manLinkT: { fontSize: 13.5, fontWeight: '700', color: '#5b6876', textDecorationLine: 'underline' },
  // 시안 맞춤 (2026-12-17)
  segRow: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44 },
  segs: { flex: 1, flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#DFE3E8' },
  segOn: { backgroundColor: '#FC573F' },
  skip: { minWidth: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  skipT: { fontSize: 15, color: '#5B6876' },
  stTop: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 52 },
  stTitle: { flex: 1, fontSize: 22, fontWeight: '900', color: NAVY },
  fcOn: { borderColor: '#FC573F' },
  in2Busy: { position: 'absolute', right: 26, top: 14, fontSize: 16, color: '#5B6876' },
  sumBox: { backgroundColor: '#fff', borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center', gap: 2 },
  sumBoxT: { fontSize: 15, color: '#5B6876' },
  sumBoxN: { fontSize: 24, fontWeight: '900', color: '#C43A26' },
  dayPill: { position: 'absolute', top: 0, bottom: 0, left: 2, right: 2, borderRadius: 22 },
  dayPillEd: { backgroundColor: '#FC573F' },
  dayPillMid: { backgroundColor: '#FDEEE9' },
  dayTextMid: { color: '#C43A26', fontWeight: '700' },
  dayTextEd: { color: '#fff', fontWeight: '900' },
  tipBox: { backgroundColor: '#FFEADF', borderWidth: 1.5, borderColor: '#F6D2C1', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16 },
  tipT: { fontSize: 15, lineHeight: 22, color: NAVY },
  sumBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  sumBarT: { flex: 1, fontSize: 15, fontWeight: '700', color: NAVY },
  sumBarN: { fontSize: 15, fontWeight: '900', color: '#C43A26' },
  sumBarC: { fontSize: 14, color: '#5B6876', textDecorationLine: 'underline' },
  foot2: { fontSize: 13, lineHeight: 20, color: '#5B6876', paddingHorizontal: 4 },
  hRes: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F4F5F7', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, marginHorizontal: 12 },
  hResIc: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  hResT: { fontSize: 16, fontWeight: '700', color: NAVY },
  hResSub: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  hResS: { flex: 1, fontSize: 13, color: '#5B6876' },
  stSum: { backgroundColor: NAVY, borderRadius: 18, paddingVertical: 16, paddingHorizontal: 18, gap: 6 },
  stSumS: { fontSize: 13, color: '#fff', opacity: 0.8 },
  stRoute: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  stRouteT: { fontSize: 16, fontWeight: '700', color: '#fff' },
  stDay: { gap: 8 },
  stHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  stH: { fontSize: 18, fontWeight: '900', color: NAVY },
  stHS: { flexShrink: 1, fontSize: 14, color: '#5B6876' },
  stAdd: { height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 2, borderColor: '#DFE3E8', backgroundColor: '#fff', justifyContent: 'center' },
  stAddT: { fontSize: 14, fontWeight: '700', color: NAVY },
  stRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  stRowMv: { backgroundColor: '#FFEADF', borderWidth: 1.5, borderColor: '#F6D2C1' },
  stRowFree: { backgroundColor: 'transparent', borderWidth: 2, borderStyle: 'dashed', borderColor: '#FC573F' },
  stT: { width: 44, fontSize: 13, color: '#5B6876' },
  stRT: { fontSize: 15, fontWeight: '700', color: NAVY },
  stRS: { fontSize: 13, color: '#5B6876', marginTop: 2 },
  stForm: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 2, borderColor: '#FC573F', paddingVertical: 14, gap: 10 },
});
