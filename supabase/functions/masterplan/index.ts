/**
 * 마스터플랜: 여행 조건 → 날마다 일정 (민 2026-12-21, 네이티브 앱은 일정 생성을 서버에서).
 * 입력 (JSON): { days: string[][], dates?: string[] ('MM.DD'), hotels?, fin?, fout?, areas?, taste, excluded?, stayOver?, trace?, swap? }
 *   - src/masterplan 의 MasterInput 과 같은 모양 (장소·규칙 값은 서버가 읽어요).
 * 출력: { plans, content, geo, fallback?, trace?, counts }
 *   - plans: DayPlan[] (src/engine/types.ts) · content: 장소 id → 카드 글 · geo: id → [경도, 위도]
 * 비 오는 날 바꾸기: { days: [그날 도시들], dates: [그날], taste, swap: { stops, used } } 를 보내면 일정을 새로 짜지 않고
 *   그 하루에서 밖에서 보는 곳만 실내로 바꿔 { swap: { air, outside, swaps, legs, walk }, content, geo } 로 줘요 (src/masterplan/rainSwap.ts).
 * 장소는 places 표, 규칙 값은 관리자 사이트에서 공개한 engine_config_live() 를 써요. DB 에 아무것도 쓰지 않아요.
 * 공개 함수 (verify_jwt = false): 로그인 없이 둘러보기에서도 일정을 만들 수 있어야 해요. 외부 유료 API 는 안 불러요.
 * 엔진은 engine.js (scripts/build-masterplan.sh 로 src/masterplan/server.ts 를 묶은 것, 약 700KB).
 * 대시보드에 붙여 넣어 배포할 수 있게 엔진은 공개 저장소의 파일을 주소로 불러와요 (배포할 때 한 번 받아서 묶여요). 옛 파일이 섞이지 않게 커밋을 적어요.
 * 엔진을 고치면: 다시 묶어 main 에 올린 뒤 아래 커밋을 바꿔 이 함수를 다시 배포해야 반영돼요.
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { citiesOf, runMasterplan } from 'https://raw.githubusercontent.com/min2786/travel/7aaa530e00bae37f9da6537b4aa2abf4bf16752b/supabase/functions/masterplan/engine.js';
import { Busy, costOf, makeTurns } from './turn.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const COLS = 'id,kind,name,lat,lng,curators,editor_pick,detail';
const MAX_BODY = 20_000;
const MAX_DAYS = 14;
const MAX_CITIES = 5;
const PAGE = 500;
// 숨긴 곳(detail.hidden)과 앱에서만 보여 주는 곳(detail.plan = false)은 일정을 짤 때 안 읽어요 (장소가 수천 곳이면 서버 계산 한도를 넘어요)
const PLAN_ROWS = 'detail->>hidden.is.null,detail->>hidden.neq.true';

// 장소·규칙 값은 5분 동안 기억해요 (같은 도시 요청이 이어질 때 DB 를 덜 읽어요)
const TTL = 5 * 60 * 1000;
// 다시 읽기에 실패해 지난 값을 쓸 때는 30초 뒤에 다시 읽어 봐요
const RETRY_TTL = 30 * 1000;
const memo = new Map<string, { until: number; value: unknown }>();
const reading = new Map<string, Promise<unknown>>();

/**
 * 기억한 값을 주고, 없거나 오래됐으면 읽어요. 읽는 중에 온 요청은 새로 읽지 않고 같은 읽기를 함께 기다려요
 * (쉬던 함수에 요청이 한꺼번에 오면 저마다 수천 줄을 읽다가 DB 시간 제한에 걸렸어요).
 * 읽지 못하면 지난 값을 쓰고, 지난 값도 없으면 오류를 그대로 내요.
 */
function remember<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() < hit.until) return Promise.resolve(hit.value as T);
  const going = reading.get(key);
  if (going) return going as Promise<T>;
  const p = load()
    .then(
      (value) => {
        memo.set(key, { until: Date.now() + TTL, value });
        return value;
      },
      (e) => {
        if (!hit) throw e;
        console.error(`${key}: 다시 읽지 못해 지난 값을 써요`, e);
        hit.until = Date.now() + RETRY_TTL;
        return hit.value as T;
      },
    )
    .finally(() => reading.delete(key));
  reading.set(key, p);
  return p;
}

/** DB 시간 제한(57014)에 걸리면 잠깐 쉬고 한 번만 더 읽어요 */
async function again<R extends { error: { code?: string } | null }>(ask: () => PromiseLike<R>): Promise<R> {
  const r = await ask();
  if (r.error?.code !== '57014') return r;
  await new Promise((ok) => setTimeout(ok, 500));
  return await ask();
}

