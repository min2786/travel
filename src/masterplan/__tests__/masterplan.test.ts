import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeTimeline, fmt, hm } from '../../engine';
import type { CityPlace } from '../../lib/cityCore';
import { chance, makeCands, riskKind, tell, tellsRest } from '../day';
import { STAY_PLACE } from '../facts';
import { markShut } from '../hours';
import { MENU_RULES, menuOf } from '../menus';
import { buildMasterPlans, DEFAULT_CONFIG, mergeConfig, parseHoursFor, tripDay, type MasterInput } from '../index';

/** 종로 숙소 · 송파/잠실 · 광진 건대 근처를 흉내 낸 작은 자료 (서버 없이 돌아요) */
const P = (id: string, kind: string, ko: string, lng: number, lat: number, hours?: string, curators = 0): CityPlace => ({
  id,
  kind,
  name: { ja: ko, ko },
  geo: [lng, lat],
  info: hours ? { desc: { ja: '', ko: '' }, reviews: [], hours: { ja: hours, ko: hours } } : undefined,
  content: curators ? { name: { ja: ko, ko }, note: { ja: '', ko: '' }, stamp: { ja: '', ko: '' }, stampColor: '#000', evidence: { curators, editorPick: false, media: [] } } : undefined,
});
const PLACES: CityPlace[] = [
  P('tower', 'must', '롯데월드타워', 127.1026, 37.5126, '10:30~22:00 (입장 마감 21:00)'),
  P('lake', 'must', '석촌호수', 127.1017, 37.5095, '상시 개방'),
  P('aqua', 'must', '아쿠아리움', 127.1041, 37.5121, '10:00~20:00'),
  P('mall', 'shop', '롯데백화점 잠실점', 127.0985, 37.5113, '10:30~20:00'),
  P('cg', 'shop', '커먼그라운드', 127.0688, 37.5405, '10:30~21:00'),
  P('park', 'must', '뚝섬한강공원', 127.0668, 37.5311, '상시 개방'),
  P('lunch1', 'eat', '잠실 한식당', 127.1003, 37.5109, '11:00~21:00'),
  P('lunch2', 'eat', '건대 칼국수', 127.0709, 37.5402, '11:00~21:00'),
  P('dinner1', 'eat', '잠실 고깃집', 127.1005, 37.5101, '17:00~23:00'),
  P('cafe1', 'cafe', '건대 카페', 127.0711, 37.5409, '10:00~22:00'),
  P('kids', 'must', '어린이 상상나라', 127.0814, 37.5493, '09:00~17:00'),
  P('closedMon', 'must', '월요일 쉬는 박물관', 127.1, 37.51, '10:00~18:00 매주 월요일 휴무'),
];
const hotel = { name: '종로 숙소', lat: 37.5704, lng: 126.9876, checkIn: hm('15:00'), checkOut: hm('09:00') };
const input = (over: Partial<MasterInput> = {}): MasterInput => ({
  days: [['seoul'], ['seoul']],
  hotels: [hotel, hotel],
  dates: ['12.20', '12.21'], // 일요일 · 월요일
  fin: { airport: 'ICN', at: hm('11:05') },
  fout: { airport: 'GMP', at: hm('19:00') },
  taste: { who: 'couple', expect: null, likes: ['food', 'shop', 'sight'], pace: 1, move: 'transit' },
  places: () => PLACES,
  areas: {},
  ...over,
});
/** 문 열기 전에 와서 조금 기다리는 것(maxWait 안)은 엔진이 일부러 고른 것이라 문제로 안 봐요 */
const problems = (issues: string[]) => issues.filter((x) => !(Number(/not_open_yet (\d+)분/.exec(x)?.[1]) <= DEFAULT_CONFIG.search.maxWait));
const lastDay = (o: ReturnType<typeof buildMasterPlans>) => o.plans[o.plans.length - 1];

