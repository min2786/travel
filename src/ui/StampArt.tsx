// ★ 확정 2026-12-15: 도장 그림 8종 (민이 ChatGPT로 만든 도장, /mnt/project-files/passport/stamps/)
// 가운데 빈 칸(zone)에 도장 글자 + 날짜를 흰 테두리로 얹어요.
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import type { StopKind } from '../engine';

export type StampKind = 'entry' | 'stay' | 'food' | 'sight' | 'shop' | 'cafe' | 'souvenir' | 'depart';

const ART: Record<StampKind, { src: ImageSourcePropType; top: number; bottom: number; color: string }> = {
  entry: { src: require('../../assets/stamps/1-entry.png'), top: 33, bottom: 28, color: '#2a64a8' },
  stay: { src: require('../../assets/stamps/2-stay.png'), top: 42, bottom: 26, color: '#138b86' },
  food: { src: require('../../assets/stamps/3-food.png'), top: 41, bottom: 27, color: '#d63a26' },
  sight: { src: require('../../assets/stamps/4-sight.png'), top: 44, bottom: 26, color: '#6a3fa8' },
  shop: { src: require('../../assets/stamps/5-shop.png'), top: 36, bottom: 22, color: '#b5266e' },
  cafe: { src: require('../../assets/stamps/6-cafe.png'), top: 48, bottom: 22, color: '#8a4a1a' },
  souvenir: { src: require('../../assets/stamps/7-souvenir.png'), top: 46, bottom: 28, color: '#d9561a' },
  depart: { src: require('../../assets/stamps/8-depart.png'), top: 39, bottom: 33, color: '#1f62a8' },
};

/** 시안 stkOf 규칙: 공항 도착=입국, end=출국, 숙소=stay, 카페, 기념품·빵, 쇼핑, 명소, 나머지=먹거리 */
export function stampKindOf(id: string, kind: StopKind, names: string): StampKind {
  if (id === 'ap' || /入国|입국/.test(names)) return 'entry';
  if (kind === 'end' || /出国|출국/.test(names)) return 'depart';
  if (kind === 'stay') return 'stay';
  if (kind === 'cafe' || /カフェ|카페|cafe/i.test(names + id)) return 'cafe';
  if (/기념품|빵|お土産|パン|bread/.test(names + id)) return 'souvenir';
  if (kind === 'shop') return 'shop';
  if (kind === 'must') return 'sight';
  return 'food';
}

export const stampInk = (k: StampKind) => ART[k].color;

export function StampArt({
  kind,
  text,
  date,
  size = 70,
  rotate = 0,
  sub,
}: {
  kind: StampKind;
  text: string;
  date?: string;
  size?: number;
  rotate?: number;
  /** 여권용 위 작은 줄 (n일차 · 시간) */
  sub?: string;
}) {
  const a = ART[kind];
  const k = size / 70;
  const halo = {
    textShadowColor: '#fff',
    textShadowRadius: 2.5 * Math.max(1, k * 0.6),
    textShadowOffset: { width: 0, height: 0 },
  };
  return (
    <View style={{ width: size, height: size, transform: [{ rotate: `${rotate}deg` }] }}>
      <Image
        source={a.src}
        style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}
        resizeMode="contain"
      />
      <View style={[s.zone, { top: `${a.top}%`, bottom: `${a.bottom}%` }]}>
        {sub ? (
          <Text style={[s.t, halo, { color: a.color, fontSize: 7 * k, fontWeight: '800' }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
        <Text
          style={[
            s.t,
            halo,
            { color: a.color, fontSize: (text.length > 6 ? 8 : text.length > 4 ? 9.5 : 11) * k, fontWeight: '900' },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {text}
        </Text>
        {date ? (
          <Text style={[s.t, halo, { color: a.color, fontSize: 7 * k, fontWeight: '800' }]} numberOfLines={1}>
            {date}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  zone: { position: 'absolute', left: '14%', right: '14%', alignItems: 'center', justifyContent: 'center' },
  t: { textAlign: 'center', lineHeight: undefined },
});
