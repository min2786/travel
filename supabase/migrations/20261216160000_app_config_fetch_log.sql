-- 앱 업데이트 기록 (민 2026-12-16 승인 "기록 표 만들어"). 앱이 관리자 게시본을 받을 때마다 결과를 남겨요.
-- 남기는 것: 게시 버전, 결과(받음 · 검사 실패 · 받기 실패 · 되돌림), 실패 이유, 앱 버전, OS. 개인 정보(사람·기기 번호)는 없어요.
-- 앱은 쓰기만(로그인 없이도), 읽기는 관리자 서버(service_role)만. 90일 지난 기록은 매일 지워요.
create table public.app_config_fetch_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('applied', 'invalid', 'fetch_failed', 'reverted')),
  version int check (version between 0 and 1000000),
  reason text check (char_length(reason) <= 200),
  app_version text check (char_length(app_version) <= 20),
  os text check (os in ('ios', 'android', 'web', 'windows', 'macos'))
);
create index app_config_fetch_log_at on public.app_config_fetch_log (at desc);
create index app_config_fetch_log_ver on public.app_config_fetch_log (version, kind);

alter table public.app_config_fetch_log enable row level security;
revoke all on public.app_config_fetch_log from anon, authenticated;
grant insert (kind, version, reason, app_version, os) on public.app_config_fetch_log to anon, authenticated;
create policy "fetch log write" on public.app_config_fetch_log for insert to anon, authenticated with check (true);

-- 관리자 버전 탭: 버전마다 받은 수 · 실패 수 · 되돌린 수 · 마지막 실패 이유
create function public.admin_config_fetch_stats() returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'version')::int desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'version', version,
      'applied', count(*) filter (where kind = 'applied'),
      'invalid', count(*) filter (where kind = 'invalid'),
      'fetch_failed', count(*) filter (where kind = 'fetch_failed'),
      'reverted', count(*) filter (where kind = 'reverted'),
      'last_at', max(at),
      'last_fail', (select l.reason from public.app_config_fetch_log l
                     where l.version = g.version and l.kind <> 'applied' order by l.at desc limit 1),
      'os', (select jsonb_object_agg(os, n) from (select coalesce(l.os, '?') os, count(*) n from public.app_config_fetch_log l
              where l.version = g.version and l.kind = 'applied' group by 1) o)
    ) x
    from public.app_config_fetch_log g where version is not null group by version
  ) t
$$;
revoke all on function public.admin_config_fetch_stats() from public, anon, authenticated;
grant execute on function public.admin_config_fetch_stats() to service_role;

select cron.schedule('config-fetch-log-prune', '30 15 * * *',
  $$delete from public.app_config_fetch_log where at < now() - interval '90 days'$$);
