-- 여행자 후기 에디터 (민 2026-12-31): 관리자가 지정한 사람은 도착이나 도장 없이도 어느 장소에나 후기를 써요.
-- 지정은 서버 함수 admin-share 만 해요. 앱은 "내가 에디터인지"만 읽어요.
create table public.review_editors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  memo text not null default '' check (char_length(memo) <= 200),
  added_by text,
  added_at timestamptz not null default now()
);
alter table public.review_editors enable row level security;
revoke all on public.review_editors from public, anon, authenticated;
grant select (user_id) on public.review_editors to authenticated;
create policy "review_editors read self" on public.review_editors for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.can_review(p text)
returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select exists (select 1 from stamps s where s.user_id = auth.uid() and s.place_id = p)
      or exists (select 1 from review_editors e where e.user_id = auth.uid())
      or exists (
        select 1 from items i
        join item_details d on d.item_id = i.id
        where d.place_id = p and i.status = 'current' and public.is_member(i.trip_id))
$function$;

-- 에디터가 이름으로 장소를 찾아요. 에디터가 아니면 빈 목록이에요. 숨긴 장소는 빼요.
create function public.review_places(p_q text)
returns table (id text, kind text, name jsonb, region text, addr text)
language sql stable security definer set search_path to ''
as $function$
  with q as materialized (select btrim(lower(left(coalesce(p_q, ''), 40))) t
    where exists (select 1 from public.review_editors e where e.user_id = (select auth.uid()))),
  h as materialized (select i.id from q, public.places_idx i where char_length(q.t) >= 2 and strpos(i.t, q.t) > 0 limit 400)
  select p.id, p.kind, p.name, p.region, case when jsonb_typeof(p.detail->'addr') = 'object' then p.detail->'addr'->>'ko' else p.detail->>'addr' end
  from q, h join public.places p on p.id = h.id
  where p.detail->'hidden' is distinct from 'true'::jsonb
  order by replace(lower(p.name->>'ko'), ' ', '') = replace(q.t, ' ', '') desc, strpos(lower(p.name->>'ko'), q.t) = 0, char_length(p.name->>'ko'), p.id
  limit 30
$function$;
revoke all on function public.review_places(text) from public, anon;
grant execute on function public.review_places(text) to authenticated;
