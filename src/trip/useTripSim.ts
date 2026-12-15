/**
 * 여행 모드 상태 (데모용 시계 포함).
 *
 * 지금은 GPS 대신 "到着しました" 버튼과 빨리 가는 데모 시계를 써요.
 * 나중에 expo-location 으로 실제 도착을 감지하면 arrive() 를 GPS 이벤트에서 부르면 돼요.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

import { computeTimeline, type Actuals, type DayPlan, type Minutes, type Timeline } from '../engine';

/** 데모 시계: 실제 1초 = 여행 1분 */
const DEMO_TICK_MS = 1000;

interface State {
  dayIndex: number;
  now: Minutes;
  actuals: Actuals[];
}

export function useTripSim(plans: DayPlan[]) {
  const initial = useCallback(
    (): State => ({ dayIndex: 0, now: plans[0].startAt, actuals: plans.map(() => ({})) }),
    [plans],
  );
  const [state, setState] = useState<State>(initial);

  const plan = plans[state.dayIndex];
  const actuals = state.actuals[state.dayIndex];
  const timeline: Timeline = useMemo(
    () => computeTimeline(plan, actuals, { now: state.now }),
    [plan, actuals, state.now],
  );

  const current = timeline.stops.find((s) => s.status === 'current');
  const next = timeline.stops.find((s) => s.status === 'upcoming');
  const started = timeline.stops.some((s) => s.status !== 'upcoming' && s.status !== 'skipped');
  const dayDone = !current && !next;

  // 여행 중일 때만 시계가 흘러요.
  const running = current !== undefined;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setState((s) => ({ ...s, now: s.now + 1 })), DEMO_TICK_MS);
    return () => clearInterval(id);
  }, [running]);

  const updateActuals = (s: State, patch: Actuals): Actuals[] =>
    s.actuals.map((a, i) => (i === s.dayIndex ? { ...a, ...patch } : a));

  /** 다음 목적지에 도착. 지금 있는 곳은 떠난 것으로 기록하고, 이동 시간만큼 시계를 앞으로. */
  const arrive = useCallback(() => {
    setState((s) => {
      const tl = computeTimeline(plans[s.dayIndex], s.actuals[s.dayIndex], { now: s.now });
      const cur = tl.stops.find((x) => x.status === 'current');
      const nxt = tl.stops.find((x) => x.status === 'upcoming');
      const patch: Actuals = {};
      let now = s.now;
      if (cur) {
        patch[cur.stop.id] = { ...s.actuals[s.dayIndex][cur.stop.id], leftAt: now };
        now += cur.stop.legToNext?.minutes ?? 0;
      }
      if (nxt) {
        if (!cur) now = Math.max(now, nxt.arrive);
        patch[nxt.stop.id] = { arrivedAt: now };
      }
      return { ...s, now, actuals: updateActuals(s, patch) };
    });
  }, [plans]);

  const toggleSkip = useCallback((id: string) => {
    setState((s) => {
      const prev = s.actuals[s.dayIndex][id];
      return { ...s, actuals: updateActuals(s, { [id]: { ...prev, skipped: !prev?.skipped } }) };
    });
  }, []);

  const fastForward = useCallback((min: number) => setState((s) => ({ ...s, now: s.now + min })), []);

  const goNextDay = useCallback(() => {
    setState((s) => {
      const d = Math.min(s.dayIndex + 1, plans.length - 1);
      return { ...s, dayIndex: d, now: plans[d].startAt };
    });
  }, [plans]);

  const reset = useCallback(() => setState(initial()), [initial]);

  return {
    day: plan.day,
    dayIndex: state.dayIndex,
    isLastDay: state.dayIndex === plans.length - 1,
    now: state.now,
    actuals,
    allActuals: state.actuals,
    timeline,
    current,
    next,
    started,
    dayDone,
    arrive,
    toggleSkip,
    fastForward,
    goNextDay,
    reset,
  };
}
