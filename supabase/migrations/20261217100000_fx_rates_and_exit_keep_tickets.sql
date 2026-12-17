-- 민 2026-12-17. 아직 적용 안 함: 민 확인 후 적용해요.

-- 1) 통화 어림용 환율 (원 1원 = 각 통화 얼마). fx-update 함수가 하루 한 번 채우고, 앱은 읽기만 해요.
--    ExchangeRate-API 약관이 재배포를 금지해서, 앱에 로그인한 사람만 읽어요 (공개로 두지 않아요).
create table if not exists public.fx_rates (
  code text primary key check (code in ('JPY', 'USD', 'CNY', 'HKD', 'TWD', 'EUR')),
  per_krw numeric not null check (per_krw > 0),
  updated_at timestamptz not null,
  fetched_at timestamptz not null default now(),
  source text
);
alter table public.fx_rates enable row level security;
create policy "fx rates: signed-in users read" on public.fx_rates for select to authenticated using (true);
-- 쓰기 정책 없음: 서비스 키(함수)만 써요

-- 매일 한국 시간 06:10 (UTC 21:10)에 한 번 fx-update 를 불러요 (받는 곳 권장: 하루 한 번, 자주 부르면 20분 막힘).
-- 함수는 6시간 안에는 다시 받지 않고, 받기에 실패하면 표의 마지막 환율을 그대로 둬요.
select cron.schedule(
  'fx-update-daily',
  '10 21 * * *',
  $$ select net.http_post(
       url := 'https://pmxvusgfgrkopwblrrpo.supabase.co/functions/v1/fx-update',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);

-- 2) 문의 기록은 탈퇴 뒤에도 답변 후 3년 보관 (개인정보 처리방침 2번). 탈퇴하면 계정 연결만 끊어요.
alter table public.support_tickets alter column user_id drop not null;
alter table public.support_tickets drop constraint support_tickets_user_id_fkey;
alter table public.support_tickets
  add constraint support_tickets_user_id_fkey foreign key (user_id) references auth.users(id) on delete set null;
