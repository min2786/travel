/**
 * 대화로 여행 조건 듣기: 여행자의 말 한마디를 첫 설문의 칸으로 바꿔요. 일정은 짜지 않아요(엔진이 함).
 * 입력 { said, asking, known } / 출력 { ok:true, heard } 또는 { ok:false, reason }
 * 켜기·모델·한도는 paid_api_config 의 chat_read 줄로 정해요. 줄이 없으면 꺼진 것이에요. 여행자의 말은 저장하지 않아요.
 */
import Anthropic from 'npm:@anthropic-ai/sdk@1';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { cors, json, requireUser } from '../_shared/http.ts';
import { usage } from '../_shared/usage.ts';
import { read, SCHEMA } from '../_shared/chatRead.ts';

const SERVICE = 'chat_read', LOG = 'claude_chat_read';
/** 이보다 늦으면 기다리지 않고 앱의 규칙으로 읽는다 */
const WAIT_MS = 6000;
const THINK = { type: 'adaptive' } as const;
const USD: Record<string, [number, number]> = { 'claude-haiku-5-5': [0.1, 0.5], 'claude-sonnet-5-6': [2, 10] };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await requireUser(req);
    if (!user) return json({ ok: false, reason: 'login' }, 401);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const t0 = Date.now(); let ai = 0, out_ = 0;
    // 설정과 쓴 양을 한 번에 읽어 기다리는 시간을 줄인다
    const [{ data: cfg }, mine, all, month] = await Promise.all([
      admin.from('paid_api_config').select('*').eq('service', SERVICE).maybeSingle(),
      admin.from('paid_api_user_usage').select('calls').eq('service', SERVICE).eq('user_id', user.id).eq('day', today).maybeSingle(),
      admin.from('api_calls').select('calls').eq('service', LOG).eq('day', today).maybeSingle(),
      admin.from('api_calls').select('tokens_in,tokens_out').eq('service', LOG).gte('day', today.slice(0, 7) + '-01'),
    ]);
    const model = cfg?.model || 'claude-haiku-5-5';

    const out = await read(await req.json().catch(() => null), today, {
      gate: async () => {
        if (!cfg?.enabled) return 'disabled';
        if (mine.error || all.error || month.error) return 'limit_unknown'; // 한도를 확인 못 하면 쓰지 않는다
        if (cfg.daily_limit_per_user && (mine.data?.calls ?? 0) >= cfg.daily_limit_per_user) return 'limit_user';
        if (cfg.daily_limit_total && (all.data?.calls ?? 0) >= cfg.daily_limit_total) return 'limit_total';
        const [i, o] = USD[model] ?? USD['claude-sonnet-5-6'];
        const krw = (month.data ?? []).reduce((s, r) => s + ((r.tokens_in * i + r.tokens_out * o) / 1e6) * 1450, 0);
        return cfg.monthly_auto_stop && cfg.monthly_budget_krw && krw >= cfg.monthly_budget_krw ? 'budget' : null;
      },
      call: async (system, input) => {
        const claude = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY'), maxRetries: 0, timeout: WAIT_MS });
        const t = Date.now();
        try {
          const r = await claude.messages.create({
            model, max_tokens: cfg?.max_output_tokens || 2000, system,
            thinking: THINK,
            output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
            messages: [{ role: 'user', content: input }],
          });
          ai = Date.now() - t; out_ = r.usage.output_tokens;
          usage(LOG, true, r.usage.input_tokens, r.usage.output_tokens);
          return { stop: r.stop_reason, text: r.content.filter((b) => b.type === 'text').map((b) => b.text).join('') };
        } catch (e) {
          usage(LOG, false);
          // 요청 모양이 틀렸다는 말에는 여행자의 말이 들어 있지 않다
          if ((e as any)?.status === 400) console.error('400', String((e as any)?.error?.error?.message ?? '').slice(0, 200));
          throw e;
        }
      },
      // 기록은 답을 보낸 뒤에 마친다
      done: async () => { const p = Promise.resolve(admin.rpc('log_paid_api_user_call', { p_service: SERVICE, p_user: user.id })).catch(() => {}); (globalThis as any).EdgeRuntime?.waitUntil?.(p); },
    });
    const res = json(out.body, out.status);
    res.headers.set('Server-Timing', `ai;dur=${ai}, all;dur=${Date.now() - t0}, out;dur=${out_}`);
    return res;
  } catch (e) {
    console.error((e as Error)?.name); // 여행자의 말이 기록에 남지 않게 이름만
    return json({ ok: false, reason: 'server' }, 500);
  }
});
