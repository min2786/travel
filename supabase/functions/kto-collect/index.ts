// 관광공사 공공데이터(TourAPI) 자동 수집 (민 2026-12-17).
// 10분마다 pg_cron 이 불러요. 하루 한도(서비스마다 900건) 안에서 도시 순서대로 이어 받아요:
//   목록(list) → 고르기(pick, 이름난 곳 먼저 + 종류 돌아가며) → 상세(detail, 바뀐 것만) → 묶기(build) → 완료(done, 7일 뒤 다시 목록)
// 결과는 kto_city.data (PC 도구의 kto.json 과 같은 모양). places 표에는 쓰지 않아요.
// 키는 admin_secret 'kto_key' (관리 페이지에서 대표가 넣어요). 부르는 쪽은 admin_secret 'kto_cron' 열쇠가 있어야 해요.
//
// 중문(간체 ChsService2 · 번체 ChtService2) 추가 (민 2026-12-17, 배포된 v1 위에 더함):
//   목록을 일·영·한 다음에 간체·번체로 받고, 고른 곳마다 같은 곳의 중문판을 이어 붙여요 (괄호 속 한국어 이름 → 가까운 같은 종류).
//   키가 중문 서비스에 등록되지 않았으면 중문만 건너뛰고 일·영·한 수집은 그대로 가요.
//   중문 상세가 한도로 다 못 받아도 묶기는 하고, 남은 건 다음 날 이어 받아요.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const API_BASE = 'https://apis.data.go.kr/B551011';
const SERVICES: Record<string, string> = { ja: 'JpnService2', en: 'EngService2', ko: 'KorService2', 'zh-Hans': 'ChsService2', 'zh-Hant': 'ChtService2' };
const ZH = ['zh-Hans', 'zh-Hant'];
const LANGS = ['ja', 'en', 'ko', ...ZH];
const DAY_CAP = 900; // 하루 1,000건 중 900건만 (PC 도구용으로 100건 남겨요)
const RUN_CALLS = 70; // 한 번 불릴 때 최대 호출
const RUN_MS = 110_000;
const RELIST_DAYS = 7;
const SAME_PLACE_M = 120;
// lDongSignguCd 는 시군구 3자리(경주 130)예요. 5자리(47130)를 넣으면 결과가 0건이에요.
const CITIES: Record<string, { regn: string; signgu?: string; name: Record<string, string> }> = {
  seoul: { regn: '11', name: { ko: '서울', ja: 'ソウル', en: 'Seoul' } },
  busan: { regn: '26', name: { ko: '부산', ja: '釜山', en: 'Busan' } },
  daegu: { regn: '27', name: { ko: '대구', ja: '大邱', en: 'Daegu' } },
  daejeon: { regn: '30', name: { ko: '대전', ja: '大田', en: 'Daejeon' } },
  gyeongju: { regn: '47', signgu: '130', name: { ko: '경주', ja: '慶州', en: 'Gyeongju' } },
  // 아래 두 곳은 kto_city.max = 0 이라 목록만 받아요 (상세는 받지 않음, 민 2026-12-25)
  jeju: { regn: '50', name: { ko: '제주', ja: '済州', en: 'Jeju' } },
  gyeonggi: { regn: '41', name: { ko: '경기', ja: '京畿', en: 'Gyeonggi' } },
};
type T = { key: string; ko: number; foreign: number; kind: string };
const TYPES: T[] = [
  { key: 'sight', ko: 12, foreign: 76, kind: 'must' },
  { key: 'culture', ko: 14, foreign: 78, kind: 'must' },
  { key: 'food', ko: 39, foreign: 82, kind: 'eat' },
  { key: 'shop', ko: 38, foreign: 79, kind: 'shop' },
];
const CAFE_WORDS = [/카페|커피|찻집|다방|베이커리|디저트/, /カフェ|コーヒー|珈琲|茶房|ベーカリー/i, /cafe|café|coffee|tea ?house|bakery|dessert/i, /咖啡|茶馆|茶館|烘焙|甜品|甜點/];
const FAMOUS: Record<string, string[]> = {"seoul":["경복궁","창덕궁","창경궁","덕수궁","종묘","경희궁","북촌한옥마을","서촌","인사동","인사동 쌈지길","쌈지길","익선동","익선동 한옥거리","삼청동","남산서울타워","N서울타워","YTN서울타워","남산공원","남산골한옥마을","명동","명동거리","명동성당","명동대성당","청계천","광화문광장","청와대","서울광장","동대문디자인플라자","DDP","낙산공원","이화마을","서울숲","성수동","홍대","홍대거리","연남동","경의선숲길","이태원","여의도한강공원","반포한강공원","뚝섬한강공원","서울로7017","롯데월드타워","서울스카이","롯데월드","롯데월드 어드벤처","석촌호수","봉은사","코엑스","별마당 도서관","가로수길","하늘공원","월드컵공원","63스퀘어","63빌딩","북한산국립공원","북악스카이웨이","국립중앙박물관","국립민속박물관","국립고궁박물관","국립현대미술관 서울","리움미술관","전쟁기념관","서대문형무소역사관","서울역사박물관","대한민국역사박물관","세종문화회관","예술의전당","광장시장","남대문시장","동대문시장","통인시장","망원시장","경동시장","노량진수산시장","가락시장","방산시장","더현대 서울","스타필드 코엑스몰","신세계백화점 본점","롯데백화점 본점","현대백화점 압구정본점","고속터미널 지하상가","올리브영 명동 플래그십","토속촌삼계탕","토속촌","명동교자","명동교자 본점","진옥화할매원조닭한마리","런던베이글뮤지엄","어니언 안국"],"busan":["해운대해수욕장","광안리해수욕장","광안대교","감천문화마을","해동용궁사","태종대","자갈치시장","부산 자갈치시장","국제시장","부평깡통시장","BIFF광장","용두산공원","부산타워","흰여울문화마을","해운대 블루라인파크","송도해수욕장","송도해상케이블카","오륙도","이기대","동백섬","누리마루 APEC하우스","더베이101","신세계 센텀시티","영화의전당","부산시립미술관","범어사","광복로","서면","전포카페거리","해리단길"],"daegu":["김광석다시그리기길","서문시장","동성로","이월드","83타워","앞산공원","수성못","근대골목","청라언덕","계산성당","대구근대역사관","팔공산","동화사","약령시","대구약령시","방천시장","칠성시장","국립대구박물관","대구미술관","디아크"],"daejeon":["성심당","성심당 본점","한밭수목원","엑스포과학공원","대전엑스포과학공원","한빛탑","국립중앙과학관","대전시립미술관","이응노미술관","유성온천","계족산","장태산자연휴양림","대청호","소제동","으능정이 문화의거리","중앙시장","대전 중앙시장","뿌리공원","오월드"],"gyeongju":["불국사","석굴암","대릉원","첨성대","동궁과 월지","월정교","교촌마을","경주 교촌마을","황리단길","국립경주박물관","보문관광단지","양동마을","경주 양동마을","분황사","황룡사지","오릉","계림","경주월드","문무대왕릉","감은사지","골굴사"]};

