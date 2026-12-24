-- 공공데이터 탭 숫자를 필요할 때만 세기 (민 2026-12-24)
-- 탭은 저장해 둔 숫자만 읽어요. 자료가 바뀌었고 마지막으로 센 지 10분이 넘었을 때만 다시 세요.
-- 바뀌었는지는 데이터베이스가 원래 세고 있는 '표에 넣고 고치고 지운 횟수'로 봐서, 장소를 넣는 일은 느려지지 않아요.

create table if not exists public.admin_counts (
  key text primary key, val jsonb not null default '{}', sig text not null default '', at timestamptz not null default 'epoch', ms int);
alter table public.admin_counts enable row level security;
revoke all on public.admin_counts from public, anon, authenticated;
grant select on public.admin_counts to service_role;

-- 표마다 지금까지 바뀐 횟수
create or replace function public.admin_counts_sig(p_key text) returns text
language sql volatile security definer set search_path to 'public' as $$
  select string_agg((pg_stat_get_tuples_inserted(o) + pg_stat_get_tuples_updated(o) + pg_stat_get_tuples_deleted(o))::text, ',' order by n)
  from (select n, o from unnest(case p_key when 'list' then array['public.kto_city'::regclass, 'public.kto_detail'::regclass, 'public.kto_list'::regclass]
    else array['public.places'::regclass] end) with ordinality u(o, n)) t;
$$;

create or replace function public.admin_counts_due() returns boolean
language sql volatile security definer set search_path to 'public' as $$
  select exists(select 1 from admin_counts c where c.at < now() - interval '10 minutes' and c.sig <> admin_counts_sig(c.key));
$$;

-- 무거운 세기 1: 앱에 보이는 곳을 출처별·도시별로
create or replace function public.admin_count_app() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  with v as materialized (
    select p.region, p.id like 'kto-%' as pick, array_remove(array[
      case when s ? 'kto' then 'kto' end,
      case when s ? 'dgfood' then 'daegufood' end,
      case when s ? 'century' then 'century' end,
      case when s ? 'market' then 'market' end,
      case when s ? 'seoulnight' then 'seoul_night' end,
      case when s ?| array['yongsan','sd','sn','gwangjin'] then 'seoul_gu' end,
      case when s ? 'visitseoul' then case p.kind when 'must' then 'visitseoul_sight' when 'shop' then 'visitseoul_shop' else 'visitseoul_food' end end
    ], null) as src
    from places p cross join lateral (select case when jsonb_typeof(p.detail->'src') = 'object' then p.detail->'src' else '{}'::jsonb end) x(s)
    where p.detail->'hidden' is distinct from 'true'::jsonb
  ),
  n as (select u.src, v.region, count(*) c, count(*) filter (where v.pick) k from v cross join lateral unnest(v.src) u(src) group by 1, 2),
  ns as (select src, jsonb_object_agg(region, jsonb_build_object('c', c, 'k', k)) o from n group by 1)
  select jsonb_build_object(
    'src', (select coalesce(jsonb_object_agg(src, o), '{}') from ns),
    'total', (select coalesce(jsonb_object_agg(region, c), '{}') from (select region, count(*) c from v group by 1) t));
$$;

-- 무거운 세기 2: 서울 구별 (세는 방법은 그대로, 이름만 바꿔요)
do $$ begin
  if to_regprocedure('public.admin_count_areas()') is null then alter function public.admin_seoul_areas() rename to admin_count_areas; end if;
end $$;
create or replace function public.admin_seoul_areas() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select val || jsonb_build_object('at', at) from admin_counts where key = 'areas';
$$;

-- 바뀐 것만 다시 세요. 누가 이미 세고 있으면 그냥 끝나요
create or replace function public.admin_counts_run(p_force boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public' set statement_timeout to '100s' as $$
declare r record; s text; t timestamptz; v jsonb; done text[] := '{}';
begin
  if not pg_try_advisory_xact_lock(hashtext('admin_counts_run')) then return jsonb_build_object('busy', true); end if;
  for r in select key, sig, at from admin_counts order by key loop
    s := admin_counts_sig(r.key);   -- 세기 전에 적어 둬요. 세는 동안 바뀐 것은 다음에 다시 세요
    continue when not p_force and (r.sig = s or r.at > now() - interval '10 minutes');
    t := clock_timestamp();
    if r.key = 'app' then v := admin_count_app();
    elsif r.key = 'areas' then v := admin_count_areas();
    else perform admin_kto_stats_refresh(); v := '{}'; end if;
    update admin_counts set val = v, sig = s, at = now(), ms = round(extract(epoch from clock_timestamp() - t) * 1000) where key = r.key;
    done := done || r.key;
  end loop;
  return jsonb_build_object('done', done);
end $$;

-- 읽는 쪽: 저장해 둔 숫자를 붙이기만 해요
do $$ declare d text; begin
  d := pg_get_functiondef('public.admin_kto_status_base'::regproc);
  d := regexp_replace(d, ',\s*''in_app'', \(select count\(\*\) from places p where p\.region = c\.city and p\.id like ''kto-%''\),\s*''in_app_all'', \(select count\(\*\) from places p where p\.region = c\.city\)', '');
  if d ~ 'from places' then raise exception 'admin_kto_status_base: 장소 세기가 남아 있어요'; end if;
  execute d;
end $$;
create or replace function public.admin_kto_status() returns jsonb
language sql volatile security definer set search_path to 'public' as $$
  with b as materialized (select admin_kto_status_base() j),
  a as materialized (select val, at from admin_counts where key = 'app')
  select b.j || jsonb_build_object(
    'cities', (select coalesce(jsonb_agg(c.x || jsonb_build_object(
        'in_app', coalesce((a.val#>>array['src', 'kto', c.x->>'city', 'c'])::int, 0),
        'in_app_pick', coalesce((a.val#>>array['src', 'kto', c.x->>'city', 'k'])::int, 0),
        'in_app_all', coalesce((a.val#>>array['total', c.x->>'city'])::int, 0)) order by c.o), '[]')
      from jsonb_array_elements(b.j->'cities') with ordinality c(x, o)),
    'app_total', coalesce(a.val->'total', '{}'),
    'counted_at', a.at,
    'counting', admin_counts_due(),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id, 'name', d.name, 'note', d.note, 'url', d.url, 'license', d.license, 'log', d.log,
        'cities', (select coalesce(jsonb_object_agg(e.key, e.value || jsonb_build_object('inserted',
            coalesce((a.val#>>array['src', d.id, e.key, 'c'])::int, 0))), '{}') from jsonb_each(d.cities) e)
      ) order by d.ord), '[]') from data_sources d))
  from b, a;
$$;

revoke all on function public.admin_counts_sig(text), public.admin_counts_due(), public.admin_count_app(), public.admin_count_areas(), public.admin_seoul_areas(), public.admin_counts_run(boolean), public.admin_kto_status(), public.admin_kto_status_base() from public, anon, authenticated;
grant execute on function public.admin_counts_due(), public.admin_seoul_areas(), public.admin_counts_run(boolean), public.admin_kto_status() to service_role;

insert into public.admin_counts (key) values ('app'), ('areas'), ('list') on conflict do nothing;
select public.admin_counts_run(true);
-- 10분마다 무조건 세던 예약은 없애요
select cron.unschedule('kto-status-cache') where exists (select 1 from cron.job where jobname = 'kto-status-cache');
