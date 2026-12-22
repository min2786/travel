/**
 * 하루 일정 짜기 (마스터플랜 핵심).
 * 하루의 틀(시작 · 끝 · 점심 · 저녁 · 공항 마감)을 먼저 잡고, 장소를 하나씩 붙여 가며 후보 여러 개를 동시에 키워요(빔 서치).
 * 장소를 붙일 때마다 이동 · 영업시간 · 끝 시각(공항이면 짐 찾기까지)을 계산해 안 맞는 것은 버리고, 끝에서 점수가 가장 높은 것을 내요.
 */
import type { Leg, Minutes, OpeningHours } from '../engine/types';
import type { CityPlace } from '../lib/cityCore';
import { parseHoursFor } from './hours';
import type { MasterConfig } from './config';
import { layer, scoreFor, tagRule } from './profiles';
import { TAG_DEFS, PLACE_MTAGS } from './tags';
import type { RelatedRank } from './related';

type Cat = 'eat' | 'cafe' | 'shop' | 'see';
const CAT: Record<string, Cat> = { eat: 'eat', cafe: 'cafe', shop: 'shop', must: 'see' };
const CAT_LIKES: Record<Cat, string[]> = {
  eat: ['food', 'market'],
  cafe: ['cafe'],
  shop: ['shop'],
  see: ['sight', 'night', 'nature', 'kpop'],
};
const EXPECT_CATS: Record<string, Cat[]> = { sight: ['see'], food: ['eat'], shop: ['shop'], local: ['eat', 'cafe'] };

export interface DayTaste {
  who?: string | null;
  avoid?: string[];
  /** 여행자 지역 (jp · tw · en · zh) */
  region?: string | null;
  /** 직접 만든 선택지 id */
  picks?: string[];
  expect: string | null;
  likes: string[];
  pace: number;
  move?: 'transit' | 'taxi' | 'walk';
}

type Geo = [number, number] | undefined;

/** 장소의 마스터플랜 태그 (서버 값 → 없으면 레포 기본표) */
export const mtagsOf = (p: CityPlace): string[] => p.mtags ?? PLACE_MTAGS[p.id] ?? [];

