/**
 * 온보딩 "자세한 구역" 지도 (민 2026-12-19): 도시마다 지역구 이름 · 지도에 늘 보이는 랜드마크.
 * 이름 · 좌표는 districts.json (5개 언어가 다 들어 있어요), 경계 모양은 districtShapes.ts (자동 생성),
 * 계산은 src/lib/districts.ts.
 *
 * 경주는 시 하나라 읍면동을 여행 구역 8곳으로 묶었어요:
 * 시내 = 황남·황오·성건·월성·선도동, 북부 = 용강·황성·동천동, 보문 = 보덕동·천북면, 불국사 = 불국동,
 * 동해안 = 감포읍·문무대왕면·양남면, 안강 = 안강읍·강동면·현곡면, 서부 = 건천읍·서면·산내면, 남부 = 내남면·외동읍.
 * 랜드마크 좌표는 지도에 아이콘을 놓는 어림값이에요. 앞쪽이 먼저, 겹치면 뒤쪽 볼거리를 숨겨요.
 */
import type { Localized } from '../i18n/lookup';
import data from './districts.json';

export interface DistrictInfo {
  id: string;
  name: Localized;
  /** 일본어 읽기 (선택 목록에 같이 보여요) */
  kana?: string;
  /** 지도 위 이름이 길면 짧게 */
  short?: Localized;
}

export interface Landmark {
  id: string;
  /** src/ui/art.ts 그림 이름 */
  art: string;
  kind: 'sight' | 'station' | 'airport';
  name: Localized;
  lat: number;
  lng: number;
}

export const DISTRICTS = data.districts as Record<string, DistrictInfo[]>;
export const LANDMARKS = data.landmarks as Record<string, Landmark[]>;
/** 처음 보여 줄 중심부 (경도·위도 상자 [서, 남, 동, 북]) · 없으면 도시 전체. "전체 보기"로 바꿀 수 있어요 */
export const FOCUS = data.focus as unknown as Record<string, [number, number, number, number]>;
