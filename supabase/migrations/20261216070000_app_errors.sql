-- 앱 오류 기록(익명, 메시지 200자까지) + 관리자 집계 (민 2026-12-16). sid-collect DB에 "app_errors" 로 적용됨.
create table public.app_errors (
  id bigserial primary key,
  sid text not null check (char_length(sid) <= 40),
  screen text check (char_length(screen) <= 40),
  kind text not null check (char_length(kind) <= 20),
  msg text not null check (char_length(msg) <= 200),
  platform text check (char_length(platform) <= 12),
  ver text check (char_length(ver) <= 20),
  at timestamptz not null default now()
);
create index app_errors_at on public.app_errors (at);
alter table public.app_errors enable row level security;
create policy "app_errors insert" on public.app_errors for insert to anon, authenticated with check (true);
revoke all on public.app_errors from anon, authenticated;
grant insert on public.app_errors to anon, authenticated;
grant usage on sequence public.app_errors_id_seq to anon, authenticated;

create function public.admin_errors(days int default 7) returns jsonb
  language sql stable security definer set search_path = public as $$
  with e as (select * from app_errors where at > now() - make_interval(days => days)),
  g as (
    select msg, kind, count(*) as c, count(distinct sid) as sessions, max(at) as last_at,
           mode() within group (order by screen) as screen,
           mode() within group (order by platform) as platform, max(ver) as ver
    from e group by msg, kind order by c desc, last_at desc limit 30
  )
  select jsonb_build_object(
    'total', (select count(*) from e),
    'sessions', (select count(distinct sid) from e),
    'rows', coalesce((select jsonb_agg(to_jsonb(g)) from g), '[]'))
$$;
revoke all on function public.admin_errors(int) from public, anon, authenticated;
grant execute on function public.admin_errors(int) to service_role;
