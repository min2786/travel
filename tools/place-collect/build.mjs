#!/usr/bin/env node
/**
 * 서버에 넣을 결과를 만들어요. 서버에는 아무것도 쓰지 않아요.
 *   node build.mjs busan
 * 읽는 것: data/places.snapshot.json · out/<도시>/kto.json · out/<도시>/match.json · fill/<도시>.json
 * 만드는 것:
 *   out/<도시>/rows.json   바뀐 뒤의 장소 전체 모습
 *   out/<도시>/upsert.sql  서버에 넣을 SQL 미리보기 (실행은 사용자가 예라고 한 뒤에만)
 *   out/<도시>/report.md   무엇이 바뀌는지 한국어 정리
 */
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { CITIES, STAMP_COLOR } from './config.mjs';
import { LANGS, LOC_FIELDS, getPath, setPath } from './fields.mjs';
import { argv, readJson, today, writeJson, writeText } from './lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const key = argv(process.argv.slice(2))._[0];
const city = CITIES[key];
if (!city) {
  console.error('쓰는 법: node build.mjs <도시>');
  process.exit(1);
}
const chk = spawnSync(process.execPath, [`${HERE}check-fill.mjs`, key], { stdio: 'inherit' });
if (chk.status !== 0) process.exit(1);

const snapshot = readJson(`${HERE}data/places.snapshot.json`, []);
const kto = readJson(`${HERE}out/${key}/kto.json`, { places: [], fetched: null });
const match = readJson(`${HERE}out/${key}/match.json`, { linked: [], new: [], unsure: [] });
const fill = readJson(`${HERE}fill/${key}.json`, { places: {} });
const at = fill.at ?? today();
const byKto = new Map(kto.places.map((k) => [JSON.stringify(k.ids), k]));
const clone = (x) => JSON.parse(JSON.stringify(x));

const rows = [];
const changes = [];
function apply(row, f, isNew) {
  const filled = [];
  for (const [field, path] of Object.entries(LOC_FIELDS)) {
    if (!f[field]) continue;
    const cur = getPath(row, path) ?? {};
    const next = { ...cur };
    for (const l of LANGS) {
      if (!f[field][l]) continue;
      // 기존 글은 덮지 않아요 (사람이 쓴 글이 이겨요). 새 장소만 전부 받아요.
      if (!isNew && cur[l]) continue;
      next[l] = f[field][l];
      filled.push(`${field}.${l}`);
    }
    setPath(row, path, next);
  }
  if (f.tags && !(row.detail.tags?.length)) {
    row.detail.tags = f.tags;
    // 앱은 지금 detail.near.tags 를 읽어요. near 가 있는 곳은 같이 넣어요.
    if (row.detail.near && !row.detail.near.tags) row.detail.near.tags = f.tags;
    filled.push('tags');
  }
  if (f.art && !row.detail.content?.art) {
    setPath(row, ['detail', 'content', 'art'], f.art);
    filled.push('art');
  }
  if (filled.length) row.detail.fill = { by: fill.by ?? 'claude', at, fields: [...new Set([...(row.detail.fill?.fields ?? []), ...filled])] };
  return filled;
}
function ktoMeta(ids) {
  const k = byKto.get(JSON.stringify(ids));
  if (!k) return null;
  return { ids: k.ids, typeIds: k.typeIds, modified: k.modified, checked: kto.fetched?.slice(0, 10) ?? at, images: k.image?.url ? [{ url: k.image.url, cpyrht: k.image.cpyrht ?? null }] : [] };
}

// 기존 장소
for (const p of snapshot.filter((p) => p.region === key)) {
  const row = clone(p);
  row.detail ??= {};
  const l = match.linked.find((x) => x.id === p.id);
  const meta = l ? ktoMeta(l.kto) : null;
  if (meta) row.detail.kto = meta;
  const filled = apply(row, fill.places?.[p.id] ?? {}, false);
  if (filled.length || meta) changes.push({ id: p.id, isNew: false, filled, kto: !!meta, base: p.updated_at });
  rows.push(row);
}
// 새 장소
for (const n of match.new) {
  const f = fill.places?.[n.id];
  if (!f) continue; // 채우지 않은 새 후보는 넣지 않아요
  const k = byKto.get(JSON.stringify(n.kto));
  const kind = f.kind ?? n.kind;
  const row = {
    id: n.id,
    region: key,
    kind,
    name: {},
    lat: k.lat,
    lng: k.lng,
    hours: f.hours_struct ?? null,
    detail: {
      addr: k.addr?.ko ?? k.addr?.en ?? k.addr?.ja ?? null,
      info: {},
      content: { stampColor: STAMP_COLOR[kind] ?? null },
      src: { checked: at, sources: LANGS.filter((l) => k.ids[l]).map((l) => ({ url: `kto:${l}:${k.ids[l]}`, field: 'info' })), unverified: ['hours', 'price'] },
      kto: ktoMeta(n.kto),
    },
  };
  const filled = apply(row, f, true);
  changes.push({ id: n.id, isNew: true, filled, kto: true });
  rows.push(row);
}

