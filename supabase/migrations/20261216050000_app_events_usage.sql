-- 앱 화면 기록(익명) + 용량 일일 기록 + 화면 통계 (민 2026-12-16). sid-collect DB에 "app_events_and_usage_snapshots" 로 적용됨.
create table public.app_events (
  id bigserial primary key,
  sid text not null check (char_length(sid) <= 40),
  screen text not null check (char_length(screen) <= 40),
  ms integer not null check (ms between 0 and 3600000),
  platform text check (char_length(platform) <= 12),
  lang text check (char_length(lang) <= 5),
  ver text check (char_length(ver) <= 20),
  at timestamptz not null default now()
);
create index app_events_at on public.app_events (at);
alter table public.app_events enable row level security;
create policy "app_events insert" on public.app_events for insert to anon, authenticated with check (true);
revoke all on public.app_events from anon, authenticated;
grant insert on public.app_events to anon, authenticated;       -- 넣기만. 읽기는 관리자 서버(service_role)만
grant usage on sequence public.app_events_id_seq to anon, authenticated;

create table public.usage_snapshots (
  day date primary key default current_date,
  db_bytes bigint not null,
  storage_bytes bigint not null,
  users integer not null,
  events integer not null default 0
);
alter table public.usage_snapshots enable row level security;
revoke all on public.usage_snapshots from anon, authenticated;

create function public.take_usage_snapshot() returns void
  language sql security definer set search_path = public, auth, storage as $$
  insert into usage_snapshots (day, db_bytes, storage_bytes, users, events)
  select current_date, pg_database_size(current_database()),
         coalesce((select sum((metadata ->> 'size')::bigint) from storage.objects), 0),
         (select count(*) from auth.users),
         (select count(*) from app_events where at > now() - interval '1 day')
  on conflict (day) do update set db_bytes = excluded.db_bytes, storage_bytes = excluded.storage_bytes,
    users = excluded.users, events = excluded.events
$$;
revoke all on function public.take_usage_snapshot() from public, anon, authenticated;
grant execute on function public.take_usage_snapshot() to service_role;

create function public.admin_screens(days int default 7) returns table (
  screen text, views bigint, sessions bigint, avg_ms numeric, total_ms bigint)
  language sql stable security definer set search_path = public as $$
  select screen, count(*), count(distinct sid), round(avg(ms)), sum(ms)::bigint
  from app_events where at > now() - make_interval(days => days)
  group by screen order by 2 desc
$$;
revoke all on function public.admin_screens(int) from public, anon, authenticated;
grant execute on function public.admin_screens(int) to service_role;

-- 매일 15:10 UTC(=00:10 KST) 용량 기록. 15:20 UTC 에 admin-api daily_check(알람) 크론은 비밀키가 들어가서 DB에만 있어요.
select cron.schedule('usage-snapshot', '10 15 * * *', 'select public.take_usage_snapshot()');
