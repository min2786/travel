#!/usr/bin/env node
/**
 * 채우기 파일(fill/<도시>.json) 검사.
 *   node check-fill.mjs busan
 * 막는 것: 모르는 태그 · 모르는 그림 · 빠진 언어 · 너무 긴 글 · 링크/전화번호 · 바뀐 숫자(가격 · 시간)
 */
import { fileURLToPath } from 'node:url';
import { ARTS, CITIES, PLACE_TAGS } from './config.mjs';
import { LANGS, LOC_FIELDS, MAX_LEN, getPath } from './fields.mjs';
import { argv, readJson } from './lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const key = argv(process.argv.slice(2))._[0];
if (!CITIES[key]) {
  console.error('쓰는 법: node check-fill.mjs <도시>');
  process.exit(1);
}
export function checkFill(key) {
  const fill = readJson(`${HERE}fill/${key}.json`, null);
  if (!fill) return { errors: [`fill/${key}.json 이 없어요`], warns: [] };
  const snap = new Map(readJson(`${HERE}data/places.snapshot.json`, []).map((p) => [p.id, p]));
  const match = readJson(`${HERE}out/${key}/match.json`, { new: [] });
  const newIds = new Set(match.new.map((n) => n.id));
  const errors = [];
  const warns = [];
  // 시각(9:00)과 금액(12,000)만 비교해요. 월 같은 작은 숫자는 말로 바꿔도 돼요.
  const digits = (s) => (String(s ?? '').match(/\d{1,2}:\d{2}|\d{1,3}(?:,\d{3})+|\d{4,}/g) ?? []).map((x) => x.replace(/^0(\d:)/, '$1')).join(',');
  for (const [id, f] of Object.entries(fill.places ?? {})) {
    const row = snap.get(id);
    if (!row && !newIds.has(id)) errors.push(`${id}: 서버에도 새 후보에도 없는 장소`);
    if (row && row.region !== key) errors.push(`${id}: ${key} 장소가 아니에요`);
    for (const [field, path] of Object.entries(LOC_FIELDS)) {
      const v = f[field];
      if (v == null) continue;
      const cur = row ? getPath(row, path) : null;
      for (const l of LANGS) {
        const s = v[l] ?? cur?.[l];
        if (!s) {
          if (cur || !row) errors.push(`${id}.${field}: ${l} 가 비어 있어요`);
          continue;
        }
        if (s.length > MAX_LEN[field]) warns.push(`${id}.${field}.${l}: ${s.length}자 (권장 ${MAX_LEN[field]}자 이하)`);
        if (/https?:|www\.|@|\b0\d{1,2}-\d{3,4}-\d{4}\b/.test(s)) errors.push(`${id}.${field}.${l}: 링크·메일·전화번호는 넣지 않아요`);
      }
      // 시간 · 가격은 번역해도 숫자가 같아야 해요
      if ((field === 'hours' || field === 'price') && v.en) {
        const ref = digits(v.ko ?? cur?.ko);
        if (ref && digits(v.en) !== ref) errors.push(`${id}.${field}: 영어 숫자(${digits(v.en)})가 한국어(${ref})와 달라요`);
      }
    }
    if (f.tags != null) {
      if (!Array.isArray(f.tags) || !f.tags.length) errors.push(`${id}.tags: 하나 이상이어야 해요`);
      for (const t of f.tags ?? []) if (!PLACE_TAGS.includes(t)) errors.push(`${id}.tags: 모르는 태그 ${t}`);
      if (f.tags?.includes('indoor') && f.tags?.includes('outdoor')) warns.push(`${id}.tags: 실내와 야외가 같이 있어요`);
    }
    if (f.art != null && !ARTS.includes(f.art)) errors.push(`${id}.art: 모르는 그림 ${f.art}`);
  }
  // 채울 칸이 남았는지
  const todo = readJson(`${HERE}out/${key}/todo.json`, []);
  for (const t of todo) {
    const f = fill.places?.[t.id] ?? {};
    const left = t.miss.filter((m) => {
      const [field, l] = m.split('.');
      if (field === 'hours_struct') return false;
      if (!l) return f[field] == null;
      return !f[field]?.[l];
    });
    if (left.length) warns.push(`${t.id}: 아직 빈칸 ${left.join(', ')}`);
  }
  return { errors, warns };
}

const { errors, warns } = checkFill(key);
for (const w of warns) console.log('  주의 ' + w);
for (const e of errors) console.log('  오류 ' + e);
console.log(errors.length ? `오류 ${errors.length}개 · 고쳐야 build 할 수 있어요` : `통과 (주의 ${warns.length}개)`);
process.exit(errors.length ? 1 : 0);
