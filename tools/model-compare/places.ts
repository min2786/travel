/**
 * 장소 자료: 기본은 서버(sid-collect)의 places 표를 앱과 같은 공개 키로 바로 읽어요.
 * 서버에 못 닿으면 --snapshot 으로 저장본(places.snapshot.json, 2026-12-17 기준)을 써요.
 */
import { readFileSync } from 'node:fs';
import type { CityPlace } from '../../src/lib/cityCore';

export interface Row {
  id: string;
  region: string;
  kind: string;
  ko: string;
  lat: number | null;
  lng: number | null;
  curators: number;
  editor_pick: boolean;
  hours: string | null;
  desc: string | null;
}

// 앱(src/lib/supabase.ts)에 이미 들어 있는 공개(publishable) 키예요. 읽기 전용.
const SB_URL = 'https://pmxvusgfgrkopwblrrpo.supabase.co';
const KEY = 'sb_publishable_yHiAgH0Dz11VHCUMk5klxw_mOwjpt7X';
const KINDS = new Set(['eat', 'cafe', 'shop', 'must']);

type Loc = { ja?: string; ko?: string } | null | undefined;
const ko = (x: Loc) => (x?.ko || x?.ja || null) as string | null;

export async function loadRows(snapshot: boolean): Promise<{ rows: Row[]; source: string }> {
  if (!snapshot) {
    try {
      const res = await fetch(`${SB_URL}/rest/v1/places?select=id,region,kind,name,lat,lng,curators,editor_pick,detail&limit=2000`, {
        headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        id: string;
        region: string;
        kind: string;
        name: Loc;
        lat: number | null;
        lng: number | null;
        curators: number | null;
        editor_pick: boolean | null;
        detail: { info?: { hours?: Loc; desc?: Loc } } | null;
      }[];
      const rows = data
        .filter((d) => KINDS.has(d.kind))
        .map((d) => ({
          id: d.id,
          region: d.region,
          kind: d.kind,
          ko: ko(d.name) ?? d.id,
          lat: d.lat,
          lng: d.lng,
          curators: d.curators ?? 0,
          editor_pick: d.editor_pick === true,
          hours: ko(d.detail?.info?.hours),
          desc: ko(d.detail?.info?.desc)?.slice(0, 60) ?? null,
        }));
      return { rows, source: `서버 places 표 (${new Date().toISOString()})` };
    } catch (e) {
      console.warn(`서버 장소를 못 읽어서 저장본을 써요: ${(e as Error).message}`);
    }
  }
  const rows = JSON.parse(readFileSync(new URL('./places.snapshot.json', import.meta.url), 'utf8')) as Row[];
  return { rows, source: '저장본 places.snapshot.json (2026-12-17)' };
}

export const rowGeo = (r: Row): [number, number] | undefined =>
  r.lat != null && r.lng != null ? [r.lng, r.lat] : undefined;

/** 규칙 엔진(buildCityPlans)이 읽는 모양으로 */
export function toCityPlace(r: Row): CityPlace {
  const g = rowGeo(r);
  return {
    id: r.id,
    kind: r.kind,
    name: { ja: r.ko, ko: r.ko },
    ...(g ? { geo: g } : {}),
    ...(r.curators || r.editor_pick
      ? {
          content: {
            name: { ja: r.ko, ko: r.ko },
            note: { ja: '', ko: '' },
            stamp: { ja: '', ko: '' },
            stampColor: '#0b6e69',
            evidence: { curators: r.curators, editorPick: r.editor_pick, media: [] },
          },
        }
      : {}),
    info: {
      desc: { ja: r.desc ?? '', ko: r.desc ?? '' },
      reviews: [],
      ...(r.hours ? { hours: { ja: r.hours, ko: r.hours } } : {}),
    },
  };
}
