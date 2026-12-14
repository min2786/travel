import type { Actual, DayPlan, Leg, Minutes, PlanStop, Timeline } from './types';

/**
 * 일정 편집 함수들. 모두 원본을 바꾸지 않고 새 DayPlan 을 돌려줘요.
 * (들르기: AI 추천 / 내 주변 / 직접 찾기 → insertAfter, 건너뛰기 → removeStop)
 */

/** afterId 다음에 블록 추가. legIn = 앞 블록에서 새 블록까지 이동. */
export function insertAfter(plan: DayPlan, afterId: string, stop: PlanStop, legIn: Leg): DayPlan {
  const i = plan.stops.findIndex((s) => s.id === afterId);
  if (i < 0) throw new Error(`Stop not found: ${afterId}`);
  const prev = plan.stops[i];
  const inserted: PlanStop = { ...stop, legToNext: stop.legToNext ?? prev.legToNext };
  const stops = [...plan.stops];
  stops[i] = { ...prev, legToNext: legIn };
  stops.splice(i + 1, 0, inserted);
  return { ...plan, stops };
}

/** 블록 삭제. 앞 블록의 이동은 삭제한 블록의 다음 이동으로 대신해요 (실제 경로 재계산 전 근사치). */
export function removeStop(plan: DayPlan, id: string): DayPlan {
  const i = plan.stops.findIndex((s) => s.id === id);
  if (i < 0) return plan;
  const removed = plan.stops[i];
  const stops = plan.stops.filter((s) => s.id !== id);
  if (i > 0 && removed.legToNext) stops[i - 1] = { ...stops[i - 1], legToNext: removed.legToNext };
  return { ...plan, stops };
}

/** 블록 내용 바꾸기 (예: 저녁 식당 교체). */
export function replaceStop(plan: DayPlan, id: string, patch: Partial<PlanStop>): DayPlan {
  return {
    ...plan,
    stops: plan.stops.map((s) => (s.id === id ? { ...s, ...patch, id: patch.id ?? s.id } : s)),
  };
}

/** 지금까지 머문 시간(분). 상단에 고정 표시하는 "머문 시간". */
export function dwellMinutes(actual: Actual | undefined, now: Minutes): number {
  if (actual?.arrivedAt === undefined) return 0;
  return Math.max(0, (actual.leftAt ?? now) - actual.arrivedAt);
}

/**
 * 지금 머무는 블록에서 늦어도 몇 시에 떠나야 다음 고정/마감 블록(버스, 출국 등)을 지키는지.
 * 고정 블록이 뒤에 없으면 undefined.
 */
export function mustLeaveBy(timeline: Timeline): Minutes | undefined {
  const list = timeline.stops.filter((s) => s.status !== 'skipped');
  const c = list.findIndex((s) => s.status === 'current');
  // 지금 있는 곳이 고정 블록(버스 등)이면 그 시간에 맞춰 움직이므로 계산하지 않아요.
  if (c < 0 || list[c].stop.fixedStart !== undefined) return undefined;
  let need = 0;
  for (let k = c + 1; k < list.length; k++) {
    need += list[k - 1].stop.legToNext?.minutes ?? 0;
    const target = list[k].stop.fixedStart ?? list[k].stop.arriveBy;
    if (target !== undefined) return target - need;
    need += list[k].stop.stayMin;
  }
  return undefined;
}

/** 지금 머무는 블록이 처음 계획보다 몇 분 밀렸는지 (+ 늦음 / - 빠름). */
export function currentDelta(timeline: Timeline): number | undefined {
  return timeline.stops.find((s) => s.status === 'current')?.deltaVsPlan;
}
