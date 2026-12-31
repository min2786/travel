-- 앞의 review_places 가 실제 서버에서 시간 초과로 끊겨서, 이름을 먼저 찾아 두고 그 장소만 읽게 바꿨어요. 이름이 같으면 관광지가 먼저예요.
create or replace function public.review_places(p_q text)
returns table (id text, kind text, name jsonb, region text, addr text)
language plpgsql stable security definer set search_path to ''
as $function$
declare q text := btrim(lower(left(coalesce(p_q, ''), 40))); ids text[];
begin
  if char_length(q) < 2 or not exists (select 1 from public.review_editors e where e.user_id = auth.uid()) then return; end if;
  ids := array(select i.id from public.places_idx i where strpos(i.t, q) > 0 limit 400);
  return query
    select p.id, p.kind, p.name, p.region, case when jsonb_typeof(p.detail->'addr') = 'object' then p.detail->'addr'->>'ko' else p.detail->>'addr' end
    from public.places p
    where p.id = any(ids) and p.detail->'hidden' is distinct from 'true'::jsonb
    order by replace(lower(p.name->>'ko'), ' ', '') = replace(q, ' ', '') desc, strpos(lower(p.name->>'ko'), q) = 0, p.kind = 'must' desc, char_length(p.name->>'ko'), p.id
    limit 30;
end
$function$;
