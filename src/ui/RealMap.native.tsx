/**
 * 실제 지도 (dev build 전용): MapLibre + OpenFreeMap 파스텔 스타일 + 번호 스티커 핀.
 * Expo Go 에는 MapLibre 네이티브 모듈이 없어서 REAL_MAP=false → 일러스트 지도를 그대로 써요.
 * 지나온 길 = 남색 실선, 남은 길 = 코랄 점선 (일러스트 지도와 같은 규칙).
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { StyleSheet, Text, View } from 'react-native';
import type { RealMapProps } from './RealMap.types';

let ML: typeof import('@maplibre/maplibre-react-native') | null = null;
if (Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) {
  try {
    ML = require('@maplibre/maplibre-react-native');
  } catch {
    ML = null;
  }
}

export const REAL_MAP = !!ML;

// 무료 · 키 없음 · 밝은 파스텔 계열. 나중에 자체 스타일(명소 일러스트 레이어)로 바꿀 자리
const STYLE = 'https://tiles.openfreemap.org/styles/positron';

export function RealMap({ pins, me, friend }: RealMapProps) {
  if (!ML) return null;
  const { Map, Camera, ViewAnnotation, GeoJSONSource, Layer } = ML;
  const lngs = pins.map((p) => p.lngLat[0]);
  const lats = pins.map((p) => p.lngLat[1]);
  const bounds: [number, number, number, number] = [
    Math.min(...lngs),
    Math.min(...lats),
    Math.max(...lngs),
    Math.max(...lats),
  ];
  const lastDone = pins.reduce((k, p, i) => (p.state !== 'upcoming' ? i : k), -1);
  const line = (coords: [number, number][]) => ({
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'LineString' as const, coordinates: coords },
  });
  const past = pins.slice(0, Math.max(lastDone + 1, 0)).map((p) => p.lngLat);
  const ahead = pins.slice(Math.max(lastDone, 0)).map((p) => p.lngLat);
  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={STYLE}
      logo={false}
      compass={false}
      attributionPosition={{ bottom: 8, left: 8 }}
    >
      <Camera initialViewState={{ bounds, padding: { top: 80, bottom: 170, left: 50, right: 50 } }} />
      {past.length > 1 ? (
        <GeoJSONSource id="past" data={line(past)}>
          <Layer
            id="past-l"
            type="line"
            paint={{ 'line-color': colors.navy, 'line-width': 4 }}
            layout={{ 'line-cap': 'round' }}
          />
        </GeoJSONSource>
      ) : null}
      {ahead.length > 1 ? (
        <GeoJSONSource id="ahead" data={line(ahead)}>
          <Layer
            id="ahead-l"
            type="line"
            paint={{ 'line-color': '#FC573F', 'line-width': 4, 'line-dasharray': [1.2, 1.6] }}
            layout={{ 'line-cap': 'round' }}
          />
        </GeoJSONSource>
      ) : null}
      {pins.map((p) => (
        <ViewAnnotation key={`${p.id}-${p.n}`} id={`${p.id}-${p.n}`} lngLat={p.lngLat}>
          <View
            style={[
              r.pin,
              { backgroundColor: p.state === 'done' ? '#9aa5b1' : p.color },
              p.state === 'current' && r.cur,
            ]}
          >
            <Text style={r.n}>{p.n}</Text>
          </View>
        </ViewAnnotation>
      ))}
      {friend ? (
        <ViewAnnotation id="friend" lngLat={friend}>
          <View style={[r.dot, { backgroundColor: '#7a5cc8' }]} />
        </ViewAnnotation>
      ) : null}
      {me ? (
        <ViewAnnotation id="me" lngLat={me}>
          <View style={r.dot} />
        </ViewAnnotation>
      ) : null}
    </Map>
  );
}

const colors = { navy: '#1f2d3d' };
const r = StyleSheet.create({
  pin: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  cur: { transform: [{ scale: 1.25 }] },
  n: { color: '#fff', fontWeight: '900', fontSize: 12 },
  dot: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#2f8cff', borderWidth: 3, borderColor: '#fff' },
});
