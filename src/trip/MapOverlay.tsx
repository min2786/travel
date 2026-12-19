/**
 * 전체 경로 지도 (왼쪽으로 밀면 오른쪽에서 들어와요).
 * 파스텔 일러스트 지도 위에 번호 핀 + 지나온 길(남색 실선) + 남은 길(코랄 점선) + 이동 중(청록).
 * 손가락 두 개로 확대, 끌어서 이동, 두 번 탭 확대, +/- 버튼, 내 위치로 가기.
 * 실제 앱에서는 Mapbox/MapLibre 파스텔 스타일 + 명소 일러스트로 바꿀 예정이에요.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Animated, PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Image as SvgImage,
  Line,
  Path,
  Pattern,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

import type { StopContent } from '../data/daegu';
import { GEO, MAP_POS } from '../data/scenario';
import { REAL_MAP, RealMap } from '../ui/RealMap';
import { EMPTY_ART } from './EmptyStates';
import type { PlanStop } from '../engine';
import { useI18n, txFor, type Lang } from '../i18n';
import { colors, kindColors } from '../ui/theme';

const VB = { x: 0, y: 20, w: 393, h: 600 };

function posOf(list: PlanStop[], i: number): [number, number] {
  const p = MAP_POS[list[i].id];
  if (p) return p;
  let a = i - 1;
  let b = i + 1;
  while (a >= 0 && !MAP_POS[list[a].id]) a--;
  while (b < list.length && !MAP_POS[list[b].id]) b++;
  const A = a >= 0 ? MAP_POS[list[a].id] : [196, 300];
  const B = b < list.length ? MAP_POS[list[b].id] : A;
  return [(A[0] + B[0]) / 2 + 16, (A[1] + B[1]) / 2 - 14];
}

/** 흰 테두리 글자 (지도 위에서 잘 읽히게) */
function HaloText(p: {
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  size: number;
  weight: string;
  fill: string;
  halo: string;
  text: string;
}) {
  const base = { x: p.x, y: p.y, textAnchor: p.anchor, fontSize: p.size, fontWeight: p.weight } as const;
  return (
    <G>
      <SvgText {...base} fill={p.halo} stroke={p.halo} strokeWidth={3.5} strokeLinejoin="round">
        {p.text}
      </SvgText>
      <SvgText {...base} fill={p.fill}>
        {p.text}
      </SvgText>
    </G>
  );
}

const Tree = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <G transform={`translate(${x} ${y}) scale(${s})`}>
    <Rect x={-1.5} y={4} width={3} height={6} rx={1} fill="#b08a62" />
    <Circle r={7} fill="#9fd19a" />
    <Circle cx={-2.5} cy={-2} r={2.2} fill="#bfe3b6" />
  </G>
);
const Cloud = ({ x, y }: { x: number; y: number }) => (
  <G transform={`translate(${x} ${y})`} fill="#fff" opacity={0.9}>
    <Ellipse rx={16} ry={7} />
    <Circle cx={-6} cy={-5} r={7} />
    <Circle cx={5} cy={-7} r={8} />
  </G>
);

