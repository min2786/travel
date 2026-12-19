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

/** 항공편 (직접 입력 기본 · 사진/e티켓 인식으로 채우기). at = 도착편은 도착 시각, 출국편은 출발 시각 */
export interface SetupFlight {
  no?: string;
  airport: string;
  at: Minutes;
}

export interface TripSetup {
  hotel?: SetupHotel;
  fixed: SetupFixed[];
  fin?: SetupFlight;
  fout?: SetupFlight;
  /** 날짜마다 머무는 도시 (민 2026-12-17 새 여행 만들기). 첫 도시 = 입국, 마지막 날 마지막 도시 = 출국 */
  days?: string[][];
  /** 밤마다 숙소 (0 = 도착일 밤) */
  hotels?: (SetupHotel | null)[];
  /** 날짜 ('12.21' 꼴) · 여행 첫날부터 마지막 날까지 */
  dates?: string[];
  /** 날을 지우거나 더한 여행 (민 2026-12-17): 대구만 가도 고른 도시의 장소로 새로 짜요 */
  gen?: boolean;
  /** 도시마다 고른 지역구 (민 2026-12-19 온보딩 구역 지도): 도시 id → 구 id (src/data/districts.json). 추천에서 이 구 장소를 먼저 */
  areas?: Record<string, string[]>;
}

/** 한국 공항 (도착·출국 칩). 샘플 일정은 대구 기준이라 다른 공항이면 이름만 바뀌어요 */
export const AIRPORTS: { code: string; ja: string; ko: string }[] = [
  { code: 'TAE', ja: '大邱', ko: '대구' },
  { code: 'ICN', ja: '仁川', ko: '인천' },
  { code: 'PUS', ja: '金海(釜山)', ko: '김해' },
  { code: 'GMP', ja: '金浦', ko: '김포' },
];
export const airportName = (code: string) => AIRPORTS.find((a) => a.code === code) ?? { code, ja: code, ko: code };
/** 도착 후 입국 심사·짐·유심/환전까지 (분) · 출국은 2시간 전 공항 */
export const ARRIVAL_BUFFER = 105;
export const DEPART_BEFORE = 120;

/** 항공편 시각을 일정 첫 날 시작 · 마지막 날 공항 도착에 넣어요 */
export function applyFlights(plans: DayPlan[], content: Record<string, StopContent>, st: TripSetup) {
  if (st.fin) {
    const a = airportName(st.fin.airport);
    const t = fmt(st.fin.at);
    plans[0] = {
      ...plans[0],
      startAt: st.fin.at,
      stops: plans[0].stops.map((x) => (x.id === 'ap' ? { ...x, fixedStart: st.fin!.at } : x)),
    };
    const no = st.fin.no ? `${st.fin.no} ` : '';
    content.ap = {
      ...content.ap,
      name: { ja: `${a.ja}空港 到着 (${no}${t}着)`, ko: `${a.ko}공항 도착 (${no}${t} 착)` },
    };
  }
  if (st.fout) {
    const L = plans.length - 1;
    const a = airportName(st.fout.airport);
    const by = st.fout.at - DEPART_BEFORE;
    plans[L] = { ...plans[L], stops: plans[L].stops.map((x) => (x.id === 'fly' ? { ...x, arriveBy: by } : x)) };
    const no = st.fout.no ? `${st.fout.no} ` : '';
    content.fly = {
      ...content.fly,
      name: { ja: `${a.ja}空港から出国`, ko: `${a.ko}공항 출국` },
      note: {
        ja: `${no}${fmt(st.fout.at)}発・${fmt(by)}までに空港へ`,
        ko: `${no}${fmt(st.fout.at)} 출발 · ${fmt(by)}까지 공항 도착`,
      },
    };
  }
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