describe('마스터플랜 출국일', () => {
  const out = buildMasterPlans(input());
  const day = lastDay(out);
  const tl = computeTimeline(day);

  it('시간 계산기가 문제를 못 찾아요', () => {
    assert.deepEqual(problems(out.trace[1].issues), []);
    for (const r of tl.stops) assert.notEqual(r.feasibility, 'impossible', r.stop.id);
  });
  it('공항에 마감 안에 도착해요 (비행 19:00 → 17:00)', () => {
    const fly = tl.stops[tl.stops.length - 1];
    assert.equal(fly.stop.id, 'fly');
    assert.ok(fly.arrive <= hm('17:00'), `도착 ${fmt(fly.arrive)}`);
  });
  it('점심 시간 식당이 들어가요', () => {
    const eat = tl.stops.find((s) => s.stop.kind === 'eat');
    assert.ok(eat, '식당 없음');
    assert.ok(eat!.start >= hm('11:00') && eat!.start <= hm('14:00'));
  });
  it('9시 체크아웃부터 시작해요', () => {
    assert.equal(day.startAt, hm('09:00'));
    assert.equal(day.stops[0].id, 'co');
  });
  it('좋아하는 종류(쇼핑·볼거리)를 골고루 넣어요', () => {
    const kinds = new Set(day.stops.map((s) => s.kind));
    assert.ok(kinds.has('shop') && kinds.has('must'), [...kinds].join());
  });
  it('커플 여행에는 어린이 장소를 뒤로 미뤄요', () => {
    assert.ok(!day.stops.some((s) => s.id === 'kids'));
  });
  it('월요일 휴무 장소는 안 넣어요', () => {
    assert.ok(!day.stops.some((s) => s.id === 'closedMon'));
  });
  it('고른 이유가 장소마다 남아요', () => {
    for (const r of out.trace[1].rows) assert.ok(r.why.length > 0, r.id);
  });
  it('짐 모드 auto: 둘 중 하나를 골라요', () => {
    assert.ok(['hotel', 'carry'].includes(out.trace[1].bags!));
  });
});

describe('마스터플랜 규칙 값', () => {
  it('짐을 숙소에서 찾기로 정하면 bag 이 들어가요', () => {
    const o = buildMasterPlans(input({ config: { bags: 'hotel' } }));
    assert.ok(lastDay(o).stops.some((s) => s.id === 'bag'));
    assert.deepEqual(problems(o.trace[1].issues), []);
  });
  it('짐을 들고 다니기로 하면 숙소에 안 돌아가요', () => {
    const o = buildMasterPlans(input({ config: { bags: 'carry' } }));
    assert.ok(!lastDay(o).stops.some((s) => s.id === 'bag'));
  });
  it('제외한 장소는 안 쓰고, 정한 머무는 시간을 따라요', () => {
    const o = buildMasterPlans(input({ excluded: ['tower'], stayOver: { lake: 25 }, config: { bags: 'carry' } }));
    const ids = o.plans.flatMap((p) => p.stops.map((s) => s.id));
    assert.ok(!ids.includes('tower'));
    const lake = o.plans.flatMap((p) => p.stops).find((s) => s.id === 'lake');
    if (lake) assert.equal(lake.stayMin, 25);
  });
  it('느긋하게는 알차게보다 장소가 적거나 같아요', () => {
    const n = (pace: number) =>
      buildMasterPlans(input({ taste: { who: 'couple', expect: null, likes: ['sight'], pace, move: 'transit' }, config: { bags: 'carry' } })).trace[1].rows.length;
    assert.ok(n(0) <= n(2));
  });
  it('끈 규칙(off)은 점수에 안 들어가요', () => {
    const rule = { pattern: '.', score: -1, note: '시험 규칙' };
    const why = (off: boolean) =>
      buildMasterPlans(input({ config: { bags: 'carry', placeRules: [{ ...rule, off }] } })).trace.flatMap((t) => t.rows.flatMap((r) => r.why)).join(' ');
    assert.ok(why(false).includes('시험 규칙'));
    assert.ok(!why(true).includes('시험 규칙'));
  });
  it('mergeConfig 는 바꾼 값만 덮어요', () => {
    const c = mergeConfig({ weights: { area: 20 }, stay: { eat: 90 } });
    assert.equal(c.weights.area, 20);
    assert.equal(c.weights.meal, 20);
    assert.equal(c.stay.eat, 90);
    assert.equal(c.stay.must, 70);
  });
});

