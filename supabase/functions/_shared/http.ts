// 공통: CORS + JSON 응답 + 로그인 확인
import { createClient } from 'npm:@supabase/supabase-js@2';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** 로그인한 사람만 (비싼 AI·외부 API 를 아무나 못 쓰게) */
export async function requireUser(req: Request) {
  const auth = req.headers.get('Authorization') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data } = await sb.auth.getUser();
  return data.user;
}

export function handle(fn: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
      if (!(await requireUser(req))) return json({ error: 'login required' }, 401);
      return await fn(req);
    } catch (e) {
      console.error(e);
      return json({ error: String((e as Error)?.message ?? e) }, 500);
    }
  });
}
