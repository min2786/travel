-- 관리자 공공데이터 탭이 느리던 문제: 도시별 받은 현황 집계(kto_list 4.6만 · kto_detail 5천 줄)를
-- 탭을 열 때마다 하지 않고 10분마다 미리 계산해 두고, 탭에서는 읽기만 해요.
create table if not exists public.kto_status_cache (
  id int primary key default 1 check (id = 1),
  cities jsonb not null default '{}',
  at timestamptz not null default now()
);
alter table public.kto_status_cache enable row level security;
revoke all on public.kto_status_cache from anon, authenticated;

create or replace function public.admin_kto_stats_refresh() returns void
language sql security definer set search_path to 'public' as $$
  with li as (select city, lang, count(*) n from kto_list group by city, lang),
  listed as (select city, jsonb_object_agg(lang, n) o from li group by city),
  dl as (
    select l.city, d.lang, count(*) filter (where d.has) nd, min(d.fetched_at) old
    from (select lang, content_id, fetched_at, data is not null as has from kto_detail) d
    join kto_list l using (lang, content_id) group by l.city, d.lang),
  det as (
    select city, sum(nd) details, coalesce(jsonb_object_agg(lang, nd) filter (where nd > 0), '{}') det_lang, min(old) oldest
    from dl group by city)
  insert into kto_status_cache (id, cities, at)
  select 1, coalesce(jsonb_object_agg(c.city, jsonb_build_object(
      'listed', coalesce(listed.o, '{}'), 'details', coalesce(det.details, 0),
      'det_lang', coalesce(det.det_lang, '{}'), 'oldest_detail', det.oldest)), '{}'), now()
  from kto_city c left join listed on listed.city = c.city left join det on det.city = c.city
  on conflict (id) do update set cities = excluded.cities, at = excluded.at
$$;

create or replace function public.admin_kto_status() returns jsonb
language sql security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'today', (select coalesce(jsonb_object_agg(service, calls), '{}') from kto_usage where day = (now() at time zone 'Asia/Seoul')::date),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'service', service, 'calls', calls) order by day), '[]') from kto_usage where day > (now() at time zone 'Asia/Seoul')::date - 14),
    'cities', (select coalesce(jsonb_agg(jsonb_build_object(
        'city', c.city, 'ord', c.ord, 'enabled', c.enabled, 'max', c.max, 'phase', c.phase, 'cursor', c.cursor,
        'list_started_at', c.list_started_at, 'list_done_at', c.list_done_at, 'picked_at', c.picked_at, 'built_at', c.built_at,
        'next_list_at', c.next_list_at, 'note', c.note, 'updated_at', c.updated_at,
        'picked', coalesce(jsonb_array_length(c.picked), 0),
        'built', coalesce(jsonb_array_length(c.data->'places'), 0),
        'famous_found', coalesce(jsonb_array_length(c.data->'famous'->'found'), 0),
        'famous_missing', c.data->'famous'->'missing',
        'listed', coalesce(s.cities->c.city->'listed', '{}'),
        'details', coalesce((s.cities->c.city->>'details')::int, 0),
        'det_lang', coalesce(s.cities->c.city->'det_lang', '{}'),
        'oldest_detail', s.cities->c.city->'oldest_detail',
        'in_app', (select count(*) from places p where p.region = c.city and p.id like 'kto-%'),
        'in_app_all', (select count(*) from places p where p.region = c.city)
      ) order by c.ord), '[]') from kto_city c left join kto_status_cache s on s.id = 1),
    'log', (select coalesce(jsonb_agg(to_jsonb(g) order by g.id desc), '[]') from (select id, at, city, msg, calls from kto_log order by id desc limit 30) g),
    'locked', (select until > now() from kto_lock where id = 1),
    'stats_at', (select at from kto_status_cache where id = 1)
  );
$$;
revoke all on function public.admin_kto_stats_refresh(), public.admin_kto_status() from public, anon, authenticated;
grant execute on function public.admin_kto_stats_refresh(), public.admin_kto_status() to service_role;

select public.admin_kto_stats_refresh();
select cron.schedule('kto-status-cache', '4-59/10 * * * *', 'select public.admin_kto_stats_refresh()');
