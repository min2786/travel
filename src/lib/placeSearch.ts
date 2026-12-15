/**
 * 장소 이름 검색 (온보딩 숙소 · 꼭 지킬 일정).
 * 1) 서버 함수 place-search (카카오 로컬 키가 있으면 카카오, 한국 장소에 가장 정확)
 * 2) 안 되면 이 기기에서 바로 Photon(OpenStreetMap) 검색 · 무료, 키 없음
 *    (Nominatim·Photon 은 클라우드 서버 IP 를 막아서 기기에서 직접 불러요)
 */
import { supabase } from './supabase';

export interface FoundPlace {
  name: string;
  addr: string;
  lat: number;
  lng: number;
  cat?: string;
}

async function photon(q: string): Promise<FoundPlace[]> {
  const p = new URLSearchParams({ q, limit: '8', bbox: '124.5,33.0,131.0,38.7' });
  const r = await fetch(`https://photon.komoot.io/api/?${p}`);
  if (!r.ok) return [];
  const d = await r.json();
  return (d.features ?? [])
    .filter((f: any) => (f.properties?.countrycode ?? 'KR') === 'KR')
    .map((f: any) => {
      const g = f.properties ?? {};
      return {
        name: String(g.name ?? q),
        addr: [g.state, g.city, g.district, g.street, g.housenumber].filter(Boolean).join(' '),
        lat: Number(f.geometry?.coordinates?.[1]),
        lng: Number(f.geometry?.coordinates?.[0]),
        cat: g.osm_value ? String(g.osm_value) : undefined,
      };
    })
    .filter((x: FoundPlace) => Number.isFinite(x.lat) && Number.isFinite(x.lng));
}

export async function searchPlaces(q: string, kind: 'hotel' | 'any' = 'any'): Promise<FoundPlace[]> {
  const t = q.trim();
  if (t.length < 2) return [];
  if (supabase) {
    try {
      const { data, error } = await supabase.functions.invoke('place-search', { body: { q: t, kind } });
      if (!error && data?.ok && data.places?.length) return data.places as FoundPlace[];
    } catch {
      /* 아래 기기 검색으로 */
    }
  }
  try {
    return await photon(t);
  } catch {
    return [];
  }
}
