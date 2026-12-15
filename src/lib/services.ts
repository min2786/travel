/**
 * 서버 함수 부르기 (supabase/functions). 키가 없거나 로그인 전이면 null → 화면은 샘플 값을 써요.
 */
import { supabase } from './supabase';

async function call<T>(name: string, body: Record<string, unknown>): Promise<T | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    console.warn(`[fn] ${name}:`, error.message);
    return null;
  }
  return data as T;
}

export type Localized3 = { ja: string; ko: string; en: string };

/** AI 빈칸 채우기 (여행 취향 반영) */
export const aiFill = (input: {
  lang: string;
  taste: unknown;
  gap: { day: number; fromName: string; toName: string; startMin: number; endMin: number };
  candidates: { id: string; name: string; kind: string; hours?: unknown; walkMin?: number }[];
}) => call<{ picks: { id: string; stay_min: number; reason: Localized3 }[] }>('ai-fill', input);

/** 호텔 예약 메일 글 또는 스크린샷 → 숙소 정보 */
export const parseHotel = (input: { text?: string; image?: { data: string; media_type: string } }) =>
  call<{
    hotel: {
      name: string;
      name_ko: string;
      address: string;
      check_in: string;
      check_out: string;
      booking_site: string;
      confirmation: string;
      guests: number;
    } | null;
  }>('parse-hotel', input);

export type RouteLeg = {
  mode: 'walk' | 'bus' | 'subway';
  minutes: number;
  distance_m: number;
  line?: string;
  from?: string;
  to?: string;
  stops?: number;
  steps?: string[];
};
/** 길찾기 (TMAP / ODsay) → 미니 내비 단계 */
// 지금은 앱에서 부르지 않아요 (민 2026-12-15): 길 안내는 네이버 지도로 넘기고(무료), 미니 내비는 무료 공공데이터로. TMAP·ODsay는 단가 확인 뒤 켜요
export const route = (
  from: { lat: number; lng: number; name?: string },
  to: { lat: number; lng: number; name?: string },
  mode?: 'walk' | 'transit',
) => call<{ total_min: number; legs: RouteLeg[] }>('route', { from, to, mode });

/** 항공편 조회 */
export const flight = (number: string, date: string) =>
  call<{
    flight: {
      number: string;
      airline?: string;
      status?: string;
      dep: { iata?: string; name?: string; scheduled?: string; revised?: string | null; terminal?: string | null };
      arr: { iata?: string; name?: string; scheduled?: string; revised?: string | null; terminal?: string | null };
    } | null;
  }>('flight', { number, date });
