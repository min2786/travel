import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

export const readJson = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback);
export function writeJson(p, v) {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(v, null, 1) + '\n');
}
export function writeText(p, s) {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, s);
}

/** 두 좌표 사이 거리 (m) */
export function meters(a, b) {
  if (![a?.lat, a?.lng, b?.lat, b?.lng].every((x) => typeof x === 'number')) return Infinity;
  const R = 6371000;
  const r = (d) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 이름 비교용: 괄호 · 공백 · 지점 표시 · 흔한 접미어를 뺀 글자 */
export function normName(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/\([^)]*\)|（[^）]*）|\[[^\]]*\]/g, '')
    .replace(/(본점|직영점|점|부산|서울|대구|대전|경주|광역시|특별시)$/g, '')
    .replace(/[\s·・,.\-_'’"!?&]/g, '');
}

/** 이름이 비슷한 정도 0~1 (글자 두 개씩 겹치는 비율) */
export function nameSim(a, b) {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y) return 0;
  if (x === y || x.includes(y) || y.includes(x)) return 1;
  const grams = (s) => {
    const g = new Map();
    for (let i = 0; i < s.length - 1; i++) g.set(s.slice(i, i + 2), (g.get(s.slice(i, i + 2)) ?? 0) + 1);
    return g;
  };
  const gx = grams(x);
  const gy = grams(y);
  let hit = 0;
  for (const [k, n] of gx) hit += Math.min(n, gy.get(k) ?? 0);
  const total = Math.max(1, x.length - 1 + y.length - 1);
  return (2 * hit) / total;
}

/** HTML 태그 · 줄바꿈 표시를 뺀 글 */
export function plain(s) {
  if (s == null) return null;
  const t = String(s)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return t || null;
}

export const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

export function argv(args) {
  const out = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
      out[k] = v;
    } else out._.push(a);
  }
  return out;
}
