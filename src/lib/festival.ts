/**
 * 여행 날짜에 열리는 근처 축제 (서버 함수 festival, 공공데이터 전국문화축제표준데이터). 민 2026-12-19 인기 표시 ④.
 * 서버가 없거나 실패하거나 맞는 축제가 없으면 빈 배열 → 화면에는 아무것도 안 보여요.
 * 결과는 이 기기 메모리에만 두고 저장하지 않아요.
 */
import { useEffect, useMemo, useState } from 'react';

import { supabase } from './supabase';

export type Festival = {
  id: string;
  city: string;
  name: string;
  start: string; // YYYY-MM-DD
  end: string;
  place?: string;
  addr?: string;
  host?: string;
  desc?: string;
  url?: string;
  lat?: number;
  lng?: number;
};

/** 'M.D' 날짜 → 'YYYY-MM-DD' (앱의 날짜 규칙: 1월은 2027, 나머지는 2026) */
export const isoOfMD = (md: string) => {
  const [m, d] = md.split('.').map(Number);
  return `${m === 1 ? 2027 : 2026}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/** 그 날(iso)에 열리는 축제만, 그 날 머무는 도시 것만 */
export function festivalsOn(all: Festival[], iso: string, cities: string[]): Festival[] {
  return all.filter((f) => cities.includes(f.city) && f.start <= iso && iso <= f.end).slice(0, 3);
}

const memo = new Map<string, Promise<Festival[]>>();
export function fetchFestivals(from: string, to: string, cities: string[]): Promise<Festival[]> {
  const key = `${from}|${to}|${[...cities].sort().join(',')}`;
  let p = memo.get(key);
  if (!p) {
    p = (async () => {
      if (!supabase) return [];
      const { data, error } = await supabase.functions.invoke('festival', { body: { from, to, cities } });
      if (error || !data?.ok || !Array.isArray(data.festivals)) return [];
      return data.festivals as Festival[];
    })().then((r) => {
      if (!r.length) memo.delete(key); // 실패·빈 결과는 다음에 다시 시도
      return r;
    });
    memo.set(key, p);
  }
  return p;
}

/** 여행 전체 기간 · 도시로 한 번 받아 두고, 화면은 날짜별로 걸러 써요 */
export function useFestivals(dates: string[], days?: string[][]): Festival[] {
  const [all, setAll] = useState<Festival[]>([]);
  const from = dates.length ? isoOfMD(dates[0]) : '';
  const to = dates.length ? isoOfMD(dates[dates.length - 1]) : '';
  const cityKey = useMemo(() => [...new Set((days ?? [['daegu']]).flat())].sort().join(','), [days]);
  useEffect(() => {
    if (!from || !cityKey) return setAll([]);
    let alive = true;
    fetchFestivals(from, to, cityKey.split(',')).then((r) => alive && setAll(r));
    return () => {
      alive = false;
    };
  }, [from, to, cityKey]);
  return all;
}