/* ---------- SQL 미리보기 ---------- */
const q = (v) => (v == null ? 'null' : `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`);
const s = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const sql = [
  `-- ${city.name.ko} 장소 반영 미리보기 (${at}). 아직 실행하지 않았어요.`,
  `-- 기존 장소는 스냅숏을 뜬 뒤 서버에서 바뀌지 않았을 때만 바뀌어요 (updated_at 비교).`,
  'begin;',
];
for (const c of changes) {
  const r = rows.find((x) => x.id === c.id);
  if (c.isNew)
    sql.push(
      `insert into places (id, region, kind, name, lat, lng, hours, detail, updated_at) values (${s(r.id)}, ${s(r.region)}, ${s(r.kind)}, ${q(r.name)}, ${r.lat ?? 'null'}, ${r.lng ?? 'null'}, ${q(r.hours)}, ${q(r.detail)}, now()) on conflict (id) do nothing;`,
    );
  else sql.push(`update places set name = ${q(r.name)}, detail = ${q(r.detail)}, updated_at = now() where id = ${s(r.id)} and updated_at = ${s(c.base)};`);
}
sql.push('commit;', '');

/* ---------- 보고서 ---------- */
const lines = [
  `# ${city.name.ko} 장소 정리 (${at})`,
  '',
  `- 기존 장소 ${rows.length - changes.filter((c) => c.isNew).length}곳 중 ${changes.filter((c) => !c.isNew && c.filled.length).length}곳에 빈칸을 채웠어요.`,
  `- 공공데이터와 이어진 곳 ${match.linked.length}곳 · 새로 넣을 곳 ${changes.filter((c) => c.isNew).length}곳 · 확인이 필요한 곳 ${match.unsure.length}곳`,
  `- 공공데이터 받은 날: ${kto.fetched ?? '아직 없음 (기존 장소만 정리)'}`,
  '',
  '| 장소 | 이름 (en) | 태그 | 채운 칸 |',
  '|---|---|---|---|',
];
for (const c of changes) {
  const r = rows.find((x) => x.id === c.id);
  lines.push(`| ${r.name.ko ?? r.name.ja} ${c.isNew ? '(새로)' : ''} | ${r.name.en ?? ''} | ${(r.detail.tags ?? []).join(', ')} | ${c.filled.join(', ')} |`);
}
if (match.unsure.length) {
  lines.push('', '## 같은 곳인지 확인이 필요해요', '');
  for (const u of match.unsure) lines.push(`- ${u.title?.ko ?? u.title?.ja ?? u.title?.en} ↔ ${u.maybe} (${u.meters}m, 이름 비슷함 ${u.nameSim})`);
}
lines.push('', '## 영어 글 미리보기', '');
for (const c of changes) {
  const r = rows.find((x) => x.id === c.id);
  lines.push(`- **${r.name.en}**: ${r.detail.info?.desc?.en ?? ''} / ${r.detail.content?.note?.en ?? ''} / 스탬프 "${r.detail.content?.stamp?.en ?? ''}"`);
}
lines.push('', '태그와 영어 글은 Claude 가 쓴 것이라 detail.fill 에 표시해 두었어요. 기존 일본어 · 한국어 글은 바꾸지 않았어요.', '');

writeJson(`${HERE}out/${key}/rows.json`, rows);
writeText(`${HERE}out/${key}/upsert.sql`, sql.join('\n'));
writeText(`${HERE}out/${key}/report.md`, lines.join('\n'));
console.log(`바뀌는 곳 ${changes.length} → out/${key}/rows.json, upsert.sql, report.md (서버에는 쓰지 않았어요)`);