/* ---------- 작은 도구 ---------- */
function plain(s: unknown): string | null {
  if (s == null) return null;
  const t = String(s).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return t || null;
}
function meters(a: any, b: any) {
  if (![a?.lat, a?.lng, b?.lat, b?.lng].every((x) => typeof x === 'number' && !Number.isNaN(x))) return Infinity;
  const R = 6371000, r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const num = (x: unknown) => (x == null || x === '' ? null : Number(x));
const pt = (it: any) => ({ lat: num(it.mapy), lng: num(it.mapx) });
const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const now = () => new Date().toISOString();
const typeOf = (k: string) => TYPES.find((t) => t.key === k)!;
const typeId = (t: T, lang: string) => (lang === 'ko' ? t.ko : t.foreign);
const areaParams = (c: { regn: string; signgu?: string }) => ({ lDongRegnCd: c.regn, ...(c.signgu ? { lDongSignguCd: c.signgu } : {}) });
const itemsOf = (j: any): any[] => { const it = j?.response?.body?.items?.item; return Array.isArray(it) ? it : it ? [it] : []; };
const byLang = <V,>(f: () => V) => Object.fromEntries(LANGS.map((l) => [l, f()])) as Record<string, V>;

/* ---------- 부르기 (한도) ---------- */
class Stop extends Error {}
let KEY = '';
let calls = 0;
let started = Date.now();
let full = new Set<string>();
let nokey = new Set<string>(); // 키가 등록되지 않은 중문 서비스 (이번 차례는 건너뛰어요)
const budgetLeft = () => calls < RUN_CALLS && Date.now() - started < RUN_MS;

async function api(lang: string, op: string, params: Record<string, unknown>) {
  const svc = SERVICES[lang];
  if (nokey.has(svc)) throw new Stop(`${svc} 키가 등록되지 않았어요`);
  if (full.has(svc)) throw new Stop(`${svc} 오늘 한도를 다 썼어요`);
  if (!budgetLeft()) throw new Stop('이번 차례 몫을 다 썼어요');
  const { data: ok } = await db.rpc('kto_use', { p_service: svc, p_cap: DAY_CAP });
  if (!ok) { full.add(svc); throw new Stop(`${svc} 오늘 한도를 다 썼어요`); }
  calls++;
  const q: Record<string, string> = { serviceKey: KEY, MobileOS: 'ETC', MobileApp: 'michikusa', _type: 'json' };
  for (const [k, v] of Object.entries(params)) q[k] = String(v);
  const url = `${API_BASE}/${svc}/${op}?` + new URLSearchParams(q);
  let text = '';
  for (let t = 0; t < 3; t++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); text = await r.text(); break; }
    catch (e) { if (t === 2) throw new Error(`${svc}/${op} 연결 실패: ${(e as Error).message}`); await new Promise((r) => setTimeout(r, 1500 * (t + 1))); }
  }
  let j: any;
  try { j = JSON.parse(text); } catch {
    const msg = text.match(/<returnAuthMsg>([^<]+)/)?.[1] ?? text.match(/<resultMsg>([^<]+)/)?.[1] ?? text.slice(0, 160);
    if (/LIMITED_NUMBER|EXCEEDS/.test(msg)) { await db.rpc('kto_full', { p_service: svc, p_cap: DAY_CAP }); full.add(svc); throw new Stop(`${svc} 공공데이터 쪽 하루 한도가 찼어요`); }
    if (/SERVICE_KEY|NOT_REGISTERED|UNREGISTERED/.test(msg)) {
      if (ZH.includes(lang)) { nokey.add(svc); await log(null, `중문 건너뜀: ${svc} 서비스에 키가 등록되지 않았어요 (${msg})`); throw new Stop(`${svc} 키가 등록되지 않았어요`); }
      throw new Stop(`키 오류: ${svc} 서비스에 키가 등록되지 않았거나 틀렸어요 (${msg})`);
    }
    throw new Error(`${svc}/${op} 응답 오류: ${msg}`);
  }
  const code = j?.response?.header?.resultCode;
  if (code && code !== '0000') throw new Error(`${svc}/${op} 오류 ${code}: ${j.response.header.resultMsg}`);
  return j;
}
const zhSkip = (e: unknown, lang: string) => e instanceof Stop && ZH.includes(lang) && nokey.has(SERVICES[lang]);

