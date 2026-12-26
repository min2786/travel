/**
 * 여행 날짜 근처 축제 (공공데이터 전국문화축제표준데이터, 무료). 민 2026-12-19: 인기 표시 ④.
 * 입력 { from: 'YYYY-MM-DD', to: 'YYYY-MM-DD', cities: ['seoul', 'daegu', ...] }
 * 출력 { ok, festivals: [{ id, city, name, start, end, place?, addr?, host?, desc?, url?, lat?, lng? }] }
 *   - 지자체가 연 1회 올리는 자료라 도시·달마다 편차가 커요. 맞는 축제가 없으면 festivals 는 빈 배열 (화면은 아무것도 안 보여 줘요).
 *   - 좌표가 없는 행이 많아서 도시는 주소(도로명·지번)와 기관명 글자로 맞춰요.
 *   - 결과는 6시간 캐시 (데이터가 하루 단위로도 안 바뀌어요). 결과 원문을 DB 에 저장하지 않아요.
 * 키: DATA_GO_KR_KEY (공공데이터포털). 공개 함수 (verify_jwt = false), 로그인 없이 둘러보기에서도 써요.
 * 출처 표시: 「出典：公共データ（文化祭り標準データ）」 (앱 화면 맨 아래 + 설정 > 정보 출처)
 */
const RAW = Deno.env.get('DATA_GO_KR_KEY') ?? '';
const KEY = RAW.includes('%') ? decodeURIComponent(RAW) : RAW;
const URL_BASE = 'https://api.data.go.kr/openapi/tn_pubr_public_cltur_fstvl_api';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** 도시 id → 주소·기관명에 들어 있어야 하는 글자 (하나라도) */
const CITY_WORDS: Record<string, string[]> = {
  seoul: ['서울'],
  daegu: ['대구'],
  busan: ['부산'],
  gyeongju: ['경주'],
  jeju: ['제주'],
  // '경기장'에 걸리지 않게 도 이름을 다 적어요
  gyeonggi: ['경기도'],
  daejeon: ['대전'],
};

type Row = Record<string, unknown>;
export type Fest = {
  id: string;
  city: string;
  name: string;
  start: string;
  end: string;
  place?: string;
  addr?: string;
  host?: string;
  desc?: string;
  url?: string;
  lat?: number;
  lng?: number;
};

const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const ymd = (v: unknown) => {
  const m = /^(\d{4})[-./]?(\d{2})[-./]?(\d{2})/.exec(str(v));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
};
const num = (v: unknown) => {
  const n = Number(str(v));
  return Number.isFinite(n) && n !== 0 ? n : undefined;
};

let cache: { t: number; rows: Row[] } | null = null;
async function allRows(): Promise<Row[]> {
  if (cache && Date.now() - cache.t < 6 * 3600_000) return cache.rows;
  const rows: Row[] = [];
  for (let page = 1; page <= 8; page++) {
    const q = new URLSearchParams({ serviceKey: KEY, pageNo: String(page), numOfRows: '1000', type: 'json' });
    const r = await fetch(`${URL_BASE}?${q}`, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(`festival api ${r.status}`);
    const d = await r.json();
    const body = d?.body ?? d?.response?.body; // 실제 응답은 { header, body } (response 껍데기 없음)
    let items = body?.items;
    if (items && !Array.isArray(items)) items = items.item ?? [];
    rows.push(...((items ?? []) as Row[]));
    const total = Number(body?.totalCount ?? 0);
    if (!items?.length || rows.length >= total) break;
  }
  if (rows.length) cache = { t: Date.now(), rows };
  return rows;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (!KEY) return json({ ok: false, error: 'DATA_GO_KR_KEY not set', festivals: [] });
    const b = await req.json().catch(() => ({}));
    const from = ymd(b.from);
    const to = ymd(b.to) || from;
    const cities: string[] = Array.isArray(b.cities) ? b.cities.map(String).filter((c: string) => CITY_WORDS[c]) : [];
    if (!from || !cities.length) return json({ ok: false, error: 'from, cities required', festivals: [] }, 400);

    const rows = await allRows();
    const out: Fest[] = [];
    for (const r of rows) {
      const name = str(r.fstvlNm);
      const start = ymd(r.fstvlStartDate);
      const end = ymd(r.fstvlEndDate) || start;
      if (!name || !start || end < from || start > to) continue; // 여행 기간과 안 겹치면 제외
      const addr = str(r.rdnmadr) || str(r.lnmadr);
      const hay = `${addr} ${str(r.insttNm)} ${str(r.opar)}`;
      const city = cities.find((c) => CITY_WORDS[c].some((w) => hay.includes(w)));
      if (!city) continue;
      const url = str(r.homepageUrl);
      out.push({
        id: `${city}:${name}:${start}`,
        city,
        name,
        start,
        end,
        place: str(r.opar) || undefined,
        addr: addr || undefined,
        host: str(r.mnnstNm) || str(r.auspcInsttNm) || undefined,
        desc: str(r.fstvlCo).slice(0, 200) || undefined,
        url: /^https?:\/\//i.test(url) ? url : undefined,
        lat: num(r.latitude),
        lng: num(r.longitude),
      });
    }
    // 같은 축제가 두 번 올라온 경우 하나로, 시작일 순
    const seen = new Set<string>();
    const festivals = out
      .filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)))
      .sort((a, b) => a.start.localeCompare(b.start))
      .slice(0, 30);
    return json({ ok: true, festivals });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: String((e as Error)?.message ?? e), festivals: [] });
  }
});
