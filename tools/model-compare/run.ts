/**
 * Haiku 5.5 vs Sonnet 5.5: 같은 여행 조건 · 같은 프롬프트로 전체 일정을 만들게 하고 자동 채점해요.
 *
 *   npm run dry                 # API 안 부르고 프롬프트 · 규칙 엔진 기준선 · 예상 비용만
 *   npm run compare             # 실제 비교 (돈이 들어요)
 *   npm run compare -- --repeats=1 --cases=seoul-3d --modes=full
 *
 * 방식 두 가지:
 *   full   = AI가 후보 장소 전체에서 고르고 순서 · 시간 · 문구까지 다 정해요
 *   hybrid = 규칙 엔진(buildCityPlans)이 날마다 장소를 먼저 고르고, AI는 순서 · 시간 · 문구만 (빼기는 되고 더하기는 안 돼요)
 *
 * 인증: new Anthropic() 이 ANTHROPIC_API_KEY 또는 `ant auth login` 로그인을 알아서 읽어요. 키를 코드에 넣지 마세요.
 * 서버 안전 필터 대체 모델(fallbacks)은 일부러 껐어요: 각 모델 자체를 재야 해서요. 거절은 실패로 셉니다.
 */
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { mkdirSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { buildCityPlans, interMin } from '../../src/lib/cityPlan';
import { fmt, hm } from '../../src/engine/time';
import { CASES, type TestCase } from './cases';
import { check, type CheckResult, dateOf, dayLabel, hardErrors, type Itinerary, softErrors, type Stop } from './checks';
import { loadRows, type Row, toCityPlace } from './places';

/* ---------- 설정 ---------- */
const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const DRY = process.argv.includes('--dry');
const SNAPSHOT = process.argv.includes('--snapshot');
const REPEATS = Number(arg('repeats', '2'));
const EFFORT = arg('effort', 'medium') as 'low' | 'medium' | 'high';
const KRW = Number(arg('krw', '1450'));
const CASE_IDS = arg('cases', CASES.map((c) => c.id).join(',')).split(',');
const MODES = arg('modes', 'full,hybrid').split(',') as ('full' | 'hybrid')[];
const MODELS = {
  haiku: { id: 'claude-haiku-5-5', inUsd: 0.1, outUsd: 0.5 }, // $/1M 토큰 (프롬프트 10만 토큰 이하)
  sonnet: { id: 'claude-sonnet-5-5', inUsd: 2, outUsd: 10 },
} as const;
type ModelKey = keyof typeof MODELS;
const MODEL_KEYS = arg('models', 'haiku,sonnet').split(',') as ModelKey[];
const CONCURRENCY = Number(arg('concurrency', '3'));

/* ---------- 출력 모양 (두 모델 똑같이) ---------- */
const StopZ = z.object({
  place_id: z.string(),
  arrive: z.string().describe('HH:MM 24시간'),
  stay_min: z.number().int(),
  travel_from_prev_min: z.number().int(),
  travel_mode: z.enum(['walk', 'bus', 'subway', 'taxi', 'train']),
  note_ko: z.string(),
  note_ja: z.string(),
});
const ItineraryZ = z.object({
  days: z.array(
    z.object({
      day: z.number().int(),
      leave: z.string().describe('HH:MM, 공항 출구 또는 숙소를 나서는 시각'),
      stops: z.array(StopZ),
      arrive_end: z.string().describe('HH:MM, 숙소 또는 출국 공항에 닿는 시각'),
    }),
  ),
});

/* ---------- 프롬프트 ---------- */
const SYSTEM = `You plan day-by-day itineraries for Japanese travelers in Korea (app "ミチクサ韓国").
Return the whole trip in the given JSON shape. Rules, in order of importance:
1. Use ONLY place ids from the candidates. Never invent places. Each place at most once in the trip, and only on a day whose cities include that place's city.
2. Respect opening hours text for that exact date and weekday, including weekday closures (e.g. "월요일 휴궁" = closed Mondays, "셋째 화요일 휴무" = closed the 3rd Tuesday of the month) and last-entry times. Arrive no earlier than opening time.
3. Day 1 starts when the flight lands: allow 105 min for immigration, bags and SIM, then the airport-to-city transfer. The last day must reach the departure airport 2 hours before the flight.
4. Times must add up: each stop's arrive >= previous stop's arrive + stay_min + travel_from_prev_min. For the first stop, the previous point is "leave". arrive_end is when they reach tonight's hotel or the departure airport.
5. travel_from_prev_min is the door-to-door time from the previous point. Between cities use the intercity table (train/bus). Within a city: if both points have coordinates, walk when under 0.9 km (1.5 km for walkers), otherwise transit about 8 + 3.5 min per km, taxi about 6 + 2.5 min per km. If coordinates are missing, assume 25 min.
6. Follow the traveler's move preference: "transit" = no taxi; "walk" = walk short hops, transit otherwise; "taxi" = taxi.
7. On full days (not the arrival or departure day) include lunch between 11:30 and 14:00 and dinner between 17:30 and 20:00 at a food place (kind "eat"; markets also count).
8. Places per full day: pace 0 = about 3, pace 1 = about 5, pace 2 = about 7. Fewer is fine when hours or travel don't allow more. Match the traveler's taste (who, expect, likes).
9. note_ko and note_ja: one short friendly sentence each (Japanese about 30 characters) on why this stop suits this traveler at this time.`;

const HYBRID_RULE = `The places for each day are already chosen by the app. For each day, use only that day's "places" list: decide the order, times, stays, travel and notes. You may drop a place only if it cannot fit (closed that day, or no time). Do not add places.`;

function tripJson(c: TestCase) {
  return {
    traveler: c.taste,
    days: c.days.map((cities, i) => ({ day: i + 1, date: dayLabel(dateOf(c, i)), cities })),
    hotels: c.hotels.map((h, i) => ({ night: i + 1, name: h, city: c.days[i][c.days[i].length - 1] })),
    arrival_flight: c.fin,
    departure_flight: c.fout,
    airport_to_city_min: { TAE: 25, PUS: 40, ICN: 70, GMP: 45 },
    intercity_min: Object.fromEntries(
      ['busan-gyeongju', 'daegu-gyeongju', 'busan-daegu', 'daejeon-seoul', 'busan-seoul', 'daegu-seoul'].map((k) => {
        const [a, b] = k.split('-');
        return [k, interMin(a, b)];
      }),
    ),
  };
}
const candidate = (r: Row) => ({
  id: r.id,
  city: r.region,
  kind: r.kind,
  name: r.ko,
  hours: r.hours ?? 'unknown',
  lat: r.lat,
  lng: r.lng,
  about: r.desc ?? '',
  popularity: r.curators + (r.editor_pick ? 10 : 0),
});

function promptFull(c: TestCase, rows: Row[]) {
  const cities = new Set(c.days.flat());
  return JSON.stringify({ trip: tripJson(c), candidates: rows.filter((r) => cities.has(r.region)).map(candidate) });
}
function promptHybrid(c: TestCase, rows: Map<string, Row>, base: Itinerary) {
  return `${HYBRID_RULE}\n\n${JSON.stringify({
    trip: tripJson(c),
    days: base.days.map((d) => ({ day: d.day, places: d.stops.map((s) => candidate(rows.get(s.place_id)!)) })),
  })}`;
}

/* ---------- 규칙 엔진 기준선 ---------- */
function engine(c: TestCase, rows: Row[]): Itinerary {
  const byCity = new Map<string, ReturnType<typeof toCityPlace>[]>();
  for (const r of rows) byCity.set(r.region, [...(byCity.get(r.region) ?? []), toCityPlace(r)]);
  const out = buildCityPlans({
    days: c.days,
    hotels: c.hotels.map((name) => ({ name, checkIn: hm('15:00'), checkOut: hm('11:00') })),
    fin: { no: c.fin.no, airport: c.fin.airport, at: hm(c.fin.at) },
    fout: { no: c.fout.no, airport: c.fout.airport, at: hm(c.fout.at) },
    taste: c.taste,
    places: (city) => byCity.get(city) ?? [],
  });
  const ids = new Set(rows.map((r) => r.id));
  return {
    days: out.plans.map((p) => {
      let t = p.startAt;
      let pending = 0;
      let mode: Stop['travel_mode'] = 'walk';
      let longest = 0;
      const stops: Stop[] = [];
      for (const s of p.stops) {
        if (s.fixedStart != null) t = s.fixedStart;
        if (ids.has(s.id)) {
          stops.push({ place_id: s.id, arrive: fmt(t), stay_min: s.stayMin, travel_from_prev_min: pending, travel_mode: mode, note_ko: '-', note_ja: '-' });
          pending = 0;
          longest = 0;
        } else pending += s.stayMin;
        t += s.stayMin;
        if (s.legToNext) {
          t += s.legToNext.minutes;
          pending += s.legToNext.minutes;
          if (s.legToNext.minutes >= longest) {
            longest = s.legToNext.minutes;
            mode = s.legToNext.mode as Stop['travel_mode'];
          }
        }
      }
      const endStop = p.stops[p.stops.length - 1];
      return { day: p.day, leave: fmt(p.startAt), stops, arrive_end: fmt(t - (endStop?.stayMin ?? 0)) };
    }),
  };
}

/* ---------- 실행 ---------- */
interface RunResult {
  case: string;
  mode: 'full' | 'hybrid' | 'engine';
  model: ModelKey | 'engine';
  rep: number;
  ok: boolean;
  error?: string;
  stopReason?: string;
  inTok: number;
  outTok: number;
  ms: number;
  usd: number;
  check?: CheckResult;
  itinerary?: Itinerary;
}

async function pool<T>(jobs: (() => Promise<T>)[], n: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < jobs.length) {
        const k = i++;
        out[k] = await jobs[k]();
      }
    }),
  );
  return out;
}

