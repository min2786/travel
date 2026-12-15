/**
 * 첫 실행 온보딩 (지역·날짜·항공편·숙소·스택). 1단계: 여행 지역 고르기 (민 2026-12-15, 처음엔 대구·경주·부산).
 * 여러 곳을 고르면 누른 순서대로 번호가 붙고, 그 순서로 이어서 일정을 짜요.
 */
import { useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { ClipPath, Defs, Ellipse, G, Image as SvgImage, Line, Rect } from 'react-native-svg';

import { tasteCards } from './Taste';
import { LIKE_SHORT, PACE_SHORT, WHO_SHORT, useTaste } from './tasteStore';
import { useI18n, type Localized } from '../i18n';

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

/** 오른쪽 56% 그림, 왼쪽 가장자리는 큰 타원 곡선(가운데 오른쪽 끝·60% 아래, 반지름 0.845w × 0.825h) */
const ART_ANCHOR: Record<string, number> = { daegu: 0.8, seoul: 0.84, daejeon: 0.84 };
function RegionArt({ id, dim }: { id: string; dim?: boolean }) {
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
          <SvgImage
            href={REGION_ART[id]}
            x={x}
            y={0}
            width={iw}
            height={h}
            preserveAspectRatio="none"
            clipPath={`url(#${cid})`}
          />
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

type Fixed = { ja: string; ko: string; subJa: string; subKo: string };
interface OB {
  d0: number;
  d1: number;
  pick: 0 | 1;
  fin: boolean;
  fout: boolean;
  ht: boolean;
  fx: Fixed[];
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
      <Text style={r.badgeText}>{n || ''}</Text>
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

function Field({
  icon,
  ph,
  value,
  onFind,
  label,
}: {
  icon: React.ReactNode;
  ph: string;
  value: string;
  onFind: () => void;
  label: string;
}) {
  const [t, setT] = useState(value);
  useEffect(() => setT(value), [value]);
  return (
    <View style={r.in2}>
      <View style={r.in2L}>
        {icon}
        <TextInput style={r.in2I} placeholder={ph} placeholderTextColor="#9aa3ad" value={t} onChangeText={setT} />
      </View>
      <Pressable style={r.in2B} onPress={onFind}>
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
    L('どこへ旅行しますか？', '어디로 여행 가세요?'),
    L('いくつか選ぶと、選んだ順につないで旅程を作ります。', '여러 곳을 고르면 고른 순서대로 이어서 일정을 짜요.'),
  ],
  2: [
    L('いつ行きますか？', '언제 가세요?'),
    L('到着する日と帰る日をタップしてください。', '도착하는 날과 떠나는 날을 눌러 주세요.'),
  ],
  3: [
    L('飛行機を教えてください', '비행기를 알려 주세요'),
    L(
      '搭乗する便を入れると、より正確な旅程をご案内できます。',
      '탑승한 항공편 정보를 입력하면, 더 정확한 일정 안내가 가능해요.',
    ),
  ],
  4: [
    L('宿と外せない予定', '숙소와 꼭 지킬 일정'),
    L(
      '宿と、時間に合わせて予約した公演・レストランがあれば教えてください。',
      '숙소와, 시간에 맞춰 예약한 공연·식당이 있다면 알려 주세요.',
    ),
  ],
  5: [
    L('どんな旅が好き？', '어떤 여행 좋아하세요?'),
    L(
      'いくつか選ぶだけで、空き時間を好みに合わせて埋めます。',
      '몇 가지만 골라 주시면 빈 시간을 취향대로 채워 드릴게요.',
    ),
  ],
  6: [
    L('旅のブロックができました', '여행 스택이 생겼어요'),
    L(
      '外せない予定だけ先に置きました。空き時間は好みに合わせてAIが埋めます。',
      '꼭 지킬 일정만 먼저 놓았어요. 빈 시간은 취향대로 AI가 채워 드릴게요.',
    ),
  ],
};

/**
 * 첫 실행 온보딩 (민 확정 2026-12-15): 1 지역 → 2 날짜 → 3 항공편 → 4 숙소·꼭 지킬 일정 → 5 여행 취향 → 6 스택 확인.
 * 모든 단계는 건너뛸 수 있어요. 시간·편명은 샘플.
 */
export function Onboarding({ onDone }: { onDone: (ids: string[]) => void }) {
  const { tx, pick, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(1);
  const [toast, setToast] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [ob, setOb] = useState<OB>({ d0: 21, d1: 22, pick: 1, fin: false, fout: false, ht: false, fx: [] });
  const scroll = useRef<ScrollViewInstance>(null);
  const bar = useRef(new Animated.Value(20)).current;
  const [taste, setTaste] = useTaste();
  // 5단계에서 하나라도 눌렀는지 (기본값만으로는 안 쳐요) · 안 눌렀으면 6단계에서 "아직 취향을 몰라요" 팝업
  const [touched, setTouched] = useState(false);
  const [tastePop, setTastePop] = useState(false);
  useEffect(() => {
    Animated.timing(bar, { toValue: Math.min(100, step * 20), duration: 400, useNativeDriver: false }).start();
    scroll.current?.scrollTo({ y: 0, animated: false });
    setToast('');
  }, [step, bar]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toast]);
  // 지역 여러 곳 (민 2026-12-15 다시 복수 선택): 고른 순서대로 이어서 일정
  const toggle = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const names = sel.map((id) => pick(REGIONS.find((g) => g.id === id)!.name));
  const route = names.join(' → ') || tx('大邱', '대구');
  const up = (p: Partial<OB>) => setOb((o) => ({ ...o, ...p }));
  const nights = ob.d1 - ob.d0;
  const ja = lang === 'ja';

  let body: React.ReactNode[] = [];
  let summary = '';
  let goLabel = '';
  let goOff = false;

  if (step === 1) {
    body = REGIONS.map((g) => {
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
            {REGION_ART[g.id] ? <RegionArt id={g.id} dim /> : <SoonArt />}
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
          <RegionArt id={g.id} />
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
        <Text style={r.soon}>{tx('全州・済州もまもなく追加', '전주 · 제주도 곧 추가돼요')}</Text>
        <View style={r.rule} />
      </View>,
    );
    summary = sel.length ? names.join(' → ') : tx('地域を選んでください', '지역을 골라 주세요');
    goLabel =
      sel.length > 1
        ? tx(`${sel.length}つの地域をつないで旅程を作る`, `${sel.length}곳 이어서 일정 짜기`)
        : tx('この地域で旅程を作る', '이 지역으로 일정 짜기');
    goOff = !sel.length;
  } else if (step === 2) {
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
            '帰国便の時間に合わせて、最終日は空港から逆算します。',
            '출국 시간에 맞춰 마지막 날은 공항에서 거꾸로 계산해요.',
          )}
        </Text>
      </View>,
      <View key="sum" style={r.sumPill}>
        <Ionicons name="airplane" size={20} color="#FC573F" />
        <Text style={r.sumText}>
          <Text style={{ fontWeight: '900' }}>12.{ob.d0}</Text>
          <Text style={r.sumSmall}> ({wd(ob.d0)})</Text>
          {'  ~  '}
          <Text style={{ fontWeight: '900' }}>12.{ob.d1}</Text>
          <Text style={r.sumSmall}> ({wd(ob.d1)})</Text>
          {'  ·'}
        </Text>
        <Text style={r.sumChip}>{tx(`${nights}泊${nights + 1}日`, `${nights}박 ${nights + 1}일`)}</Text>
      </View>,
    ];
    summary = '';
    goLabel = tx('次へ ›', '다음 ›');
  } else if (step === 3) {
    // 3단계 v2 (민 샘플 2026-12-15): 도착·출국 카드 2장, 필드 + 찾기, 칩 3개, 요약 알약
    const W = tx('日月火水木金土', '일월화수목금토');
    const wd = (d: number) => W[(d + 1) % 7];
    const chips = (
      <View style={r.ch}>
        <Chip
          icon={<Ionicons name="airplane" size={14} color="#FC573F" />}
          label={tx('便の確認', '항공편 확인·스케줄')}
        />
        <Chip icon={<Ionicons name="pencil" size={14} color="#FC573F" />} label={tx('写真で入力', '사진 직접 입력')} />
        <Chip icon={<Ionicons name="scan-outline" size={15} color="#2f6fd0" />} label={tx('eチケット', 'e티켓 스캔')} />
      </View>
    );
    const flight = (k: 'fin' | 'fout', up1: boolean, d: number, res: React.ReactNode) => (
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
              style={{ transform: [{ rotate: up1 ? '-30deg' : '30deg' }] }}
            />
            <Text style={r.fhT}>
              {up1 ? tx('韓国到着', '한국 도착') : tx('韓国出国', '한국 출국')}
              <Text style={r.fhS}>{` · 12.${d} (${wd(d)})`}</Text>
            </Text>
          </>
        }
      >
        <Field
          icon={
            <Ionicons name="airplane-outline" size={18} color="#7a8794" style={{ transform: [{ rotate: '45deg' }] }} />
          }
          ph={tx('便名 (例: TW241)', '항공편 (예: TW241)')}
          value={ob[k] ? (k === 'fin' ? 'TW241' : 'TW242') : ''}
          onFind={() => up({ [k]: true })}
          label={tx('検索', '찾기')}
        />
        {res}
        {chips}
      </FCard>
    );
    body = [
      flight(
        'fin',
        true,
        ob.d0,
        ob.fin ? (
          <Res
            title={tx('✈ TW241・成田 08:40 → 大邱 11:05', '✈ TW241 · 나리타 08:40 → 대구 11:05')}
            sub={tx(
              '入国審査・荷物・SIM/両替 → 12:50 空港出発にしました',
              '입국 심사·짐·유심/환전 → 12:50 공항 출발로 잡았어요',
            )}
          />
        ) : null,
      ),
      flight(
        'fout',
        false,
        ob.d1,
        ob.fout ? (
          <Res
            title={tx('✈ TW242・大邱 18:30 → 成田 20:40', '✈ TW242 · 대구 18:30 → 나리타 20:40')}
            sub={tx(
              '2時間前の16:30までに空港へ・最終日はここから逆算',
              '2시간 전 16:30까지 공항 도착 · 마지막 날은 여기서 거꾸로 계산',
            )}
          />
        ) : null,
      ),
      <View key="n" style={r.note3}>
        <Ionicons name="information-circle-outline" size={20} color="#7a8794" />
        <Text style={r.note3Text} numberOfLines={1} adjustsFontSizeToFit>
          {tx(
            '便名は予約確認書・eチケット・搭乗券で確認できます。',
            '항공편은 예약 확인서, e티켓, 탑승권 등에서 확인할 수 있어요.',
          )}
        </Text>
      </View>,
      <View key="sum" style={[r.sumPill, r.sumFl]}>
        <Ionicons name="airplane" size={18} color="#FC573F" style={{ transform: [{ rotate: '45deg' }] }} />
        <Text style={[r.sumFlT, ob.fin && r.ok]}>{tx('韓国到着', '한국 도착') + (ob.fin ? ' ✓' : '')}</Text>
        <Text style={r.sumFlT}>→</Text>
        <Text style={[r.sumFlT, ob.fout && r.ok]}>{tx('韓国出国', '한국 출국') + (ob.fout ? ' ✓' : '')}</Text>
      </View>,
    ];
    summary = '';
    goLabel =
      ob.fin && ob.fout
        ? tx('入力を終えて次へ ›', '입력 완료하고 다음 ›')
        : tx('いったんスキップして次へ ›', '일단 건너뛰고 다음 ›');
  } else if (step === 4) {
    // 4단계 v2: 숙소 카드 + 꼭 지킬 일정 카드 + 패키지 안내
    body = [
      <FCard
        key="ht"
        art={OB_ART.hotel}
        artAr={412 / 88}
        tall
        head={
          <>
            <View style={r.obIc}>
              <Ionicons name="bed-outline" size={19} color="#FC573F" />
            </View>
            <Text style={r.fhT}>{tx('宿', '숙소')}</Text>
          </>
        }
      >
        <Field
          icon={<Ionicons name="search" size={18} color="#7a8794" />}
          ph={tx('宿の名前 (例: 大邱グランドホテル)', '숙소 이름 (예: 대구 그랜드호텔)')}
          value={ob.ht ? tx('東城路ホテル', '동성로 호텔') : ''}
          onFind={() => up({ ht: true })}
          label={tx('検索', '찾기')}
        />
        {ob.ht ? (
          <Res
            title={tx('🏨 東城路ホテル (サンプル)', '🏨 동성로 호텔 (샘플)')}
            sub={tx(
              `12/${ob.d0} チェックイン 15:00・12/${ob.d1} チェックアウト 11:00・着いたら荷物を先に預ける`,
              `12.${ob.d0} 체크인 15:00 · 12.${ob.d1} 체크아웃 11:00 · 도착하면 짐 먼저 맡기기`,
            )}
          />
        ) : null}
        <View style={r.ch}>
          <Chip
            fit
            icon={<Ionicons name="bed-outline" size={14} color="#bf0000" />}
            label={tx('楽天トラベル', '楽天トラベルのメール')}
          />
          <Chip
            fit
            icon={
              <View style={r.bk}>
                <Text style={r.bkT}>B</Text>
              </View>
            }
            label={tx('Booking.com', 'Booking.com 메일')}
          />
          <Chip fit keep label={tx('あとで', 'あとで', 'Later')} />
        </View>
      </FCard>,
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
        {ob.fx.map((x, i) => (
          <Res key={i} fixed title={`🔒 ${tx(x.ja, x.ko)}`} sub={tx(x.subJa, x.subKo)} />
        ))}
        <Pressable
          style={r.add2}
          onPress={() =>
            ob.fx.length < 1 &&
            up({
              fx: [
                {
                  ja: `12/${ob.d0} 18:20 夕食の予約・安芝廊コプチャン通り`,
                  ko: `12.${ob.d0} 18:20 저녁 예약 · 안지랑 곱창골목`,
                  subJa: '時間固定・前後の予定はこの時間に合わせて組みます',
                  subKo: '시간 고정 · 앞뒤 일정은 이 시간에 맞춰 짜요',
                },
              ],
            })
          }
        >
          <Text style={r.add2Text}>{tx('＋ 外せない予定を追加', '＋ 꼭 지킬 일정 추가')}</Text>
        </Pressable>
      </FCard>,
      <View key="pk" style={r.pk}>
        <Ionicons name="information-circle-outline" size={20} color="#7a8794" />
        <Text style={r.pkText}>
          {tx(
            'パッケージ旅行なら日程表の写真1枚で\n飛行機・宿・予定をまとめて読み込めます。',
            '패키지 여행이면 일정표 사진 한 장으로\n비행기와 숙소, 일정을 함께 불러올 수 있어요.',
          )}
        </Text>
        <Image source={OB_ART.pk} style={r.pkImg} />
      </View>,
      <View key="sum" style={[r.sumPill, r.sumFl]}>
        <Ionicons name="bed-outline" size={18} color="#FC573F" />
        <Text style={[r.sumFlT, ob.ht && r.ok]}>{ob.ht ? tx('宿 ✓', '숙소 ✓') : tx('宿 未定', '숙소 미정')}</Text>
        <Text style={r.sumFlT}>·</Text>
        <Text style={r.sumFlT}>{tx(`外せない予定 ${ob.fx.length}件`, `꼭 지킬 일정 ${ob.fx.length}개`)}</Text>
      </View>,
    ];
    summary = '';
    goLabel = tx('旅程を作る ›', '여행 일정 만들기 ›');
  } else if (step === 5) {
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
    body = Array.from({ length: n }, (_, k) => {
      const first = k === 0;
      const last = k === n - 1;
      const rows: [string, string, string][] = [];
      if (first)
        rows.push([
          '11:05',
          ob.fin
            ? tx('大邱空港 到着 (TW241 11:05着)', '대구공항 도착 (TW241 11:05 착)')
            : tx('大邱空港 到着・時間未定', '대구공항 도착 · 시간 미정'),
          '#102F5A',
        ]);
      if (first && ob.ht) rows.push(['13:10', tx('宿に荷物を預ける', '숙소에 짐 맡기기'), '#2f6f9f']);
      if (first)
        ob.fx.forEach(() =>
          rows.push(['18:20', tx('夕食の予約・安芝廊コプチャン通り', '저녁 예약 · 안지랑 곱창골목'), '#7a5cc2']),
        );
      if (first && ob.ht) rows.push(['20:30', tx('宿へ', '숙소로'), '#2f6f9f']);
      if (last && ob.ht) rows.push(['09:40', tx('チェックアウト', '체크아웃'), '#2f6f9f']);
      if (last)
        rows.push([
          '16:30',
          ob.fout ? tx('大邱空港・18:30発', '대구공항 · 18:30 출발') : tx('空港・時間未定', '공항 · 시간 미정'),
          '#102F5A',
        ]);
      rows.sort((a, b) => a[0].localeCompare(b[0]));
      return (
        <View key={k} style={r.blk}>
          <Text style={r.lb}>{tx(`${k + 1}日目・12/${ob.d0 + k}`, `${k + 1}일차 · 12.${ob.d0 + k}`)}</Text>
          {rows.map(([tm, label, c], i) => (
            <View key={i} style={r.row}>
              <Text style={r.rowT}>{tm}</Text>
              <View style={[r.rowDot, { backgroundColor: c }]} />
              <Text style={r.rowL}>{label}</Text>
            </View>
          ))}
          <Text style={r.gap}>{tx('✨ 空き時間 約6時間・AIが埋める場所', '✨ 빈 시간 약 6시간 · AI가 채울 자리')}</Text>
        </View>
      );
    });
    body.push(
      <Text key="n" style={r.note}>
        {tx(
          `${route}・外せない予定だけ先に置きました。空き時間は選んだ好み(${likesJa} · ${PACE_SHORT[taste.pace][0]}${taste.who ? ` · ${WHO_SHORT[taste.who][0]}` : ''})で埋めます。`,
          `${route} · 꼭 지킬 일정만 먼저 놓았어요. 빈 시간은 고른 취향(${likesKo} · ${PACE_SHORT[taste.pace][1]}${taste.who ? ` · ${WHO_SHORT[taste.who][1]}` : ''})대로 채워요.`,
        )}
      </Text>,
    );
    summary = tx(`空き時間 約${n * 6}時間`, `빈 시간 약 ${n * 6}시간`);
    goLabel = tx('✨ AIで空き時間を埋める', '✨ AI로 빈 시간 채우기');
  }

  return (
    <View style={[StyleSheet.absoluteFill, r.wrap]} testID="region">
      <View style={[r.head, { paddingTop: insets.top > 0 ? insets.top + 44 : 52 }]}>
        {step > 1 ? (
          <Pressable style={[r.back, { top: insets.top > 0 ? insets.top + 4 : 10 }]} onPress={() => setStep((x) => x - 1)} hitSlop={8}>
            <Ionicons name="chevron-back" size={26} color={NAVY} />
          </Pressable>
        ) : null}
        <Text style={r.kicker}>{step < 6 ? `STEP ${step} / 5` : tx('確認', '확인')}</Text>
        <Text style={r.title}>{pick(HEAD[step][0])}</Text>
        <Text style={r.sub}>{pick(HEAD[step][1])}</Text>
        <View style={r.bar}>
          <Animated.View
            style={[r.barFill, { width: bar.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }]}
          />
        </View>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={r.list} keyboardShouldPersistTaps="handled">
        {body.map((el, i) => (
          <Drop key={`${step}-${i}`} i={i}>
            {el}
          </Drop>
        ))}
      </ScrollView>
      {tastePop ? (
        <TastePop
          onPick={() => {
            setTastePop(false);
            setStep(5);
          }}
          onSkip={() => {
            setTastePop(false);
            onDone(sel);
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
          onPress={() => (step < 6 ? setStep(step + 1) : touched ? onDone(sel) : setTastePop(true))}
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
  sumFl: { alignSelf: 'center', paddingVertical: 11, paddingHorizontal: 22, gap: 10, marginTop: 6 },
  sumFlT: { fontSize: 15, fontWeight: '900', color: NAVY },
  ok: { color: '#0b8a4f' },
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
});
