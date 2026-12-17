#!/usr/bin/env node
/**
 * 받은 공공데이터(out/<도시>/kto.json)를 지금 서버 장소(data/places.snapshot.json)와 맞춰요.
 *   node match.mjs busan
 * 결과:
 *   out/<도시>/match.json   기존 장소와 이어진 곳 · 새로 넣을 후보 · 애매한 곳
 *   out/<도시>/todo.json    채워야 할 칸 목록 (번역 · 소개 · 태그) — 이걸 보고 fill/<도시>.json 을 써요
 * kto.json 이 없으면 기존 장소만 보고 빈칸(영어 · 태그) 목록을 만들어요.
 */
import { fileURLToPath } from 'node:url';
import { CITIES, SAME_PLACE_M } from './config.mjs';
import { argv, meters, nameSim, readJson, writeJson } from './lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const args = argv(process.argv.slice(2));
const key = args._[0];
const city = CITIES[key];
if (!city) {
  console.error(`쓰는 법: node match.mjs <도시>  (${Object.keys(CITIES).join(', ')})`);
  process.exit(1);
}
const snapshot = readJson(args.snapshot ?? `${HERE}data/places.snapshot.json`, []);
const existing = snapshot.filter((p) => p.region === key);
const kto = readJson(`${HERE}out/${key}/kto.json`, { places: [] });

const L = ['ja', 'en', 'ko'];
const has = (loc, l) => !!(loc && typeof loc[l] === 'string' && loc[l].trim());

/* ---------- 1. 기존 장소와 잇기 ---------- */
const linked = [];
const fresh = [];
const unsure = [];
const taken = new Set();
for (const k of kto.places) {
  let best = null;
  for (const p of existing) {
    if (taken.has(p.id)) continue;
    const d = meters(k, p);
    const sim = Math.max(...L.flatMap((a) => ['ja', 'ko'].map((b) => nameSim(k.title?.[a], p.name?.[b]))));
    // 좌표가 아주 가깝거나, 가깝고 이름도 비슷하면 같은 곳
    const score = d <= 40 ? 1 : d <= SAME_PLACE_M ? sim : d === Infinity ? sim * 0.8 : 0;
    if (!best || score > best.score) best = { p, d, sim, score };
  }
  if (best && best.score >= 0.55) {
    taken.add(best.p.id);
    linked.push({ id: best.p.id, kto: k.ids, meters: Math.round(best.d), nameSim: +best.sim.toFixed(2) });
  } else if (best && best.score >= 0.3) unsure.push({ kto: k.ids, title: k.title, maybe: best.p.id, meters: Math.round(best.d), nameSim: +best.sim.toFixed(2) });
  else fresh.push(k);
}

/* ---------- 2. 새 후보 id ---------- */
const used = new Set(snapshot.map((p) => p.id));
const slug = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .split('-')
    .slice(0, 3)
    .join('-');
const newRows = fresh.map((k) => {
  let id = `${city.prefix}-${slug(k.title?.en) || 'kto' + (k.ids.ja ?? k.ids.en ?? k.ids.ko)}`;
  while (used.has(id)) id += '-2';
  used.add(id);
  return { id, kto: k.ids, kind: k.kind, type: k.type, title: k.title };
});

/* ---------- 3. 채울 칸 ---------- */
const byKto = new Map(kto.places.map((k) => [JSON.stringify(k.ids), k]));
function need(row, k) {
  const d = row?.detail ?? {};
  const miss = [];
  const loc = (path, v) => L.filter((l) => !has(v, l)).forEach((l) => miss.push(`${path}.${l}`));
  loc('name', row?.name ?? k?.title);
  loc('desc', d.info?.desc);
  loc('note', d.content?.note);
  loc('stamp', d.content?.stamp);
  loc('where', d.info?.where);
  if (d.info?.hours || k?.intro) loc('hours', d.info?.hours);
  if (d.info?.price) loc('price', d.info?.price);
  if (!Array.isArray(d.tags) || !d.tags.length) miss.push('tags');
  if (!d.content?.art) miss.push('art');
  if (!row?.hours && k?.intro) miss.push('hours_struct');
  return miss;
}
const todo = [];
for (const p of existing) {
  const l = linked.find((x) => x.id === p.id);
  const k = l ? byKto.get(JSON.stringify(l.kto)) : null;
  const miss = need(p, k);
  if (miss.length)
    todo.push({
      id: p.id,
      kind: p.kind,
      now: { name: p.name, desc: p.detail?.info?.desc, note: p.detail?.content?.note, stamp: p.detail?.content?.stamp, where: p.detail?.info?.where, hours: p.detail?.info?.hours, price: p.detail?.info?.price, addr: p.detail?.addr },
      official: k ? { title: k.title, overview: k.overview, intro: k.intro } : null,
      miss,
    });
}
for (const n of newRows) {
  const k = byKto.get(JSON.stringify(n.kto));
  todo.push({ id: n.id, kind: n.kind, new: true, now: { addr: k.addr }, official: { title: k.title, overview: k.overview, intro: k.intro }, miss: need(null, k) });
}

writeJson(`${HERE}out/${key}/match.json`, { city: key, linked, new: newRows, unsure });
writeJson(`${HERE}out/${key}/todo.json`, todo);
console.log(`기존 장소 ${existing.length}곳 · 공공데이터 ${kto.places.length}곳`);
console.log(`이어짐 ${linked.length} · 새 후보 ${newRows.length} · 애매함 ${unsure.length} · 채울 곳 ${todo.length}`);
console.log(`→ out/${key}/match.json, out/${key}/todo.json`);