/* ---------- 상세 ---------- */
const INTRO_KEYS = /time|rest|fee|menu|parking|infocenter|age|reservation|chk|scale|spend/i;
function pickIntro(it: any) {
  if (!it) return null;
  const o: Record<string, string> = {};
  for (const [k, v] of Object.entries(it)) {
    if (k === 'contentid' || k === 'contenttypeid') continue;
    if (INTRO_KEYS.test(k)) { const p = plain(v); if (p) o[k] = p; }
  }
  return Object.keys(o).length ? o : null;
}
async function detail(lang: string, it: any) {
  const c = itemsOf(await api(lang, 'detailCommon2', { contentId: it.contentid }))[0] ?? {};
  const i = itemsOf(await api(lang, 'detailIntro2', { contentId: it.contentid, contentTypeId: it.contenttypeid }))[0];
  return { overview: plain(c.overview), homepage: plain(c.homepage), tel: plain(c.tel ?? it.tel), intro: pickIntro(i) };
}

/* ---------- 도시 한 곳 ---------- */
async function saveCity(city: string, patch: Record<string, unknown>) {
  await db.from('kto_city').update({ ...patch, updated_at: now() }).eq('city', city);
}
async function listRows(city: string) {
  const out: any[] = [];
  // 고르기에 쓰는 칸(이름·좌표·사진·번호)만 꺼내요: 서울처럼 3만 건이면 통째로 읽는 것만으로 CPU 한도에 걸려요
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('kto_list').select('lang,content_id,type,title:item->>title,mapx:item->>mapx,mapy:item->>mapy,firstimage:item->>firstimage,contentid:item->>contentid').eq('city', city).order('lang').order('content_id').range(from, from + 999);
    if (error) throw new Error('목록 읽기 실패: ' + error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// 1. 목록: 언어 × 종류 × 쪽 (중문은 일·영·한 다음, 키가 없으면 건너뛰어요)
async function stepList(c: any) {
  const city = CITIES[c.city];
  let { li = 0, ti = 0, page = 1 } = c.cursor ?? {};
  let n = 0;
  try {
    while (li < LANGS.length) {
      const lang = LANGS[li], t = TYPES[ti];
      let j: any;
      try { j = await api(lang, 'areaBasedList2', { ...areaParams(city), contentTypeId: typeId(t, lang), arrange: 'C', numOfRows: 100, pageNo: page }); }
      catch (e) { if (zhSkip(e, lang)) { li++; ti = 0; page = 1; c.cursor = { li, ti, page }; continue; } throw e; }
      const items = itemsOf(j);
      if (items.length) {
        const rows = items.map((it) => ({ lang, content_id: String(it.contentid), city: c.city, type: t.key, item: it, listed_at: now() }));
        const { error } = await db.from('kto_list').upsert(rows);
        if (error) throw new Error('목록 저장 실패: ' + error.message);
        n += items.length;
      }
      const total = Number(j?.response?.body?.totalCount ?? 0);
      if (!items.length || page * 100 >= total || page >= 60) { page = 1; ti++; if (ti >= TYPES.length) { ti = 0; li++; } }
      else page++;
      c.cursor = { li, ti, page };
    }
  } finally {
    await saveCity(c.city, { cursor: c.cursor });
    if (n) await log(c.city, `목록 ${n}건 받음`);
  }
  // 다 받았으면 목록에서 내려간 곳을 지우고 고르기로
  await db.from('kto_list').delete().eq('city', c.city).lt('listed_at', c.list_started_at);
  c.phase = 'pick';
  await saveCity(c.city, { phase: 'pick', cursor: {}, list_done_at: now() });
}

// 2. 고르기 (PC 도구 collect.mjs 와 같은 규칙)
async function stepPick(c: any) {
  const rows = await listRows(c.city);
  const lists: Record<string, any[]> = byLang(() => [] as any[]);
  for (const r of rows) lists[r.lang]?.push({ title: r.title, mapx: r.mapx, mapy: r.mapy, firstimage: r.firstimage, contentid: r.contentid, _type: typeOf(r.type) });
  // CPU 시간 제한(WORKER_RESOURCE_LIMIT) 때문에: 이름 계산은 같은 글자면 한 번만, 거리는 위·경도 차가 크면 삼각함수 없이 건너뜀
  const keyCache = new Map<string, string>(), koCache = new Map<string, string | null>();
  const keyName = (x: unknown) => {
    const k = String(x ?? '');
    let v = keyCache.get(k);
    if (v === undefined) { v = (plain(k) ?? '').replace(/[(（][^)）]*[)）]|\[[^\]]*\]/g, '').replace(/\s+/g, '').toLowerCase(); keyCache.set(k, v); }
    return v;
  };
  const koName = (t: unknown) => {
    const k = String(t ?? '');
    let v = koCache.get(k);
    if (v === undefined) { const ms = [...k.matchAll(/[(（]([^()（）]*[가-힣][^()（）]*)[)）]/g)]; v = ms.length ? keyName(ms.at(-1)![1]) : null; koCache.set(k, v); }
    return v;
  };
  const mfast = (a: any, b: any) => {
    if (typeof a?.lat === 'number' && typeof b?.lat === 'number' && (Math.abs(a.lat - b.lat) > 0.05 || Math.abs(a.lng - b.lng) > 0.05)) return Infinity;
    return meters(a, b);
  };
  // 서울처럼 목록이 크면 전부 비교하다 한도에 걸려요: 종류 + 0.05° 칸으로 나눠 둘레 9칸만 비교해요 (좌표 없는 곳은 어차피 짝이 안 돼요)
  const cell = (v: number) => Math.floor(v / 0.002); // 0.002° ≈ 180~220m ≥ 같은 곳 기준(120m)
  const grids = new Map<any[], Map<string, any[]>>();
  const gridOf = (pool: any[]) => {
    let g = grids.get(pool);
    if (!g) {
      g = new Map();
      pool.forEach((o, i) => {
        o._i = i;
        const p = pt(o);
        if (typeof p.lat !== 'number' || typeof p.lng !== 'number' || Number.isNaN(p.lat) || Number.isNaN(p.lng)) return;
        const k = `${o._type.key}|${cell(p.lat)}|${cell(p.lng)}`;
        const a = g!.get(k); if (a) a.push(o); else g!.set(k, [o]);
      });
      grids.set(pool, g);
    }
    return g;
  };
  const around = (pool: any[], it: any, typeKey: string): any[] => {
    const p = pt(it);
    if (typeof p.lat !== 'number' || typeof p.lng !== 'number' || Number.isNaN(p.lat) || Number.isNaN(p.lng)) return [];
    const g = gridOf(pool), cy = cell(p.lat), cx = cell(p.lng), out: any[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = g.get(`${typeKey}|${cy + dy}|${cx + dx}`); if (a) out.push(...a); }
    return out.sort((a, b) => a._i - b._i);
  };
  // 같은 이름 찾기용 색인 (이름이 같으면 2km 안에서 첫 번째): 풀 순서 그대로
  const nameIdx = new Map<any[], Map<string, any[]>>();
  const byName = (store: Map<any[], Map<string, any[]>>, pool: any[], fn: (t: unknown) => string | null) => {
    let m = store.get(pool);
    if (!m) {
      m = new Map();
      for (const o of pool) { const k = fn(o.title); if (!k) continue; const a = m.get(k); if (a) a.push(o); else m.set(k, [o]); }
      store.set(pool, m);
    }
    return m;
  };
  const koIdx = new Map<any[], Map<string, any[]>>();
  const near = (it: any, pool: any[]) => {
    const kn = pool === lists.ko ? koName(it.title) : null;
    if (kn) {
      const hit = (byName(nameIdx, pool, keyName).get(kn) ?? []).find((o) => !o._used && o._type.key === it._type.key && mfast(pt(it), pt(o)) <= 2000);
      if (hit) { hit._used = true; return hit; }
    }
    let best: any = null, bd = Infinity;
    for (const o of around(pool, it, it._type.key)) {
      if (o._type.key !== it._type.key || o._used) continue;
      if (kn && pool === lists.ko && !keyName(o.title).includes(kn) && !kn.includes(keyName(o.title))) continue;
      const d = mfast(pt(it), pt(o));
      if (d < bd) [best, bd] = [o, d];
    }
    if (best && bd <= SAME_PLACE_M) { best._used = true; return best; }
    return null;
  };
  const nearEn = (ja: any) => {
    const kn = koName(ja.title);
    if (kn) {
      const hit = (byName(koIdx, lists.en, koName).get(kn) ?? []).find((o) => !o._used && o._type.key === ja._type.key && mfast(pt(ja), pt(o)) <= 2000);
      if (hit) { hit._used = true; return hit; }
      let best: any = null, bd = Infinity;
      for (const o of around(lists.en, ja, ja._type.key)) {
        if (o._type.key !== ja._type.key || o._used) continue;
        const on = koName(o.title);
        if (on && on !== kn) continue;
        const d = mfast(pt(ja), pt(o));
        if (d < bd) [best, bd] = [o, d];
      }
      if (best && bd <= SAME_PLACE_M) { best._used = true; return best; }
      return null;
    }
    return near(ja, lists.en);
  };
  type G = { type: T; ja: any; en: any; ko: any; [zh: string]: any };
  const groups: G[] = lists.ja.map((ja) => ({ type: ja._type, ja, en: nearEn(ja), ko: near(ja, lists.ko) }));
  for (const en of lists.en.filter((x) => !x._used)) groups.push({ type: en._type, ja: null, en, ko: near(en, lists.ko) });
  const langs = (g: G) => +!!g.ja + +!!g.en + +!!g.ko;
  const base = (g: G) => g.ja ?? g.en ?? g.ko;
  groups.sort((a, b) => (+!!b.ja - +!!a.ja) || (langs(b) - langs(a)) || (+!!base(b).firstimage - +!!base(a).firstimage));

  const normCache = new Map<string, string>();
  const norm = (x: unknown) => {
    const k = String(x ?? '');
    let v = normCache.get(k);
    if (v === undefined) { v = (plain(k) ?? '').replace(/[\[(（【][^\])）】]*[\])）】]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase(); normCache.set(k, v); }
    return v;
  };
  const { data: snap } = await db.from('places').select('name,kind').eq('region', c.city).in('kind', ['must', 'eat', 'cafe', 'shop']);
  const wanted = [...new Set([...(FAMOUS[c.city] ?? []), ...(snap ?? []).map((p: any) => p.name?.ko)].filter(Boolean).map(norm))].filter(Boolean);
  const nameHit = (g: G) => {
    const titles = (['ko', 'en', 'ja'] as const).map((l) => g[l]?.title).filter(Boolean);
    for (const t of [...titles]) for (const m of String(t).matchAll(/[(（]([^)）]*[가-힣][^)）]*)[)）]/g)) titles.push(m[1]);
    const ns = titles.map(norm);
    return wanted.find((w) => ns.some((n) => n === w || (w.length >= 4 && n.startsWith(w + ' '))));
  };
  const found = new Set<string>();
  const famous: G[] = [];
  for (const g of groups) { const w = nameHit(g); if (w && !found.has(w)) { found.add(w); famous.push(g); } }
  const titleHit = (it: any, w: string) => { const n = norm(it.title); return n === w || (w.length >= 4 && n.startsWith(w + ' ')); };
  for (const w of wanted) {
    if (found.has(w)) continue;
    for (const lang of ['ko', 'ja', 'en'] as const) {
      const it = lists[lang].find((x) => titleHit(x, w));
      if (!it) continue;
      let g = groups.find((x) => x[lang] === it);
      if (!g && lang === 'ko') {
        let bd = Infinity;
        for (const x of groups) {
          if (x.type.key !== it._type.key || famous.includes(x)) continue;
          const b = x.ja ?? x.en;
          if (!b) continue;
          const d = mfast(pt(b), pt(it));
          if (d <= SAME_PLACE_M && d < bd) [g, bd] = [x, d];
        }
        if (g) g.ko = it;
      }
      if (!g) { g = { type: it._type, ja: null, en: null, ko: null, [lang]: it } as G; groups.push(g); }
      if (!famous.includes(g)) famous.push(g);
      found.add(w);
      break;
    }
  }
  const max = c.max ?? 150;
  const rest = groups.filter((g) => !famous.includes(g));
  const byType = TYPES.map((t) => rest.filter((g) => g.type.key === t.key));
  const picked = famous.slice(0, max);
  for (let i = 0; picked.length < max && byType.some((b) => i < b.length); i++)
    for (const b of byType) if (i < b.length && picked.length < max) picked.push(b[i]);
  // 중문판 잇기: 고른 곳마다 같은 곳의 간체 · 번체판을 찾아요.
  // 한국어 이름(한국어판 이름, 또는 일·영 이름 괄호 속)이 같은 곳(2km 안) → 없으면 가까운 같은 종류(괄호 속 한국어 이름이 다르면 잇지 않아요)
  for (const zl of ZH) {
    const pool = lists[zl] ?? [];
    if (!pool.length) continue;
    for (const g of picked) {
      const b = base(g);
      const kn = (g.ko ? keyName(g.ko.title) : null) || koName(g.ja?.title) || koName(g.en?.title);
      let hit: any = kn ? (byName(koIdx, pool, koName).get(kn) ?? []).find((o) => !o._used && o._type.key === g.type.key && mfast(pt(b), pt(o)) <= 2000) : null;
      if (!hit) {
        let bd = Infinity;
        for (const o of around(pool, b, g.type.key)) {
          if (o._used || o._type.key !== g.type.key) continue;
          const on = koName(o.title);
          if (kn && on && on !== kn) continue;
          const d = mfast(pt(b), pt(o));
          if (d < bd) [hit, bd] = [o, d];
        }
        if (bd > SAME_PLACE_M) hit = null;
      }
      if (hit) { hit._used = true; g[zl] = hit; }
    }
  }
  const out = picked.map((g) => ({ type: g.type.key, ids: Object.fromEntries(LANGS.filter((l) => (g as any)[l]).map((l) => [l, String((g as any)[l].contentid)])) }));
  c.phase = 'detail';
  c.picked = out;
  c.famous = { found: [...found], missing: wanted.filter((w) => !found.has(w)) };
  await saveCity(c.city, { phase: 'detail', picked: out, picked_at: now(), data: { ...(c.data ?? {}), famous_pending: c.famous } });
  const zhN = ZH.map((l) => `${l} ${picked.filter((g) => g[l]).length}`).join(' · ');
  await log(c.city, `${groups.length}곳 중 ${out.length}곳 고름 (이름난 곳 ${famous.length}곳, 중문판 ${zhN})`);
}

