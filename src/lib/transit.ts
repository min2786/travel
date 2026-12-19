/**
 * 대중교통 실시간 정보 (서버 함수 transit, 공공데이터). 민 2026-12-16: 미니 내비 자리에 버스·지하철 안내.
 *  - 버스: 전국 TAGO 실시간 도착 (가장 가까운 정류장 + 목적지로 바로 가는 노선 먼저)
 *  - 지하철: 서울은 실시간(키가 있을 때), 그 밖은 배차 간격 어림
 * 로그인 없이도 불러요. 서버가 없거나 실패하면 null → 화면은 원래 이동 줄을 보여 줘요.
 */
import { useEffect, useState } from 'react';

import { supabase } from './supabase';
import type { RoutePoint } from './route';

export type BusInfo = {
  ok: boolean;
  stop?: { id: string; name: string; no?: string; dist_m: number };
  to_stop?: { id: string; name: string; dist_m: number };
  direct_routes?: number;
  buses: {
    no: string;
    route_id: string;
    kind?: string;
    arr_min: number;
    prev_stops: number;
    direct: boolean;
    ride_stops?: number;
  }[];
};
export type SubwayInfo = {
  ok: boolean;
  station?: { name: string; line?: string; dist_m: number };
  realtime: boolean;
  trains: { dest: string; min: number; line?: string; msg?: string }[];
  headway?: { every_min: number; running: boolean; first: string };
};
export type TransitKind = 'bus' | 'subway';
export type TransitInfo = ({ kind: 'bus' } & BusInfo) | ({ kind: 'subway' } & SubwayInfo);

export const transitKind = (mode?: string): TransitKind | null =>
  mode === 'bus' ? 'bus' : mode === 'subway' ? 'subway' : null;

const pt = (p?: RoutePoint) => (p && p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null);

export async function fetchTransit(kind: TransitKind, from: RoutePoint, to?: RoutePoint): Promise<TransitInfo | null> {
  const a = pt(from);
  if (!supabase || !a) return null;
  const { data, error } = await supabase.functions.invoke('transit', {
    body: { kind, from: a, to: pt(to) ?? undefined },
  });
  if (error || !data?.ok) return null;
  return { kind, ...data } as TransitInfo;
}

/** 걸어서 가는 시간 (분): 직선 거리 × 1.3 ÷ 분당 70m */
export const walkMin = (m: number) => Math.max(1, Math.round((m * 1.3) / 70));

/** kind 가 있으면 30초마다 새로 불러요 (화면에 보이는 동안만) */
export function useTransit(kind: TransitKind | null, from?: RoutePoint, to?: RoutePoint) {
  const [info, setInfo] = useState<TransitInfo | null>(null);
  const key = kind && from ? `${kind}:${from.lat},${from.lng}>${to?.lat},${to?.lng}` : '';
  useEffect(() => {
    setInfo(null);
    if (!key || !kind || !from) return;
    let alive = true;
    const load = () =>
      fetchTransit(kind, from, to)
        .then((x) => alive && setInfo(x))
        .catch(() => {});
    load();
    const tm = setInterval(load, 30_000);
    return () => {
      alive = false;
      clearInterval(tm);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return info;
}

/** 한 줄 요약 (이동 줄·시트 공통) */
export function transitLines(
  x: TransitInfo,
  tx: (ja: string, ko: string) => string,
): { title: string; sub: string; live: boolean } | null {
  if (x.kind === 'bus') {
    if (!x.stop) return null;
    const w = walkMin(x.stop.dist_m);
    const b = x.buses.find((v) => v.direct) ?? x.buses[0];
    const stop = tx(`${x.stop.name}停留所まで徒歩${w}分`, `${x.stop.name} 정류장 · 걸어서 ${w}분`);
    if (!b) return { title: tx('今は運行中のバスがありません', '지금은 오는 버스가 없어요'), sub: stop, live: true };
    const when = b.arr_min <= 1 ? tx('まもなく到着', '곧 도착') : tx(`${b.arr_min}分後`, `${b.arr_min}분 후`);
    return {
      title: tx(`${b.no}番バス ${when}`, `${b.no}번 버스 ${when}`),
      sub: stop,
      live: true,
    };
  }
  if (!x.station) return null;
  const w = walkMin(x.station.dist_m);
  const st = tx(`${x.station.name}駅まで徒歩${w}分`, `${x.station.name}역 · 걸어서 ${w}분`);
  if (x.realtime && x.trains.length) {
    const t = x.trains[0];
    const when = t.min <= 1 ? tx('まもなく到着', '곧 도착') : tx(`${t.min}分後`, `${t.min}분 후`);
    return { title: tx(`${t.dest}行き ${when}`, `${t.dest}행 ${when}`), sub: st, live: true };
  }
  if (x.headway) {
    if (!x.headway.running)
      return {
        title: tx(`運行時間外・始発 ${x.headway.first}ごろ`, `운행 시간 아님 · 첫차 ${x.headway.first}쯤`),
        sub: st,
        live: false,
      };
    return {
      title: tx(`地下鉄 約${x.headway.every_min}分おき`, `지하철 약 ${x.headway.every_min}분마다`),
      sub: st,
      live: false,
    };
  }
  return { title: tx(`${x.station.name}駅`, `${x.station.name}역`), sub: st, live: false };
}
