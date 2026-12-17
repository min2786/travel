/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { computeTimeline, hm, type DayPlan } from '..';
import { aiFill } from '../../lib/services';
import { parsePlace } from '../../lib/cityCore';
import { behaviorNotes, buildFillRequest, byMoment, momentOf, parseTags, sunsetMin, tagsOf, walkedToday } from '../../trip/recoPrep';

const walk = (minutes: number) => ({ mode: 'walk' as const, minutes });
const day: DayPlan = {
  day: 0,
  startAt: hm('10:00'),
  stops: [
    { id: 'h1', kind: 'stay', stayMin: 0, legToNext: walk(50) },
    { id: 'cafe', kind: 'cafe', stayMin: 60, legToNext: walk(50) },
    { id: 'mkt', kind: 'shop', stayMin: 60, legToNext: walk(10) },
    { id: 'view', kind: 'must', stayMin: 60 },
  ],
};
const names: Record<string, { ja: string; ko: string; en: string }> = {
  cafe: { ja: 'カフェ', ko: '카페', en: 'Cafe' },
  mkt: { ja: '市場', ko: '시장', en: 'Market' },
  view: { ja: '展望台', ko: '전망대', en: 'Lookout' },
};

test('장소 태그: 모르는 값은 버리고, 없으면 종류로 짐작해요', () => {
  assert.deepEqual(parseTags(['quiet', 'x', 'quiet', 'locals']), ['quiet', 'locals']);
  assert.equal(parseTags('quiet'), undefined);
  assert.deepEqual(tagsOf({ cat: 'cafe' }), ['indoor', 'seated']);
  assert.deepEqual(tagsOf({ cat: 'see', tags: ['sunset'] }), ['sunset']);
});

test('서버 장소의 near.tags 를 읽어요', () => {
  const p = parsePlace({
    id: 'p1',
    kind: 'cafe',
    name: { ja: 'a', ko: 'a' },
    detail: { near: { area: 'town', cat: 'cafe', leg: { mode: 'walk', minutes: 3 }, tags: ['window', 'quiet', 'bad'] } },
  });
  assert.deepEqual(p?.near?.place.tags, ['window', 'quiet']);
});

test('행동 기록: 오래 머묾 · 금방 나옴 · 건너뜀 · 손보기, 설정 언어 이름만, 최근 것 먼저', () => {
  const actuals = [
    { cafe: { arrivedAt: hm('11:00'), leftAt: hm('12:30') }, mkt: { arrivedAt: hm('13:20'), leftAt: hm('13:40') } },
  ];
  const notes = behaviorNotes({
    plans: [day, { ...day, day: 1 }],
    actuals,
    acts: [{ day: 1, act: 'removed', name: names.mkt, kind: 'shop' }],
    skipped: { '1-view': true },
    nameOf: (id) => names[id],
    lang: 'ko',
  });
  assert.deepEqual(
    notes.map((n) => [n.day, n.act, n.name]),
    [
      [1, 'removed', '시장'],
      [1, 'skipped', '전망대'],
      [0, 'short_stay', '시장'],
      [0, 'long_stay', '카페'],
    ],
  );
  assert.equal(notes[3].stayed, 90);
});

test('지금 때: 많이 걸은 오후 · 해 질 무렵 · 밤', () => {
  const tl = computeTimeline(day, { h1: { arrivedAt: hm('10:00'), leftAt: hm('10:00') }, cafe: { arrivedAt: hm('10:50'), leftAt: hm('11:50') }, mkt: { arrivedAt: hm('12:40') } }, { now: hm('14:00') });
  assert.equal(walkedToday(tl), 100);
  const ss = sunsetMin(new Date('2026-12-21T12:00:00+09:00'));
  assert.ok(ss > hm('17:05') && ss < hm('17:40'), `sunset ${ss}`);
  assert.deepEqual(momentOf({ now: hm('14:00'), walkedMin: 100, sunset: ss }), ['tired']);
  assert.deepEqual(momentOf({ now: ss - 30, walkedMin: 0, sunset: ss, rain: true }), ['rain', 'golden']);
  assert.deepEqual(momentOf({ now: hm('21:00'), walkedMin: 0, sunset: ss }), ['night']);
});

