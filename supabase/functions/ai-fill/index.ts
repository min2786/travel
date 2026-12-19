/**
 * AI 빈칸 채우기: 두 일정 사이 빈 시간에 넣을 곳을 여행 취향에 맞춰 골라요.
 * 입력 { lang, taste, gap: {day, fromName, toName, startMin, endMin}, moment, behavior, candidates: [{id, name, kind, hours, walkMin, tags}] }
 * - behavior: 여행자가 한 행동 (오래 머묾 · 금방 나옴 · 건너뜀 · 뺌 · 쉬기 · 바꿈 · 옮김). 이유가 이걸 짚어요.
 * - moment: 지금 때 (tired 많이 걸은 오후 · rain 비 · golden 해 질 무렵 · night 밤)
 * - tags: 장소 분위기 (indoor, seated, quiet, lively, locals, view, sunset, window, night …)
 * (민 2026-12-17: 의외의 한 곳 자리는 넣지 않아요)
 * 출력 { lang, picks: [{id, stay_min, reason, basis}] }  basis = 이유가 짚은 behavior 번호 (없으면 null)  ← 후보 id 안에서만 골라요 (없는 곳을 지어내지 않게)
 * reason 은 설정 언어(lang: ja·ko·en·zh-Hans·zh-Hant) 한 줄만 써요 (민 2026-12-17: 세 언어를 매번 쓰면 글자 수만 늘어요).
 */
import { z } from 'npm:zod@^4';
import { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@1/helpers/beta/zod';
import { claude, FALLBACK, MODEL } from '../_shared/claude.ts';
import { handle, json } from '../_shared/http.ts';
import { usage } from '../_shared/usage.ts';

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

handle(async (req) => {
  const body = await req.json();
  const lang = ['ja', 'ko', 'en', 'zh-Hans', 'zh-Hant'].includes(body.lang) ? body.lang : 'ja';
  const ids = new Set<string>((body.candidates ?? []).map((c: { id: string }) => c.id));
  if (!ids.size) return json({ lang, picks: [] });
  const res = await claude.beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: 'low', format: betaZodOutputFormat(Picks) },
    system: SYSTEM,
    messages: [
      { role: 'user', content: JSON.stringify({ lang, taste: body.taste, gap: body.gap, moment: body.moment ?? [], behavior: body.behavior ?? [], candidates: body.candidates }) },
    ],
    ...FALLBACK,
  }).catch((e) => {
    usage('claude_ai_fill', false);
    throw e;
  });
  usage('claude_ai_fill', true, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0);
  if (res.stop_reason === 'refusal' || !res.parsed_output) return json({ lang, picks: [] });
  return json({ lang, picks: res.parsed_output.picks.filter((p) => ids.has(p.id)) });
});