// 3. 상세: 없거나 목록의 고친 날짜가 바뀐 것만
async function itemsFor(city: string, picked: any[]) {
  const ids: Record<string, string[]> = byLang(() => [] as string[]);
  for (const g of picked) for (const l of LANGS) if (g.ids[l]) ids[l].push(g.ids[l]);
  const items: Record<string, any> = {}, dets: Record<string, any> = {};
  for (const l of LANGS) for (let i = 0; i < ids[l].length; i += 200) {
    const part = ids[l].slice(i, i + 200);
    const [a, b] = await Promise.all([
      db.from('kto_list').select('content_id,item').eq('lang', l).in('content_id', part),
      db.from('kto_detail').select('content_id,modified,data,fetched_at').eq('lang', l).in('content_id', part),
    ]);
    for (const r of a.data ?? []) items[l + ':' + r.content_id] = r.item;
    for (const r of b.data ?? []) dets[l + ':' + r.content_id] = r;
  }
  return { items, dets };
}
// 상세를 받을지 정하는 데 필요한 칸만 읽어요 (본문은 묶을 때만 itemsFor 로 읽어요)
async function needFor(picked: any[]) {
  const ids: Record<string, string[]> = byLang(() => [] as string[]);
  for (const g of picked) for (const l of LANGS) if (g.ids[l]) ids[l].push(g.ids[l]);
  const items: Record<string, any> = {}, dets: Record<string, any> = {};
  for (const l of LANGS) for (let i = 0; i < ids[l].length; i += 200) {
    const part = ids[l].slice(i, i + 200);
    const [a, b] = await Promise.all([
      db.from('kto_list').select('content_id,contentid:item->>contentid,contenttypeid:item->>contenttypeid,modifiedtime:item->>modifiedtime,tel:item->>tel').eq('lang', l).in('content_id', part),
      db.from('kto_detail').select('content_id,modified').eq('lang', l).in('content_id', part).not('data', 'is', null),
    ]);
    if (a.error || b.error) throw new Error('상세 읽기 실패: ' + (a.error ?? b.error)!.message);
    for (const r of (a.data ?? []) as any[]) items[l + ':' + r.content_id] = r;
    for (const r of (b.data ?? []) as any[]) dets[l + ':' + r.content_id] = r;
  }
  return { items, dets };
}
async function stepDetail(c: any) {
  const { items, dets } = await needFor(c.picked ?? []);
  let n = 0, skipped = false, zhLeft = 0;
  try {
    for (const g of c.picked ?? []) for (const l of LANGS) {
      const id = g.ids[l];
      if (!id) continue;
      const it = items[l + ':' + id];
      if (!it) continue;
      const d = dets[l + ':' + id];
      if (d && d.modified === String(it.modifiedtime ?? '')) continue;
      const zh = ZH.includes(l);
      if (nokey.has(SERVICES[l])) continue;
      if (full.has(SERVICES[l])) { if (zh) zhLeft++; else skipped = true; continue; }
      let data;
      try { data = await detail(l, it); }
      catch (e) {
        if (zhSkip(e, l)) continue;
        if (e instanceof Stop && full.has(SERVICES[l])) { if (zh) zhLeft++; else skipped = true; continue; }
        throw e;
      }
      const { error } = await db.from('kto_detail').upsert({ lang: l, content_id: id, modified: String(it.modifiedtime ?? ''), data, fetched_at: now() });
      if (error) throw new Error('상세 저장 실패: ' + error.message);
      n++;
    }
  } finally {
    if (n) await log(c.city, `상세 ${n}건 받음`);
  }
  if (skipped) throw new Stop('한도가 찬 언어가 있어 상세를 다 받지 못했어요. 내일 이어 받아요');
  // 중문 상세만 한도로 남았으면 묶기는 하고 (중문 이름 · 주소는 목록에 있어요), 남은 중문 상세는 다음 목록 때 받아요
  if (zhLeft) await log(c.city, `중문 상세 ${zhLeft}건은 한도로 못 받아서 다음에 받아요`);
  c.phase = 'build';
  await saveCity(c.city, { phase: 'build' });
}

