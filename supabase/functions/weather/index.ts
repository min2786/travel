/**
 * 날씨·미세먼지 (공공데이터, 무료). 민 2026-12-20.
 * 입력 { city: 'seoul'|'daegu'|'busan'|'gyeongju'|'daejeon' }
 * 출력 { ok, days: [{ date:'YYYY-MM-DD', tmin?, tmax?, pop?, sky?: 1|3|4, pty?: 0~4 }], air?: { pm10?, pm25?, time? } }
 *   - 날씨: 기상청_단기예보 조회서비스 (공공누리 제1유형, 출처 표시). 오늘부터 약 3일.
 *   - 미세먼지: 에어코리아 시도별 실시간 측정 (제3유형, 변경금지 → 측정소 원값의 평균만 내고 등급은 앱이 환경부 기준표로 표시).
 *   - 결과는 30분 캐시, DB에 저장하지 않아요. 공개 함수 (verify_jwt = false).
 * 키: DATA_GO_KR_KEY.
 * 출처 표시: 「出典：気象庁(韓国)・韓国環境公団」
 */
const RAW = Deno.env.get('DATA_GO_KR_KEY') ?? '';
const KEY = RAW.includes('%') ? decodeURIComponent(RAW) : RAW;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const CITY: Record<string, { nx: number; ny: number; sido: string }> = {
  seoul: { nx: 60, ny: 127, sido: '서울' },
  daegu: { nx: 89, ny: 90, sido: '대구' },
  busan: { nx: 98, ny: 76, sido: '부산' },
  gyeongju: { nx: 100, ny: 91, sido: '경북' },
  daejeon: { nx: 67, ny: 100, sido: '대전' },
};

const kst = () => new Date(Date.now() + 9 * 3600_000);
const p2 = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}`;

/** 가장 최근 발표 시각 (02·05·08·11·14·17·20·23시, 발표 후 10분 뒤부터 조회) */
function baseTime() {
  const now = kst();
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes() - 10;
  const slots = [2, 5, 8, 11, 14, 17, 20, 23];
  let day = new Date(now.getTime());
  let h = -1;
  for (const s of slots) if (mins >= s * 60) h = s;
  if (h < 0) {
    day = new Date(now.getTime() - 24 * 3600_000);
    h = 23;
  }
  return { date: ymd(day), time: `${p2(h)}00` };
}

async function getJson(url: string) {
  const r = await fetch(url);
  const t = await r.text();
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

type Day = { date: string; tmin?: number; tmax?: number; pop?: number; sky?: number; pty?: number };

async function forecast(nx: number, ny: number): Promise<Day[]> {
  const b = baseTime();
  const u =
    `https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst?serviceKey=${encodeURIComponent(KEY)}` +
    `&pageNo=1&numOfRows=1000&dataType=JSON&base_date=${b.date}&base_time=${b.time}&nx=${nx}&ny=${ny}`;
  const j = await getJson(u);
  const items = j?.response?.body?.items?.item;
  if (!Array.isArray(items)) return [];
  const byDate = new Map<string, Day & { skyN: Record<string, number> }>();
  for (const it of items) {
    const d = String(it.fcstDate);
    const date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    const o = byDate.get(date) ?? { date, skyN: {} };
    const v = Number(it.fcstValue);
    const hour = Number(String(it.fcstTime).slice(0, 2));
    switch (it.category) {
      case 'TMN': o.tmin = v; break;
      case 'TMX': o.tmax = v; break;
      case 'POP': o.pop = Math.max(o.pop ?? 0, v); break;
      case 'PTY': if (v > 0 && hour >= 7 && hour <= 22) o.pty = Math.max(o.pty ?? 0, v); break;
      case 'SKY': if (hour >= 7 && hour <= 22) o.skyN[v] = (o.skyN[v] ?? 0) + 1; break;
    }
    byDate.set(date, o);
  }
  // TMN/TMX 가 없는 날은 시간별 기온(TMP)의 최소·최대로 대신
  const tmps = new Map<string, number[]>();
  for (const it of items) {
    if (it.category !== 'TMP') continue;
    const d = String(it.fcstDate);
    const date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    tmps.set(date, [...(tmps.get(date) ?? []), Number(it.fcstValue)]);
  }
  return [...byDate.values()]
    .sort((a, b2) => a.date.localeCompare(b2.date))
    .map((o) => {
      const t = tmps.get(o.date) ?? [];
      const sky = Object.entries(o.skyN).sort((a, c) => c[1] - a[1])[0];
      return {
        date: o.date,
        tmin: o.tmin ?? (t.length ? Math.min(...t) : undefined),
        tmax: o.tmax ?? (t.length ? Math.max(...t) : undefined),
        pop: o.pop,
        sky: sky ? Number(sky[0]) : undefined,
        pty: o.pty ?? 0,
      } as Day;
    });
}

async function air(sido: string) {
  const u =
    `https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty?serviceKey=${encodeURIComponent(KEY)}` +
    `&returnType=json&numOfRows=100&pageNo=1&sidoName=${encodeURIComponent(sido)}&ver=1.0`;
  const j = await getJson(u);
  const items = j?.response?.body?.items;
  if (!Array.isArray(items)) return undefined;
  const avg = (k: string) => {
    const v = items.map((i: any) => Number(i[k])).filter((n: number) => Number.isFinite(n) && n >= 0);
    return v.length ? Math.round(v.reduce((a: number, b: number) => a + b, 0) / v.length) : undefined;
  };
  return { pm10: avg('pm10Value'), pm25: avg('pm25Value'), time: items[0]?.dataTime as string | undefined };
}

const cache = new Map<string, { t: number; body: unknown }>();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { city } = await req.json().catch(() => ({}));
    const c = CITY[String(city)];
    if (!c) return json({ ok: false, error: 'unknown city' }, 400);
    if (!KEY) return json({ ok: false, error: 'no key' }, 500);
    const hit = cache.get(city);
    if (hit && Date.now() - hit.t < 30 * 60_000) return json(hit.body);
    const [days, a] = await Promise.all([forecast(c.nx, c.ny).catch(() => []), air(c.sido).catch(() => undefined)]);
    const body = { ok: true, days, air: a };
    if (days.length || a) cache.set(city, { t: Date.now(), body });
    return json(body);
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
});