/* eslint-disable @typescript-eslint/no-require-imports */
const STK = {
  gatbawi: require('../../assets/map/gatbawi.png'),
  airport: require('../../assets/map/airport.png'),
  tower83: require('../../assets/map/tower83.png'),
  seomun: require('../../assets/map/seomun.png'),
  gyesan: require('../../assets/map/gyesan.png'),
  cheongna: require('../../assets/map/cheongna.png'),
  kgs: require('../../assets/map/kgs.png'),
  bakery: require('../../assets/map/bakery.png'),
  dongseongro: require('../../assets/map/dongseongro.png'),
  suseong: require('../../assets/map/suseong.png'),
  apsan: require('../../assets/map/apsan.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** 명소 스티커 (민 ChatGPT 2026-12-15): [그림, 가운데 x, y, 너비, 이름 ja, ko, 글자색] — 393 폭 지도 좌표 */
const STICKERS: [keyof typeof STK, number, number, number, string, string, string][] = [
  ['gatbawi', 118, 92, 50, '八公山カッバウィ', '팔공산 갓바위', '#4f8a4c'],
  ['airport', 356, 70, 52, '大邱空港', '대구공항', '#2f6f9f'],
  ['tower83', 34, 212, 52, '83タワー', '83타워', '#cc3a1f'],
  ['seomun', 38, 318, 46, '西門市場', '서문시장', '#a0307a'],
  ['gyesan', 66, 372, 48, '桂山聖堂・近代路地', '계산성당 · 근대골목', '#6e5a43'],
  ['cheongna', 140, 414, 40, '青蘿の丘', '청라언덕', '#4f8a4c'],
  ['kgs', 272, 440, 44, 'キム・グァンソク通り', '김광석길', '#6d5bb8'],
  ['bakery', 362, 296, 38, '', '', '#d0461e'],
  ['dongseongro', 346, 378, 50, '東城路', '동성로', '#a0307a'],
  ['suseong', 352, 452, 56, '寿城池', '수성못', '#4a8db0'],
  ['apsan', 52, 470, 48, '前山', '앞산', '#4f8a4c'],
];

const ROADS =
  'M-200 230 C120 224 260 236 593 228 M204 -300 C196 150 206 380 198 860 M110 334 C210 372 300 420 593 568 M150 -300 C158 180 162 380 172 860';
const RIVER = 'M-10 -200 C10 0 0 60 10 110 C70 140 75 225 108 288 S96 425 52 860';

/** 대구 일러스트 바탕: 신천, 길, 녹지 + 명소 스티커 (핀·경로는 위에 그려요) */
const Background = memo(function Background({ lang }: { lang: Lang }) {
  const ko = lang === 'ko';
  const lb = (ja: string, kk: string) => (ko ? kk : lang === 'ja' ? ja : txFor(lang, ja, kk));
  return (
    <>
      <Defs>
        <Pattern id="dot" width={14} height={14} patternUnits="userSpaceOnUse">
          <Circle cx={2} cy={2} r={1} fill="#f0e3cc" />
        </Pattern>
      </Defs>
      <Rect x={-200} y={-300} width={793} height={1160} fill="#fdf6e9" />
      <Rect x={-200} y={-300} width={793} height={1160} fill="url(#dot)" />
      <Path d="M300 380 C330 360 380 370 393 390 V560 H250 C250 500 270 410 300 380Z" fill="#e3f1d8" />
      <Path d="M262 262 C282 252 340 255 350 275 C360 298 335 318 305 318 C275 318 252 298 262 262Z" fill="#e3f1d8" />
      <Path d={RIVER} fill="none" stroke="#bfe2f2" strokeWidth={22} strokeLinecap="round" />
      <Path
        d={RIVER}
        fill="none"
        stroke="#fff"
        strokeWidth={2}
        strokeDasharray="3 14"
        strokeLinecap="round"
        opacity={0.9}
      />
      <SvgText x={22} y={160} fontSize={10} fill="#6aa7c6" fontWeight="800" transform="rotate(-84 22 160)">
        {lb('新川 〰', '신천 〰')}
      </SvgText>
      <G fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Path d={ROADS} stroke="#f1dfc3" strokeWidth={11} />
        <Path d={ROADS} stroke="#fffdf8" strokeWidth={7} />
      </G>
      <Cloud x={330} y={60} />
      <Cloud x={80} y={40} />
      <Cloud x={300} y={160} />
      <Tree x={300} y={170} />
      <Tree x={314} y={180} s={0.8} />
      <Tree x={360} y={330} />
      <Tree x={372} y={342} s={0.85} />
      <Tree x={372} y={400} />
      <Tree x={356} y={520} />
      <Tree x={380} y={500} s={0.8} />
      <Tree x={230} y={520} />
      <Tree x={130} y={470} s={0.9} />
      <Tree x={60} y={170} s={0.8} />
      {STICKERS.map(([k, x, y, w, ja, kk, c]) => (
        <G key={k}>
          <SvgImage
            href={STK[k]}
            x={x - w / 2}
            y={y - w / 2}
            width={w}
            height={w}
            preserveAspectRatio="xMidYMid meet"
          />
          {ja
            ? [
                { k: 's', stroke: '#fdf6e9', sw: 3 },
                { k: 'f', stroke: undefined, sw: 0 },
              ].map((o) => (
                <SvgText
                  key={o.k}
                  x={x}
                  y={y + w / 2 + 9}
                  textAnchor="middle"
                  fontSize={9.5}
                  fill={c}
                  fontWeight="800"
                  stroke={o.stroke}
                  strokeWidth={o.sw}
                  strokeLinejoin="round"
                >
                  {lb(ja, kk)}
                </SvgText>
              ))
            : null}
        </G>
      ))}
      {/* 나침반 */}
      <G transform="translate(30 70)">
        <Circle r={14} fill="#fff" stroke="#f1dfc3" strokeWidth={2} />
        <Path d="M0 -10 L4 0 L0 10 L-4 0Z" fill="#f4b3a8" />
        <Path d="M0 -10 L4 0 L-4 0Z" fill="#cc3a1f" />
        <SvgText y={-17} textAnchor="middle" fontSize={8} fill="#cc3a1f" fontWeight="900">
          N
        </SvgText>
      </G>
    </>
  );
});

export const MapOverlay = memo(
  function MapOverlay({
    stops,
    contentOf,
    curIndex,
    moving,
    isToday,
    onClose,
    onRoute,
    friend,
  }: {
    /** 위치 공유 중인 친구 핀 (다음 장소 근처) */
    friend?: boolean;
    stops: PlanStop[];
    contentOf: (id: string) => StopContent;
    /** 오늘이면 지금 블록 번호, 지난 날이면 stops.length, 앞날이면 -1 */
    curIndex: number;
    moving: boolean;
    isToday: boolean;
    onClose: () => void;
    onRoute: () => void;
  }) {
    const { pick, tx, lang } = useI18n();
    const insets = useSafeAreaInsets();
    const [size, setSize] = useState({ w: 393, h: 600 });
    const [mv, setMv] = useState(0);
    const tX = useRef(new Animated.Value(0)).current;
    const tY = useRef(new Animated.Value(0)).current;
    const sc = useRef(new Animated.Value(1)).current;
    const vz = useRef({ s: 1, x: 0, y: 0 });
    const pulse = useRef(new Animated.Value(0)).current;

    useEffect(() => {
      const a = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, useNativeDriver: true }));
      a.start();
      return () => a.stop();
    }, [pulse]);
    useEffect(() => {
      if (!moving) {
        setMv(0);
        return;
      }
      const id = setInterval(() => setMv((m) => Math.min(0.92, m + 0.06)), 600);
      return () => clearInterval(id);
    }, [moving]);

    const apply = (anim?: boolean) => {
      const { s, x, y } = vz.current;
      if (anim) {
        Animated.parallel([
          Animated.timing(sc, { toValue: s, duration: 300, useNativeDriver: true }),
          Animated.timing(tX, { toValue: x, duration: 300, useNativeDriver: true }),
          Animated.timing(tY, { toValue: y, duration: 300, useNativeDriver: true }),
        ]).start();
      } else {
        sc.setValue(s);
        tX.setValue(x);
        tY.setValue(y);
      }
    };
    const clamp = () => {
      const v = vz.current;
      v.s = Math.max(1, Math.min(4, v.s));
      const mx = size.w * 0.35 + ((v.s - 1) * size.w) / 2;
      const my = size.h * 0.35 + ((v.s - 1) * size.h) / 2;
      v.x = Math.max(-mx, Math.min(mx, v.x));
      v.y = Math.max(-my, Math.min(my, v.y));
    };
    /** f = 화면 위 고정점 (가운데 기준 좌표) */
    const zoom = (factor: number, fx = 0, fy = 0, anim = false) => {
      const v = vz.current;
      const ns = Math.max(1, Math.min(4, v.s * factor));
      const k = ns / v.s;
      v.x = fx - (fx - v.x) * k;
      v.y = fy - (fy - v.y) * k;
      v.s = ns;
      clamp();
      apply(anim);
    };

    const pts = useMemo(() => stops.map((_, i) => posOf(stops, i)), [stops]);
    const me: [number, number] | null =
      isToday && curIndex >= 0 && curIndex < stops.length
        ? moving && curIndex > 0
          ? [
              pts[curIndex - 1][0] + (pts[curIndex][0] - pts[curIndex - 1][0]) * mv,
              pts[curIndex - 1][1] + (pts[curIndex][1] - pts[curIndex - 1][1]) * mv,
            ]
          : pts[curIndex]
        : null;

    // SVG 좌표 → 가운데 기준 화면 좌표 (scale 1)
    const fit = Math.min(size.w / VB.w, size.h / VB.h);
    const toView = (p: [number, number]) => [(p[0] - VB.x - VB.w / 2) * fit, (p[1] - VB.y - VB.h / 2) * fit];
    const centerMe = () => {
      if (!me) return;
      const [px, py] = toView(me);
      const v = vz.current;
      v.s = Math.max(v.s, 2.2);
      v.x = -px * v.s;
      v.y = -py * v.s - size.h * 0.08;
      clamp();
      apply(true);
    };

    const g = useRef({ sx: 0, sy: 0, vx: 0, vy: 0, d: 0, s: 1, cx: 0, cy: 0, pinch: false, lastTap: 0, moved: false });
    const sizeRef = useRef(size);
    sizeRef.current = size;
    const pan = useMemo(
      () =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponder: () => true,
          onPanResponderGrant: (e) => {
            const t = e.nativeEvent.touches;
            const st = g.current;
            st.moved = false;
            st.vx = vz.current.x;
            st.vy = vz.current.y;
            st.pinch = false;
            if (t && t.length === 2) {
              st.pinch = true;
              st.d = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
              st.s = vz.current.s;
            }
          },
          onPanResponderMove: (e, gs) => {
            const t = e.nativeEvent.touches;
            const st = g.current;
            if (t && t.length === 2) {
              const d = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
              if (!st.pinch) {
                st.pinch = true;
                st.d = d;
                st.s = vz.current.s;
                st.vx = vz.current.x;
                st.vy = vz.current.y;
              }
              const ns = Math.max(1, Math.min(4, (st.s * d) / Math.max(1, st.d)));
              const k = ns / st.s;
              vz.current.s = ns;
              vz.current.x = st.vx * k;
              vz.current.y = st.vy * k;
              st.moved = true;
              clamp();
              apply();
              return;
            }
            if (st.pinch) return;
            if (Math.abs(gs.dx) + Math.abs(gs.dy) > 3) st.moved = true;
            vz.current.x = st.vx + gs.dx;
            vz.current.y = st.vy + gs.dy;
            clamp();
            apply();
          },
          onPanResponderRelease: (e) => {
            const st = g.current;
            if (st.moved) return;
            const now = Date.now();
            if (now - st.lastTap < 320) {
              const { locationX, locationY } = e.nativeEvent;
              const sz = sizeRef.current;
              zoom(vz.current.s >= 3.5 ? 1 / vz.current.s : 1.8, locationX - sz.w / 2, locationY - sz.h / 2, true);
              st.lastTap = 0;
            } else st.lastTap = now;
          },
        }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [],
    );

    const cb = useRef({ onClose, onRoute });
    cb.current = { onClose, onRoute };
    const edge = useEdgeClose(cb);
    const onLayout = (e: LayoutChangeEvent) =>
      setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
    const strip = (s: string) => s.replace(/^(ランチ・|夕食・|점심 · |저녁 · )/, '');
    const cur = isToday && curIndex >= 0 && curIndex < stops.length ? stops[curIndex] : undefined;
    const nxt = cur ? stops[curIndex + 1] : undefined;

    // 움직일 때마다 다시 그리지 않도록 지도 그림(경로·핀)은 한 번만 만들어 둬요.
    const layer = useMemo(
      () => (
        <>
          {stops.length === 0 ? (
            <>
              <SvgImage href={EMPTY_ART.noplan.src} x={126} y={150} width={140} height={140 / EMPTY_ART.noplan.ar} />
              <SvgText x={196} y={310} textAnchor="middle" fontSize={13} fill={colors.sub}>
                {tx('まだ予定がない日です', '아직 일정이 없는 날이에요')}
              </SvgText>
            </>
          ) : null}
          {pts.slice(0, -1).map((a, i) => {
            const b = pts[i + 1];
            const done = i < curIndex - 1 || (i === curIndex - 1 && !moving);
            const mvSeg = i === curIndex - 1 && moving;
            return (
              <Line
                key={`l${i}`}
                x1={a[0]}
                y1={a[1]}
                x2={b[0]}
                y2={b[1]}
                stroke={done ? colors.navy : mvSeg ? colors.teal : colors.coral}
                strokeWidth={done ? 4 : 3}
                strokeLinecap="round"
                strokeDasharray={done ? undefined : '2 7'}
                opacity={done ? 0.85 : 1}
              />
            );
          })}
          {stops.map((st, i) => {
            const [x, y] = pts[i];
            const done = i < curIndex;
            const isCur = i === curIndex;
            const c = contentOf(st.id);
            const col = done ? '#9aa4ae' : kindColors[st.kind];
            const right = x > 290;
            return (
              <G key={st.id}>
                <Ellipse cx={x} cy={y + 12} rx={7} ry={2.5} fill="#000" opacity={0.1} />
                <Circle cx={x} cy={y} r={isCur ? 13 : 11} fill={col} stroke="#fff" strokeWidth={3} />
                <SvgText x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight="900" fill="#fff">
                  {i + 1}
                </SvgText>
                {done ? (
                  <G>
                    <Circle cx={x + 9} cy={y - 9} r={7} fill="#fff" stroke={c.stampColor} strokeWidth={1.6} />
                    <SvgText x={x + 9} y={y - 6} textAnchor="middle" fontSize={8} fill={c.stampColor} fontWeight="900">
                      ✓
                    </SvgText>
                  </G>
                ) : null}
                <HaloText
                  x={x + (right ? -16 : 16)}
                  y={y + 4}
                  anchor={right ? 'end' : 'start'}
                  size={10.5}
                  weight={isCur ? '900' : '700'}
                  fill={done ? '#9aa4ae' : colors.navy}
                  halo="#fffaf0"
                  text={strip(pick(c.name)).slice(0, 16)}
                />
              </G>
            );
          })}
          {friend && isToday && curIndex >= 0 && pts.length ? (
            <G
              transform={`translate(${pts[Math.min(curIndex + 1, pts.length - 1)][0] + 22} ${
                pts[Math.min(curIndex + 1, pts.length - 1)][1] - 26
              })`}
            >
              <Circle r={17} fill="#cdeee8" stroke="#2f6f9f" strokeWidth={3} />
              <SvgText y={5} textAnchor="middle" fontSize={14} fontWeight="900" fill="#2f6f9f">
                {tx('ミ', '미')}
              </SvgText>
              <Circle cx={12} cy={12} r={5} fill="#2fd36b" stroke="#fff" strokeWidth={2} />
              <HaloText
                x={0}
                y={31}
                anchor="middle"
                size={10}
                weight="900"
                fill="#2f6f9f"
                halo="#fff"
                text={tx('ミキ・2分前', '미키 · 2분 전')}
              />
            </G>
          ) : null}
        </>
      ),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [stops, pts, curIndex, moving, isToday, friend, lang],
    );
    const meXY = me
      ? [(size.w - VB.w * fit) / 2 + (me[0] - VB.x) * fit, (size.h - VB.h * fit) / 2 + (me[1] - VB.y) * fit]
      : null;

    // dev build: 실제 지도 (MapLibre). Expo Go · 웹은 아래 일러스트 지도
    const geoPins = REAL_MAP
      ? stops.flatMap((st, i) =>
          GEO[st.id]
            ? [
                {
                  id: st.id,
                  lngLat: GEO[st.id],
                  n: i + 1,
                  color: kindColors[st.kind],
                  label: pick(contentOf(st.id).name),
                  state: (i < curIndex ? 'done' : i === curIndex ? 'current' : 'upcoming') as
                    | 'done'
                    | 'current'
                    | 'upcoming',
                },
              ]
            : [],
        )
      : [];
    const geoMe =
      REAL_MAP && cur && GEO[cur.id]
        ? moving && curIndex > 0 && GEO[stops[curIndex - 1].id]
          ? ([
              GEO[stops[curIndex - 1].id][0] + (GEO[cur.id][0] - GEO[stops[curIndex - 1].id][0]) * mv,
              GEO[stops[curIndex - 1].id][1] + (GEO[cur.id][1] - GEO[stops[curIndex - 1].id][1]) * mv,
            ] as [number, number])
          : GEO[cur.id]
        : null;

    if (REAL_MAP && geoPins.length > 1)
      return (
        <View style={m.wrap}>
          <View style={m.map}>
            <RealMap pins={geoPins} me={geoMe} friend={friend && cur ? GEO[cur.id] : null} />
          </View>
          <Pressable style={m.back} onPress={() => cb.current.onClose()}>
            <Text style={m.backText}>‹ {tx('予定', '일정')}</Text>
          </Pressable>
        </View>
      );

    return (
      <View style={m.wrap}>
        <View style={m.map} onLayout={onLayout} {...pan.panHandlers}>
          <Animated.View
            style={{
              width: size.w,
              height: size.h,
              transform: [{ translateX: tX }, { translateY: tY }, { scale: sc }],
            }}
          >
            <Svg width={size.w} height={size.h} viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`}>
              <Background lang={lang} />
              {layer}
            </Svg>
            {meXY ? (
              <View
                pointerEvents="none"
                style={[m.me, { left: meXY[0] - 24 * fit, top: meXY[1] - 24 * fit, width: 48 * fit, height: 48 * fit }]}
              >
                <Animated.View
                  style={[
                    m.mePulse,
                    {
                      width: 48 * fit,
                      height: 48 * fit,
                      borderRadius: 24 * fit,
                      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
                      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.375, 1] }) }],
                    },
                  ]}
                />
                <View
                  style={[
                    m.meDot,
                    { width: 19 * fit, height: 19 * fit, borderRadius: 9.5 * fit, borderWidth: 3 * fit },
                  ]}
                />
                <Text numberOfLines={1} style={[m.meText, { top: 24 * fit - 28 * fit, fontSize: 10 * fit }]}>
                  {tx('わたし', '나')}
                </Text>
              </View>
            ) : null}
          </Animated.View>
        </View>

        <Pressable style={m.back} onPress={() => cb.current.onClose()}>
          <Text style={m.backText}>‹ {tx('予定', '일정')}</Text>
        </Pressable>
        <View style={m.zoom}>
          <Pressable style={m.zb} onPress={() => zoom(1.5, 0, 0, true)}>
            <Text style={m.zbText}>＋</Text>
          </Pressable>
          <Pressable style={m.zb} onPress={() => zoom(1 / 1.5, 0, 0, true)}>
            <Text style={m.zbText}>－</Text>
          </Pressable>
          <Pressable style={m.zb} onPress={centerMe} accessibilityLabel="my location">
            <Text style={[m.zbText, { color: colors.teal }]}>◎</Text>
          </Pressable>
        </View>

        {cur ? (
          <View style={[m.card, { bottom: insets.bottom + 14 }]}>
            <View style={m.cardRow}>
              <View style={[m.k, moving && { backgroundColor: '#f2b632' }]}>
                <Text style={m.kText}>{moving ? tx('移動中', '이동 중') : tx('いまここ', '지금 여기')}</Text>
              </View>
              <Text style={m.cardName} numberOfLines={1}>
                {pick(contentOf(cur.id).name)}
              </Text>
            </View>
            <View style={m.cardRow}>
              <Text style={m.cardSub} numberOfLines={2}>
                {moving
                  ? tx('着いたら滞在時間がはじまります', '도착하면 머문 시간이 시작돼요')
                  : nxt
                    ? `${tx('次', '다음')} · ${pick(contentOf(nxt.id).name)}`
                    : tx('今日の最後の予定', '오늘 마지막 일정')}
              </Text>
              <Pressable style={m.go} onPress={() => cb.current.onRoute()}>
                <Text style={m.goText}>{tx('道案内', '길찾기')}</Text>
              </Pressable>
            </View>
            <View style={m.prog}>
              {stops.map((s, i) => (
                <View
                  key={s.id}
                  style={[
                    m.pd,
                    i < curIndex && { backgroundColor: colors.navy },
                    i === curIndex && { backgroundColor: colors.teal },
                  ]}
                />
              ))}
            </View>
          </View>
        ) : null}
        {/* 왼쪽 가장자리를 오른쪽으로 밀면 닫혀요 */}
        <View style={m.edge} {...edge.panHandlers} />
      </View>
    );
  },
  // 버튼 콜백은 매번 새로 만들어져도 지도를 다시 그리지 않아요 (최신 콜백은 ref로 불러요).
  (a, b) =>
    a.stops === b.stops &&
    a.contentOf === b.contentOf &&
    a.curIndex === b.curIndex &&
    a.moving === b.moving &&
    a.isToday === b.isToday &&
    a.friend === b.friend,
);

function useEdgeClose(cb: { current: { onClose: () => void } }) {
  return useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderRelease: (_, gs) => {
          if (gs.dx > 60) cb.current.onClose();
        },
      }),
    [cb],
  );
}

const m = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fdf6e9' },
  map: { flex: 1, overflow: 'hidden' },
  back: {
    position: 'absolute',
    left: 12,
    top: 12,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  backText: { fontSize: 13, fontWeight: '900', color: colors.navy },
  zoom: { position: 'absolute', right: 12, top: 12, gap: 8 },
  zb: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  zbText: { fontSize: 18, fontWeight: '900', color: colors.navy },
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 14,
    backgroundColor: colors.teal,
    borderRadius: 18,
    padding: 14,
    gap: 8,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  k: { backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  kText: { color: '#fff', fontSize: 11.5, fontWeight: '900' },
  cardName: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '900' },
  cardSub: { flex: 1, color: 'rgba(255,255,255,0.9)', fontSize: 12.5 },
  go: { backgroundColor: colors.naver, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8 },
  goText: { color: '#fff', fontSize: 12.5, fontWeight: '900' },
  prog: { flexDirection: 'row', gap: 3 },
  me: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  mePulse: { position: 'absolute', left: 0, top: 0, backgroundColor: colors.teal },
  meDot: { position: 'absolute', backgroundColor: colors.teal, borderColor: '#fff' },
  meText: {
    position: 'absolute',
    width: 80,
    textAlign: 'center',
    color: colors.teal,
    fontWeight: '900',
    textShadowColor: '#fff',
    textShadowRadius: 3,
  },
  pd: { flex: 1, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)' },
  edge: { position: 'absolute', left: 0, top: 60, bottom: 120, width: 22 },
});
