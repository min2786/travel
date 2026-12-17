/**
 * 만들어진 일정 손보기 (민 2026-12-17): 길게 눌러 삭제 · 숙소에서 쉬기 · 다른 일정으로 바꾸기, 끌어서 순서 옮기기.
 *
 * 화면 쪽은 TripScreen, 계산은 여기서 해요. 모두 원본을 바꾸지 않고 새 DayPlan 을 돌려줘요.
 * 이동 시간은 실제 경로를 다시 찾기 전 근사치예요: 옮기면 구간 이동은 자리(순서)를 따라가요.
 * 지금은 AI 대신 규칙(엔진의 영업시간·고정 시각 검사)으로 "옮겨도 되는지"를 판단해요.
 */
import { computeTimeline, removeStop, replaceStop, type Actuals, type DayPlan, type Feasibility, type IssueCode } from '../engine';

export interface Edits {
  /** 지운 일정 `${day}:${id}` */
  removed: Record<string, true>;
  /** 숙소에서 쉬기로 바꾼 일정 `${day}:${id}` */
  rested: Record<string, true>;
  /** 날짜마다 끌어서 바꾼 순서 (그날 일정 id 전부) */
  order: Record<string, string[]>;
}

export const noEdits = (): Edits => ({ removed: {}, rested: {}, order: {} });
export const editKey = (day: number, id: string) => `${day}:${id}`;

/** 옮기거나 지울 수 없는 일정: 공항 · 숙소(짐·체크인·체크아웃) · 시간이 정해진 것 · 출국 마감 */
export function isLocked(p: DayPlan, id: string) {
  const st = p.stops.find((x) => x.id === id);
  if (!st) return true;
  return st.kind === 'fixed' || st.kind === 'end' || st.kind === 'stay' || /^(ap|lug|co\d*|h\d*|bag|fly)$/.test(id);
}

/** ids 순서로 다시 늘어놓아요. 이동(legToNext)은 자리를 따라가요 (k번째 다음 이동 = 원래 k번째 다음 이동) */
export function reorder(p: DayPlan, ids: string[]): DayPlan {
  const pos = new Map(ids.map((id, i) => [id, i]));
  const legs = p.stops.map((x) => x.legToNext);
  const sorted = [...p.stops].sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9));
  if (sorted.every((x, i) => x.id === p.stops[i].id)) return p;
  return { ...p, stops: sorted.map((x, i) => ({ ...x, legToNext: legs[i] })) };
}

/** 쉬는 블록: 그 시간 그대로 숙소에서 쉬어요 (영업시간 검사 없음) */
export const restId = (id: string) => `rest-${id}`;

export function applyEdits(plans: DayPlan[], e: Edits): DayPlan[] {
  return plans.map((p, d) => {
    let q = p;
    const ord = e.order[String(d)];
    if (ord) q = reorder(q, mergeOrder(q, ord));
    for (const x of q.stops) {
      if (e.rested[editKey(d, x.id)]) q = replaceStop(q, x.id, { id: restId(x.id), kind: 'cafe', hours: undefined, fixedStart: undefined });
    }
    for (const x of [...q.stops]) {
      if (e.removed[editKey(d, x.id)]) q = removeStop(q, x.id);
    }
    return q;
  });
}

/**
 * 저장된 순서를 지금 일정에 맞춰요.
 * - 쉬기로 바꾼 자리(rest-x)는 원래 id(x)로 읽어요.
 * - 순서를 정한 뒤 새로 들어온 일정(들르기·바꾸기)은 바로 앞 일정 뒤에 둬요.
 * - 지운 일정은 원래 자리에 남겨 둬요(곧 빠져요).
 */
export function mergeOrder(p: DayPlan, ord: string[]): string[] {
  const has = new Set(p.stops.map((x) => x.id));
  const out = ord.map((id) => (id.startsWith('rest-') && !has.has(id) ? id.slice(5) : id)).filter((id) => has.has(id));
  const placed = new Set(out);
  p.stops.forEach((x, i) => {
    if (placed.has(x.id)) return;
    const prev = i > 0 ? p.stops[i - 1].id : null;
    const at = prev ? out.indexOf(prev) + 1 : 0;
    out.splice(at, 0, x.id);
    placed.add(x.id);
  });
  return out;
}

