/**
 * 온보딩 4단계에서 입력한 숙소 · 꼭 지킬 일정 (민 2026-12-16 "숙소와 꼭 지킬 일정도 완료").
 * 일정(useTrip)에 반영되고 서버 app_state 에도 같이 저장돼요.
 */
import type { StopContent } from '../data/daegu';
import { computeTimeline, fmt, hm, insertAfter, type DayPlan, type Minutes } from '../engine';

export interface SetupHotel {
  name: string;
  addr?: string;
  lat?: number;
  lng?: number;
  checkIn: Minutes;
  checkOut: Minutes;
}

export interface SetupFixed {
  id: string;
  /** 0 = 1일차 */
  day: number;
  at: Minutes;
  name: string;
  /** 머무는 시간 (분) */
  dur: number;
  addr?: string;
  lat?: number;
  lng?: number;
}

export interface TripSetup {
  hotel?: SetupHotel;
  fixed: SetupFixed[];
}

export const CHECK_IN = [hm('14:00'), hm('15:00'), hm('16:00')];
export const CHECK_OUT = [hm('10:00'), hm('11:00'), hm('12:00')];
export const FIX_DUR = [30, 60, 90, 120, 180];

/** 숙소 이름을 숙소 관련 블록 글에 넣어요 */
export function hotelContent(h: SetupHotel, base: Record<string, StopContent>): Record<string, StopContent> {
  const n = h.name;
  const ci = fmt(h.checkIn);
  const co = fmt(h.checkOut);
  return {
    lug: {
      ...base.lug,
      name: { ja: `${n}に荷物を預ける`, ko: `${n}에 짐 맡기기` },
      note: { ja: `チェックイン${ci}・荷物だけ先に`, ko: `체크인 ${ci} · 짐 먼저` },
    },
    co: {
      ...base.co,
      name: { ja: `${n}をチェックアウト`, ko: `${n} 체크아웃` },
      note: { ja: `チェックアウト${co}まで・荷物はフロントに預ける`, ko: `체크아웃 ${co}까지 · 짐은 프런트에 맡기기` },
    },
    h1: { ...base.h1, name: { ja: `${n}に到着`, ko: `${n} 도착` } },
    bag: { ...base.bag, name: { ja: `${n}で荷物を受け取る`, ko: `${n}에서 짐 찾기` } },
  };
}

export function fixedContent(f: SetupFixed): StopContent {
  const t = fmt(f.at);
  return {
    name: { ja: f.name, ko: f.name },
    note: {
      ja: `外せない予定・${t}固定・前後の予定はこの時間に合わせます`,
      ko: `꼭 지킬 일정 · ${t} 고정 · 앞뒤 일정은 이 시간에 맞춰요`,
    },
    stamp: { ja: '予定どおり！', ko: '약속 지킴!' },
    stampColor: '#7a5cc2',
  };
}

/** 꼭 지킬 일정을 그 시간 순서에 맞는 자리에 끼워요 (시작 시각 고정 · kind 'fixed') */
export function insertFixed(plan: DayPlan, f: SetupFixed): DayPlan {
  const tl = computeTimeline(plan, {}, {});
  let after = plan.stops[0].id;
  for (const row of tl.stops) {
    if (row.stop.kind === 'end') break;
    if (row.start <= f.at) after = row.stop.id;
  }
  return insertAfter(
    plan,
    after,
    { id: f.id, kind: 'fixed', stayMin: f.dur, fixedStart: f.at },
    { mode: 'taxi', minutes: 15 },
  );
}