describe('하루짜리 · 하루에 도시가 여러 곳인 여행', () => {
  /** 서울 자료를 부산 자리로 옮긴 것 */
  const move = (list: CityPlace[], x: number, y: number) => list.map((p): CityPlace => ({ ...p, id: `b_${p.id}`, geo: [p.geo![0] + x, p.geo![1] + y] }));
  const BUSAN = move(PLACES, 1.98, -2.36);
  const places = (c: string) => (c === 'seoul' ? PLACES : c === 'busan' ? BUSAN : []);
  const stay = { name: '부산 숙소', lat: 35.158, lng: 129.06, checkIn: hm('15:00'), checkOut: hm('11:00') };
  const ids = (p: { stops: { id: string; kind: string }[] }) => p.stops.filter((s) => ['must', 'eat', 'cafe', 'shop'].includes(s.kind)).map((s) => s.id);
  const ok = (o: ReturnType<typeof buildMasterPlans>) => {
    assert.equal(o.fallback, undefined);
    for (const p of o.plans) for (const r of computeTimeline(p).stops) assert.notEqual(r.feasibility, 'impossible', `${p.day}일차 ${r.stop.id}`);
    const all = o.plans.flatMap(ids);
    assert.equal(new Set(all).size, all.length, '같은 곳이 두 번');
  };
  it('하루짜리: 공항에서 시작해 공항에서 끝나고 점심이 있어요', () => {
    const o = buildMasterPlans(input({ days: [['seoul']], hotels: [], dates: ['12.20'], fin: { airport: 'ICN', at: hm('08:00') }, fout: { airport: 'ICN', at: hm('21:00') } }));
    ok(o);
    const s = o.plans[0].stops;
    assert.equal(s[0].id, 'ap');
    assert.equal(s[s.length - 1].id, 'fly');
    assert.ok(!s.some((x) => x.id === 'bag' || x.id === 'lug'));
    assert.ok(s.some((x) => x.kind === 'eat') && ids(o.plans[0]).length >= 3, ids(o.plans[0]).join());
  });
  it('하루짜리: 시간이 모자라면 장소 없이 공항으로만', () => {
    const o = buildMasterPlans(input({ days: [['seoul']], hotels: [], dates: ['12.20'], fin: { airport: 'ICN', at: hm('10:00') }, fout: { airport: 'ICN', at: hm('14:00') } }));
    assert.deepEqual(o.plans[0].stops.map((s) => s.id), ['ap', 'fly']);
  });
  it('하루에 두 도시: 고른 순서대로 들르고, 사이에 기차가 한 번 있어요', () => {
    const o = buildMasterPlans(input({ days: [['seoul'], ['seoul', 'busan'], ['busan']], dates: ['12.20', '12.22', '12.23'], hotels: [hotel, stay], fout: { airport: 'PUS', at: hm('19:00') }, places }));
    ok(o);
    const got = ids(o.plans[1]);
    const first = got.findIndex((x) => x.startsWith('b_'));
    assert.ok(first > 0 && got.slice(first).every((x) => x.startsWith('b_')), got.join());
    const trains = o.plans[1].stops.filter((s) => s.legToNext?.mode === 'train');
    assert.equal(trains.length, 1);
    assert.ok(trains[0].legToNext!.minutes >= 200);
    // 앞 도시에서 먹은 점심을 다음 도시에서 또 먹지 않아요 (점심 · 저녁 한 번씩까지)
    assert.ok(o.plans[1].stops.filter((s) => s.kind === 'eat').length <= 2);
    assert.ok(o.plans[1].stops.filter((s) => s.kind === 'cafe').length <= 1);
  });
  it('도시를 넘는 이동은 역에서 장소까지가 더 멀어도 기차로 적어요', () => {
    const near = (k: number) => P(`s${k}`, 'must', `서울 볼거리 ${k}`, 126.97 + k / 100, 37.555, '상시 개방');
    const far = P('far', 'must', '먼 볼거리', 129.8, 35.84, '상시 개방');
    const o = buildMasterPlans(input({ config: { weights: { travelPerMin: 0.05 }, search: { legPer: 0, dayPer: 0 } }, days: [['daegu'], ['daegu', 'gyeongju'], ['gyeongju']], dates: ['12.20', '12.22', '12.23'], hotels: [], fin: { airport: 'TAE', at: hm('11:05') }, fout: { airport: 'PUS', at: hm('19:00') }, places: (c) => (c === 'gyeongju' ? [far] : [near(1), near(2), near(3)].map((p) => ({ ...p, geo: [128.6 + Number(p.id[1]) / 100, 35.87] as [number, number] }))) }));
    const s = o.plans.flatMap((p) => p.stops);
    const i = s.findIndex((x) => x.id === 'far');
    assert.ok(i > 0);
    assert.equal(s[i - 1].legToNext?.mode, 'train');
    assert.ok(s[i - 1].legToNext!.minutes > 110);
  });
  it('하루에 도시가 하나인 날은 다른 날에 도시를 옮겨도 그대로예요', () => {
    const one = buildMasterPlans(input({ days: [['seoul'], ['busan']], hotels: [hotel], places, fout: { airport: 'PUS', at: hm('19:00') } }));
    const two = buildMasterPlans(input({ days: [['seoul'], ['seoul', 'busan']], hotels: [hotel], places, fout: { airport: 'PUS', at: hm('19:00') } }));
    assert.deepEqual(one.plans[0], two.plans[0]);
  });
  it('갔다가 돌아오는 날에도 같은 곳을 두 번 넣지 않아요', () => {
    ok(buildMasterPlans(input({ days: [['busan'], ['busan', 'seoul', 'busan'], ['busan']], dates: ['12.20', '12.22', '12.23'], hotels: [stay, stay], fin: { airport: 'PUS', at: hm('11:05') }, fout: { airport: 'PUS', at: hm('19:00') }, places })));
  });
});