// 4. 묶기: kto.json 모양으로
async function stepBuild(c: any) {
  const { items, dets } = await itemsFor(c.city, c.picked ?? []);
  const places = [];
  for (const g of c.picked ?? []) {
    const it: Record<string, any> = {}, d: Record<string, any> = {};
    for (const l of LANGS) if (g.ids[l] && items[l + ':' + g.ids[l]]) { it[l] = items[l + ':' + g.ids[l]]; d[l] = dets[l + ':' + g.ids[l]]?.data ?? null; }
    const ls = LANGS.filter((l) => it[l]);
    if (!ls.filter((l) => !ZH.includes(l)).length) continue;
    const t = typeOf(g.type);
    const b = it.ja ?? it.en ?? it.ko;
    const titleAll = ls.map((l) => it[l].title).join(' ');
    const kind = t.kind === 'eat' && CAFE_WORDS.some((r) => r.test(titleAll)) ? 'cafe' : t.kind;
    const by = (f: (l: string) => unknown) => Object.fromEntries(ls.map((l) => [l, f(l)]).filter(([, v]) => v != null && v !== ''));
    places.push({
      type: t.key, kind,
      ids: by((l) => it[l].contentid), typeIds: by((l) => it[l].contenttypeid),
      title: by((l) => plain(it[l].title)),
      addr: by((l) => plain([it[l].addr1, it[l].addr2].filter(Boolean).join(' '))),
      ...pt(b),
      tel: d.ko?.tel ?? d.ja?.tel ?? d.en?.tel ?? null,
      homepage: d.ko?.homepage ?? d.ja?.homepage ?? d.en?.homepage ?? null,
      overview: by((l) => d[l]?.overview), intro: by((l) => d[l]?.intro),
      image: b.firstimage ? { url: b.firstimage, cpyrht: b.cpyrhtDivCd ?? null } : null,
      lcls: [b.lclsSystm1, b.lclsSystm2, b.lclsSystm3].filter(Boolean),
      modified: by((l) => it[l].modifiedtime),
    });
  }
  const famous = c.famous ?? c.data?.famous_pending ?? c.data?.famous ?? null;
  const data = { city: c.city, fetched: kstDay(), services: SERVICES, famous, places };
  c.phase = 'done';
  await saveCity(c.city, { phase: 'done', data, built_at: now(), next_list_at: new Date(Date.now() + RELIST_DAYS * 86400e3).toISOString(), note: null });
  await log(c.city, `${places.length}곳 묶음 완료`);
}

