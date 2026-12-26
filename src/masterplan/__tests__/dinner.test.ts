import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_CONFIG } from '../config';
import { planDay, type Cand, type DayRequest } from '../day';

/** 앞 장소에서 45분까지 더 머물 수 있게 (더 머무는 한도는 firstLook.test.ts 에서 따로 봐요) */
const LONG = { ...DEFAULT_CONFIG, search: { ...DEFAULT_CONFIG.search, stayMore: 9, stayTop: 999 } };
const HOME: [number, number] = [126.98, 37.56];
/** 북쪽으로 km 만큼 떨어진 자리 */
const north = (km: number): [number, number] => [HOME[0], HOME[1] + km / 111];
const c = (id: string, cat: 'eat' | 'see', o: Partial<Cand> & { at?: [number, number] } = {}): Cand =>
  ({ p: { id, name: { ko: id }, kind: cat === 'eat' ? 'eat' : 'must', geo: o.at ?? HOME } as never, cat, base: 5, parts: [], stay: 60, ...o }) as Cand;
const plan = (cands: Cand[], o: Partial<DayRequest> = {}, pace = 1) =>
  planDay(cands, { start: 960, startPos: HOME, deadline: 1320, finish: () => ({ minutes: 5 }), taste: { likes: [], pace, move: 'transit' } as never, weekday: 3, ...o }, LONG);
const dinner = (r: ReturnType<typeof plan>) => r.picks.find((x) => x.c.cat === 'eat')!;

test('구경이 일찍 끝나면 17시 정각에 앉히지 않고 조금 더 구경하다 먹는다', () => {
  // 16:01~16:46 구경 → 17시까지 기다리지 않고 앞 장소에서 45분 더
  const r = plan([c('궁', 'see', { stay: 45, base: 9 }), c('밥집', 'eat')]);
  assert.equal(r.picks.length, 2);
  assert.ok(dinner(r).start >= 1045, String(dinner(r).start));
});

test('코앞에 K-Pick 집이 있으면 더 일찍 가고, 멀면 봐주지 않는다', () => {
  const at = (ours: boolean, km = 0.1) => dinner(plan([c('궁', 'see', { stay: 60, base: 9 }), c('밥집', 'eat', { ours, at: north(km) })])).start;
  assert.ok(at(true) < at(false), `${at(true)} < ${at(false)}`);
  assert.equal(at(true, 9), at(false, 9));
});

test('점심이 늦으면 저녁도 늦다', () => {
  // 구경은 둘 다 17시 40분쯤 끝나요
  const day = (lunch: number) =>
    plan([c('점심집', 'eat', { hours: { open: lunch, close: lunch + 60 }, base: 9 }), c('궁', 'see', { stay: 1058 - lunch - 60, base: 9 }), c('저녁집', 'eat', { hours: { open: 1000, close: 1320 } })], { start: lunch - 5 }).picks.find((x) => x.c.p.id === '저녁집')!.start;
  assert.ok(day(660) < day(780), `${day(660)} < ${day(780)}`);
});

test('일찍 떠나야 하는 날은 저녁을 미루지 않는다', () => {
  const r = plan([c('궁', 'see', { stay: 60, base: 9 }), c('밥집', 'eat')], { start: 960, deadline: 1115 });
  assert.ok(dinner(r), '저녁을 먹어요');
  assert.ok(dinner(r).end <= 1110);
});

test('하루에 갈 수 있는 곳이 적어도 구경이 저녁을 밀어내지 않는다', () => {
  const see = Array.from({ length: 60 }, (_, i) => c(`볼거리${i}`, 'see', { base: 24, at: north(0.2 + (i % 12) * 0.2), stay: 115 }));
  const r = plan([...see, c('점심집', 'eat', { hours: { open: 690, close: 840 } }), c('저녁집', 'eat', { hours: { open: 1020, close: 1260 }, base: 0 })], { start: 600 }, 0);
  assert.ok(r.picks.some((x) => x.c.p.id === '저녁집'), r.picks.map((x) => x.c.p.id).join());
});

test('이름난 집이라도 25분 넘게 가야 하면 덜 고르고, 가까우면 그대로 고른다', () => {
  // 9.6km = 35분 · 3.5km = 19분 (대중교통 어림)
  const pick = (km: number, eatOver?: number) =>
    dinner(
      planDay(
        [c('이름난 집', 'eat', { base: 13.6, at: north(km) }), c('앞집', 'eat', { at: north(0.1) })],
        { start: 1080, startPos: HOME, deadline: 1320, finish: () => ({ minutes: 5 }), taste: { likes: [], pace: 1, move: 'transit' } as never, weekday: 3 } as DayRequest,
        // 먼 이동 자체를 빼는 점수(legPer)는 끄고 밥집 규칙만 봐요
        { ...DEFAULT_CONFIG, search: { ...DEFAULT_CONFIG.search, legPer: 0, ...(eatOver === undefined ? {} : { eatOver }) } },
      ),
    ).c.p.id;
  assert.equal(pick(9.6, 0), '이름난 집');
  assert.equal(pick(9.6), '앞집');
  assert.equal(pick(3.5), '이름난 집');
});
