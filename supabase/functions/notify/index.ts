/**
 * 푸시 보내기 (Expo 푸시). 앱이 직접 부르지 않고, 서버(예약 작업·DB 트리거)만 불러요.
 * 입력 { user_ids: string[], title: {ja, ko, en}, body: {ja, ko, en}, data?: object, kind?: string }
 * 사람마다 profiles.lang 언어로, push_tokens.prefs 에서 그 kind 를 끈 사람은 빼고 보내요.
 * 호출: Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { cors, json } from '../_shared/http.ts';

const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.headers.get('Authorization') !== `Bearer ${SERVICE}`) return json({ error: 'server only' }, 401);
  const { user_ids, title, body, data, kind } = await req.json();
  const db = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE);
  const [{ data: toks }, { data: profs }] = await Promise.all([
    db.from('push_tokens').select('token, user_id, prefs').in('user_id', user_ids),
    db.from('profiles').select('id, lang').in('id', user_ids),
  ]);
  const langOf = new Map((profs ?? []).map((p) => [p.id, p.lang as string]));
  const msgs = (toks ?? [])
    .filter((t) => !(kind && t.prefs?.[kind] === false))
    .map((t) => {
      const l = langOf.get(t.user_id) ?? 'ja';
      // 중국어(zh-Hans · zh-Hant) 글이 없으면 영어, 그다음 일본어
      const zh = l.startsWith('zh');
      const pickL = (m: Record<string, string>) => m[l] ?? (zh ? m.en : undefined) ?? m.ja;
      return { to: t.token, title: pickL(title), body: pickL(body), data, sound: 'default' };
    });
  if (!msgs.length) return json({ sent: 0 });
  const r = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(msgs),
  });
  return json({ sent: msgs.length, expo: await r.json() });
});
