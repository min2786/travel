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

/** 같은 검색어는 다시 묻지 않아요 (민 2026-12-16: 검색이 느리다) */
const cache = new Map<string, FoundPlace[]>();

/** 서버 함수 (카카오가 있으면 가장 정확). 오래 걸리면 기다리지 않아요 */
async function server(t: string, kind: 'hotel' | 'any'): Promise<FoundPlace[]> {
  if (!supabase) return [];
  const call = supabase.functions
    .invoke('place-search', { body: { q: t, kind } })
    .then(({ data, error }) => (!error && data?.ok && data.places?.length ? (data.places as FoundPlace[]) : []))
    .catch(() => [] as FoundPlace[]);
  const late = new Promise<FoundPlace[]>((r) => setTimeout(() => r([]), 2500));
  return Promise.race([call, late]);
}

/**
 * 한 글자부터 검색해요 (민 2026-12-16). 서버와 기기 검색(Photon)을 동시에 시작해서,
 * 서버 결과가 있으면 그걸, 없으면 이미 받아 둔 기기 검색 결과를 바로 써요 (예전엔 차례로 기다렸어요).
 */
export async function searchPlaces(q: string, kind: 'hotel' | 'any' = 'any'): Promise<FoundPlace[]> {
  const t = q.trim();
  if (!t) return [];
  const key = `${kind}|${t}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const dev = photon(t).catch(() => [] as FoundPlace[]);
  let out = await server(t, kind);
  if (!out.length) out = await dev;
  if (cache.size > 200) cache.clear();
  cache.set(key, out);
  return out;
}

/** 입력하는 동안: 끝에 붙은 조합 중인 자모(ㄴ, ㅏ 같은 낱자)는 빼고 찾아요 */
export function liveQuery(q: string): string {
  return q.replace(/[\u3131-\u318E]+$/u, '').trim();
}