export function kmBetween(a: Geo, b: Geo) {
  if (!a || !b) return undefined;
  const R = 6371;
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b[1] - a[1]);
  const dLng = r(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[1])) * Math.cos(r(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 같은 도시 안 이동 */
export function legBetween(cfg: MasterConfig, a: Geo, b: Geo, move: DayTaste['move']): Leg {
  const t = cfg.travel;
  const d = kmBetween(a, b);
  if (d == null) return { mode: 'bus', minutes: 25 };
  const walkMax = move === 'walk' ? t.walkMaxKmLong : t.walkMaxKm;
  if (d <= walkMax) return { mode: 'walk', minutes: Math.max(1, Math.round(d * t.walkMinPerKm)) };
  if (move === 'taxi') return { mode: 'taxi', minutes: Math.round(t.taxiBase + d * t.taxiPerKm) };
  return { mode: d > 4 ? 'subway' : 'bus', minutes: Math.min(t.maxTransit, Math.round(t.transitBase + d * t.transitPerKm)) };
}

export interface Cand {
  p: CityPlace;
  cat: Cat;
  base: number;
  parts: string[];
  stay: number;
  stayNote?: string;
  hours?: OpeningHours;
  closed: boolean;
}

export interface Pick {
  c: Cand;
  leg?: Leg;
  arrive: Minutes;
  start: Minutes;
  end: Minutes;
  why: string[];
}

/** 이 장소가 몇 점이고 왜 그런지 */
export function makeCands(
  places: CityPlace[],
  used: Set<string>,
  taste: DayTaste,
  cfg: MasterConfig,
  weekday: number,
  areaBonus: (geo?: [number, number]) => number,
  excluded: Set<string> = new Set(),
  stayOver: Record<string, number> = {},
): Cand[] {
  const w = cfg.weights;
  const out: Cand[] = [];
  const lay = layer(cfg, taste);
  const tr = tagRule(cfg, taste);
  const tname = (id: string) => (cfg.tags?.length ? cfg.tags : TAG_DEFS).find((t) => t.id === id)?.ko ?? id;
  for (const p of places) {
    const cat = CAT[p.kind];
    if (!cat || used.has(p.id) || excluded.has(p.id)) continue;
    const mt = mtagsOf(p);
    // 꼭 있어야 · 빼 주세요 (태그로 걸러요)
    if (tr.must.some((t) => !mt.includes(t))) continue;
    if (tr.no.some((t) => mt.includes(t))) continue;
    const parts: string[] = [];
    let s = 0;
    const liked = tr.like.filter((t) => mt.includes(t));
    if (liked.length && w.likeTag) {
      s += liked.length * w.likeTag;
      parts.push(`있으면 좋아요 ${liked.map(tname).join('·')} +${liked.length * w.likeTag}`);
    }
    if (taste.expect && EXPECT_CATS[taste.expect]?.includes(cat)) {
      s += w.expect;
      parts.push(`기대하는 것과 맞음 +${w.expect}`);
    }
    const lk = CAT_LIKES[cat].filter((l) => taste.likes.includes(l)).length;
    if (lk) {
      s += lk * w.like;
      parts.push(`좋아하는 종류 +${lk * w.like}`);
    }
    if (cat === 'see') {
      s += w.see;
      parts.push(`볼거리 기본 +${w.see}`);
    }
    const cur = p.content?.evidence?.curators ?? 0;
    const cs = Math.min(w.curatorsMax, cur / 10);
    if (cs > 0) {
      s += cs;
      parts.push(`한국인 추천 ${cur}명 +${cs.toFixed(1)}`);
    }
    if (p.content?.evidence?.editorPick) {
      s += w.editorPick;
      parts.push(`에디터 픽 +${w.editorPick}`);
    }
    const nm = `${p.name.ko} ${p.name.ja}`;
    if (lay.exclude.some((re) => re.test(nm))) continue;
    if (cat === 'eat') {
      const bad = (taste.avoid ?? []).find((a) => cfg.avoidRules[a] && new RegExp(cfg.avoidRules[a]).test(nm));
      if (bad) continue;
    }
    for (const r of cfg.whoRules) {
      if (!r.off && taste.who && r.who.includes(taste.who) && new RegExp(r.pattern).test(nm)) {
        s += r.score;
        parts.push(`${r.note} ${r.score > 0 ? '+' : ''}${r.score}`);
      }
    }
    for (const r of cfg.placeRules) {
      if (!r.off && new RegExp(r.pattern).test(nm)) {
        s += r.score;
        parts.push(`${r.note} ${r.score}`);
      }
    }
    const fx = scoreFor(lay, cat, nm);
    if (fx.score) {
      s += fx.score;
      parts.push(...fx.parts);
    }
    const ab = areaBonus(p.geo);
    if (ab) {
      s += ab;
      parts.push(`${ab >= w.area ? '고른 지역구 안' : '고른 지역구 옆 구'} +${ab}`);
    }
    let stay = cfg.stay[p.kind as 'must' | 'eat' | 'cafe' | 'shop'] ?? 50;
    let stayNote: string | undefined;
    const name = `${p.name.ko} ${p.name.ja}`;
    for (const r of cfg.stayRules) {
      if (!r.off && new RegExp(r.pattern).test(name) && cat !== 'eat') {
        stay = r.minutes;
        stayNote = r.note;
        break;
      }
    }
    if (lay.stayMul !== 1 && cat !== 'eat') {
      stay = Math.max(10, Math.round(stay * lay.stayMul));
      stayNote = `${stayNote ? stayNote + ' · ' : ''}선택에 따라 ×${lay.stayMul.toFixed(2)}`;
    }
    if (stayOver[p.id] != null) {
      stay = stayOver[p.id];
      stayNote = '직접 정한 시간';
    }
    const dh = parseHoursFor(p.info?.hours?.ko ?? p.info?.hours?.ja, weekday);
    out.push({ p, cat, base: s, parts, stay, stayNote, hours: dh.hours, closed: !!dh.closed });
  }
  return out;
}

export interface DayRequest {
  start: Minutes;
  startPos: Geo;
  /** 마감 (밤 숙소 도착, 또는 공항이면 공항 도착 마감) */
  deadline: Minutes;
  /** 마지막 장소 뒤 끝내는 과정: 마지막 위치와 시각에서 마감까지 걸리는 분을 돌려줘요. 못 하면 undefined */
  finish: (pos: Geo) => { minutes: number } | undefined;
  /** 끝 과정에서 짐을 들고 다니는 경우 */
  carry?: boolean;
  taste: DayTaste;
  weekday: number;
  /** 한국인이 이어서 많이 가는 순서(연관 관광지) 점수. 없으면 안 써요 */
  related?: RelatedRank;
  /** 이 날 쓸 수 있는 시간을 목표 비율로 계산할 때 쓰는 끝 시각 보정 */
  mealCheck?: boolean;
}

export interface DayResult {
  picks: Pick[];
  score: number;
  /** 마감까지 남는 여유 (분) */
  slack: number;
  usedMin: number;
  notes: string[];
}

interface State {
  t: Minutes;
  pos: Geo;
  picks: Pick[];
  ids: Set<string>;
  score: number;
  lunch: boolean;
  dinner: boolean;
  cafes: number;
  cats: Set<Cat>;
  stayTotal: number;
}

/** 아직 고르지 않은 다음 한 곳. 목록·설명 글은 살아남은 것만 만들어요 (전부 만들면 서버 계산 시간을 넘겨요) */
interface Draft {
  s: State;
  c: Cand;
  arrive: Minutes;
  start: Minutes;
  end: Minutes;
  score: number;
  /** 가지치기 점수 */
  part: number;
  mealKind?: 'lunch' | 'dinner';
  repeat: boolean;
  rel: number;
  relName: string;
  relRank: number;
  firstLiked: boolean;
}

/** 하루 후보를 키워서 가장 좋은 일정을 내요 */
export function planDay(cands: Cand[], req: DayRequest, cfg: MasterConfig): DayResult {
  const w = cfg.weights;
  const move = req.taste.move ?? 'transit';
  const maxStops = Math.max(2, cfg.pace.maxStops[Math.max(0, Math.min(2, req.taste.pace))] + layer(cfg, req.taste).stopsDelta);
  const ratio = cfg.pace.fillRatio[Math.max(0, Math.min(2, req.taste.pace))];
  // 같은 자리에서 마무리까지 걸리는 시간은 하루 안에서 변하지 않아 한 번만 계산해요
  const tails = new Map<Geo, number | undefined>();
  const tail = (pos: Geo) => {
    if (!tails.has(pos)) tails.set(pos, req.finish(pos)?.minutes);
    return tails.get(pos);
  };
  const free0 = req.deadline - req.start - (tail(req.startPos) ?? 0);
  const target = Math.max(0, free0 * ratio);
  // 식사가 들어갈 시간대인지 (그 시간대를 90분 이상 쓸 수 있으면 꼭 넣어요)
  const lastFree = req.deadline - (tail(req.startPos) ?? 0);
  const need = (win: [number, number]) =>
    Math.min(win[1], lastFree) - Math.max(win[0], req.start) >= 90;
  const needLunch = need(cfg.meals.lunch);
  const needDinner = need(cfg.meals.dinner);

  // 좋아한다고 고른 종류 (식당은 식사로 따로 봐요)
  const likedCats = (['shop', 'see', 'cafe'] as Cat[]).filter(
    (c) =>
      CAT_LIKES[c].some((l) => req.taste.likes.includes(l)) || (!!req.taste.expect && EXPECT_CATS[req.taste.expect]?.includes(c)),
  );
  const finalScore = (s: State) => {
    let x = s.score + w.fillPerMin * Math.min(s.stayTotal, target);
    const notes: string[] = [];
    if (needLunch && !s.lunch) x -= w.missingMeal;
    if (needDinner && !s.dinner) x -= w.missingMeal;
    for (const cat of likedCats) if (!s.cats.has(cat)) x -= w.missingCat;
    if (req.carry) x -= w.carryBags;
    return { x, notes };
  };

  const isLiked = (c: Cand) =>
    c.cat !== 'eat' &&
    (CAT_LIKES[c.cat].some((l) => req.taste.likes.includes(l)) ||
      (!!req.taste.expect && !!EXPECT_CATS[req.taste.expect]?.includes(c.cat)));
  // 가지치기는 식사 감점을 빼고 비교해요 (아직 점심 전인 후보를 억울하게 버리지 않게)
  const part = (score: number, stayTotal: number) => score + w.fillPerMin * Math.min(stayTotal, target);
  const grow = (d: Draft): State => {
    const { s, c, arrive, start, end } = d;
    const leg = legBetween(cfg, s.pos, c.p.geo, move);
    const why = [...c.parts];
    if (leg.minutes) why.push(`이동 ${leg.minutes}분 −${(w.travelPerMin * leg.minutes).toFixed(1)}`);
    if (d.mealKind) why.push(`${d.mealKind === 'lunch' ? '점심' : '저녁'} 시간 식당 +${w.meal}`);
    if (d.repeat) why.push(`같은 종류 연속 −${w.repeatKind}`);
    if (d.rel > 0) why.push(`한국인 이동 연관(${d.relName} ${d.relRank}위) +${d.rel.toFixed(1)}`);
    if (d.firstLiked) why.push(`오늘 처음 넣는 좋아하는 종류 +${w.newCat}`);
    if (c.stayNote) why.push(`머무는 시간 ${c.stay}분 (${c.stayNote})`);
    if (start > arrive) why.push(`문 열 때까지 ${start - arrive}분 기다림`);
    return {
      t: end,
      pos: c.p.geo,
      picks: [...s.picks, { c, leg, arrive, start, end, why }],
      ids: new Set([...s.ids, c.p.id]),
      score: d.score,
      lunch: s.lunch || d.mealKind === 'lunch',
      dinner: s.dinner || d.mealKind === 'dinner',
      cafes: s.cafes + (c.cat === 'cafe' ? 1 : 0),
      cats: new Set([...s.cats, c.cat]),
      stayTotal: s.stayTotal + c.stay,
    };
  };

  let beam: State[] = [{ t: req.start, pos: req.startPos, picks: [], ids: new Set(), score: 0, lunch: false, dinner: false, cafes: 0, cats: new Set(), stayTotal: 0 }];
  const finals: State[] = [...beam];
  // 장소가 많아도 빠르게 (결과는 그대로): 식당은 식사 시간이 가까울 때만 보고, 아무리 잘 받아도 순위에 못 드는 후보는 바로 넘겨요
  const width = cfg.search.beam;
  const relMax = req.related && w.related ? w.related : 0;
  const bonus = cands.map((c) => Math.max(0, c.cat === 'eat' ? w.meal : isLiked(c) ? w.newCat : 0));
  const relOf = cands.map((c) => (relMax && (req.related!.known?.(c.p.name.ko) ?? true) ? relMax : 0));
  const all = cands.map((_, i) => i);
  const noEats = all.filter((i) => cands[i].cat !== 'eat');
  const eats = all.filter((i) => cands[i].cat === 'eat');
  // 한 번 이동하고 문 열기를 기다리는 데 걸리는 가장 긴 시간
  const tr = cfg.travel;
  const reach =
    move === 'taxi'
      ? Infinity
      : Math.max(25, tr.maxTransit, Math.ceil((move === 'walk' ? tr.walkMaxKmLong : tr.walkMaxKm) * tr.walkMinPerKm) + 1) + cfg.search.maxWait;
  const mealNear = (s: State, win: [number, number]) => s.t <= win[1] && s.t + reach >= win[0] - 30;
  interface Near {
    mins: Float64Array;
    top: Float64Array;
    eats: boolean;
  }
  const nears = new Map<Geo, Near>();
  const fill = (v: Near, pos: Geo, idx: number[]) => {
    for (const i of idx) {
      const c = cands[i];
      const m = legBetween(cfg, pos, c.p.geo, move).minutes;
      v.mins[i] = m;
      v.top[i] = c.base - w.travelPerMin * m + bonus[i] + relOf[i] + 1e-6;
    }
  };
  const nearOf = (pos: Geo, withEats: boolean) => {
    let v = nears.get(pos);
    if (!v) {
      v = { mins: new Float64Array(cands.length), top: new Float64Array(cands.length), eats: false };
      fill(v, pos, noEats);
      nears.set(pos, v);
    }
    if (withEats && !v.eats) {
      fill(v, pos, eats);
      v.eats = true;
    }
    return v;
  };
  for (let step = 0; step < maxStops; step++) {
    const next: Draft[] = [];
    let cutoff = -Infinity;
    for (const s of beam) {
      const withEats = (!s.lunch && mealNear(s, cfg.meals.lunch)) || (!s.dinner && mealNear(s, cfg.meals.dinner));
      const { mins, top } = nearOf(s.pos, withEats);
      for (const i of withEats ? all : noEats) {
        const c = cands[i];
        if (part(s.score + top[i], s.stayTotal + c.stay) < cutoff) continue;
        if (s.ids.has(c.p.id) || c.closed) continue;
        if (c.cat === 'cafe' && s.cafes >= cfg.search.cafeMax) continue;
        // 바로 옆(같은 건물·같은 몰)에 같은 종류를 또 넣지 않아요
        if (c.cat !== 'eat' && s.picks.some((q) => q.c.cat === c.cat && (kmBetween(q.c.p.geo, c.p.geo) ?? 9) < cfg.search.sameSpotKm)) continue;
        const move1 = mins[i];
        const arrive = s.t + move1;
        let start = arrive;
        const h = c.hours;
        if (h?.open != null && arrive < h.open) {
          if (h.open - arrive > cfg.search.maxWait) continue;
          start = h.open;
        }
        if (h?.lastEntry != null && start > h.lastEntry) continue;
        const end = start + c.stay;
        if (h?.close != null && end > h.close) continue;
        const rest = tail(c.p.geo);
        if (rest == null || end + rest > req.deadline) continue;
        // 식당은 점심 · 저녁 때만
        let mealKind: 'lunch' | 'dinner' | undefined;
        if (c.cat === 'eat') {
          const inL = !s.lunch && start >= cfg.meals.lunch[0] - 30 && start <= cfg.meals.lunch[1];
          const inD = !s.dinner && start >= cfg.meals.dinner[0] - 30 && start <= cfg.meals.dinner[1];
          if (!inL && !inD) continue;
          mealKind = inL ? 'lunch' : 'dinner';
        }
        let sc = c.base - w.travelPerMin * move1;
        if (mealKind) sc += w.meal;
        const prev = s.picks[s.picks.length - 1];
        const repeat = !!prev && prev.c.cat === c.cat && c.cat !== 'eat';
        if (repeat) sc -= w.repeatKind;
        let rel = 0;
        let relName = '';
        let relRank = 0;
        if (relOf[i]) {
          // 방금 들른 곳과의 연관은 전부, 오늘 앞서 들른 다른 곳과의 연관은 절반
          s.picks.forEach((q, qi) => {
            const rk = req.related!(q.c.p.name.ko, c.p.name.ko);
            if (rk === undefined || rk > w.relatedMaxRank) return;
            const base = w.related * (1 - (0.6 * (rk - 1)) / Math.max(1, w.relatedMaxRank - 1));
            const v = qi === s.picks.length - 1 ? base : base / 2;
            if (v > rel) {
              rel = v;
              relName = q.c.p.name.ko;
              relRank = rk;
            }
          });
          if (rel > 0) sc += rel;
        }
        const firstLiked = !s.cats.has(c.cat) && isLiked(c);
        if (firstLiked) sc += w.newCat;
        const score = s.score + sc;
        next.push({ s, c, arrive, start, end, score, part: part(score, s.stayTotal + c.stay), mealKind, repeat, rel, relName, relRank, firstLiked });
        if (next.length >= width * 2) {
          next.sort((a, b) => b.part - a.part);
          next.length = width;
          cutoff = next[width - 1].part;
        }
      }
    }
    if (!next.length) break;
    next.sort((a, b) => b.part - a.part);
    beam = next.slice(0, width).map(grow);
    finals.push(...beam);
  }
  let best = finals[0];
  let bestX = -Infinity;
  for (const s of finals) {
    const x = finalScore(s).x;
    if (x > bestX) {
      bestX = x;
      best = s;
    }
  }
  const rest = tail(best.pos) ?? 0;
  const notes: string[] = [];
  if (needLunch && !best.lunch) notes.push('점심 시간대에 맞는 식당을 찾지 못했어요');
  if (needDinner && !best.dinner) notes.push('저녁 시간대에 맞는 식당을 찾지 못했어요');
  return { picks: best.picks, score: bestX, slack: req.deadline - (best.t + rest), usedMin: best.stayTotal, notes };
}