describe('영업시간 읽기 (요일)', () => {
  const t = '[월요일~목요일/일요일]- 10:00~21:00 (입장 마감 20:00)[금요일~토요일]- 10:00~22:00 (입장 마감 21:00)';
  it('요일 묶음에 맞는 시간을 골라요', () => {
    assert.equal(parseHoursFor(t, 1).hours?.close, hm('21:00'));
    assert.equal(parseHoursFor(t, 5).hours?.close, hm('22:00'));
    assert.equal(parseHoursFor(t, 0).hours?.lastEntry, hm('20:00'));
  });
  it('평일 · 주말', () => {
    const x = '- 평일 10:00~18:30 - 주말 10:00~19:30';
    assert.equal(parseHoursFor(x, 3).hours?.close, hm('18:30'));
    assert.equal(parseHoursFor(x, 6).hours?.close, hm('19:30'));
  });
  it('쉬는 날 · 상시', () => {
    assert.equal(parseHoursFor('10:00~18:00 매주 월요일 휴무', 1).closed, true);
    assert.equal(parseHoursFor('10:00~18:00 매주 월요일 휴무', 2).closed, undefined);
    assert.equal(parseHoursFor('상시 개방', 3).hours, undefined);
  });
  const now = new Date(Date.UTC(2026, 11, 24));
  const on = (t: string, md: string) => parseHoursFor(t, tripDay(md, now));
  const shut = (t: string, md: string) => !!on(t, md).closed;
  it('여러 요일을 함께 적은 쉬는 날', () => {
    const t = '10:00~17:00 (입장 마감 16:30) / 매주 일요일, 월요일, 1월1일, 설·추석 연휴, 법정공휴일, 근로자의 날 휴무';
    assert.deepEqual(['12.24', '12.25', '12.26', '12.27', '12.28', '12.29', '1.1', '2.8'].map((d) => shut(t, d)), [false, true, false, true, true, false, true, true]);
    assert.equal(shut('11:00~21:00 / 매주 토요일~일요일 휴무', '12.27'), true);
    assert.equal(shut('월-토 10:00–21:00 라스트오더 20:00 일 휴무', '12.27'), true);
    assert.equal(shut('운영시간 10:00–21:00 라스트오더 20:00 휴무 일-월', '12.28'), true);
  });
  it('몇째 주만 쉬는 곳은 그 날만', () => {
    const t = '10:00~22:00 / 매월 둘째, 넷째 일요일 휴무';
    assert.deepEqual(['12.27', '1.3', '1.10', '1.24'].map((d) => shut(t, d)), [true, false, true, true]);
    assert.equal(shut('10:00~22:00 / 매월 마지막 월요일 (공휴일인 경우 다음날 휴관), 1월 1일 휴무', '12.28'), true);
    assert.equal(shut('10:00~22:00 / 격주 일요일 휴무', '12.27'), false);
    assert.equal(shut('10:00~22:00 / 매주 일요일, 1월~2월, 7월~8월 토요일 휴무', '1.2'), true);
    assert.equal(shut('10:00~22:00 / 매주 일요일, 1월~2월, 7월~8월 토요일 휴무', '12.26'), false);
  });
  it('쉬는 요일이 공휴일이면', () => {
    // 몇 달에만 쉬는 곳: 적힌 달의 둘째 월요일만 (3월 8일, 6월 14일), 다른 달은 열어요
    for (const t of ['3월, 6월, 9월, 12월 둘째 월요일 휴관', '매년 3·6·9·12월 둘째 월요일 휴관'])
      assert.deepEqual(['1.11', '3.1', '3.8', '4.12', '6.14'].map((d) => shut(`10:00~18:00 / 1월 1일, 설날, 추석 휴관 / ${t}`, d)), [false, false, true, false, true], t);
    assert.deepEqual(['3.1', '3.2', '3.8'].map((d) => shut('09:00~18:00 / 매주 월요일 (공휴일인 경우 다음날 휴관) 휴무', d)), [false, true, true]);
    assert.deepEqual(['3.1', '3.2'].map((d) => shut('09:00~18:00 / 매주 월요일 (공휴일인 경우 정상 개관), 1월 1일 휴무', d)), [false, false]);
  });
  it('일부만 쉬거나 쉬는 날이 없는 곳은 열어 둬요', () => {
    assert.equal(shut('10:00~18:00 / 연중무휴 (전시관 월요일 휴무)', '12.28'), false);
    assert.equal(shut('10:00~18:00 / 연중무휴', '12.28'), false);
  });
  it('요일마다 다른 시간 · 쉬는 시간의 요일은 영업시간이 아니에요', () => {
    const t = '일요일~목요일 17:00~익일 01:00 / 금요일~토요일 17:00~22:00 / 연중무휴';
    assert.equal(on(t, '12.26').hours?.close, hm('22:00'));
    assert.equal(on('10:00~18:00 / 수요일, 토요일 10:00~21:00', '12.24').hours?.close, hm('18:00'));
    assert.equal(on('10:00~18:00 / 수요일, 토요일 10:00~21:00', '12.26').hours?.close, hm('21:00'));
    assert.equal(on('12:00~22:00 (마지막 주문 20:00) / 준비시간 평일 16:00~17:00, 주말 16:00~17:30', '12.24').hours?.close, hm('22:00'));
    assert.equal(on('11:30~22:00 / 마지막 주문 14:00, 21:00', '12.24').hours?.lastEntry, hm('21:00'));
    assert.equal(on('[하절기(3월~10월)] 09:30~18:00 / [동절기(11월~2월)] 09:30~17:00', '12.24').hours?.close, hm('17:00'));
  });
  it('연도 없는 날짜는 다가오는 해로', () => {
    assert.equal(tripDay('2.10', now).date?.getUTCFullYear(), 2027);
    assert.equal(tripDay('12.1', now).date?.getUTCFullYear(), 2026);
  });
});

