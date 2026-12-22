/**
 * AI 빈칸 채우기: 두 일정 사이 빈 시간에 넣을 곳을 여행 취향에 맞춰 골라요.
 * 입력 { lang, taste, gap: {day, fromName, toName, startMin, endMin}, moment, behavior, candidates: [{id, name, kind, hours, walkMin, tags}] }
 * 출력(성공) { ok:true, lang, picks: [{id, stay_min, reason, basis}] }
 * 출력(막힘) { ok:false, reason: 'disabled'|'limit_user'|'limit_total'|'budget', message: {ko,ja,en,zh-Hans,zh-Hant} }
 * 모델·한도·켜기끄기는 관리자 사이트(앱 관리 > 유료 API 설정)에서 paid_api_config 표로 조정해요.
 * 평소엔 Haiku, 결과가 비거나 안전필터 거절이면 설정된 모델(Sonnet)로 1번만 재시도. Opus는 쓰지 않아요.
 */
import { z } from 'npm:zod@^4';
import { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@1/helpers/beta/zod';
import Anthropic from 'npm:@anthropic-ai/sdk@1';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { cors, json, requireUser } from '../_shared/http.ts';
import { usage } from '../_shared/usage.ts';

const SERVICE = 'ai_fill';

const Picks = z.object({
  picks: z.array(
    z.object({
      id: z.string(),
      stay_min: z.number().int(),
      reason: z.string(),
      basis: z.number().int().nullable(),
    }),
  ),
});

const SYSTEM = `You plan short stops for Japanese travelers in Korea (app "ミチクサ韓国").
Pick 1-3 places for the free time between two fixed stops. Use ONLY ids from the candidate list.
Respect opening hours and the time window including walking time. Match the traveler's taste
(who they travel with, what they expect, likes, pace, things to avoid, budget). Order picks best first.
Each reason is one short friendly sentence (about 30 Japanese characters or the same length in Korean or English) saying why it fits this traveler now.
Write every reason only in the language given as "lang" (ja = Japanese, ko = Korean, en = English, zh-Hans = Simplified Chinese, zh-Hant = Traditional Chinese as used in Taiwan).
"behavior" lists what this traveler actually did on this trip (stayed long, left early, skipped, removed,
switched to resting at the hotel, swapped, moved). When one item truly explains a pick, let the reason point to it
in plain words (e.g. "You stayed long at the cafe yesterday, so here is a quiet tea house with wide windows")
and set basis to that item's index; otherwise basis is null. Never mention behavior that is not in the list.
Do not pick places like ones the traveler removed or skipped unless nothing else fits.
"moment" says what fits right now: tired = prefer places to sit and rest, rain = indoor, golden = sunset views,
night = places good at night. Use candidate tags to judge this. Do not add a surprise or wildcard pick.`;

type Lang = 'ja' | 'ko' | 'en' | 'zh-Hans' | 'zh-Hant';
const LANGS: Lang[] = ['ja', 'ko', 'en', 'zh-Hans', 'zh-Hant'];

function blocked(reason: string, message: Record<string, string>) {
  return json({ ok: false, reason, message });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    return await onRequest(req);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});

async function onRequest(req: Request) {
  const user = await requireUser(req);
  if (!user) return json({ ok: false, reason: 'login', message: {} }, 401);

  const body = await req.json();
  const lang: Lang = LANGS.includes(body.lang) ? body.lang : 'ja';
  const ids = new Set<string>((body.candidates ?? []).map((c: { id: string }) => c.id));
  if (!ids.size) return json({ ok: true, lang, picks: [] });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: cfg } = await admin.from('paid_api_config').select('*').eq('service', SERVICE).maybeSingle();
  const fallbackMsg = { ko: '지금은 이 기능을 쓸 수 없어요.', ja: '今はこの機能を利用できません。', en: 'This feature is unavailable right now.', 'zh-Hans': '现在无法使用此功能。', 'zh-Hant': '現在無法使用此功能。' };
  const msg = (cfg?.limit_message && Object.keys(cfg.limit_message).length ? cfg.limit_message : fallbackMsg) as Record<string, string>;

  if (!cfg || !cfg.enabled) return blocked('disabled', msg);

  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Seoul' })).toISOString().slice(0, 10);

  if (cfg.daily_limit_per_user) {
    const { data: u } = await admin
      .from('paid_api_user_usage')
      .select('calls')
      .eq('service', SERVICE)
      .eq('user_id', user.id)
      .eq('day', today)
      .maybeSingle();
    if ((u?.calls ?? 0) >= cfg.daily_limit_per_user) return blocked('limit_user', msg);
  }

  if (cfg.daily_limit_total) {
    const { data: t } = await admin.from('api_calls').select('calls').eq('service', 'claude_ai_fill').eq('day', today).maybeSingle();
    if ((t?.calls ?? 0) >= cfg.daily_limit_total) return blocked('limit_total', msg);
  }

  if (cfg.monthly_auto_stop && cfg.monthly_budget_krw) {
    const monthStart = today.slice(0, 7) + '-01';
    const { data: rows } = await admin.from('api_calls').select('tokens_in,tokens_out').eq('service', 'claude_ai_fill').gte('day', monthStart);
    // 대략치: haiku 기준 단가로 추정 (실제 청구서 아님, 관리자 화면과 같은 방식)
    const krwPerMTokIn = 0.1 * 1450, krwPerMTokOut = 0.5 * 1450; // USD/M tok * 환율(대략)
    const estKrw = (rows ?? []).reduce((s, r) => s + (r.tokens_in / 1e6) * krwPerMTokIn + (r.tokens_out / 1e6) * krwPerMTokOut, 0);
    if (estKrw >= cfg.monthly_budget_krw) return blocked('budget', msg);
  }

  const claude = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
  const FALLBACK: { betas: Anthropic.Beta.AnthropicBeta[] } = { betas: ['server-side-fallback-2026-07-01'] };
  const input = JSON.stringify({ lang, taste: body.taste, gap: body.gap, moment: body.moment ?? [], behavior: body.behavior ?? [], candidates: body.candidates });

  async function run(model: string) {
    const res = await claude.beta.messages.parse({
      model,
      max_tokens: cfg.max_output_tokens || 4000,
      output_config: { effort: 'low', format: betaZodOutputFormat(Picks) },
      system: SYSTEM,
      messages: [{ role: 'user', content: input }],
      ...FALLBACK,
    }).catch((e) => {
      usage('claude_ai_fill', false);
      throw e;
    });
    usage('claude_ai_fill', true, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0);
    return res;
  }

  let res = await run(cfg.model || 'claude-haiku-5-5');
  let empty = res.stop_reason === 'refusal' || !res.parsed_output || !res.parsed_output.picks.length;
  if (empty && cfg.escalate_model) {
    res = await run(cfg.escalate_model);
    empty = res.stop_reason === 'refusal' || !res.parsed_output || !res.parsed_output.picks.length;
  }

  await admin.rpc('log_paid_api_user_call', { p_service: SERVICE, p_user: user.id });

  if (empty) return json({ ok: true, lang, picks: [] });
  return json({ ok: true, lang, picks: res.parsed_output!.picks.filter((p) => ids.has(p.id)) });
}
