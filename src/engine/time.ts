import type { Minutes } from './types';

/** "14:30" → 870 */
export function hm(text: string): Minutes {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) throw new Error(`Invalid time: ${text}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 870 → "14:30" (24시 넘으면 다음날 시각으로 표시) */
export function fmt(min: Minutes): string {
  const t = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(t / 60);
  const m = t % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
