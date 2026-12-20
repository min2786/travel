/**
 * 그날 관광지 붐빔 예측 (서버 함수 crowd, 한국관광공사 관광지별 집중률 예측). 민 2026-12-20 인기 표시 ①.
 * 서버가 없거나 실패하거나 맞는 관광지가 없으면 빈 배열 → 화면에는 아무것도 안 보여요. 결과는 이 기기 메모리에만 둬요.
 */
import { useEffect, useState } from 'react';

import { DEMO } from './demoLink';
import { crowdLevel } from './crowdCore';
import { supabase } from './supabase';

export { crowdLevel };
export type CrowdItem = { name: string; rates: Record<string, number> };
export type DayCrowd = { name: string; rate: number; level: 1 | 2 | 3 | 4 };

const memo = new Map<string, Promise<CrowdItem[]>>();
export function fetchCrowd(city: string, names: string[]): Promise<CrowdItem[]> {
  const key = `${city}|${[...names].sort().join(',')}`;
  let p = memo.get(key);
  if (!p) {
    p = (async () => {
      if (!supabase) return [];
      const { data, error } = await supabase.functions.invoke('crowd', { body: { city, names } });
      if (error || !data?.ok || !Array.isArray(data.items)) return [];
      return data.items as CrowdItem[];
    })().then((r) => {
      if (!r.length) memo.delete(key); // 실패·빈 결과는 다음에 다시 시도
      return r;
    });
    memo.set(key, p);
  }
  return p;
}

/** 서버 결과에서 그날(iso) 값만, 혼잡한 순으로 */
export function crowdOn(items: CrowdItem[], iso: string): DayCrowd[] {
  return items
    .flatMap((i) => (typeof i.rates?.[iso] === 'number' ? [{ name: i.name, rate: i.rates[iso], level: crowdLevel(i.rates[iso]) }] : []))
    .sort((a, b) => b.rate - a.rate);
}

/** 그날 일정의 관광지(한국어 이름)들로 붐빔 예측을 받아요. 지금은 서울만 */
export function useCrowd(city: string | undefined, iso: string | undefined, names: string[]): DayCrowd[] {
  const [items, setItems] = useState<CrowdItem[]>([]);
  const key = names.join('|');
  useEffect(() => {
    if (city !== 'seoul' || !names.length) return setItems([]);
    let alive = true;
    fetchCrowd(city, names).then((r) => alive && setItems(r));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, key]);
  // 미리보기 시안(?demo=…;crowd): 서버 없이 샘플 값 (출시 주소에선 DEMO 가 없어요)
  if (DEMO?.crowd && iso && names.length) {
    const sample = [88, 52, 24, 71];
    return names.map((name, i) => ({ name, rate: sample[i % 4], level: crowdLevel(sample[i % 4]) })).sort((a, b) => b.rate - a.rate);
  }
  return iso ? crowdOn(items, iso) : [];
}
