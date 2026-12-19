/**
 * 일정(타임라인) 엔진 타입.
 *
 * 이 폴더(src/engine)는 React / React Native 를 import 하지 않는 순수 TypeScript 예요.
 * 나중에 위젯(Swift/Kotlin), 서버(Supabase Edge Function), 웹에서도 같은 규칙을 쓰려고 분리했어요.
 */

/** 하루 0시부터 센 분 (예: 14:30 → 870). 자정을 넘기면 1440 이상도 가능. */
export type Minutes = number;

/**
 * 블록 종류. 기획에서 합의한 4블록(고정/꼭 가기/출발점/마감)에
 * 식사·쇼핑·숙소 같은 일반 블록을 더한 것.
 */
export type StopKind =
  | 'fixed' // 고정: 비행기, 버스, 공연처럼 시간이 정해진 것
  | 'must' // 꼭 가기: 관광지
  | 'eat'
  | 'cafe' // 카페·휴식
  | 'shop'
  | 'stay' // 숙소 (짐 맡기기, 체크인, 출발점)
  | 'end'; // 마감: 이 시간까지 반드시 끝나야 하는 것 (출국 등)

export type TravelMode = 'walk' | 'taxi' | 'bus' | 'train' | 'subway';

export interface Leg {
  mode: TravelMode;
  minutes: number;
  /** 표시용 이동수단 그림 (공유 자전거·렌터카처럼 mode보다 자세할 때) */
  art?: string;
  /** 이동 취향(버스·지하철 먼저 등)으로 바꾸기 전 원래 이동. 이동 방법 고르기 목록은 이걸로 계산해요 */
  base?: Leg;
}

export interface OpeningHours {
  open?: Minutes;
  close?: Minutes;
  /** 접수 마감: 식당 라스트오더, 케이블카 매표 마감 등. 이 시간 이후 시작하면 못 들어가요. */
  lastEntry?: Minutes;
}

export interface PlanStop {
  id: string;
  kind: StopKind;
  /** 머무를 예정 시간(분). 고정/마감 블록은 0 이어도 돼요. */
  stayMin: number;
  /** 이 시간에 시작해야 하는 블록 (버스 출발 등). 일찍 도착하면 기다려요. */
  fixedStart?: Minutes;
  /** 이 시간까지 도착해야 하는 블록 (출국 수속 등). */
  arriveBy?: Minutes;
  hours?: OpeningHours;
  /** 이 블록에서 다음 블록까지 이동. 마지막 블록은 없음. */
  legToNext?: Leg;
}

export interface DayPlan {
  day: number;
  /** 하루 시작 시각 (첫 블록 도착 예정). */
  startAt: Minutes;
  stops: PlanStop[];
}

/** 실제 여행 중 기록 (GPS 도착 / "도착했어요" 버튼). */
export interface Actual {
  arrivedAt?: Minutes;
  leftAt?: Minutes;
  skipped?: boolean;
}

export type Actuals = Record<string, Actual>;

/** 신호등 색: 여유 / 빠듯 / 무리 */
export type Feasibility = 'ok' | 'tight' | 'impossible';

export type IssueCode =
  | 'closed_on_arrival' // 도착하면 이미 문 닫음
  | 'not_open_yet' // 너무 일찍 도착해 기다려야 함
  | 'closes_during_stay' // 머무는 중에 문 닫음
  | 'last_entry_passed' // 라스트오더·매표 마감 지남
  | 'missed_fixed' // 고정 블록(버스 등) 놓침
  | 'late_for_deadline'; // 마감(공항 도착 등)에 늦음

export interface Issue {
  code: IssueCode;
  /** 문제 크기(분). 예: 라스트오더를 15분 넘김 → 15 */
  minutes: number;
}

export type StopStatus = 'done' | 'current' | 'upcoming' | 'skipped';

export interface TimelineStop {
  stop: PlanStop;
  status: StopStatus;
  /** 도착 (예정 또는 실제) */
  arrive: Minutes;
  /** 시작 (기다림 반영) */
  start: Minutes;
  /** 떠남 (예정 또는 실제) */
  end: Minutes;
  /** 처음 계획 대비 몇 분 밀렸는지 (+ 늦음 / - 빠름) */
  deltaVsPlan: number;
  feasibility: Feasibility;
  issues: Issue[];
  /** 이 블록으로 오는 이동의 색 (첫 블록은 undefined) */
  legIn?: { leg: Leg; feasibility: Feasibility };
}

export interface Timeline {
  day: number;
  stops: TimelineStop[];
  /** 다음 고정/마감 블록까지 남는 여유(분). 없으면 undefined */
  slackToNextFixed?: number;
}
