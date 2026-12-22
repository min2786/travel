/**
 * 마스터플랜: 여행 조건 → 날마다 일정 (민 2026-12-21, 네이티브 앱은 일정 생성을 서버에서).
 * 입력 (JSON): { days: string[][], dates?: string[] ('MM.DD'), hotels?, fin?, fout?, areas?, taste, excluded?, stayOver?, trace? }
 *   - src/masterplan 의 MasterInput 과 같은 모양 (장소·규칙 값은 서버가 읽어요).
 * 출력: { plans, content, geo, fallback?, trace?, counts }
 *   - plans: DayPlan[] (src/engine/types.ts) · content: 장소 id → 카드 글 · geo: id → [경도, 위도]
 * 장소는 places 표, 규칙 값은 관리자 사이트에서 공개한 engine_config_live() 를 써요. DB 에 아무것도 쓰지 않아요.
 * 공개 함수 (verify_jwt = false): 로그인 없이 둘러보기에서도 일정을 만들 수 있어야 해요. 외부 유료 API 는 안 불러요.
 * 엔진은 engine.js (scripts/build-masterplan.sh 로 src/masterplan/server.ts 를 묶은 것, 약 700KB).
 * 대시보드에 붙여 넣어 배포할 수 있게 엔진은 공개 저장소 main 의 파일을 주소로 불러와요 (배포할 때 한 번 받아서 묶여요).
 * 엔진을 고치면: 다시 묶어 main 에 올린 뒤 이 함수를 다시 배포해야 반영돼요.
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { citiesOf, runMasterplan } from 'https://raw.githubusercontent.com/min2786/travel/main/supabase/functions/masterplan/engine.js';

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
const rowCache = new Map<string, { t: number; rows: unknown[] }>();
let liveCache: { t: number; cfg: unknown } | null = null;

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
    const now = Date.now();
    const rows: Record<string, unknown[]> = {};
    await Promise.all(
      cities.map(async (city) => {
        const hit = rowCache.get(city);
        if (hit && now - hit.t < TTL) {
          rows[city] = hit.rows;
          return;
        }
        // 서버는 한 번에 1,000줄까지만 줘요. 나눠서 끝까지 읽어요
        const all: unknown[] = [];
        for (;;) {
          const { data, error } = await sb.from('places').select(COLS).eq('region', city).or(PLAN_ROWS).is('detail->plan', null).order('id').range(all.length, all.length + PAGE - 1);
          if (error) throw new Error(`places ${city}: ${error.message}`);
          all.push(...(data ?? []));
          if ((data?.length ?? 0) < PAGE) break;
        }
        rows[city] = all;
        rowCache.set(city, { t: now, rows: rows[city] });
      }),
    );
    if (!liveCache || now - liveCache.t > TTL) {
      const { data, error } = await sb.rpc('engine_config_live');
      liveCache = { t: now, cfg: error ? null : data };
    }

    // 요청에 실려 온 config 는 버려요 (규칙 값은 관리자 사이트에서 공개한 것만)
    const { config: _drop, ...input } = body;
    // deno-lint-ignore no-explicit-any
    return json(runMasterplan(input as any, rows, liveCache.cfg));
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