// deno-lint-ignore no-explicit-any
async function readPlaces(sb: any, city: string): Promise<unknown[]> {
  // 서버는 한 번에 1,000줄까지만 줘요. 마지막 id 다음부터 이어서 끝까지 읽어요 (앞에서 읽은 줄을 다시 훑지 않게)
  const all: { id: string }[] = [];
  for (;;) {
    const { data, error } = await again<{ data: { id: string }[] | null; error: { code?: string; message: string } | null }>(() => {
      const q = sb.from('places').select(COLS).eq('region', city).or(PLAN_ROWS).is('detail->plan', null);
      return (all.length ? q.gt('id', all[all.length - 1].id) : q).order('id').limit(PAGE);
    });
    if (error) throw new Error(`places ${city}: ${error.message}`);
    all.push(...(data ?? []));
    turns.add((data?.length ?? 0) * ROW_COST);
    if ((data?.length ?? 0) < PAGE) break;
  }
  // 광고를 시험하는 예시 가게(id 가 lp-ad- 로 시작)는 숨겨져 있어서 따로 읽어요. 광고로 뽑힐 때만 엔진이 써요. 못 읽어도 일정은 짜요
  const { data } = await sb.from('places').select(COLS).eq('region', city).eq('detail->>sample', 'true').gte('id', 'lp-ad-').lt('id', 'lp-ad.').limit(50);
  return data?.length ? [...all, ...data] : all;
}

/** 한 대가 맡을 만큼 (밀리초). 1초를 넘게 쓴 대는 새 요청을 안 받고, 2초를 넘으면 끊겨요. 까닭은 turn.ts */
const turns = makeTurns({ base: 120, each: 8, rest: 1000, soft: 1600, hard: 1850 });
/** 장소 한 줄을 읽는 데 드는 밀리초 (넉넉히 잡은 어림) */
const ROW_COST = 0.06;
/** 거쳐 온 대의 이름을 적는 칸 (끝없이 돌지 않게 세고, 되돌아온 것을 알아봐요) · 넘길 수 있는 횟수 · 다시 넘길 때마다 더 쉬는 밀리초 */
const HOP = 'x-masterplan-hop';
const MAX_HOP = 10;
const HOP_REST = 100;
/** 넘기기가 끝내 실패했을 때 처음 받은 대가 다시 넘겨 보기까지 쉬는 밀리초 */
const RETRY_REST = [400, 1200];
const ME = crypto.randomUUID().slice(0, 8);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: 'too large' }, 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: 'bad json' }, 400);
    }
    if (!body || typeof body !== 'object' || !Array.isArray(body.days) || !body.days.length)
      return json({ error: 'days required' }, 400);
    if (body.days.length > MAX_DAYS) return json({ error: 'too many days' }, 400);
    if (!body.taste || typeof body.taste !== 'object') return json({ error: 'taste required' }, 400);
    const cities = citiesOf(body);
    if (!cities.length || cities.length > MAX_CITIES) return json({ error: 'bad cities' }, 400);

    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
    const rows: Record<string, unknown[]> = {};
    await Promise.all(
      cities.map(async (city) => {
        rows[city] = await remember(`places ${city}`, () => readPlaces(sb, city));
      }),
    );
    // 규칙 값을 못 읽으면 지난 값, 그것도 없으면 이번만 기본값으로 짜요
    const live = await remember('engine_config_live', async () => {
      // deno-lint-ignore no-explicit-any
      const { data, error } = await again<any>(() => sb.rpc('engine_config_live'));
      if (error) throw new Error(error.message);
      return data as unknown;
    }).catch((e) => {
      console.error('engine_config_live: 기본값을 써요', e);
      return null;
    });

    // 취향·K-Pick·광고 모듈과 장소 태그는 서버만 읽는 값이에요 (service_role). 못 읽으면 지난 값, 그것도 없으면 이번만 빼고 짜요
    const modules = await remember('engine_modules_live', async () => {
      const own = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
      // deno-lint-ignore no-explicit-any
      const { data, error } = await again<any>(() => own.rpc('engine_modules_live'));
      if (error) throw new Error(error.message);
      return data as unknown;
    }).catch((e) => {
      console.error('engine_modules_live: 취향·광고 없이 짜요', e);
      return null;
    });

    // 요청에 실려 온 config 는 버려요 (규칙 값은 관리자 사이트에서 공개한 것만)
    const { config: _drop, ...input } = body;
    const seen = (req.headers.get(HOP) ?? '').split(',').filter(Boolean).slice(0, MAX_HOP);
    const once = async () => {
      if (seen.length) await new Promise((ok) => setTimeout(ok, HOP_REST * seen.length));
      const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/masterplan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: req.headers.get('apikey') ?? '', [HOP]: [...seen, ME].join(',') },
        body: text,
      });
      if (r.status >= 500) throw new Error(`넘긴 곳 ${r.status}`);
      return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': 'application/json' } });
    };
    // 처음 받은 대만 다시 해 봐요 (거쳐 가는 대마다 다시 하면 요청이 불어나요)
    const pass = async () => {
      for (const rest of seen.length ? [] : RETRY_REST) {
        try {
          return await once();
        } catch (e) {
          console.error('넘기지 못해 잠깐 쉬고 다시 넘겨요', e);
          await new Promise((ok) => setTimeout(ok, rest));
        }
      }
      return await once();
    };
    return await turns.run({
      cost: costOf(Math.max(body.days.length, body.days.flat().length), Array.isArray(body.wants) ? body.wants.length : 0),
      // deno-lint-ignore no-explicit-any
      work: () => json(runMasterplan(input as any, rows, live, modules as any)),
      pass: seen.length < MAX_HOP ? pass : undefined,
      back: seen.includes(ME),
    });
  } catch (e) {
    // 앱은 546(서버가 바쁨)을 받으면 잠깐 뒤에 한 번 더 보내요
    if (e instanceof Busy) return json({ error: 'busy' }, 546);
    console.error(e);
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
