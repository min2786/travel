#!/usr/bin/env node
/**
 * 관광공사 공공데이터(TourAPI) 받기 — 내 컴퓨터에서 돌려요 (Node 18 이상, 설치할 것 없음).
 *
 *   node collect.mjs codes                      도시 코드가 관광공사 코드표와 맞는지 확인
 *   node collect.mjs city busan [--max 80]      부산 장소를 일·영·한 세 언어로 받아 out/busan/kto.json 에 저장
 *   node collect.mjs changes busan --since 20261210   그날 이후 바뀌거나 내려간 장소만 out/busan/changes.json 에
 *
 * 키: 이 폴더의 .env 파일에 KTO_SERVICE_KEY=... 한 줄 (채팅에 붙이지 마세요).
 * 받은 응답은 cache/ 에 남겨서, 다시 돌리면 이미 받은 건 부르지 않아요 (하루 1,000건 한도 아끼기).
 */
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { API_BASE, SERVICES, CITIES, TYPES, DEFAULT_TYPES, CAFE_WORDS, SAME_PLACE_M, FAMOUS } from './config.mjs';
import { argv, meters, plain, readJson, writeJson, today } from './lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const args = argv(process.argv.slice(2));
const [cmd, cityKey] = args._;

/* ---------- 키 ---------- */
function loadKey() {
  let key = process.env.KTO_SERVICE_KEY;
  const envPath = HERE + '.env';
  if (!key && existsSync(envPath)) {
    const m = readFileSync(envPath, 'utf8').match(/^\s*KTO_SERVICE_KEY\s*=\s*"?([^"\r\n]+)"?/m);
    if (m) key = m[1].trim();
  }
  if (!key) {
    console.error('키가 없어요. 이 폴더에 .env 파일을 만들고 KTO_SERVICE_KEY=발급받은키 를 적어 주세요 (.env.example 참고).');
    process.exit(1);
  }
  // 포털의 "인코딩" 키를 넣어도 되게: 한 번 풀어서 씀
  if (/%[0-9A-Fa-f]{2}/.test(key)) key = decodeURIComponent(key);
  return key;
}

/* ---------- 부르기 (캐시 · 한도) ---------- */
let calls = 0;
let cached = 0;
const BUDGET = Number(args.budget ?? 900);
const FRESH = !!args.fresh;
let KEY = null;