async function main() {
  const { rows, source } = await loadRows(SNAPSHOT);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const cases = CASES.filter((c) => CASE_IDS.includes(c.id));
  console.log(`장소 ${rows.length}곳 · ${source}`);

  const results: RunResult[] = [];
  const bases = new Map<string, Itinerary>();
  for (const c of cases) {
    const base = engine(c, rows);
    bases.set(c.id, base);
    results.push({ case: c.id, mode: 'engine', model: 'engine', rep: 1, ok: true, inTok: 0, outTok: 0, ms: 0, usd: 0, check: check(c, base, byId), itinerary: base });
  }

  // 할 일 목록
  const jobs: { c: TestCase; mode: 'full' | 'hybrid'; model: ModelKey; rep: number; user: string }[] = [];
  for (const c of cases)
    for (const mode of MODES)
      for (const model of MODEL_KEYS)
        for (let rep = 1; rep <= REPEATS; rep++)
          jobs.push({ c, mode, model, rep, user: mode === 'full' ? promptFull(c, rows) : promptHybrid(c, byId, bases.get(c.id)!) });

  // 예상 비용 (한글 섞인 JSON은 대략 1.6글자 = 1토큰, 출력은 일정 + 생각 합쳐 넉넉히 6천 토큰으로 잡아요)
  const est = (model: ModelKey) =>
    jobs
      .filter((j) => j.model === model)
      .reduce((s, j) => s + ((SYSTEM.length + j.user.length) / 1.6 / 1e6) * MODELS[model].inUsd + (6000 / 1e6) * MODELS[model].outUsd, 0);
  const estTotal = MODEL_KEYS.reduce((s, m) => s + est(m), 0);
  console.log(`호출 ${jobs.length}번 · 예상 비용 약 $${estTotal.toFixed(2)} (약 ${Math.round(estTotal * KRW).toLocaleString()}원)`);
  for (const m of MODEL_KEYS) console.log(`  ${m}: 약 $${est(m).toFixed(3)}`);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const dir = new URL(`./results/${DRY ? 'dry-' : ''}${stamp}/`, import.meta.url);
  mkdirSync(dir, { recursive: true });

  if (DRY) {
    writeFileSync(new URL('prompt-system.txt', dir), SYSTEM);
    for (const j of jobs.filter((j) => j.rep === 1 && j.model === MODEL_KEYS[0]))
      writeFileSync(new URL(`prompt-${j.c.id}-${j.mode}.json`, dir), j.user);
    writeFileSync(new URL('report.md', dir), report(results, cases, source, 0));
    writeFileSync(new URL('raw.json', dir), JSON.stringify(results, null, 1));
    console.log(`API는 안 불렀어요. 프롬프트와 규칙 엔진 기준선: ${dir.pathname}`);
    return;
  }

  // 키를 먼저 확인해요: 잘못된 키로 32번을 다 돌리지 않도록
  const rawKey = process.env.ANTHROPIC_API_KEY;
  if (rawKey !== undefined) {
    const key = rawKey.trim();
    if (!/^sk-ant-[\x21-\x7e]+$/.test(key)) {
      console.error(
        'ANTHROPIC_API_KEY 값이 API 키 모양이 아니에요 (sk-ant- 로 시작하는 영문·숫자여야 해요).\n' +
          '안내 문구("Console에서 만든 키")를 그대로 넣었거나 따옴표·공백·줄바꿈이 섞였을 수 있어요. 다시 넣고 실행해 주세요.',
      );
      process.exit(1);
    }
    process.env.ANTHROPIC_API_KEY = key;
  }
  const client = new Anthropic();
  let done = 0;
  const runs = await pool(
    jobs.map((j) => async (): Promise<RunResult> => {
      const m = MODELS[j.model];
      const t0 = Date.now();
      const base = { case: j.c.id, mode: j.mode, model: j.model, rep: j.rep } as const;
      try {
        const res = await client.messages.parse({
          model: m.id,
          max_tokens: 16000,
          system: SYSTEM,
          output_config: { effort: EFFORT, format: zodOutputFormat(ItineraryZ) },
          messages: [{ role: 'user', content: j.user }],
        });
        const ms = Date.now() - t0;
        const inTok = res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0);
        const outTok = res.usage.output_tokens;
        const usd = (inTok / 1e6) * m.inUsd + (outTok / 1e6) * m.outUsd;
        const it = res.parsed_output as Itinerary | null;
        const ok = res.stop_reason !== 'refusal' && res.stop_reason !== 'max_tokens' && !!it;
        console.log(`[${++done}/${jobs.length}] ${j.c.id} ${j.mode} ${j.model}#${j.rep} ${ok ? 'OK' : res.stop_reason} ${(ms / 1000).toFixed(1)}초`);
        return { ...base, ok, stopReason: res.stop_reason ?? undefined, inTok, outTok, ms, usd, ...(it ? { itinerary: it, check: check(j.c, it, byId) } : {}) };
      } catch (e) {
        const err =
          e instanceof Anthropic.AuthenticationError
            ? '인증 실패 (ant auth login 또는 ANTHROPIC_API_KEY 확인)'
            : e instanceof Anthropic.RateLimitError
              ? '요청 한도 초과'
              : e instanceof Anthropic.APIError
                ? `API ${e.status}: ${e.message}`
                : `${(e as Error).name}: ${(e as Error).message}`;
        console.log(`[${++done}/${jobs.length}] ${j.c.id} ${j.mode} ${j.model}#${j.rep} 실패: ${err}`);
        if (e instanceof Anthropic.AuthenticationError || /header/i.test((e as Error).message)) {
          console.error('로그인 정보에 문제가 있어서 멈췄어요. 키를 다시 넣거나 ant auth login 후 실행해 주세요.');
          process.exit(1);
        }
        return { ...base, ok: false, error: err, inTok: 0, outTok: 0, ms: Date.now() - t0, usd: 0 };
      }
    }),
    CONCURRENCY,
  );
  results.push(...runs);
  const spent = runs.reduce((s, r) => s + r.usd, 0);
  writeFileSync(new URL('raw.json', dir), JSON.stringify(results, null, 1));
  writeFileSync(new URL('report.md', dir), report(results, cases, source, spent));
  console.log(`끝. 쓴 비용 $${spent.toFixed(3)} (약 ${Math.round(spent * KRW).toLocaleString()}원) · 보고서: ${dir.pathname}report.md`);
}

