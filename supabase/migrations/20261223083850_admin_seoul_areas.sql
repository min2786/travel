-- 관리자 사이트 공공데이터 탭: 서울 구별로 앱에 보이는 곳을 종류별로 한 번에 세요 (숨긴 곳 제외).
-- 전에는 admin-places 함수가 1,000곳씩 차례로 읽어서 셌어요. 세는 규칙은 같아요: 위치 글의 구 이름이 먼저, 없으면 주소.
create or replace function public.admin_seoul_areas()
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  with x as materialized (
    select kind, detail->'info'->'where'->>'ko' as w, detail->>'addr' as a
    from places
    where region = 'seoul' and (detail->>'hidden') is distinct from 'true'
  ),
  gu as (select array(select n || '구' from unnest(string_to_array('종로 중 용산 성동 광진 동대문 중랑 성북 강북 도봉 노원 은평 서대문 마포 양천 강서 구로 금천 영등포 동작 관악 서초 강남 송파 강동', ' ')) n) as names),
  g as (
    select x.kind, coalesce(
      (select left(t, -1) from unnest(string_to_array(translate(x.w, E',()\t\n\r', '      '), ' ')) with ordinality u(t, o) where t = any((select names from gu)::text[]) order by o limit 1),
      (select left(t, -1) from unnest(string_to_array(translate(x.a, E',()\t\n\r', '      '), ' ')) with ordinality u(t, o) where t = any((select names from gu)::text[]) order by o limit 1)
    ) as name
    from x
  ),
  c as (select name, kind, count(*) as n from g group by 1, 2),
  j as (select name, jsonb_object_agg(kind, n) as k from c where name is not null group by 1)
  select jsonb_build_object(
    'areas', (select coalesce(jsonb_object_agg(name, k), '{}') from j),
    'none', (select coalesce(sum(n), 0) from c where name is null));
$function$;

revoke all on function public.admin_seoul_areas() from public, anon, authenticated;
grant execute on function public.admin_seoul_areas() to service_role;
