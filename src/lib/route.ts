/**
 * 길찾기 → 지도 앱으로 넘기기 (민 2026-12-16).
 * 출발지(앞 카드)·도착지(다음 카드)·이동 방법을 넣은 채로 열어요. 앱 안 길 안내는 하지 않아요.
 *  - NAVER 지도: nmap://route/{public|car|walk}?slat&slng&sname&dlat&dlng&dname&appname
 *    (공식 URL Scheme 문서: guide.ncloud-docs.com "maps-url-scheme"). 앱이 없으면 웹 길찾기로.
 *  - 카카오맵: map.kakao.com/link/by/{traffic|car|walk}/이름,lat,lng/이름,lat,lng
 *  - Google: maps/dir/?api=1&origin&destination&travelmode (한국은 대중교통 위주)
 * 좌표가 없는 곳(직접 추가한 장소 등)은 이름 검색으로 열어요.
 */
import { Linking, Platform } from 'react-native';

import type { TravelMode } from '../engine';

export interface RoutePoint {
  name: string; // 한국어 이름 (한국 지도 앱 검색에 맞게)
  lat?: number;
  lng?: number;
}

const APP_ID = 'com.min2786.michikusa';

/** 카드 이름 앞의 "점심 · " 같은 말은 빼요 */
export const cleanPlaceName = (s: string) =>
  s.replace(/^(점심|저녁|간식|ランチ|夕食)\s*[・·]\s*/, '').replace(/\s*(구경|투어|쇼핑|도착)$/, '');

type Kind = 'public' | 'car' | 'walk';
export const routeKind = (m: TravelMode | string): Kind => (m === 'walk' ? 'walk' : m === 'taxi' ? 'car' : 'public');

const enc = encodeURIComponent;
const has = (p: RoutePoint) => p.lat !== undefined && p.lng !== undefined;

export function naverAppUrl(from: RoutePoint, to: RoutePoint, mode: TravelMode | string): string {
  const appname = Platform.OS === 'web' && typeof location !== 'undefined' ? location.origin : APP_ID;
  if (!has(to)) return `nmap://search?query=${enc(`${to.name} 대구`)}&appname=${enc(appname)}`;
  const q = [
    has(from) ? `slat=${from.lat}&slng=${from.lng}&sname=${enc(from.name)}` : '',
    `dlat=${to.lat}&dlng=${to.lng}&dname=${enc(to.name)}`,
    `appname=${enc(appname)}`,
  ]
    .filter(Boolean)
    .join('&');
  return `nmap://route/${routeKind(mode)}?${q}`;
}

export function naverWebUrl(from: RoutePoint, to: RoutePoint, mode: TravelMode | string): string {
  if (!has(to)) return `https://map.naver.com/p/search/${enc(`${to.name} 대구`)}`;
  const pt = (p: RoutePoint) => (has(p) ? `${p.lng},${p.lat},${enc(p.name)},,` : '-');
  const k = routeKind(mode);
  return `https://map.naver.com/p/directions/${pt(from)}/${pt(to)}/-/${k === 'public' ? 'transit' : k}`;
}

export function kakaoWebUrl(from: RoutePoint, to: RoutePoint, mode: TravelMode | string): string {
  if (!has(to)) return `https://map.kakao.com/?q=${enc(`${to.name} 대구`)}`;
  const k = routeKind(mode);
  const pt = (p: RoutePoint) => `${enc(p.name)},${p.lat},${p.lng}`;
  const by = k === 'public' ? 'traffic' : k;
  return has(from)
    ? `https://map.kakao.com/link/by/${by}/${pt(from)}/${pt(to)}`
    : `https://map.kakao.com/link/to/${pt(to)}`;
}

export function googleWebUrl(from: RoutePoint, to: RoutePoint, mode: TravelMode | string): string {
  const k = routeKind(mode);
  const tm = k === 'walk' ? 'walking' : k === 'car' ? 'driving' : 'transit';
  const pt = (p: RoutePoint) => (has(p) ? `${p.lat},${p.lng}` : `${p.name} 대구`);
  return `https://www.google.com/maps/dir/?api=1&origin=${enc(pt(from))}&destination=${enc(pt(to))}&travelmode=${tm}`;
}

/** NAVER 지도 앱으로 바로 (없으면 웹 길찾기). 열린 곳: 'app' | 'web' */
export async function openNaverRoute(
  from: RoutePoint,
  to: RoutePoint,
  mode: TravelMode | string,
): Promise<'app' | 'web'> {
  const web = naverWebUrl(from, to, mode);
  if (Platform.OS === 'web') {
    window.open(web, '_blank');
    return 'web';
  }
  try {
    await Linking.openURL(naverAppUrl(from, to, mode));
    return 'app';
  } catch {
    await Linking.openURL(web).catch(() => {});
    return 'web';
  }
}

/**
 * 설정 → 길찾기 앱에서 고른 앱으로 열어요 (민 2026-12-17).
 * NAVER 는 앱 → 없으면 웹, 카카오맵·Google 은 웹 링크로 열어요 (휴대폰에 앱이 있으면 앱이 이어받아요).
 */
export async function openRoute(
  app: 'naver' | 'kakao' | 'google',
  from: RoutePoint,
  to: RoutePoint,
  mode: TravelMode | string,
): Promise<'app' | 'web'> {
  if (app === 'naver') return openNaverRoute(from, to, mode);
  const url = app === 'kakao' ? kakaoWebUrl(from, to, mode) : googleWebUrl(from, to, mode);
  if (Platform.OS === 'web') window.open(url, '_blank');
  else await Linking.openURL(url).catch(() => {});
  return 'web';
}
