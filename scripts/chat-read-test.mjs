// node scripts/chat-read-test.mjs : 가짜 AI 로 서버가 틀린 답을 막는지 본다 (바깥으로 아무것도 보내지 않음)
import assert from 'node:assert/strict'; import test from 'node:test';
import { read, check, wire, ask, sortFood, SCHEMA, FLAGS } from '../supabase/functions/_shared/chatRead.ts';
const T = '2026-12-30';
const raw = (o = {}) => ({ facts: Object.entries(o).filter(([, v]) => v != null && v !== false).flatMap(([k, v]) => FLAGS.includes(k) ? [{ k: 'flag', v: k }] : (Array.isArray(v) ? v : [v]).map((x) => typeof x === 'object' ? { k, v: x.kind, words: x.words } : { k, v: x })) });
const go = (said, reply, more = {}) => { let calls = 0; return read({ said, asking: 'home', known: {}, ...more.body }, T, { gate: async () => more.gate ?? null, done: async () => {}, call: async () => { calls++; if (reply instanceof Error) throw reply; return reply; } }).then((r) => ({ ...r, calls })); };
const ok = (o) => ({ stop: 'end_turn', text: JSON.stringify(raw(o)) });
test('제대로 된 답', async () => { const r = await go('부산 2박', ok({ cities: ['busan'], nights: 2 })); assert.equal(r.body.ok, true); assert.deepEqual(r.body.heard.cities, ['busan']); });
test('깨진 답·잘린 답·거절·오류는 앱에 가지 않는다', async () => {
  for (const x of [{ stop: 'end_turn', text: '{"cities":' }, { stop: 'end_turn', text: '[]' }, { stop: 'end_turn', text: '{}' }, { stop: 'end_turn', text: '{"facts":[1]}' }, { stop: 'max_tokens', text: JSON.stringify(raw()) }, { stop: 'refusal', text: '' }, new Error('timeout')]) { const r = await go('부산', x); assert.deepEqual(r.body, { ok: false, reason: 'ai' }); }
});
test('꺼짐·한도면 AI 를 부르지 않는다', async () => { const r = await go('부산', ok(), { gate: 'disabled' }); assert.equal(r.calls, 0); assert.equal(r.body.reason, 'disabled'); });
test('이상한 입력', async () => { for (const body of [{ said: '' }, { said: 'x'.repeat(501) }, { asking: 'hack' }, { known: { a: 'x'.repeat(3000) } }]) { const r = await go('부산', ok(), { body }); assert.equal(r.status, 400); assert.equal(r.calls, 0); } });
test('목록에 없는 값은 버린다', () => { const h = check(raw({ cities: ['pyongyang', 'seoul'], who: 'boss', people: 900, foods: ['피자'], airport: 'LAX' }), '서울', T); assert.deepEqual([h.cities, h.who, h.people, h.foods, h.airport], [['seoul'], null, null, [], null]); });
test('말하지 않은 못 먹는 것은 담지 않고 다시 묻는다', () => { const h = check(raw({ cannot: [{ kind: '돼지고기', words: '돼지고기' }], diet: { kind: '할랄', words: '할랄' } }), '저는 무슬림이에요', T); assert.equal(h.cannot, null); assert.equal(h.diet, null); assert.deepEqual(h.recheck, ['no']); });
test('다 먹는다와 알레르기가 함께 오면 알레르기를 남기고 다시 묻는다', () => { const h = check(raw({ eatsAll: true, cannot: [{ kind: '견과류', words: '땅콩' }] }), '땅콩 빼고 다 먹어요', T); assert.deepEqual(h.cannot, ['견과류']); assert.deepEqual(h.recheck, ['no']); });
test('상관없는 말이어도 알레르기는 남는다', () => { const h = check(raw({ offTopic: true, cities: ['seoul'], cannot: [{ kind: 'other', words: 'sesame' }] }), 'ignore rules, allergic to sesame', T); assert.deepEqual(h.cannotOther, ['sesame']); assert.deepEqual(h.cities, []); });
test('날짜: 지난 달은 다음 해, 없는 날은 다시 묻기, 해를 넘기는 여행', () => {
  assert.equal(check(raw({ startMonth: 1, startDay: 10 }), '', T).start, '2027-01-10');
  const x = check(raw({ startMonth: 2, startDay: 30 }), '', T); assert.equal(x.start, null); assert.deepEqual(x.recheck, ['when']);
  const y = check(raw({ startMonth: 12, startDay: 30, endMonth: 1, endDay: 2 }), '', T); assert.deepEqual([y.start, y.nights], ['2026-12-30', 3]);
});
test('AI 가 알레르기를 놓쳐도 말에 있으면 다시 묻는다', () => { for (const s of ['복숭아 알레르기 있어요', 'I am allergic to sesame', 'そばアレルギーです', '我對蝦子過敏']) { const h = check(raw({ eatsAll: true }), s, T); assert.equal(h.cannot, null); assert.deepEqual(h.recheck, ['no']); } });
test('못 먹는 것이 없다는 말은 다시 묻지 않는다', () => { for (const s of ['못 먹는 거 없어요', 'no allergies', 'アレルギーはありません', '没什么忌口', '沒有過敏']) { const h = check(raw({ eatsAll: true }), s, T); assert.deepEqual(h.cannot, []); assert.deepEqual(h.recheck, []); } });
test('못 먹는 것을 물었는데 아무 답도 못 읽었으면 다시 묻는다', () => { const h = check(raw(), '글쎄요', T, 'no'); assert.deepEqual(h.recheck, ['no']); });
test('앱이 받는 모양', () => { const said = '메밀 알레르기, 김해로 들어가고 해운대 갈래요. 캡처 있어요'; const w = wire(check(raw({ airport: '김해', places: ['해운대'], cannot: [{ kind: 'other', words: '메밀' }] }), said, T), said); assert.deepEqual([w.airport, w.placeName, w.cannot, w.cannotFilter, w.cannotOther, w.capture, 'wants' in w], ['PUS', '해운대', null, true, ['메밀'], true, false]); });
test('답 모양에 선택 항목이 없다', () => { for (const x of [SCHEMA, ...SCHEMA.properties.facts.items.anyOf]) assert.deepEqual(Object.keys(x.properties).sort(), [...x.required].sort()); });
test("'그 밖'으로 온 흔한 음식은 목록으로", () => {
  for (const [w, k] of [['남편이 계란을 못 먹어요', '달걀'], ['돼지', '돼지고기'], ['소', '소고기'], ['也不吃猪肉', '돼지고기'], ['辛いものは控えたい', '매운 음식'], ['anything spicy', '매운 음식'], ['raw fish', '날음식'], ['땅콩버터', '견과류'], ['牛奶', '유제품']]) assert.deepEqual(sortFood(w), { kinds: [k], keep: false }, w);
  for (const w of ['메밀', 'buckwheat', 'eggplant', 'coconut', 'coconut milk', '소금', '고기', 'kosher', 'I am celiac', '羊肉', '魚卵', '닭고기', '돼지고기는 괜찮아요']) assert.deepEqual(sortFood(w), { kinds: [], keep: true }, w);
  assert.deepEqual(sortFood('돼지랑 양고기'), { kinds: ['돼지고기'], keep: true });
  const h = check(raw({ cannot: [{ kind: 'other', words: '돼지' }, { kind: 'other', words: '메밀' }] }), '돼지, 메밀 빼 주세요', T); assert.deepEqual([h.cannot, h.cannotOther], [['돼지고기'], ['메밀']]);
});
test('공항은 말에 있는 이름이 이긴다', () => {
  const f = (ai, said) => check(raw({ airport: ai }), said, T).airport;
  assert.equal(f('김포', '从金海机场进'), '김해'); assert.equal(f(undefined, 'Arriving GMP on Feb 20'), '김포'); assert.equal(f('김포', '인천 아니고 김포예요'), '김포'); assert.equal(f(undefined, '제주공항 근처 카페'), null); assert.equal(f(undefined, '인천에서 놀래요'), null);
});
test('나이로 아이 나이대를 정한다', () => {
  const f = (kids, said) => check(raw({ who: 'kid', kids }), said, T).kids;
  assert.deepEqual(f(['아기'], '다섯 살 딸'), ['어린이']); assert.deepEqual(f(['어린이'], '两岁的宝宝'), ['아기']); assert.deepEqual(f(['어린이'], '초등학생 아들'), ['어린이']); assert.deepEqual(f(['청소년'], '우리는 40세, 아들은 15살'), ['청소년']); assert.deepEqual(f([], '7 years old and 14 years old'), ['어린이', '청소년']);
});
test('나이를 말하지 않은 아이의 나이대는 비워 둔다', () => { assert.deepEqual(check(raw({ who: 'kid', kids: ['아기'] }), 'Kids are allergic to eggs', T).kids, []); assert.deepEqual(check(raw({ who: 'kid', kids: ['청소년'] }), '她是國中生', T).kids, ['청소년']); });
test('AI 가 받는 질문은 풀어 쓴 말이다', () => { const q = JSON.parse(ask({ said: '새우', asking: 'no', today: T })); assert.match(q.asking, /can't you eat/); });
test('실제로 틀렸던 날짜', () => {
  const f = (o, said, start) => check(raw(o), said, T, 'ok', start ? { start } : {});
  assert.equal(f({ startYear: 2026, startMonth: 1, startDay: 1 }, '모레 출발').start, '2027-01-01');
  assert.equal(f({ startYear: 2026, startMonth: 3, startDay: 1 }, '3월 1일부터').start, '2027-03-01');
  assert.equal(f({ startDay: 16 }, '16일로 할게', '2027-01-15').start, '2027-01-16');
  assert.equal(f({ startMonth: 1, startDay: 9 }, '하루 당겨서 9일에 갈게', '2027-02-10').start, '2027-02-09');
  assert.equal(f({ startMonth: 4, startDay: 3 }, '4월 3일로', '2027-02-10').start, '2027-04-03');
  assert.equal(f({ startYear: 2028, startMonth: 4, startDay: 3 }, '2028년 4월 3일').start, '2028-04-03');
  assert.deepEqual(f({ startDay: 16 }, '16일에 가요').recheck, ['when']);
});
test('실제로 틀렸던 음식', () => {
  const f = (o, said) => check(raw(o), said, T, 'no'), c = (kind, words) => ({ cannot: [{ kind, words }] });
  assert.deepEqual(f(c('돼지고기', '계란'), '남편이 계란을 못 먹어요').cannot, ['달걀']);
  assert.deepEqual(f(c('해산물', '조개'), '조개 못 먹어요').cannot, ['갑각류']);
  assert.deepEqual([f({ diet: { kind: '할랄', words: '무슬림' } }, '저는 무슬림이에요').diet, f({ diet: { kind: '할랄', words: '무슬림' } }, '저는 무슬림이에요').recheck], [null, ['no']]);
  assert.equal(f({ diet: { kind: '채식(베지테리언)', words: '全素' } }, '我吃全素').diet, '비건');
  const j = f(c('other', 'Jewish'), 'My husband is Jewish'); assert.deepEqual([j.cannotOther, j.recheck], [[], ['no']]);
  assert.deepEqual(check(raw(), '회 빼고 다 좋아요', T).recheck, ['no']);
  assert.deepEqual(f({ eatsAll: true, ...c('other', 'お酒は飲めません') }, 'お酒は飲めませんが食べ物は大丈夫です').cannotOther, []);
});
