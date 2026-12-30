import assert from 'node:assert/strict';
import test from 'node:test';
import type { CityPlace } from '../../lib/cityCore';
import { askIds } from '../answers';
import { buildMasterPlans } from '../index';

const P = (id: string, ko: string, kind: string, k: number, more: object = {}): CityPlace => ({ id, kind, name: { ja: ko, ko }, geo: [126.97 + (k % 7) * 0.006, 37.56 + Math.floor(k / 7) * 0.006], mtags: [], ...more }) as CityPlace;
const base = [
  ...Array.from({ length: 20 }, (_, k) => P(`g${k}`, `골목${k}`, 'must', k + 7)),
  ...Array.from({ length: 24 }, (_, k) => P(`e${k}`, `밥집${k}`, 'eat', k)),
  ...Array.from({ length: 8 }, (_, k) => P(`c${k}`, `디저트 카페${k}`, 'cafe', k * 3)),
];
const seoul = [...base, P('kto-1059479', '여의도한강공원', 'must', 12), P('hof', '한강치킨', 'eat', 13), P('nf-053', '스파렉스', 'must', 5), P('sv-4632', '서울약령시 한의약박물관', 'must', 9), P('hos', '한방병원', 'must', 9), P('sk-2591873', '고척 스카이돔', 'must', 10)];
/** 부산 자리로 옮긴 것 */
const toBusan = (l: CityPlace[]) => l.map((p) => ({ ...p, geo: [p.geo![0] + 2.09, p.geo![1] - 2.4] as [number, number] }));
const go = (picks: string[], places = seoul, city = 'seoul', n = 4) =>
  buildMasterPlans({
    days: Array.from({ length: n }, () => [city]), dates: ['04.06', '04.07', '04.08', '04.09', '04.10'].slice(0, n), areas: {}, hotels: Array.from({ length: n - 1 }, () => ({ name: '숙소', lat: city === 'busan' ? 35.165 : 37.565, lng: city === 'busan' ? 129.07 : 126.98 })), fin: null, fout: null,
    taste: { who: 'friends', expect: null, likes: [], pace: 1, avoid: [], budget: 1, move: 'transit', picks }, places: () => places, seed: 'x',
  } as never);
const ids = (o: ReturnType<typeof go>) => o.plans.flatMap((p) => p.stops.map((s) => s.id));

test('한강 피크닉을 고르면 한강공원이 들어가고 어떻게 넣었는지 알려 준다', () => {
  const o = go(['life:한강 피크닉']);
  assert.ok(ids(o).includes('kto-1059479'));
  assert.equal(o.lives?.length, 1);
  assert.notEqual(o.lives![0].how, 'none');
  assert.ok(!o.lives![0].near);
});

test('한강이 없는 도시에서는 비슷한 물가로 바꾸고, 그것도 없으면 못 넣었다고 한다', () => {
  const o = go(['life:한강 피크닉'], toBusan([...base, P('sea', '광안리해수욕장', 'must', 12)]), 'busan');
  assert.ok(ids(o).includes('sea'));
  assert.equal(o.lives![0].near, true);
  assert.deepEqual(go(['life:한강 피크닉'], toBusan(base), 'busan').lives, [{ life: '한강 피크닉', how: 'none', days: [], ids: [], why: 'no_place' }]);
});

test('날수보다 많이 고르면 남은 주제는 한 곳이라도 넣는다', () => {
  const o = go(['life:나를 위한 힐링 데이', 'life:한강 피크닉', 'life:한국 의료 체험'], seoul, 'seoul', 3);
  for (const id of ['nf-053', 'kto-1059479', 'sv-4632']) assert.ok(ids(o).includes(id), id);
});

test('야구장은 경기 날짜를 몰라서 할 일 목록에 없다', () => {
  assert.equal(askIds('seoul', 'todo:야구 직관', seoul), undefined);
  assert.equal(go(['life:한국의 스포츠와 응원 문화']).lives![0].how, 'none');
});

test('살아보기를 고르지 않으면 답에 lives 가 없다', () => assert.equal('lives' in go([]), false));
