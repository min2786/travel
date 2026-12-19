/**
 * 영업시간 글 읽기 (요일을 봐요).
 * 예) "[월요일~목요일/일요일]- 10:00~21:00 (입장 마감 20:00)[금요일~토요일]- 10:00~22:00 (입장 마감 21:00)"
 *     "- 평일 10:00~18:00 - 주말/공휴일/성수기 10:00~19:30"
 *     "매주 월요일 휴무"
 */
import { parseHours } from '../lib/cityPlan';
import type { OpeningHours } from '../engine/types';

const D = '일월화수목금토';
export interface DayHours {
  hours?: OpeningHours;
  /** 이 요일은 쉬는 날 */
  closed?: boolean;
}

/** 라벨 글에서 요일 집합 (0 = 일요일). 요일 말이 없으면 undefined */
function daysOf(label: string): Set<number> | undefined {
  const s = new Set<number>();
  let any = false;
  for (const m of label.matchAll(/([일월화수목금토])요일(?:\s*~\s*([일월화수목금토])요일)?/g)) {
    any = true;
    const a = D.indexOf(m[1]);
    if (m[2]) {
      const b = D.indexOf(m[2]);
      for (let i = a; ; i = (i + 1) % 7) {
        s.add(i);
        if (i === b) break;
      }
    } else s.add(a);
  }
  if (/평일/.test(label)) {
    any = true;
    [1, 2, 3, 4, 5].forEach((d) => s.add(d));
  }
  if (/주말|공휴일/.test(label)) {
    any = true;
    [0, 6].forEach((d) => s.add(d));
  }
  return any ? s : undefined;
}

export function parseHoursFor(text: string | undefined, weekday: number): DayHours {
  if (!text) return {};
  // 쉬는 날: "매주 월요일 휴무" · "월요일 정기휴무" · "휴관일: 월요일"
  for (const m of text.matchAll(/([일월화수목금토])요일[^\d\[\]]{0,6}(?:정기\s*)?휴(?:무|관)|휴(?:무|관)일?\s*[:：]?\s*(?:매주\s*)?([일월화수목금토])요일/g)) {
    const d = D.indexOf(m[1] ?? m[2]);
    if (d === weekday) return { closed: true };
  }
  // [라벨]본문 덩어리
  const segs: { label: string; body: string }[] = [];
  for (const m of text.matchAll(/\[([^\]]*)\]([^\[]*)/g)) segs.push({ label: m[1], body: m[2] });
  if (!segs.length) {
    // "평일 ... 주말 ..." 꼴
    const parts = text.split(/(?=평일|주말)/).filter((x) => /\d{1,2}:\d{2}/.test(x));
    if (parts.length > 1) for (const p of parts) segs.push({ label: p.slice(0, 12), body: p });
  }
  if (segs.length) {
    const hit = segs.find((s) => daysOf(s.label)?.has(weekday));
    if (hit) return { hours: parseHours(hit.body) };
    const first = segs.find((s) => !daysOf(s.label)) ?? segs[0];
    return { hours: parseHours(first.body) };
  }
  return { hours: parseHours(text) };
}
