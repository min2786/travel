/**
 * 날짜별 붐빔 예측 (한국관광공사 관광지별 집중률 방문자 예측, 공공데이터포털, 무료). 민 2026-12-20 인기 표시 ①.
 * 입력 { city: 'seoul', names: ['경복궁', ...] (한국어 이름, 최대 12) }
 * 출력 { ok, items: [{ name, rates: { 'YYYY-MM-DD': 0~100 } }] }   (이름이 안 맞는 곳은 빠져요)
 *   - 원천: TatsCnctrRateService/tatsCnctrRatedList (구별 호출, 오늘부터 30일 예측). 지금은 서울만 (관광지 이름 맞추기를 서울에서 검증함).
 *   - 6시간 캐시(메모리), DB 에 저장하지 않아요. 공개 함수 (verify_jwt = false), 로그인 없이 둘러보기에서도 써요.
 * 키: DATA_GO_KR_KEY.  출처 표시: 「出典：韓国観光公社（観光地集中率予測）」
 */
import { matchName } from '../_shared/crowdMatch.ts';

const RAW = Deno.env.get('DATA_GO_KR_KEY') ?? '';
const KEY = RAW.includes('%') ? decodeURIComponent(RAW) : RAW;
const URL_BASE = 'https://apis.data.go.kr/B551011/TatsCnctrRateService/tatsCnctrRatedList';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** 도시 → { areaCd, 구 코드들 } (서울 25구) */
const CITY: Record<string, { area: string; gu: string[] }> = {
  seoul: {
    area: '11',
    gu: ['11110', '11140', '11170', '11200', '11215', '11230', '11260', '11290', '11305', '11320', '11350', '11380', '11410', '11440', '11470', '11500', '11530', '11545', '11560', '11590', '11620', '11650', '11680', '11710', '11740'],
  },
};

type Table = Map<string, Record<string, number>>; // 관광지 이름 → 날짜 → 집중률
const cache = new Map<string, { t: number; table: Table }>();

const ymd = (v: unknown) => {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(v ?? '').trim());
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
};

async function loadGu(area: string, gu: string, table: Table) {
  const q = new URLSearchParams({
    serviceKey: KEY,
    MobileOS: 'ETC',
    MobileApp: 'michikusa',
    _type: 'json',
    numOfRows: '1000',
    pageNo: '1',
    areaCd: area,
    signguCd: gu,
  });
  const r = await fetch(`${URL_BASE}?${q}`, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`crowd api ${r.status}`);
  const d = await r.json();
  const body = d?.response?.body ?? d?.body;
  let items = body?.items?.item ?? body?.items;
  if (items && !Array.isArray(items)) items = [items];
  for (const it of (items ?? []) as Record<string, unknown>[]) {
    const name = String(it.tAtsNm ?? '').trim();
    const date = ymd(it.baseYmd);
    const rate = Number(it.cnctrRate);
    if (!name || !date || !Number.isFinite(rate)) continue;
    const row = table.get(name) ?? {};
    row[date] = Math.round(rate * 10) / 10;
    table.set(name, row);
  }
}

async function loadCity(city: string): Promise<Table> {
  const hit = cache.get(city);
  if (hit && Date.now() - hit.t < 6 * 3600_000) return hit.table;
  const c = CITY[city];
  const table: Table = new Map();
  const failed: string[] = [];
  // 구별 호출을 5개씩 나눠서 (공공데이터 서버에 부담 안 주게)
  for (let i = 0; i < c.gu.length; i += 5) {
    await Promise.all(
      c.gu.slice(i, i + 5).map((g) =>
        loadGu(c.area, g, table).catch((e) => {
          failed.push(g);
          console.error(g, e);
        }),
      ),
    );
  }
  if (table.size && !failed.length) cache.set(city, { t: Date.now(), table });
  return table;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (!KEY) return json({ ok: false, error: 'DATA_GO_KR_KEY not set', items: [] });
    const b = await req.json().catch(() => ({}));
    const city = String(b.city ?? '');
    const names: string[] = Array.isArray(b.names) ? b.names.map(String).filter(Boolean).slice(0, 12) : [];
    if (!CITY[city] || !names.length) return json({ ok: true, items: [] }); // 지원 안 하는 도시는 조용히 빈 결과
    const table = await loadCity(city);
    const pool = [...table.keys()];
    const items: { name: string; rates: Record<string, number> }[] = [];
    for (const name of names) {
      const hit = matchName(name, pool);
      if (hit) items.push({ name, rates: table.get(hit)! });
    }
    return json({ ok: true, items });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: String((e as Error)?.message ?? e), items: [] });
  }
});