async function log(city: string | null, msg: string) {
  await db.from('kto_log').insert({ city, msg, calls });
}

async function runCity(c: any) {
  if (c.phase === 'done') {
    if (c.next_list_at && new Date(c.next_list_at) > new Date()) return;
    c.phase = 'list'; c.cursor = {}; c.list_started_at = now();
    await saveCity(c.city, { phase: 'list', cursor: {}, list_started_at: c.list_started_at });
  }
  if (c.phase === 'list') {
    if (!c.list_started_at) { c.list_started_at = now(); await saveCity(c.city, { list_started_at: c.list_started_at }); }
    await stepList(c);
  }
  if (c.phase === 'pick') await stepPick(c);
  if (c.phase === 'detail') await stepDetail(c);
  if (c.phase === 'build') await stepBuild(c);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('POST only', { status: 405 });
  const { data: sec } = await db.from('admin_secret').select('k,v').in('k', ['kto_cron', 'kto_key']);
  const S = Object.fromEntries((sec ?? []).map((r: any) => [r.k, r.v]));
  const tok = req.headers.get('x-kto-token') ?? '';
  if (!S.kto_cron || tok !== S.kto_cron) return new Response('forbidden', { status: 403 });
  const body = await req.json().catch(() => ({}));
  calls = 0; started = Date.now(); full = new Set<string>(); nokey = new Set<string>();
  KEY = String(S.kto_key ?? '').trim();
  if (!KEY) return Response.json({ ok: false, reason: 'no_key' });
  if (/%[0-9A-Fa-f]{2}/.test(KEY)) KEY = decodeURIComponent(KEY);
  const { data: locked } = await db.rpc('kto_try_lock', { p_sec: 150 });
  if (!locked) return Response.json({ ok: false, reason: 'busy' });
  const done: string[] = [];
  let stop = '';
  try {
    // 먼저 가벼운 칸만 읽어요. 할 일이 있는 도시만 통째로 읽어요 (전에는 10분마다 다섯 도시 묶음 2.6MB 를 다 읽어서 전송량 한도를 넘겼어요, 2026-12-25)
    let q = db.from('kto_city').select('city,phase,next_list_at,wait:cursor->>wait').eq('enabled', true).order('ord');
    if (body.city) q = q.eq('city', String(body.city));
    const { data: cities } = await q;
    for (const light of (cities ?? []) as any[]) {
      if (!CITIES[light.city]) continue;
      if (light.phase === 'done' && light.next_list_at && new Date(light.next_list_at) > new Date()) { done.push(light.city); continue; }
      if (light.wait === kstDay()) { stop = '오늘 한도를 다 써서 내일 이어 받아요'; break; }
      const { data: c, error: ce } = await db.from('kto_city').select('*').eq('city', light.city).maybeSingle();
      if (ce || !c) { stop = '도시 읽기 실패: ' + (ce?.message ?? light.city); break; }
      try {
        await runCity(c);
        if (c.phase === 'done') done.push(c.city);
        else break;
      } catch (e) {
        if (e instanceof Stop) {
          stop = e.message;
          if (/키 오류/.test(stop)) await saveCity(c.city, { note: stop });
          // 하루 한도가 찼으면 오늘은 다시 읽지 않게 날짜를 적어 둬요 (cursor 의 나머지는 이어 받을 자리라 그대로 둬요)
          else if (/한도/.test(stop)) await saveCity(c.city, { cursor: { ...(c.cursor ?? {}), wait: kstDay() } });
          break;
        }
        const m = (e as Error).message;
        await saveCity(c.city, { note: m.slice(0, 300) });
        await log(c.city, '멈춤: ' + m.slice(0, 300));
        stop = m;
        break;
      }
    }
    if (stop && (calls || /키 오류/.test(stop)) && !/이번 차례 몫/.test(stop)) await log(null, `멈춤 (${stop})`);
    // 기록은 최근 500줄만
    const { data: last } = await db.from('kto_log').select('id').order('id', { ascending: false }).range(500, 500);
    if (last?.[0]) await db.from('kto_log').delete().lte('id', last[0].id);
  } finally {
    await db.rpc('kto_unlock');
  }
  return Response.json({ ok: true, calls, done, stop: stop || null });
});
