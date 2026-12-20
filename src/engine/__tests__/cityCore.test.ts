import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parsePlace } from '../../lib/cityCore';

const row = {
  id: 'lunch1',
  kind: 'eat',
  name: { ja: 'ランチ', ko: '점심' },
  lat: 35.87,
  lng: 128.6,
  curators: 34,
  editor_pick: true,
  detail: {
    content: { note: { ja: '名物', ko: '명물' }, stamp: { ja: '完食！', ko: '완뚝!' }, stampColor: '#cc3a1f', media: ['yt', 'x'], rating: { score: 4.6, count: 212 } },
    info: { desc: { ja: '説明', ko: '설명' }, reviews: [{ name: 'A', color: '#fff', stars: 5, text: { ja: 'よい', ko: '좋아요' } }, { bad: 1 }], photos: ['https://x.supabase.co/a.jpg', 'http://bad', 'javascript:x'] },
    near: { area: 'town', cat: 'eat', dist: { ja: '徒歩5分', ko: '도보 5분' }, hours: { ja: '', ko: '' }, tone: 'y', leg: { mode: 'walk', minutes: 5 }, close: '21:00', order: 2 },
  },
};

test('서버 장소 한 줄을 앱 모양으로 바꿔요', () => {
  const p = parsePlace(row)!;
  assert.deepEqual(p.geo, [128.6, 35.87]);
  assert.equal(p.content?.name.ko, '점심');
  assert.deepEqual(p.content?.evidence, { curators: 34, editorPick: true, media: ['yt'] });
  assert.equal(p.info?.reviews.length, 1);
  assert.deepEqual(p.info?.photos, ['https://x.supabase.co/a.jpg']);
  assert.equal(p.near?.area, 'town');
  assert.equal(p.near?.place.close, 21 * 60);
  assert.equal(p.near?.place.tone, 'y');
});

test('이름이나 id 가 이상한 줄은 버리고, 글이 없는 장소는 이름·좌표만', () => {
  assert.equal(parsePlace({ ...row, name: 'x' }), null);
  assert.equal(parsePlace({ ...row, id: '' }), null);
  assert.equal(parsePlace(null), null);
  const p = parsePlace({ id: 'n-83', kind: 'must', name: { ja: '83タワー' }, lat: null, lng: null, detail: {} })!;
  assert.equal(p.name.ko, '83タワー');
  assert.equal(p.geo, undefined);
  assert.equal(p.content, undefined);
  assert.equal(p.near, undefined);
});

test('주변 추천은 이동 수단이 맞아야 써요', () => {
  const p = parsePlace({ ...row, detail: { near: { ...row.detail.near, leg: { mode: 'jet', minutes: 5 } } } })!;
  assert.equal(p.near, undefined);
});

test('공공데이터 사진: 공공누리 1·3유형만 https 로 바꿔 쓰고 출처를 붙여요', () => {
  const kto = (cpyrht: string, url = 'http://tong.visitkorea.or.kr/cms/resource/90/933690_image2_1.jpg') => ({
    id: 'kto-1', kind: 'must', name: { ja: 'A', ko: 'A' }, lat: 37, lng: 127, curators: 0, editor_pick: false,
    detail: { info: { desc: { ja: 'x', ko: 'x' } }, src: { image: { url, cpyrht } } },
  });
  const ok = parsePlace(kto('Type3'))!.info!;
  assert.deepEqual(ok.photos, ['https://tong.visitkorea.or.kr/cms/resource/90/933690_image2_1.jpg']);
  assert.equal(ok.photoCredit, 'kto');
  assert.equal(parsePlace(kto('Type2'))!.info!.photos, undefined);
  assert.equal(parsePlace(kto('Type1', 'http://evil.example/a.jpg'))!.info!.photos, undefined);
});

test('동네 인기 등급: 정해진 값만 받아요', () => {
  const base = { id: 'kto-2', kind: 'must', name: { ja: 'A', ko: 'A' }, lat: 37, lng: 127, curators: 0, editor_pick: false };
  const info = { desc: { ja: 'x', ko: 'x' } };
  assert.deepEqual(parsePlace({ ...base, detail: { info, pop: { f: 10, s: 30 } } })!.info!.pop, { f: 10, s: 30 });
  assert.deepEqual(parsePlace({ ...base, detail: { info, pop: { f: 10, s: 7 } } })!.info!.pop, { f: 10 });
  assert.equal(parsePlace({ ...base, detail: { info, pop: { f: 99 } } })!.info!.pop, undefined);
  assert.equal(parsePlace({ ...base, detail: { info } })!.info!.pop, undefined);
});

test('요약(info.summary)이 있으면 요약을, 없는 중국어는 공식 설명으로 채워요', () => {
  const base = { id: 'kto-3', kind: 'must', name: { ja: 'A', ko: 'A' }, lat: 37, lng: 127, curators: 0, editor_pick: false };
  const info = (extra: object) => parsePlace({ ...base, detail: { info: { desc: { ja: '長い説明', ko: '긴 설명', 'zh-Hans': '官方说明' }, reviews: [], ...extra } } })!.info!;
  assert.equal(info({}).desc.ko, '긴 설명');
  const withSummary = info({ summary: { ja: '要約', ko: '요약', en: 'Summary' } });
  assert.equal(withSummary.desc.ko, '요약');
  assert.equal(withSummary.desc.en, 'Summary');
  assert.equal(withSummary.desc['zh-Hans'], '官方说明');
  assert.equal(info({ summary: { ja: '要約', 'zh-Hans': '摘要' } }).desc['zh-Hans'], '摘要');
});

test('detail.hidden=true 인 장소는 앱에서 빠져요', () => {
  const base = { id: 'kto-4', kind: 'must', name: { ja: 'A', ko: 'A' }, lat: 37, lng: 127, curators: 0, editor_pick: false };
  assert.ok(parsePlace({ ...base, detail: { hidden: false } }));
  assert.equal(parsePlace({ ...base, detail: { hidden: true } }), null);
});