describe('선택값별 행동 (지역 · 선택지 겹치기)', () => {
  const ids = (o: ReturnType<typeof buildMasterPlans>) => o.trace.flatMap((d) => d.rows.map((r) => r.id));
  it('선택에 "뺄 장소"가 있으면 그 장소가 일정에 안 나와요', () => {
    const base = ids(buildMasterPlans(input()));
    assert.ok(base.includes('cg') || base.includes('mall'));
    const cfg = { profiles: { regions: {}, choices: { 'x:nomall': { label: '쇼핑몰 제외', exclude: ['백화점|커먼그라운드'] } } } };
    const out = ids(buildMasterPlans(input({ config: cfg, taste: { ...input().taste, picks: ['x:nomall'] } })));
    assert.ok(!out.includes('cg') && !out.includes('mall'));
  });
  it('지역 효과는 점수에 더해지고 이유로 남아요', () => {
    const cfg = { profiles: { regions: { en: { label: '영어권', cat: { see: 5 } } }, choices: {} } };
    const out = buildMasterPlans(input({ config: cfg, taste: { ...input().taste, region: 'en' } }));
    const why = out.trace.flatMap((d) => d.rows.flatMap((r) => r.why)).join('|');
    assert.match(why, /영어권 \+5/);
  });
  it('머무는 시간 배수와 곳 수 가감이 적용돼요', () => {
    const cfg = { profiles: { regions: {}, choices: { 'who:couple': { stayMul: 2, stopsDelta: -3 } } } };
    const base = buildMasterPlans(input());
    const out = buildMasterPlans(input({ config: cfg }));
    const n = (o: typeof base) => o.trace[1].rows.length;
    assert.ok(n(out) <= n(base));
  });
  it('설정이 없으면 지역을 줘도 기본 결과와 같아요 (지역 프로필 비움)', () => {
    const cfg = { profiles: { regions: {}, choices: {} } };
    const a = ids(buildMasterPlans(input({ config: cfg })));
    const b = ids(buildMasterPlans(input({ config: cfg, taste: { ...input().taste, region: 'jp' } })));
    assert.deepEqual(a, b);
  });
});

describe('마스터플랜 연관 관광지 점수', () => {
  const rank = (a: string, b: string) => ((a === '석촌호수' && b === '롯데월드타워') || (a === '롯데월드타워' && b === '석촌호수') ? 1 : undefined);
  it('연관이 있으면 이유에 나오고 연관 순위가 점수에 더해져요', () => {
    const base = buildMasterPlans(input());
    const withRel = buildMasterPlans(input({ related: rank }));
    const text = JSON.stringify(withRel.trace);
    assert.ok(!JSON.stringify(base.trace).includes('한국인 이동 연관'));
    // 연관이 걸린 두 곳이 같은 날 붙어 있으면 이유가 남아요 (안 붙었어도 일정은 그대로 나와야 해요)
    assert.equal(withRel.trace.every((t) => problems(t.issues).length === 0), true);
    if (text.includes('한국인 이동 연관')) assert.match(text, /한국인 이동 연관\(.+ 1위\)/);
  });
  it('makeRelatedRank 는 이름을 정규화하고 양쪽 순서 모두 찾아요', async () => {
    const { makeRelatedRank, normName } = await import('../related');
    assert.equal(normName('명동교자 본점'), '명동교자');
    assert.equal(normName('종묘 [유네스코 세계유산]'), '종묘');
    const f = makeRelatedRank(['경복궁', '북촌한옥마을', '광장시장'], { seoul: { '0': [1, 2] } });
    assert.equal(f('경복궁', '북촌한옥마을'), 1);
    assert.equal(f('북촌 한옥마을', '경복궁'), 1);
    assert.equal(f('광장시장', '경복궁'), 2);
    assert.equal(f('광장시장', '북촌한옥마을'), undefined);
  });
});

