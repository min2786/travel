/**
 * 온보딩 "자세한 구역" 지도 (민 2026-12-19): 고른 도시의 지역구 경계 · 이름 · 랜드마크 아이콘.
 * 구를 누르면 고르기/빼기 (여러 개), 고른 구는 코랄로 칠해요. 랜드마크를 누르면 이름이 떠요.
 * 시내가 작게 보이는 도시(대구·부산·경주)는 중심부를 먼저 보여 주고, 오른쪽 아래 버튼으로 전체 ⇄ 중심부.
 */
import { useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useI18n } from '../i18n';
import { cityMap, placeLabels, placeShifted, visibleMarks } from '../lib/districts';
import { ART, type ArtName } from '../ui/art';
import { Tap as Pressable } from '../ui/Tap';

const NAVY = '#102F5A';
const CORAL = '#FC573F';
/** 칠하지 않은 구 색 (이웃끼리 덜 헷갈리게 세 가지를 번갈아) */
const LAND = ['#fbf6ee', '#f4ede1', '#f8f1e6'];
const ICON = 28;
const PAD = 12;

export function DistrictMap({
  city,
  width,
  maxHeight,
  picked,
  onToggle,
}: {
  city: string;
  width: number;
  maxHeight: number;
  picked: string[];
  onToggle: (id: string) => void;
}) {
  const { pick, tx } = useI18n();
  const m = cityMap(city);
  const [whole, setWhole] = useState(false);
  const [tip, setTip] = useState<string | null>(null);
  const vb = m ? (!whole && m.focus) || [0, 0, m.w, m.h] : [0, 0, 1, 1];
  // 중심부를 볼 땐 바다 여백 없이 꽉 차게
  const pad = !whole && m?.focus ? 0 : PAD;
  const k = Math.min((width - pad * 2) / vb[2], (maxHeight - pad * 2) / vb[3]);
  const W = vb[2] * k;
  const H = vb[3] * k;
  const sx = (x: number) => (x - vb[0]) * k;
  const sy = (y: number) => (y - vb[1]) * k;
  const inView = (x: number, y: number, r = 0) => x >= -r && y >= -r && x <= W + r && y <= H + r;
  // 이름표가 먼저 자리를 잡고 (고른 구 먼저), 볼거리 아이콘은 이름표와 겹치면 숨겨요. 역·공항은 늘 보여요
  const { labels, marks } = useMemo(() => {
    if (!m) return { labels: [], marks: [] };
    const allMarks = visibleMarks(m.marks, (ICON + 6) / k).filter((x) => inView(sx(x.x), sy(x.y), -4));
    // 역·공항 + 도시마다 앞쪽 볼거리 3곳은 이름표보다 먼저 자리를 잡아요
    const top = new Set(m.marks.filter((x) => x.kind === 'sight').slice(0, 3).map((x) => x.id));
    const fixed = placeLabels(
      allMarks.filter((x) => x.kind !== 'sight' || top.has(x.id)),
      (x) => ({ x: sx(x.x) - ICON / 2, y: sy(x.y) - ICON / 2, w: ICON, h: ICON }),
    );
    const iconBox = (x: { x: number; y: number }) => ({ x: sx(x.x) - ICON / 2, y: sy(x.y) - ICON / 2, w: ICON, h: ICON });
    const order = [...m.districts].sort((a, b) => +picked.includes(b.id) - +picked.includes(a.id));
    const lab = placeShifted(
      order
        .map((d) => {
          let x = sx(d.lab[0]);
          let y = sy(d.lab[1]);
          // 이름 자리가 화면 밖이면 화면 안에 보이는 경계 점들의 가운데로
          if (!inView(x, y, -8)) {
            let n = 0;
            let ax = 0;
            let ay = 0;
            for (const r of d.rings)
              for (let i = 0; i < r.length; i += 2) {
                const px = sx(r[i]);
                const py = sy(r[i + 1]);
                if (inView(px, py, -20)) {
                  ax += px;
                  ay += py;
                  n++;
                }
              }
            if (n >= 4) {
              x = ax / n;
              y = ay / n;
            }
          }
          return { d, x, y, nm: pick(d.short ?? d.name) };
        })
        .filter((l) => inView(l.x, l.y, -8)),
      (l) => {
        const w = l.nm.length * (/[a-z]/i.test(l.nm) ? 6.5 : 11.5) + (picked.includes(l.d.id) ? 12 : 4);
        return { x: l.x - w / 2, y: l.y - 8, w, h: 16 };
      },
      fixed.map(iconBox),
    ).map(({ it, dx, dy }) => ({ ...it, x: it.x + dx, y: it.y + dy }));
    const labBoxes = lab.map((l) => {
      const w = l.nm.length * (/[a-z]/i.test(l.nm) ? 6.5 : 11.5) + 4;
      return { x: l.x - w / 2, y: l.y - 8, w, h: 16 };
    });
    const sights = placeLabels(
      allMarks.filter((x) => !fixed.includes(x)),
      iconBox,
      [...labBoxes, ...fixed.map(iconBox)],
    );
    return { labels: lab, marks: [...fixed, ...sights] };
  }, [m, picked, pick, k, vb[0], vb[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return null;
  return (
    <View style={[s.sea, { width, height: H + pad * 2 }]} testID={`dmap-${city}`}>
      <View style={{ width: W, height: H }}>
        <Svg width={W} height={H} viewBox={vb.join(' ')}>
          {m.districts.map((d, i) => {
            const on = picked.includes(d.id);
            return (
              <Path
                key={d.id}
                d={d.path}
                fill={on ? CORAL : LAND[i % LAND.length]}
                fillOpacity={on ? 0.88 : 1}
                stroke={on ? '#fff' : '#d6c8b2'}
                strokeWidth={(on ? 2.4 : 1.3) / k}
                strokeLinejoin="round"
                onPress={() => {
                  setTip(null);
                  onToggle(d.id);
                }}
                testID={`dist-${d.id}`}
              />
            );
          })}
        </Svg>
        {/* 구 이름 (누르면 그 구를 골라요) · 겹치면 작은 구 이름은 숨겨요 */}
        {labels.map(({ d, x, y, nm }) => {
          const on = picked.includes(d.id);
          return (
            <Pressable
              key={d.id}
              haptic="none"
              onPress={() => {
                setTip(null);
                onToggle(d.id);
              }}
              style={[s.lab, { left: x - 50, top: y - 9 }]}
              testID={`dlab-${d.id}`}
            >
              <Text style={[s.labT, on && s.labOn]} numberOfLines={1}>
                {on ? '✓ ' : ''}
                {nm}
              </Text>
            </Pressable>
          );
        })}
        {/* 문화·유적지 · 주요 역 · 공항 */}
        {marks.map((x) => (
          <Pressable
            key={x.id}
            haptic="none"
            onPress={() => setTip((t) => (t === x.id ? null : x.id))}
            style={[s.mark, { left: sx(x.x) - ICON / 2, top: sy(x.y) - ICON / 2 }]}
            accessibilityLabel={pick(x.name)}
            testID={`mark-${x.id}`}
          >
            <View style={[s.markIc, x.kind !== 'sight' && s.markIcT]}>
              <Image source={ART[x.art as ArtName] ?? ART.photo} style={s.markImg} />
            </View>
          </Pressable>
        ))}
        {tip
          ? (() => {
              const x = marks.find((y) => y.id === tip);
              if (!x) return null;
              const left = Math.max(0, Math.min(W - 160, sx(x.x) - 80));
              const above = sy(x.y) > 40;
              return (
                <View
                  pointerEvents="none"
                  style={[s.tip, { left, top: above ? sy(x.y) - ICON / 2 - 30 : sy(x.y) + ICON / 2 + 4 }]}
                >
                  <Text style={s.tipT} numberOfLines={1}>
                    {pick(x.name)}
                  </Text>
                </View>
              );
            })()
          : null}
      </View>
      {/* CC BY 4.0 출처 표시 (docs/districts.md) */}
      <Text style={s.credit} pointerEvents="none">
        {'© SGIS (KOGL) · vuski/admdongkor CC BY 4.0'}
      </Text>
      {m.focus ? (
        <Pressable
          style={s.zoom}
          onPress={() => {
            setTip(null);
            setWhole((v) => !v);
          }}
          testID="dmap-zoom"
        >
          <Text style={s.zoomT}>{whole ? tx('🔍 中心部', '🔍 중심부', '🔍 Center') : tx('🗺 全体を見る', '🗺 전체 보기', '🗺 Whole city')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  sea: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e6f1fa',
    borderRadius: 22,
    overflow: 'hidden',
  },
  lab: { position: 'absolute', width: 100, alignItems: 'center' },
  labT: {
    fontSize: 11,
    fontWeight: '800',
    color: NAVY,
    textShadowColor: 'rgba(255,255,255,0.95)',
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 0 },
  },
  labOn: { color: '#fff', textShadowColor: 'rgba(160,40,20,0.6)' },
  mark: { position: 'absolute', width: ICON, height: ICON },
  markIc: {
    width: ICON,
    height: ICON,
    borderRadius: ICON / 2,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#fff',
    boxShadow: '0 2px 5px rgba(16,47,90,0.25)',
  },
  markIcT: { borderColor: '#cfe0f2' },
  markImg: { width: ICON - 5, height: ICON - 5, borderRadius: (ICON - 5) / 2 },
  tip: { position: 'absolute', width: 160, alignItems: 'center' },
  tipT: {
    backgroundColor: NAVY,
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    overflow: 'hidden',
  },
  zoom: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
    boxShadow: '0 2px 6px rgba(16,47,90,0.18)',
  },
  zoomT: { fontSize: 12, fontWeight: '800', color: NAVY },
  credit: { position: 'absolute', left: 10, bottom: 4, fontSize: 8, color: 'rgba(16,47,90,0.45)' },
});
