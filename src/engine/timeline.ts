import type {
  Actuals,
  DayPlan,
  Feasibility,
  Issue,
  Minutes,
  PlanStop,
  StopStatus,
  Timeline,
  TimelineStop,
} from './types';

/** 이 분 이하로 남으면 "빠듯(tight)" 으로 봐요. */
export const TIGHT_MARGIN_MIN = 15;

const IMPOSSIBLE: Issue['code'][] = [
  'closed_on_arrival',
  'last_entry_passed',
  'missed_fixed',
  'late_for_deadline',
];

export interface TimelineOptions {
  /** 지금 시각. 주면 "지금부터 다시 짜기" 처럼 현재 기준으로 뒤 일정을 밀어요. */
  now?: Minutes;
}

/**
 * 하루 계획 + 실제 기록 → 각 블록의 도착/시작/떠남 시각과 신호등 색.
 *
 * - 실제 도착/떠남 기록이 있으면 그 값을 우선 써요.
 * - 지금 머무는 곳(current)은 예정 시간을 넘기면 now 까지 늘어나고, 뒤 일정이 자동으로 밀려요.
 * - 건너뛴 블록(skipped)은 시간 계산에서 빠져요.
 */
export function computeTimeline(
  plan: DayPlan,
  actuals: Actuals = {},
  options: TimelineOptions = {},
): Timeline {
  const baseline = walk(plan, {}, undefined);
  const current = walk(plan, actuals, options.now);
  const baseStart = new Map(baseline.map((s) => [s.stop.id, s.start]));
  const stops = current.map((s) => ({
    ...s,
    deltaVsPlan: s.start - (baseStart.get(s.stop.id) ?? s.start),
  }));

  const firstOpen = stops.find(
    (s) =>
      (s.status === 'upcoming' || s.status === 'current') &&
      (s.stop.fixedStart !== undefined || s.stop.arriveBy !== undefined),
  );
  const slackToNextFixed = firstOpen
    ? (firstOpen.stop.fixedStart ?? firstOpen.stop.arriveBy!) - firstOpen.arrive
    : undefined;

  return { day: plan.day, stops, slackToNextFixed };
}

function walk(plan: DayPlan, actuals: Actuals, now: Minutes | undefined): TimelineStop[] {
  const out: TimelineStop[] = [];
  let cursor = plan.startAt;
  let prev: PlanStop | undefined;
  // 기록이 있는 마지막 블록 뒤의 첫 블록부터 "지금" 기준으로 계산해요.
  const lastRecorded = plan.stops.reduce(
    (acc, s, i) => (actuals[s.id]?.arrivedAt !== undefined ? i : acc),
    -1,
  );

  let clampPending = now !== undefined;

  for (const [index, stop] of plan.stops.entries()) {
    const a = actuals[stop.id] ?? {};

    if (a.skipped) {
      out.push({
        stop,
        status: 'skipped',
        arrive: cursor,
        start: cursor,
        end: cursor,
        deltaVsPlan: 0,
        feasibility: 'ok',
        issues: [],
      });
      // 건너뛴 곳의 이동 정보는 쓰지 않고, 앞 블록의 이동을 그대로 이어서 써요 (근사치).
      continue;
    }

    const status: StopStatus =
      a.leftAt !== undefined ? 'done' : a.arrivedAt !== undefined ? 'current' : 'upcoming';

    let arrive = a.arrivedAt ?? cursor;
    // 아직 도착 전인 첫 블록은 "지금"보다 일찍 도착할 수 없어요.
    if (status === 'upcoming' && clampPending && index > lastRecorded) {
      arrive = Math.max(arrive, now!);
      clampPending = false;
    }

    let start = arrive;
    if (stop.fixedStart !== undefined) start = Math.max(arrive, stop.fixedStart);
    else if (stop.hours?.open !== undefined && arrive < stop.hours.open && status === 'upcoming')
      start = stop.hours.open;

    let end: Minutes;
    if (a.leftAt !== undefined) end = a.leftAt;
    else if (status === 'current') end = Math.max(start + stop.stayMin, now ?? start + stop.stayMin);
    else end = start + stop.stayMin;

    const issues = status === 'done' ? [] : findIssues(stop, arrive, start, end);
    const feasibility = rate(stop, arrive, start, end, issues);

    out.push({
      stop,
      status,
      arrive,
      start,
      end,
      deltaVsPlan: 0,
      feasibility,
      issues,
      legIn: prev?.legToNext ? { leg: prev.legToNext, feasibility } : undefined,
    });

    cursor = end + (stop.legToNext?.minutes ?? 0);
    prev = stop;
  }
  return out;
}

function findIssues(stop: PlanStop, arrive: Minutes, start: Minutes, end: Minutes): Issue[] {
  const issues: Issue[] = [];
  const h = stop.hours;

  if (stop.fixedStart !== undefined && arrive > stop.fixedStart)
    issues.push({ code: 'missed_fixed', minutes: arrive - stop.fixedStart });
  if (stop.arriveBy !== undefined && arrive > stop.arriveBy)
    issues.push({ code: 'late_for_deadline', minutes: arrive - stop.arriveBy });

  if (h?.open !== undefined && arrive < h.open && stop.fixedStart === undefined)
    issues.push({ code: 'not_open_yet', minutes: h.open - arrive });
  if (h?.close !== undefined) {
    if (arrive >= h.close) issues.push({ code: 'closed_on_arrival', minutes: arrive - h.close });
    else if (end > h.close) issues.push({ code: 'closes_during_stay', minutes: end - h.close });
  }
  if (h?.lastEntry !== undefined && start > h.lastEntry)
    issues.push({ code: 'last_entry_passed', minutes: start - h.lastEntry });

  return issues;
}

function rate(
  stop: PlanStop,
  arrive: Minutes,
  start: Minutes,
  end: Minutes,
  issues: Issue[],
): Feasibility {
  if (issues.some((i) => IMPOSSIBLE.includes(i.code))) return 'impossible';
  if (issues.some((i) => i.code === 'closes_during_stay')) return 'tight';

  const margins: number[] = [];
  if (stop.fixedStart !== undefined) margins.push(stop.fixedStart - arrive);
  if (stop.arriveBy !== undefined) margins.push(stop.arriveBy - arrive);
  if (stop.hours?.close !== undefined) margins.push(stop.hours.close - end);
  if (stop.hours?.lastEntry !== undefined) margins.push(stop.hours.lastEntry - start);
  return margins.some((m) => m < TIGHT_MARGIN_MIN) ? 'tight' : 'ok';
}