async function api(lang, op, params) {
  const svc = SERVICES[lang];
  const q = { MobileOS: 'ETC', MobileApp: 'michikusa', _type: 'json', ...params };
  const id = createHash('sha1').update(svc + op + JSON.stringify(q)).digest('hex').slice(0, 16);
  const cpath = `${HERE}cache/${svc}/${op}-${id}.json`;
  if (!FRESH && existsSync(cpath)) {
    cached++;
    return readJson(cpath);
  }
  if (calls >= BUDGET) throw new Error(`BUDGET: 이번 실행 한도(${BUDGET}건)를 다 썼어요. 내일 다시 돌리면 이어서 받아요.`);
  KEY ??= loadKey();
  const url = `${API_BASE}/${svc}/${op}?` + new URLSearchParams({ serviceKey: KEY, ...q });
  calls++;
  let text;
  for (let t = 0; t < 3; t++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      text = await res.text();
      break;
    } catch (e) {
      if (t === 2) throw new Error(`${svc}/${op} 연결 실패: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1500 * (t + 1)));
    }
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    // 키 오류 등은 JSON 대신 XML 로 와요
    const msg = text.match(/<returnAuthMsg>([^<]+)/)?.[1] ?? text.match(/<resultMsg>([^<]+)/)?.[1] ?? text.slice(0, 200);
    throw new Error(`${svc}/${op} 응답 오류: ${msg}` + (/SERVICE_KEY|NOT_REGISTERED/.test(msg) ? '\n→ 키가 틀렸거나, 이 언어 서비스에 활용신청이 안 됐어요 (일문·영문·국문 각각 신청).' : ''));
  }
  const code = json?.response?.header?.resultCode;
  if (code && code !== '0000') throw new Error(`${svc}/${op} 오류 ${code}: ${json.response.header.resultMsg}`);
  writeJson(cpath, json);
  return json;
}

const itemsOf = (j) => {
  const it = j?.response?.body?.items?.item;
  return Array.isArray(it) ? it : it ? [it] : [];
};

async function listAll(lang, op, params, stop) {
  const out = [];
  for (let page = 1; page < 60; page++) {
    const j = await api(lang, op, { ...params, numOfRows: 100, pageNo: page });
    const items = itemsOf(j);
    out.push(...items);
    const total = Number(j?.response?.body?.totalCount ?? 0);
    if (!items.length || out.length >= total || (stop && stop(items))) break;
  }
  return out;
}

const areaParams = (city) => ({ lDongRegnCd: city.regn, ...(city.signgu ? { lDongSignguCd: city.signgu } : {}) });
const typeId = (t, lang) => (lang === 'ko' ? t.ko : t.foreign);
const num = (x) => (x == null || x === '' ? null : Number(x));
const pt = (it) => ({ lat: num(it.mapy), lng: num(it.mapx) });

/* ---------- 상세 ---------- */
const INTRO_KEYS = /time|rest|fee|menu|parking|infocenter|age|reservation|chk|scale|spend/i;
function pickIntro(it) {
  if (!it) return null;
  const o = {};
  for (const [k, v] of Object.entries(it)) {
    if (k === 'contentid' || k === 'contenttypeid') continue;
    if (INTRO_KEYS.test(k)) {
      const p = plain(v);
      if (p) o[k] = p;
    }
  }
  return Object.keys(o).length ? o : null;
}
async function detail(lang, it) {
  const c = itemsOf(await api(lang, 'detailCommon2', { contentId: it.contentid }))[0] ?? {};
  const i = itemsOf(await api(lang, 'detailIntro2', { contentId: it.contentid, contentTypeId: it.contenttypeid }))[0];
  return { overview: plain(c.overview), homepage: plain(c.homepage), tel: plain(c.tel ?? it.tel), intro: pickIntro(i) };
}

/* ---------- 명령: codes ---------- */
async function codes() {
  const j = await api('ko', 'ldongCode2', { numOfRows: 100, pageNo: 1 });
  const rows = itemsOf(j);
  console.log('시도 법정동 코드 (관광공사):');
  for (const r of rows) console.log(' ', r.code ?? r.lDongRegnCd, r.name ?? r.lDongRegnNm);
  for (const [k, c] of Object.entries(CITIES)) {
    const hit = rows.find((r) => String(r.code ?? r.lDongRegnCd) === c.regn);
    console.log(`${k}: ${c.regn} → ${hit ? hit.name ?? hit.lDongRegnNm : '코드표에 없음 (config.mjs 확인)'}`);
  }
}

/* ---------- 명령: city ---------- */
async function city(key) {
  const c = CITIES[key];
  if (!c) throw new Error(`모르는 도시예요: ${key} (config.mjs 의 CITIES: ${Object.keys(CITIES).join(', ')})`);
  const want = String(args.types ?? DEFAULT_TYPES.join(',')).split(',');
  const types = TYPES.filter((t) => want.includes(t.key));
  const max = Number(args.max ?? 80);
  const koOnly = Number(args['ko-only'] ?? 0);

  // 1. 목록 (언어 × 종류)
  const lists = { ja: [], en: [], ko: [] };
  for (const lang of ['ja', 'en', 'ko'])
    for (const t of types) {
      const items = await listAll(lang, 'areaBasedList2', { ...areaParams(c), contentTypeId: typeId(t, lang), arrange: 'C' });
      for (const it of items) lists[lang].push({ ...it, _type: t });
      console.log(`목록 ${lang} ${t.key}: ${items.length}곳`);
    }

  // 2. 언어끼리 같은 곳 잇기 (좌표 가까움 + 같은 종류)
  // 일본어 · 영어 이름 괄호 안의 한국어 이름 (예: 景福宮（경복궁） → 경복궁)
  const koName = (t) => {
    const ms = [...String(t ?? '').matchAll(/[(（]([^()（）]*[가-힣][^()（）]*)[)）]/g)];
    return ms.length ? keyName(ms.at(-1)[1]) : null;
  };
  const keyName = (x) => plain(String(x ?? '')).replace(/[(（][^)）]*[)）]|\[[^\]]*\]/g, '').replace(/\s+/g, '').toLowerCase();
  const near = (it, pool) => {
    // 1) 한국어 이름이 같은 곳 (같은 종류, 2km 안)
    const kn = pool === lists.ko ? koName(it.title) : null;
    if (kn) {
      const hit = pool.find((o) => !o._used && o._type.key === it._type.key && keyName(o.title) === kn && meters(pt(it), pt(o)) <= 2000);
      if (hit) {
        hit._used = true;
        return hit;
      }
    }
    // 2) 가까운 곳. 한국어 이름을 아는데 다르면 잇지 않아요 (바로 옆 다른 가게 · 시설이 붙지 않게)
    let best = null;
    let bd = Infinity;
    for (const o of pool) {
      if (o._type.key !== it._type.key || o._used) continue;
      if (kn && pool === lists.ko && !keyName(o.title).includes(kn) && !kn.includes(keyName(o.title))) continue;
      const d = meters(pt(it), pt(o));
      if (d < bd) [best, bd] = [o, d];
    }
    if (best && bd <= SAME_PLACE_M) {
      best._used = true;
      return best;
    }
    return null;
  };
  const nearEn = (ja) => {
    const kn = koName(ja.title);
    if (kn) {
      const hit = lists.en.find((o) => !o._used && o._type.key === ja._type.key && koName(o.title) === kn && meters(pt(ja), pt(o)) <= 2000);
      if (hit) {
        hit._used = true;
        return hit;
      }
      // 영어판도 한국어 이름이 있는데 다르면 잇지 않아요
      let best = null;
      let bd = Infinity;
      for (const o of lists.en) {
        if (o._type.key !== ja._type.key || o._used) continue;
        const on = koName(o.title);
        if (on && on !== kn) continue;
        const d = meters(pt(ja), pt(o));
        if (d < bd) [best, bd] = [o, d];
      }
      if (best && bd <= SAME_PLACE_M) {
        best._used = true;
        return best;
      }
      return null;
    }
    return near(ja, lists.en);
  };
  const groups = lists.ja.map((ja) => ({ type: ja._type, ja, en: nearEn(ja), ko: near(ja, lists.ko) }));
  for (const en of lists.en.filter((x) => !x._used)) groups.push({ type: en._type, ja: null, en, ko: near(en, lists.ko) });
  const extra = lists.ko.filter((x) => !x._used && x.firstimage).slice(0, koOnly);
  for (const ko of extra) groups.push({ type: ko._type, ja: null, en: null, ko });

  // 일본어판에 있는 곳 → 사진 있는 곳 → 나머지 순으로 max 곳만 상세를 받아요
  // 세 언어 모두 있는 곳을 먼저 (큰 관광지일 가능성이 높아요)
  const langs = (g) => !!g.ja + !!g.en + !!g.ko;
  groups.sort((a, b) => (!!b.ja - !!a.ja) || (langs(b) - langs(a)) || (!!(b.ja ?? b.en ?? b.ko).firstimage - !!(a.ja ?? a.en ?? a.ko).firstimage));
  // 이름난 곳(config FAMOUS + 서버에 이미 있는 그 도시 장소)을 먼저 골라요
  const norm = (x) => plain(String(x ?? '')).replace(/[\[(（【][^\])）】]*[\])）】]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const snapNames = readJson(`${HERE}data/places.snapshot.json`, [])
    .filter((p) => p.region === key && ['must', 'eat', 'cafe', 'shop'].includes(p.kind))
    .map((p) => p.name?.ko);
  const wanted = [...new Set([...(FAMOUS[key] ?? []), ...snapNames].filter(Boolean).map(norm))];
  const nameHit = (g) => {
    const titles = ['ko', 'en', 'ja'].map((l) => g[l]?.title).filter(Boolean);
    // 일본어 · 영어 이름 괄호 안에 한국어가 있으면 그것도 봐요
    for (const t of [...titles]) for (const m of String(t).matchAll(/[(（]([^)）]*[가-힣][^)）]*)[)）]/g)) titles.push(m[1]);
    const ns = titles.map(norm);
    return wanted.find((w) => ns.some((n) => n === w || (w.length >= 4 && n.startsWith(w + ' '))));
  };
  const found = new Set();
  const famous = [];
  for (const g of groups) {
    const w = nameHit(g);
    if (w && !found.has(w)) {
      found.add(w);
      famous.push(g);
    }
  }
  // 못 찾은 이름은 언어별 목록에서 바로 찾아요 (일본어 · 영어 이름에 한국어가 없고, 한국어판이 근처 다른 곳과 이어진 경우)
  const titleHit = (it, w) => {
    const n = norm(it.title);
    return n === w || (w.length >= 4 && n.startsWith(w + ' '));
  };
  for (const w of wanted) {
    if (found.has(w)) continue;
    for (const lang of ['ko', 'ja', 'en']) {
      const it = lists[lang].find((x) => titleHit(x, w));
      if (!it) continue;
      let g = groups.find((x) => x[lang] === it);
      if (!g && lang === 'ko') {
        // 근처 같은 종류의 일본어 · 영어 묶음에 한국어판이 다른 곳으로 잘못 붙어 있으면 바로잡아요
        let bd = Infinity;
        for (const x of groups) {
          if (x.type.key !== it._type.key || famous.includes(x)) continue;
          const b = x.ja ?? x.en;
          if (!b) continue;
          const d = meters(pt(b), pt(it));
          if (d <= SAME_PLACE_M && d < bd) [g, bd] = [x, d];
        }
        if (g) g.ko = it;
      }
      if (!g) {
        g = { type: it._type, ja: null, en: null, ko: null, [lang]: it };
        groups.push(g);
      }
      if (!famous.includes(g)) famous.push(g);
      found.add(w);
      break;
    }
  }
  console.log(`이름난 곳 ${famous.length}곳 찾음 (목록 ${wanted.length}개 중)`);
  if (wanted.length - found.size) console.log(`못 찾은 이름: ${wanted.filter((w) => !found.has(w)).join(', ')}`);

  // 남은 자리는 종류마다 돌아가며 골라요 (관광지만 max 곳을 다 채우지 않게)
  const rest = groups.filter((g) => !famous.includes(g));
  const byType = types.map((t) => rest.filter((g) => g.type.key === t.key));
  const picked = famous.slice(0, max);
  for (let i = 0; picked.length < max && byType.some((b) => i < b.length); i++)
    for (const b of byType) if (i < b.length && picked.length < max) picked.push(b[i]);
  console.log(`같은 곳 묶음 ${groups.length}개 중 ${picked.length}곳 상세 받기 (일본어판 ${groups.filter((g) => g.ja).length}곳)`);

  // 3. 상세
  const places = [];
  for (const g of picked) {
    const d = {};
    for (const lang of ['ja', 'en', 'ko']) if (g[lang]) d[lang] = await detail(lang, g[lang]);
    const base = g.ja ?? g.en ?? g.ko;
    const titleAll = [g.ja?.title, g.en?.title, g.ko?.title].join(' ');
    const kind = g.type.kind === 'eat' && CAFE_WORDS.some((r) => r.test(titleAll)) ? 'cafe' : g.type.kind;
    const by = (f) => Object.fromEntries(['ja', 'en', 'ko'].filter((l) => g[l] && f(l)).map((l) => [l, f(l)]));
    places.push({
      type: g.type.key,
      kind,
      ids: by((l) => g[l].contentid),
      typeIds: by((l) => g[l].contenttypeid),
      title: by((l) => plain(g[l].title)),
      addr: by((l) => plain([g[l].addr1, g[l].addr2].filter(Boolean).join(' '))),
      ...pt(base),
      tel: d.ko?.tel ?? d.ja?.tel ?? d.en?.tel ?? null,
      homepage: d.ko?.homepage ?? d.ja?.homepage ?? d.en?.homepage ?? null,
      overview: by((l) => d[l]?.overview),
      intro: by((l) => d[l]?.intro),
      image: base.firstimage ? { url: base.firstimage, cpyrht: base.cpyrhtDivCd ?? null } : null,
      lcls: [base.lclsSystm1, base.lclsSystm2, base.lclsSystm3].filter(Boolean),
      modified: by((l) => g[l].modifiedtime),
    });
  }
  const out = `${HERE}out/${key}/kto.json`;
  writeJson(out, { city: key, fetched: today(), services: SERVICES, famous: { found: [...found], missing: wanted.filter((w) => !found.has(w)) }, places });
  console.log(`저장: out/${key}/kto.json (${places.length}곳)`);
}

/* ---------- 명령: changes ---------- */
async function changes(key) {
  const c = CITIES[key];
  if (!c) throw new Error(`모르는 도시예요: ${key}`);
  const since = String(args.since ?? '');
  if (!/^\d{8}$/.test(since)) throw new Error('--since 20261210 처럼 날짜를 주세요');
  const out = [];
  for (const lang of ['ja', 'en', 'ko'])
    for (const t of TYPES.filter((x) => DEFAULT_TYPES.includes(x.key))) {
      const items = await listAll(lang, 'areaBasedSyncList2', { ...areaParams(c), contentTypeId: typeId(t, lang), arrange: 'C' }, (page) =>
        page.some((it) => String(it.modifiedtime ?? '').slice(0, 8) < since),
      );
      for (const it of items.filter((x) => String(x.modifiedtime ?? '').slice(0, 8) >= since))
        out.push({ lang, type: t.key, id: it.contentid, title: plain(it.title), modified: it.modifiedtime, shown: String(it.showflag ?? '1') !== '0', ...pt(it) });
    }
  writeJson(`${HERE}out/${key}/changes.json`, { city: key, since, checked: today(), changes: out });
  console.log(`바뀐 곳 ${out.length}건 (내려간 곳 ${out.filter((x) => !x.shown).length}건) → out/${key}/changes.json`);
}

/* ---------- 실행 ---------- */
try {
  if (cmd === 'codes') await codes();
  else if (cmd === 'city') await city(cityKey);
  else if (cmd === 'changes') await changes(cityKey);
  else {
    console.log('쓰는 법: node collect.mjs codes | city <도시> [--max 80] [--ko-only 20] [--types sight,culture,food,shop] | changes <도시> --since YYYYMMDD');
    process.exit(cmd ? 1 : 0);
  }
} catch (e) {
  console.error('멈췄어요:', e.message);
  process.exitCode = 1;
} finally {
  if (calls || cached) console.log(`API 호출 ${calls}건 (캐시에서 ${cached}건)`);
}