test('그 순간에 맞는 곳을 앞으로, 같은 점수는 취향 순서 그대로', () => {
  const list = [
    { id: 'a', cat: 'see' },
    { id: 'b', cat: 'see', tags: ['sunset' as const] },
    { id: 'c', cat: 'cafe' },
  ];
  assert.deepEqual(byMoment(list, []).map((x) => x.id), ['a', 'b', 'c']);
  assert.deepEqual(byMoment(list, ['tired']).map((x) => x.id), ['c', 'a', 'b']);
  assert.deepEqual(byMoment(list, ['golden']).map((x) => x.id), ['b', 'a', 'c']);
});

test('AI 요청: 이름은 설정 언어 하나, 태그 · 행동 · 지금 때를 같이 넣어요', () => {
  const req = buildFillRequest({
    lang: 'en',
    taste: {},
    gap: { day: 0, fromName: 'Cafe', toName: 'Hotel', startMin: hm('15:00'), endMin: hm('17:00') },
    candidates: [{ id: 'c', name: names.cafe, kind: 'cafe' }],
    behavior: [{ day: 0, act: 'long_stay', name: 'Cafe', kind: 'cafe', stayed: 90, planned: 60 }],
    moment: ['tired'],
  });
  assert.deepEqual(req.candidates[0], { id: 'c', name: 'Cafe', kind: 'cafe', tags: ['indoor', 'seated'] });
  assert.equal(req.behavior.length, 1);
  // 타입이 aiFill 입력과 맞는지 (부르지는 않아요)
  const ok: Parameters<typeof aiFill>[0] = req;
  assert.ok(ok);
});

test('서버 장소 전체 태그(detail.tags)를 읽고, 같은 도시 장소로 가까운 추천을 만들어요', async () => {
  const { cityNear } = await import('../../lib/cityCore');
  const { tagLine } = await import('../../trip/recoPrep');
  const row = (id: string, kind: string, lat: number, lng: number, tags?: string[]) =>
    parsePlace({ id, kind, name: { ja: id, ko: id }, lat, lng, detail: { ...(tags ? { tags } : {}), info: { desc: { ja: 'd' }, hours: { ja: '9-18', ko: '9-18' } } } })!;
  const places = [
    row('a', 'must', 35.1, 129.0),
    row('cafe', 'cafe', 35.101, 129.0, ['indoor', 'seated', 'window', 'nope']),
    row('far', 'eat', 35.2, 129.0, ['locals']),
    row('hotel', 'stay', 35.1005, 129.0),
  ];
  assert.deepEqual(places[1].tags, ['indoor', 'seated', 'window']);
  const near = cityNear(places, 'a', new Set());
  assert.deepEqual(near.map((p) => p.id), ['cafe', 'far']); // 숙소는 빼요
  assert.equal(near[0].leg.mode, 'walk');
  assert.equal(near[1].leg.mode, 'taxi');
  assert.deepEqual(near[0].tags, ['indoor', 'seated', 'window']);
  assert.equal(near[0].hours.ko, '9-18');
  assert.deepEqual(cityNear(places, 'nowhere', new Set()), []);
  // 추천 줄 이유: 지금 때에 맞는 태그 먼저, 짐작 태그는 말 안 해요
  assert.equal(tagLine(near[0].tags, ['tired'], 'ko'), '앉아 쉬기 좋음 · 실내');
  assert.equal(tagLine(near[0].tags, [], 'en'), 'Indoors · Seats to rest');
  assert.equal(tagLine(undefined, ['tired'], 'ko'), '');
});