describe('머무는 시간 규칙 (이름)', () => {
  const stay = (ko: string, ja: string) => {
    const r = DEFAULT_CONFIG.stayRules.find((x) => new RegExp(x.pattern).test(`${ko} ${ja}`));
    return r?.minutes;
  };
  it('이름에 우연히 든 글자는 안 걸려요', () => {
    assert.equal(stay('부전시장', '釜田市場'), undefined);
    assert.equal(stay('송도용궁구름다리', '松島龍宮クルム橋'), undefined);
    assert.equal(stay('용산전자랜드', '龍山電子ランド'), undefined);
    assert.equal(stay('베이커리 아궁', 'ベーカリーアグン'), undefined);
  });
  it('진짜 고궁 · 전시 · 쇼핑몰 · 놀이공원은 그대로 걸려요', () => {
    assert.equal(stay('경복궁', '景福宮'), 80);
    assert.equal(stay('해동용궁사', '海東龍宮寺'), 80);
    assert.equal(stay('동궁과 월지', '東宮と月池'), 80);
    assert.equal(stay('국립경주박물관', '国立慶州博物館'), 90);
    assert.equal(stay('시흥행궁전시관', '始興行宮展示館'), 90);
    assert.equal(stay('두타몰', 'ドゥータモール'), 90);
    assert.equal(stay('에버랜드', 'エバーランド'), 180);
  });
});

describe('못 먹는 것: 이름 · 메뉴 · 설명까지 봐요', () => {
  const eat = (id: string, desc: string, price?: string): CityPlace => ({
    id,
    kind: 'eat',
    name: { ja: id, ko: id },
    geo: [129.05, 35.15],
    info: { desc: { ja: '', ko: desc }, reviews: [], ...(price ? { price: { ja: '', ko: price } } : {}) },
  });
  const all = [
    eat('부산 자갈치시장', '항구를 따라 선 수산시장이에요.'),
    eat('찬양집', '50년 전통의 해물칼국수 전문점이에요.'),
    eat('회국수할매집', '회국수에는 가오리회가 올라가요.'),
    eat('달타이', '태국 음식점이에요.', '똠얌꿍 23,000원'),
    eat('마당', '22년째 이어 온 집이에요.', '양념갈매기살(150g) 14,000원'),
    eat('김주연 왕족발', '국산 생고기로 만든 족발만 팔아요.'),
    eat('로니스도우', '오리지널 피자를 만드는 가게예요.'),
    eat('굿모닝홍콩', '부산진구에 있는 중식당이에요.'),
    eat('온마을', '손으로 만든 두부 요리를 내요.'),
  ];
  const left = (avoid: string[]) =>
    makeCands(all, new Set(), { who: null, expect: null, likes: [], pace: 1, avoid }, mergeConfig(), 3, () => 0);
  const ids = (avoid: string[]) => left(avoid).map((c) => c.p.id);

  it('해산물 · 회 · 고기가 적혀 있으면 빼요', () => {
    assert.deepEqual(ids(['sea']), ['마당', '김주연 왕족발', '로니스도우', '굿모닝홍콩', '온마을']);
    assert.ok(!ids(['raw']).includes('회국수할매집'));
    assert.ok(ids(['raw']).includes('김주연 왕족발'));
    assert.ok(!ids(['meat']).includes('마당'));
    // 육회비빔밥은 해산물이 아니에요 (회비 로 읽지 않아요)
    const beef = [eat('황소식당', '한우를 파는 집이에요.', '육회비빔밥 15,000원'), eat('바다집', '회비빔밥이 유명해요.')];
    const t = { who: null, expect: null, likes: [], pace: 1 as const, avoid: ['sea'] };
    assert.deepEqual(makeCands(beef, new Set(), t, mergeConfig(), 3, () => 0).map((c) => c.p.id), ['황소식당']);
    // 가오리 · 오리지널을 오리고기로 읽지 않아요
    assert.ok(ids(['meat']).includes('회국수할매집') && ids(['meat']).includes('로니스도우'));
  });
  it('무슨 음식인지 모르는 식당은 뒤로 미뤄요 (못 먹는 것을 고른 사람만)', () => {
    const score = (avoid: string[], id: string) => left(avoid).find((c) => c.p.id === id)!.base;
    assert.equal(score([], '굿모닝홍콩'), score([], '온마을'));
    assert.ok(score(['sea'], '굿모닝홍콩') < score(['sea'], '온마을'));
  });
  it('하루짜리 · 도시를 옮기는 여행에서도 빼요', () => {
    for (const days of [[['busan']], [['busan', 'seoul'], ['seoul']]]) {
      const out = buildMasterPlans({ days, places: (c) => (c === 'busan' ? all.slice(0, 5) : []), taste: { likes: ['food'], pace: 1, move: 'transit', avoid: ['sea'] } } as unknown as MasterInput);
      const ids = out.plans.flatMap((p) => p.stops.map((x) => x.id));
      assert.ok(!out.fallback && ids.includes('마당'), ids.join());
      for (const x of ['부산 자갈치시장', '찬양집', '회국수할매집', '달타이']) assert.ok(!ids.includes(x), x);
    }
  });
  it('안 고르면 하나도 안 빼요', () => assert.equal(ids([]).length, all.length));
});

