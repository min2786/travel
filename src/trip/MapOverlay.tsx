/**
 * 전체 경로 지도 (왼쪽으로 밀면 오른쪽에서 들어와요).
 * 파스텔 일러스트 지도 위에 번호 핀 + 지나온 길(남색 실선) + 남은 길(코랄 점선) + 이동 중(청록).
 * 손가락 두 개로 확대, 끌어서 이동, 두 번 탭 확대, +/- 버튼, 내 위치로 가기.
 * 실제 앱에서는 Mapbox/MapLibre 파스텔 스타일 + 명소 일러스트로 바꿀 예정이에요.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, Path, Pattern, Rect, Text as SvgText } from 'react-native-svg';

import type { StopContent } from '../data/daegu';
import { MAP_POS } from '../data/scenario';
import type { PlanStop } from '../engine';
import { useI18n } from '../i18n';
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

/** 대구 일러스트 바탕: 금호강·신천, 앞산, 수성못, 동성로, 서문시장, 공항 */
const Background = memo(function Background({ ko }: { ko: boolean }) {
  const L = (ja: string, k: string) => (ko ? k : ja);
  return (
    <>
      <Defs>
        <Pattern id="dot" width={14} height={14} patternUnits="userSpaceOnUse">
          <Circle cx={2} cy={2} r={1} fill="#f0e3cc" />
        </Pattern>
      </Defs>
      <Rect x={-200} y={-300} width={793} height={1160} fill="#fdf6e9" />
      <Rect x={-200} y={-300} width={793} height={1160} fill="url(#dot)" />
      {/* 앞산 녹지 */}
      <Path d="M-20 470 C40 450 120 470 190 520 C220 560 200 640 -20 640Z" fill="#e3f1d8" />
      <Path d="M260 430 C300 420 360 440 393 470 V600 H260Z" fill="#e8f3df" />
      {/* 금호강 (북쪽, 동서) */}
      <Path
        d="M-200 168 C40 150 140 190 240 170 S420 120 600 150"
        fill="none"
        stroke="#bfe2f2"
        strokeWidth={22}
        strokeLinecap="round"
      />
      <Path
        d="M-200 168 C40 150 140 190 240 170 S420 120 600 150"
        fill="none"
        stroke="#fff"
        strokeWidth={2}
        strokeDasharray="3 14"
        strokeLinecap="round"
        opacity={0.9}
      />
      <SvgText x={30} y={150} fontSize={10} fill="#6aa7c6" fontWeight="800">
        {L('琴湖江 〰', '금호강 〰')}
      </SvgText>
      {/* 신천 (남북) */}
      <Path
        d="M236 168 C250 240 236 300 256 360 S300 450 288 640"
        fill="none"
        stroke="#cbe8f5"
        strokeWidth={13}
        strokeLinecap="round"
      />
      <SvgText x={268} y={392} fontSize={9.5} fill="#6aa7c6" fontWeight="800" transform="rotate(72 268 392)">
        {L('新川', '신천')}
      </SvgText>
      {/* 길 */}
      <G fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Path
          d="M-200 300 C100 296 260 306 600 298 M196 -300 C190 150 200 380 192 860 M60 300 C120 380 180 450 230 640 M196 300 C250 250 300 180 330 110"
          stroke="#f1dfc3"
          strokeWidth={11}
        />
        <Path
          d="M-200 300 C100 296 260 306 600 298 M196 -300 C190 150 200 380 192 860 M60 300 C120 380 180 450 230 640 M196 300 C250 250 300 180 330 110"
          stroke="#fffdf8"
          strokeWidth={7}
        />
      </G>
      <Cloud x={330} y={60} />
      <Cloud x={80} y={60} />
      <Cloud x={160} y={230} />
      <Tree x={40} y={520} />
      <Tree x={70} y={540} s={0.8} />
      <Tree x={110} y={500} />
      <Tree x={170} y={560} s={0.85} />
      <Tree x={350} y={450} />
      <Tree x={372} y={520} s={0.8} />
      <Tree x={120} y={210} s={0.8} />
      <Tree x={300} y={230} s={0.85} />
      {/* 앞산 */}
      <G transform="translate(132 560)">
        <Path d="M-46 14 L-14 -26 L2 -8 L16 -22 L46 14Z" fill="#b5dba8" />
        <Path d="M-14 -26 L-8 -17 L-19 -17Z" fill="#fff" />
        <Line x1={-30} y1={-4} x2={10} y2={-20} stroke="#8a6a4a" strokeWidth={1.2} />
        <Rect x={-6} y={-17} width={8} height={6} rx={1.5} fill="#cc3a1f" />
      </G>
      <SvgText x={132} y={590} textAnchor="middle" fontSize={9.5} fill="#4f8a4c" fontWeight="800">
        {L('前山', '앞산')}
      </SvgText>
      {/* 수성못 */}
      <Ellipse cx={318} cy={512} rx={34} ry={16} fill="#bfe2f2" />
      <Ellipse cx={318} cy={512} rx={26} ry={10} fill="#d7eff8" />
      <SvgText x={318} y={542} textAnchor="middle" fontSize={9.5} fill="#4f86a8" fontWeight="800">
        {L('寿城池', '수성못')}
      </SvgText>
      {/* 동성로 거리 */}
      <G transform="translate(214 250)">
        <Rect x={-12} y={-6} width={10} height={18} rx={2} fill="#f4b3a8" />
        <Rect x={0} y={-12} width={12} height={24} rx={2} fill="#f2c98b" />
        <Rect x={3} y={-8} width={3} height={3} fill="#fff" />
        <Rect x={3} y={-2} width={3} height={3} fill="#fff" />
      </G>
      <SvgText x={214} y={278} textAnchor="middle" fontSize={9.5} fill="#a83a2f" fontWeight="800">
        {L('東城路', '동성로')}
      </SvgText>
      {/* 서문시장 지붕 */}
      <G transform="translate(70 262)">
        <Path d="M-14 4 Q0 -10 14 4Z" fill="#d9584a" />
        <Rect x={-11} y={4} width={22} height={9} fill="#fbe9cf" stroke="#c9a77d" strokeWidth={1} />
      </G>
      <SvgText x={70} y={250} textAnchor="middle" fontSize={9.5} fill="#6e5a43" fontWeight="800">
        {L('西門市場', '서문시장')}
      </SvgText>
      {/* 공항 */}
      <G transform="translate(340 96)">
        <Path d="M-12 4 L12 -4 L10 -7 L2 -5 L-5 -11 L-7 -10 L-3 -3 L-9 -1 L-11 -3 L-12 -2Z" fill="#6e7f99" />
      </G>
      <SvgText x={340} y={86} textAnchor="middle" fontSize={9.5} fill="#53627a" fontWeight="800">
        {L('大邱空港', '대구공항')}
      </SvgText>
      {/* 나침반 */}
      <G transform="translate(30 104)">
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
            <SvgText x={196} y={300} textAnchor="middle" fontSize={13} fill={colors.sub}>
              {tx('まだ予定がない日です', '아직 일정이 없는 날이에요')}
            </SvgText>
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
              <Background ko={lang === 'ko'} />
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
