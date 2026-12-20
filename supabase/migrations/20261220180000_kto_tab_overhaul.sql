-- 공공데이터 탭 개편 (2026-12-20, 적용 완료): 언어별 상세 수(det_lang), 장소별 받은 날·원본 수정일, API 사용량 요약.
do $$ declare d text; begin
 d := pg_get_functiondef('public.admin_kto_status'::regproc);
 if position($q$'det_lang'$q$ in d) = 0 then
  if position($q$'oldest_detail',$q$ in d) = 0 then raise exception 'pattern not found'; end if;
  execute replace(d, $q$'oldest_detail',$q$, $q$'det_lang', (select coalesce(jsonb_object_agg(y.lang, y.n), '{}') from (select d.lang, count(*) n from kto_detail d join kto_list l using (lang, content_id) where l.city = c.city and d.data is not null group by d.lang) y),
        'oldest_detail',$q$);
 end if;
end $$;

create or replace function public.admin_kto_places(p_city text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(r order by r.stale desc, r.got desc nulls last), '[]'::jsonb) from (
    select p.id, p.name->>'ko' as name, p.kind,
      d.fetched_at as got, d.modified as got_mod, l.item->>'modifiedtime' as src_mod,
      (l.item->>'modifiedtime') is not null and d.modified is not null and (l.item->>'modifiedtime') > d.modified as stale
    from places p
    left join kto_detail d on d.lang = 'ko' and d.content_id = substr(p.id, 5)
    left join kto_list l on l.lang = 'ko' and l.content_id = substr(p.id, 5) and l.city = p.region
    where p.region = p_city and p.id like 'kto-%'
  ) r
$$;

create or replace function public.admin_api_usage() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(x order by x.service), '[]'::jsonb) from (
    select service,
      coalesce(sum(calls) filter (where day = (now() at time zone 'Asia/Seoul')::date), 0) as today,
      coalesce(sum(calls) filter (where day > (now() at time zone 'Asia/Seoul')::date - 7), 0) as d7,
      coalesce(sum(calls), 0) as d30,
      coalesce(sum(errors), 0) as errors30,
      max(day) as last_day
    from api_calls where day > (now() at time zone 'Asia/Seoul')::date - 30 group by service
  ) x
$$;
revoke all on function public.admin_kto_places(text), public.admin_api_usage() from public, anon, authenticated;