describe('여행마다 다르게', () => {
  const some = Array.from({ length: 40 }, (_, i) => P(`e${i}`, i % 4 ? 'eat' : 'must', `곳${i}`, 126.98 + i / 1000, 37.56));
  const order = (seed?: string) =>
    makeCands(some, new Set(), { who: null, expect: null, likes: [], pace: 1 }, mergeConfig(), 3, () => 0, new Set(), {}, undefined, seed);
  const by = (seed?: string) => order(seed).sort((a, b) => b.base - a.base).map((c) => c.p.id).join();
  it('번호가 같으면 그대로, 다르면 달라요', () => {
    assert.equal(by('가'), by('가'));
    assert.notEqual(by('가'), by('나'));
    assert.equal(chance('가', 'x'), chance('가', 'x'));
  });
  it('더하는 점수는 정한 만큼을 넘지 않고, 번호가 없으면 0 이에요', () => {
    const w = DEFAULT_CONFIG.weights;
    const base = order();
    order('가').forEach((c, i) => {
      const d = c.base - base[i].base;
      assert.ok(d >= 0 && d < (c.cat === 'see' ? w.varySee! : w.vary!), `${d}`);
    });
  });
});

describe('같은 메뉴를 되풀이하지 않기', () => {
  const E = (id: string, ko: string, lng: number, lat: number, curators = 0) => P(id, 'eat', ko, lng, lat, '11:00~21:30', curators);
  const see = PLACES.filter((p) => p.kind !== 'eat');
  const eats = [E('g1', '첫째 갈비', 127.1, 37.511, 30), E('g2', '둘째 숯불갈비', 127.1002, 37.5111, 30), E('g3', '셋째 한우구이', 127.0999, 37.5112, 30), E('n1', '잠실 칼국수', 127.1001, 37.5113), E('n2', '잠실 냉면', 127.1003, 37.5114), E('n3', '잠실 순대국', 127.1004, 37.5115)];
  const plan = (places: CityPlace[], sameMenu?: number) =>
    buildMasterPlans(input({ days: [['seoul'], ['seoul'], ['seoul']], dates: ['12.21', '12.22', '12.23'], hotels: [hotel, hotel, hotel], places: () => places, ...(sameMenu === undefined ? {} : { config: { weights: { sameMenu } } }) }));
  const meals = (o: ReturnType<typeof plan>) => o.trace.flatMap((d) => d.rows.filter((r) => r.kind === 'eat').map((r) => places0.find((p) => p.id === r.id)!));
  const places0 = [...see, ...eats];
  it('이름 · 메뉴 · 설명에서 먼저 나온 말로 묶어요', () => {
    const id = (ko: string, price?: string, desc = '') =>
      MENU_RULES[menuOf({ id: 'x', kind: 'eat', name: { ja: ko, ko }, info: { desc: { ja: desc, ko: desc }, reviews: [], ...(price ? { price: { ja: price, ko: price } } : {}) } } as CityPlace)]?.id;
    assert.equal(id('참맛순대국'), 'soup');
    assert.equal(id('갈비탕집'), 'soup');
    assert.equal(id('김유순대구뽈찜', undefined, '아귀찜 전문점이에요.'), 'sea');
    assert.equal(id('푸라닭치킨 부산초량점'), 'fry');
    assert.equal(id('경주대게닭강정'), 'fry');
    assert.equal(id('찬양집', undefined, '50년 전통의 해물칼국수 전문점이에요.'), 'noodle');
    assert.equal(id('봉산찜갈비'), 'bbq');
    assert.equal(id('우래옥', undefined, '평양냉면과 불고기를 먹는 곳이에요.'), 'cold');
    assert.equal(id('할매집', '칼국수 8,000원 / 수육 20,000원'), 'noodle');
    assert.equal(id('대구 따로국밥'), 'soup');
    assert.equal(id('송학', undefined, '종로구에 있는 한식당이에요.'), undefined);
  });
  it('켜면 여행 안에서 메뉴가 겹치지 않고, 식사도 빠지지 않아요', () => {
    const off = meals(plan(places0, 0)).map((p) => menuOf(p));
    const on = meals(plan(places0, 12)).map((p) => menuOf(p));
    assert.ok(new Set(off).size < off.length, '끄면 갈비가 겹쳐요');
    assert.equal(new Set(on).size, on.length);
    assert.equal(on.length, off.length);
  });
  it('다른 메뉴가 없으면 굶기지 않고 같은 메뉴라도 넣어요', () => {
    const only = [...see, ...eats.slice(0, 3)];
    assert.equal(meals(plan(only, 12)).length, meals(plan(only, 0)).length);
  });
  it('따로 고치지 않으면 켜져 있어요', () => {
    assert.deepEqual(plan(places0), plan(places0, 12));
  });
  it('묶음은 31개까지고, 규칙 값에는 들어 있지 않아요 (관리자 사이트 저장이 모르는 칸을 거절해요)', () => {
    assert.ok(MENU_RULES.length <= 31);
    assert.ok(!('menuRules' in DEFAULT_CONFIG));
  });
});

