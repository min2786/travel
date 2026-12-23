-- 관리자 공공데이터 탭: "앱에 보이는 곳"을 places 에서 직접 세요 (숨긴 곳 제외). 읽기 전용, 표는 그대로.
-- inserted = 출처별 보이는 곳, in_app/in_app_all = 관광공사/전체 보이는 곳, in_app_pick = 1단계로 고른 관광공사 곳, app_total = 도시별 전체
create or replace function public.admin_kto_status()
 returns jsonb
 language sql
 security definer
 set search_path to 'public'
as $function$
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
  n as materialized (select u.src, v.region, count(*) c, count(*) filter (where v.pick) k from v cross join lateral unnest(v.src) u(src) group by 1, 2),
  t as materialized (select region, count(*) c from v group by 1),
  b as materialized (select admin_kto_status_base() j)
  select b.j || jsonb_build_object(
    'cities', (select coalesce(jsonb_agg(c.x || jsonb_build_object(
        'in_app', coalesce((select n.c from n where n.src = 'kto' and n.region = c.x->>'city'), 0),
        'in_app_pick', coalesce((select n.k from n where n.src = 'kto' and n.region = c.x->>'city'), 0),
        'in_app_all', coalesce((select t.c from t where t.region = c.x->>'city'), 0)) order by c.o), '[]')
      from jsonb_array_elements(b.j->'cities') with ordinality c(x, o)),
    'app_total', (select coalesce(jsonb_object_agg(region, c), '{}') from t),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id, 'name', d.name, 'note', d.note, 'url', d.url, 'license', d.license, 'log', d.log,
        'cities', (select coalesce(jsonb_object_agg(e.key, e.value || jsonb_build_object('inserted',
            coalesce((select n.c from n where n.src = d.id and n.region = e.key), 0))), '{}') from jsonb_each(d.cities) e)
      ) order by d.ord), '[]') from data_sources d))
  from b;
$function$;
