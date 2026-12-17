/**
 * AI 빈칸 채우기: 두 일정 사이 빈 시간에 넣을 곳을 여행 취향에 맞춰 골라요.
 * 입력 { lang, taste, gap: {day, fromName, toName, startMin, endMin}, candidates: [{id, name, kind, hours, walkMin}] }
 * 출력 { lang, picks: [{id, stay_min, reason}] }  ← 후보 id 안에서만 골라요 (없는 곳을 지어내지 않게)
 * reason 은 설정 언어(lang: ja·ko·en) 한 줄만 써요 (민 2026-12-17: 세 언어를 매번 쓰면 글자 수만 늘어요).
 */
import { z } from 'npm:zod@^4';
import { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@1/helpers/beta/zod';
import { claude, FALLBACK, MODEL } from '../_shared/claude.ts';
import { handle, json } from '../_shared/http.ts';

const Picks = z.object({
  picks: z.array(
    z.object({
      id: z.string(),
      stay_min: z.number().int(),
      reason: z.string(),
    }),
  ),
});

const SYSTEM = `You plan short stops for Japanese travelers in Korea (app "ミチクサ韓国").
Pick 1-3 places for the free time between two fixed stops. Use ONLY ids from the candidate list.
Respect opening hours and the time window including walking time. Match the traveler's taste
(who they travel with, what they expect, likes, pace, things to avoid, budget). Order picks best first.
Each reason is one short friendly sentence (about 30 Japanese characters or the same length in Korean or English) saying why it fits this traveler now.
Write every reason only in the language given as "lang" (ja = Japanese, ko = Korean, en = English).`;

handle(async (req) => {
  const body = await req.json();
  const lang = ['ja', 'ko', 'en'].includes(body.lang) ? body.lang : 'ja';
  const ids = new Set<string>((body.candidates ?? []).map((c: { id: string }) => c.id));
  if (!ids.size) return json({ lang, picks: [] });
  const res = await claude.beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: 'low', format: betaZodOutputFormat(Picks) },
    system: SYSTEM,
    messages: [
      { role: 'user', content: JSON.stringify({ lang, taste: body.taste, gap: body.gap, candidates: body.candidates }) },
    ],
    ...FALLBACK,
  });
  if (res.stop_reason === 'refusal' || !res.parsed_output) return json({ lang, picks: [] });
  return json({ lang, picks: res.parsed_output.picks.filter((p) => ids.has(p.id)) });
});
