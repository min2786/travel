-- 정보 모듈 (민 2026-12-25): 교통 · 상점 · 가게처럼 사실 자료를 모아 두는 모듈
-- 1) 모듈 이름에 info 를 더해요. 버전 저장 · 업데이트 · 되돌리기는 다른 모듈과 같은 표를 써요
alter table public.engine_module_drafts drop constraint if exists engine_module_drafts_module_check;
alter table public.engine_module_drafts add constraint engine_module_drafts_module_check check (module in ('person', 'taste', 'ads', 'info', 'engine'));
alter table public.engine_module_releases drop constraint if exists engine_module_releases_module_check;
alter table public.engine_module_releases add constraint engine_module_releases_module_check check (module in ('person', 'taste', 'ads', 'info', 'engine'));

-- 2) 자동 업데이트 설정 (한 줄)
create table if not exists public.engine_info_settings (
  id smallint primary key default 1 check (id = 1),
  every text not null default 'week' check (every in ('week', 'month', 'off')),
  apply text not null default 'small' check (apply in ('small', 'ask')),
  updated_by text,
  updated_at timestamptz not null default now()
);

-- 3) 새 시간표를 받아 본 기록
create table if not exists public.engine_info_checks (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by text not null,
  result text not null check (result in ('same', 'new', 'applied', 'fail')),
  as_of date not null,
  version integer,
  diff jsonb not null default '[]'::jsonb,
  fails jsonb not null default '[]'::jsonb
);

alter table public.engine_info_settings enable row level security;
alter table public.engine_info_checks enable row level security;
revoke all on public.engine_info_settings, public.engine_info_checks from anon, authenticated;

-- 4) 매주 월요일 한국 시간 04:20 에 admin-modules 를 불러요. 매달·끄기로 바꾸면 함수가 알아서 건너뛰어요
select cron.schedule(
  'engine-info-weekly',
  '20 19 * * 0',
  $$ select net.http_post(
       url := 'https://pmxvusgfgrkopwblrrpo.supabase.co/functions/v1/admin-modules',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{"action": "info_auto"}'::jsonb,
       timeout_milliseconds := 120000
     ) $$
);