/** 지금 자리에서 to 자리로 옮긴 그날 순서 */
export function movedIds(p: DayPlan, id: string, to: number): string[] {
  const ids = p.stops.map((x) => x.id).filter((x) => x !== id);
  ids.splice(Math.max(0, Math.min(to, ids.length)), 0, id);
  return ids;
}

export interface MoveCheck {
  /** 옮길 수 있는지 */
  ok: boolean;
  /** 못 옮기는 까닭: 잠긴 자리 · 이미 지난 자리 · 시간이 안 맞음 */
  why?: 'locked' | 'past' | 'time';
  /** 시간이 안 맞으면: 문제 생기는 일정과 까닭 */
  bad?: { id: string; code: IssueCode; minutes: number };
  /** 옮기면 시각이 바뀌는 다른 일정 수 */
  shifted: number;
}

/**
 * id 를 to 자리로 옮겨도 되는지 엔진으로 미리 계산해요.
 * - 이미 다녀왔거나 지금 있는 곳 앞으로는 못 옮겨요.
 * - 옮긴 뒤 새로 '무리'(문 닫음 · 고정 시각 놓침 · 출국 늦음)가 생기면 못 옮겨요.
 */
export function checkMove(p: DayPlan, actuals: Actuals | undefined, now: number | undefined, id: string, to: number): MoveCheck {
  const from = p.stops.findIndex((x) => x.id === id);
  if (from < 0 || isLocked(p, id)) return { ok: false, why: 'locked', shifted: 0 };
  const ids = movedIds(p, id, to);
  if (ids.every((x, i) => x === p.stops[i].id)) return { ok: true, shifted: 0 };
  const a = actuals ?? {};
  const started = p.stops.reduce((acc, x, i) => (a[x.id]?.arrivedAt !== undefined ? i : acc), -1);
  const newAt = ids.indexOf(id);
  if (from <= started || newAt <= started) return { ok: false, why: 'past', shifted: 0 };
  // 잠긴 일정(공항·숙소·고정)은 제자리여야 해요
  for (const [i, x] of p.stops.entries()) {
    if (isLocked(p, x.id) && ids[i] !== x.id) return { ok: false, why: 'locked', shifted: 0 };
  }
  const opt = now === undefined ? {} : { now };
  const before = computeTimeline(p, a, opt);
  const after = computeTimeline(reorder(p, ids), a, opt);
  const was = new Map(before.stops.map((x) => [x.stop.id, x]));
  const worse = (f: Feasibility) => f === 'impossible';
  for (const x of after.stops) {
    const old = was.get(x.stop.id);
    if (worse(x.feasibility) && (!old || !worse(old.feasibility))) {
      const iss = x.issues[0];
      return { ok: false, why: 'time', bad: iss ? { id: x.stop.id, code: iss.code, minutes: iss.minutes } : undefined, shifted: 0 };
    }
  }
  const shifted = after.stops.filter((x) => x.stop.id !== id && was.get(x.stop.id)?.start !== x.start).length;
  return { ok: true, shifted };
}

/**
 * 다시 짤 범위 (민 2026-12-17): 일정을 지우거나 바꾸거나 옮기면 그 날만, 처음 달라진 자리부터 다시 짜요.
 * 여행 전체를 다시 만들지 않아요. 나중에 AI 를 붙여도 이 범위(그날 · from 번째부터)만 보내요.
 * 앞쪽 일정은 그대로라서 시각도 안 바뀌어요. 달라진 곳이 없으면 -1.
 */
export function editScope(before: DayPlan, after: DayPlan): number {
  const n = Math.max(before.stops.length, after.stops.length);
  for (let i = 0; i < n; i++) {
    const a = before.stops[i];
    const b = after.stops[i];
    if (!a || !b || a.id !== b.id || a.kind !== b.kind || a.stayMin !== b.stayMin) return i;
  }
  return -1;
}