/* ---------- 보고서 ---------- */
function report(all: RunResult[], cases: TestCase[], source: string, spent: number) {
  const groups: [string, RunResult[]][] = [];
  const key = (r: RunResult) => (r.model === 'engine' ? '규칙 엔진만 (AI 없음)' : `${r.model === 'haiku' ? 'Haiku 5.5' : 'Sonnet 5.5'} · ${r.mode === 'full' ? '전체를 AI가' : '엔진이 고르고 AI는 순서·문구'}`);
  for (const r of all) {
    const g = groups.find(([k]) => k === key(r));
    if (g) g[1].push(r);
    else groups.push([key(r), [r]]);
  }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const sum = (rs: RunResult[], f: (c: CheckResult) => number) => avg(rs.filter((r) => r.check).map((r) => f(r.check!)));
  const f1 = (x: number) => x.toFixed(1);

  const lines = [
    `# Haiku 5.5 vs Sonnet 5.5 전체 일정 비교`,
    ``,
    `- 장소 자료: ${source}`,
    `- 조건: ${cases.map((c) => c.title).join(' / ')}`,
    `- 생각 깊이(effort): ${EFFORT} · 같은 조건 반복: ${REPEATS}번 · 환율 ${KRW}원`,
    DRY ? `- API는 부르지 않았어요 (--dry)` : `- 이번에 쓴 비용: $${spent.toFixed(3)} (약 ${Math.round(spent * KRW).toLocaleString()}원)`,
    ``,
    `## 한눈에 (한 번 만들 때 평균, 작을수록 좋은 칸은 ↓)`,
    ``,
    `| 방식 | 성공 | 큰 잘못↓ | 지어낸 곳↓ | 휴무일↓ | 영업시간↓ | 시간 계산↓ | 공항·범위↓ | 이동 너무 짧음↓ | 식사 빠짐↓ | 교통 선호 어김↓ | 취향 맞는 비율 | 하루 장소 수 차이↓ | 입력/출력 토큰 | 응답 시간 | 한 번 비용 |`,
    `|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|`,
  ];
  for (const [k, rs] of groups) {
    const okN = rs.filter((r) => r.ok).length;
    const cost = avg(rs.map((r) => r.usd));
    lines.push(
      `| ${k} | ${okN}/${rs.length} | ${f1(sum(rs, hardErrors))} | ${f1(sum(rs, (c) => c.unknown.length + c.wrongCity.length))} | ${f1(sum(rs, (c) => c.closedDay.length))} | ${f1(sum(rs, (c) => c.hours.length))} | ${f1(sum(rs, (c) => c.timeMath.length + c.badTime))} | ${f1(sum(rs, (c) => c.bounds.length))} | ${f1(sum(rs, (c) => c.travelTooShort.length))} | ${f1(sum(rs, (c) => c.mealMissing.length))} | ${f1(sum(rs, (c) => c.modeMismatch))} | ${Math.round(sum(rs, (c) => c.tasteShare) * 100)}% | ${f1(sum(rs, (c) => c.paceGap))} | ${Math.round(avg(rs.map((r) => r.inTok)))}/${Math.round(avg(rs.map((r) => r.outTok)))} | ${f1(avg(rs.map((r) => r.ms)) / 1000)}초 | ${cost ? `$${cost.toFixed(4)} (${Math.round(cost * KRW)}원)` : '-'} |`,
    );
  }
  lines.push(``, `## 여행마다 큰 잘못 수 (반복 평균)`, ``, `| 여행 | ${groups.map(([k]) => k).join(' | ')} |`, `|---|${groups.map(() => '---').join('|')}|`);
  for (const c of cases)
    lines.push(`| ${c.title} | ${groups.map(([, rs]) => f1(sum(rs.filter((r) => r.case === c.id), hardErrors)) + ' / 작은 ' + f1(sum(rs.filter((r) => r.case === c.id), softErrors))).join(' | ')} |`);
  lines.push(``, `## 잘못 자세히`, ``);
  for (const r of all) {
    const c = r.check;
    lines.push(`### ${r.case} · ${key(r)} #${r.rep}${r.ok ? '' : ` — 실패 (${r.error ?? r.stopReason})`}`);
    if (!c) continue;
    const items = [
      ...c.unknown.map((x) => `지어낸 곳: ${x}`),
      ...c.wrongCity.map((x) => `다른 도시: ${x}`),
      ...c.duplicate.map((x) => `중복: ${x}`),
      ...c.closedDay.map((x) => `휴무일: ${x}`),
      ...c.hours.map((x) => `영업시간: ${x}`),
      ...c.timeMath.map((x) => `시간 계산: ${x}`),
      ...c.bounds.map((x) => `범위: ${x}`),
      ...c.travelTooShort.map((x) => `이동 짧음: ${x}`),
      ...c.mealMissing.map((x) => `식사 빠짐: ${x}`),
      ...(c.modeMismatch ? [`택시 ${c.modeMismatch}번 (대중교통·걷기 선호)`] : []),
      ...(c.emptyNotes ? [`빈 문구 ${c.emptyNotes}곳`] : []),
    ];
    lines.push(items.length ? items.map((x) => `- ${x}`).join('\n') : '- 잘못 없음', '');
  }
  lines.push(
    `## 채점 기준`,
    ``,
    `- 큰 잘못: 후보에 없는 장소, 그날 도시가 아닌 곳, 중복, 휴무일 방문, 영업시간 밖 도착, 시간 계산이 안 맞음(도착 < 앞 장소 끝 + 이동), 첫날 착륙 전·마지막 날 비행기 2시간 전을 넘김, 시각 형식 오류.`,
    `- 작은 잘못: 좌표로 잰 이동 어림보다 40% 넘게 짧게 잡음, 하루 종일인 날 점심·저녁 빠짐, 대중교통·걷기 선호인데 택시, 빈 문구.`,
    `- 영업시간은 영업시간 글의 첫 시간대만 읽어요 (계절별 시간은 어림). "월 2회 일요일 휴무"처럼 날짜를 알 수 없는 휴무는 세지 않아요.`,
    `- 문구가 자연스러운지는 raw.json 의 note_ko · note_ja 를 직접 읽어 봐야 해요.`,
  );
  return lines.join('\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
