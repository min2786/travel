-- 세션 단위 이용 경로 (익명 sid 기준, 민 2026-12-16)
create function public.admin_paths(days int default 7) returns jsonb
  language sql stable security definer set search_path = public as $$
  with ev as (
    select sid, screen, ms, id,
      lag(screen) over (partition by sid order by id) as prev
    from app_events where at > now() - make_interval(days => days)
  ), steps as (
    select sid, screen, ms, id from ev where prev is distinct from screen
  ), sess as (
    select sid, array_agg(screen order by id) as p, count(*) as n, sum(ms)::bigint as ms
    from steps group by sid
  ), paths as (
    select array_to_string(p[1:5], ' > ') as path, count(*) as c
    from sess group by 1 order by 2 desc limit 10
  ), exits as (
    select p[array_length(p,1)] as screen, count(*) as c from sess group by 1 order by 2 desc limit 8
  ), firsts as (
    select p[1] as screen, count(*) as c from sess group by 1 order by 2 desc limit 8
  )
  select jsonb_build_object(
    'sessions', (select count(*) from sess),
    'avg_screens', (select round(avg(n),1) from sess),
    'avg_sec', (select round(avg(ms)/1000) from sess),
    'bounce', (select count(*) from sess where n = 1),
    'paths', coalesce((select jsonb_agg(to_jsonb(paths)) from paths), '[]'),
    'exits', coalesce((select jsonb_agg(to_jsonb(exits)) from exits), '[]'),
    'firsts', coalesce((select jsonb_agg(to_jsonb(firsts)) from firsts), '[]'))
$$;
revoke all on function public.admin_paths(int) from public, anon, authenticated;
grant execute on function public.admin_paths(int) to service_role;
