/**
 * 환율 하루 한 번 받아 오기 (민 2026-12-17 "자동으로 받기").
 * 매일 한 번 예약 작업(pg_cron)이 이 함수를 불러요. 원(KRW) 1원이 각 통화로 얼마인지 fx_rates 표에 넣어요.
 * 앱은 표만 읽어요 (src/lib/fx.ts). 받기에 실패하면 표를 그대로 두고, 앱은 마지막 값을 써요.
 * 받는 곳: ExchangeRate-API 무료 주소 (열쇠 없음, 하루 한 번 갱신). 약관(민 2026-12-17 반영):
 *  - 환율을 보여 주는 화면에 출처 링크 (앱 설정 → 통화 표시 아래)
 *  - 재배포 금지 → fx_rates 는 앱 로그인 사용자만 읽어요
 *  - 무료 플랜은 예고 없이 끝날 수 있어요 → 실패하면 표를 그대로 둬서 마지막 환율을 계속 써요
 * 6시간 안에 이미 받았으면 다시 받지 않아요 (여러 번 불려도 받는 곳에 부담이 없게).
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

import { cors, json } from '../_shared/http.ts';

const CODES = ['JPY', 'USD', 'CNY', 'HKD', 'TWD', 'EUR'];
const SOURCE = 'https://open.er-api.com/v6/latest/KRW';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: last } = await db
      .from('fx_rates')
      .select('fetched_at')
      .order('fetched_at', { ascending: false })
      .limit(1);
    const lastAt = last?.[0]?.fetched_at ? Date.parse(last[0].fetched_at) : 0;
    if (Date.now() - lastAt < 6 * 60 * 60 * 1000) return json({ ok: true, skipped: 'fresh' });

    const r = await fetch(SOURCE);
    const j = await r.json().catch(() => null);
    if (!r.ok || j?.result !== 'success' || !j?.rates) return json({ ok: false, error: `source ${r.status}` }, 502);
    const updated = j.time_last_update_unix
      ? new Date(j.time_last_update_unix * 1000).toISOString()
      : new Date().toISOString();
    const rows = CODES.filter((c) => Number(j.rates[c]) > 0).map((c) => ({
      code: c,
      per_krw: Number(j.rates[c]),
      updated_at: updated,
      fetched_at: new Date().toISOString(),
      source: 'ExchangeRate-API',
    }));
    const { error } = await db.from('fx_rates').upsert(rows, { onConflict: 'code' });
    if (error) return json({ ok: false, error: error.message }, 500);
    return json({ ok: true, count: rows.length, updated });
  } catch (e) {
    console.error('fx-update:', e);
    return json({ ok: false, error: String((e as Error)?.message ?? e) }, 500);
  }
});
