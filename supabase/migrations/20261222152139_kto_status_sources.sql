-- 공공데이터 탭 응답(admin_kto_status)에 출처별 자료 현황(sources)을 더해요. 나머지는 그대로예요. (2026-12-23 서버에 적용됨)
alter function public.admin_kto_status() rename to admin_kto_status_base;
create function public.admin_kto_status() returns jsonb language sql security definer set search_path to 'public' as $function$
  select admin_kto_status_base() || jsonb_build_object('sources', (select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'name', d.name, 'note', d.note, 'url', d.url, 'license', d.license, 'log', d.log,
    'cities', case when d.id = 'kto' then (select jsonb_object_agg(e.key, e.value || jsonb_build_object('inserted',
        (select count(*) from places p where p.region = e.key and p.id like 'kto-%'))) from jsonb_each(d.cities) e) else d.cities end
  ) order by d.ord), '[]') from data_sources d));
$function$;
revoke all on function public.admin_kto_status() from public, anon, authenticated;
grant execute on function public.admin_kto_status() to service_role;
