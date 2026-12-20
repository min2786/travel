/**
 * 그날 도시 날씨(기상청 단기예보)·미세먼지(에어코리아) — 서버 함수 weather. 민 2026-12-20.
 * 서버가 없거나 실패하거나 예보 범위 밖(오늘부터 약 3일)이면 null → 화면에는 아무것도 안 보여요.
 * 결과는 이 기기 메모리에만 두고 저장하지 않아요.
 */
import { useEffect, useState } from 'react';

import { supabase } from './supabase';

export type WDay = { date: string; tmin?: number; tmax?: number; pop?: number; sky?: number; pty?: number };
export type WAir = { pm10?: number; pm25?: number; time?: string };
export type Weather = { days: WDay[]; air?: WAir };

const memo = new Map<string, { t: number; p: Promise<Weather | null> }>();
export function fetchWeather(city: string): Promise<Weather | null> {
  const hit = memo.get(city);
  if (hit && Date.now() - hit.t < 30 * 60_000) return hit.p;
  const p = (async () => {
    if (!supabase) return null;
    const { data, error } = await supabase.functions.invoke('weather', { body: { city } });
    if (error || !data?.ok || !Array.isArray(data.days)) return null;
    return { days: data.days as WDay[], air: data.air as WAir | undefined };
  })();
  memo.set(city, { t: Date.now(), p });
  p.then((r) => {
    if (!r) memo.delete(city);
  });
  return p;
}

/** 한국 시간 오늘 YYYY-MM-DD */
export const todayKst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

/** 환경부 등급: 0 좋음 1 보통 2 나쁨 3 매우 나쁨 */
export const pm10Grade = (v: number) => (v <= 30 ? 0 : v <= 80 ? 1 : v <= 150 ? 2 : 3);
export const pm25Grade = (v: number) => (v <= 15 ? 0 : v <= 35 ? 1 : v <= 75 ? 2 : 3);

/** iso 날짜(그날)의 예보. 범위 밖이면 null. 미세먼지는 오늘일 때만 붙여요 */
export function useWeather(city: string | undefined, iso: string | undefined): { day: WDay; air?: WAir } | null {
  const [w, setW] = useState<Weather | null>(null);
  useEffect(() => {
    if (!city) return setW(null);
    let alive = true;
    fetchWeather(city).then((r) => alive && setW(r));
    return () => {
      alive = false;
    };
  }, [city]);
  if (!w || !iso) return null;
  const day = w.days.find((d) => d.date === iso);
  if (!day || (day.tmin === undefined && day.tmax === undefined)) return null;
  return { day, air: iso === todayKst() ? w.air : undefined };
}