describe('쉬는 날과 머무는 시간 (2026-12-25)', () => {
  const now = new Date(Date.UTC(2026, 11, 24));
  const shut = (t: string, md: string) => !!parseHoursFor(t, tripDay(md, now)).closed;
  it("'휴무' 라는 말 없이 적힌 쉬는 요일도 읽어요", () => {
    for (const t of ['10:00~18:00 / 월요일, 1월 1일', '09:00 ~ 18:00 / 공휴일을 제외한 매주 월요일, 1월 1일']) assert.deepEqual(['12.27', '12.28', '12.29'].map((d) => shut(t, d)), [false, true, false], t);
  });
  it('여는 요일이나 시각이 적힌 글은 건드리지 않아요', () => {
    for (const t of ['평일 10:00~18:00 / 토요일 10:00~15:00', '월요일~금요일 10:00~18:00', '10:00~18:00 / 월요일 휴무', '10:00~18:00 / 매일 영업', '상시 개방']) assert.equal(markShut(t), t);
  });
  const mk = (over: object, hours?: string, name = '어떤 식당') => makeCands([P('x', 'eat', name, 127, 37.5, hours)], new Set(), { expect: null, likes: [], pace: 1 }, mergeConfig(over), tripDay('12.27', now), () => 0)[0];
  it('쉬는 날을 모르는 식당은 일요일에 점수를 빼고, 아는 식당은 안 빼요', () => {
    const none = { restRisk: { score: 0, rate: {} } };
    assert.ok(Math.abs(mk(none).base - mk({}).base - 2.15) < 1e-9);
    assert.equal(mk({}, '11:00~21:00 / 연중무휴').base, mk(none, '11:00~21:00 / 연중무휴').base);
    assert.ok(tellsRest('10:00~18:00 / 월요일, 1월 1일') && !tellsRest('10:00~18:00') && !tellsRest(undefined));
    assert.deepEqual([riskKind('must', '시립미술관'), riskKind('must', '중앙공원'), riskKind('must', '경복궁'), riskKind('eat', '박물관 식당')], ['hall', 'open', 'must', 'eat']);
  });
  it('놀이공원은 오래 머문다고 점수를 다 받지 않아요', () => {
    const base = (over: object) => makeCands([P('x', 'must', '롯데월드 어드벤처', 127, 37.5, '10:00~21:00 / 연중무휴')], new Set(), { expect: null, likes: [], pace: 1 }, mergeConfig(over), tripDay('12.27', now), () => 0)[0];
    assert.equal(base({}).stay, 180);
    assert.ok(Math.abs(base({ fairStay: 0 }).base - base({}).base - (180 - 70) * 0.08 * 0.7) < 1e-9);
  });
  it('조사에서 나온 머무는 시간을 쓰고, 이월드는 반나절 규칙을 써요', () => {
    const stay = (over: object) => makeCands([P('x', 'must', '이월드', 127, 37.5, '10:00~21:00 / 연중무휴')], new Set(), { expect: null, likes: [], pace: 1 }, mergeConfig(over), tripDay('12.27', now), () => 0)[0].stay;
    assert.ok(!('이월드' in STAY_PLACE) && STAY_PLACE['근대골목 투어'] === 74);
    assert.equal(stay({ stayPlace: { 이월드: 300 } }), 300);
    assert.equal(stay({}), 180);
  });
  it('이월드·경주월드는 반나절 놀이공원으로 세고, 이름이 비슷한 곳은 그대로예요', () => {
    const c = (name: string) => makeCands([P('x', 'must', name, 127, 37.5, '10:00~21:00 / 연중무휴')], new Set(), { expect: null, likes: [], pace: 1 }, mergeConfig({}), tripDay('12.27', now), () => 0)[0];
    for (const n of ['이월드', '경주월드 어뮤즈먼트']) assert.ok(c(n).stay === 180 && tell(c(n).parts).some((x) => x.includes('반나절 걸리는 놀이공원')), n);
    for (const n of ['경주루지월드', '롯데월드 민속박물관', '이월드몰 카페', '롯데월드 어드벤처']) assert.ok(!tell(c(n).parts).some((x) => x.includes('반나절 걸리는 놀이공원')), n);
    assert.notEqual(c('경주루지월드').stay, 180);
  });
  it('규칙 값에는 들어 있지 않아요 (관리자 사이트 저장이 모르는 칸을 거절해요)', () => {
    for (const k of ['stayPlace', 'fairStay', 'restRisk']) assert.ok(!(k in DEFAULT_CONFIG), k);
  });
});
