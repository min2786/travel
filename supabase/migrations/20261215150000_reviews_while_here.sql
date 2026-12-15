-- 후기: 도장을 찍은 곳뿐 아니라 지금 머무는 곳에서도 쓸 수 있어요 (민 2026-12-15)
-- 지금 머무는 곳 = 내가 속한 여행에서 상태가 'current'인 일정의 장소
-- 사진은 최대 4장 (Storage 경로), 본문은 500자까지 (앱 입력칸과 같게)

alter table public.reviews
  add column photos text[] not null default '{}' check (cardinality(photos) <= 4),
  add column updated_at timestamptz not null default now(),
  drop constraint reviews_body_check,
  add constraint reviews_body_check check (char_length(body) <= 500);

create function public.can_review(p text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from stamps s where s.user_id = auth.uid() and s.place_id = p)
      or exists (
        select 1 from items i
        join item_details d on d.item_id = i.id
        where d.place_id = p and i.status = 'current' and public.is_member(i.trip_id))
$$;

drop policy "reviews insert visited" on public.reviews;
create policy "reviews insert visited or here" on public.reviews for insert
  with check (user_id = auth.uid() and public.can_review(place_id));

drop policy "reviews update self" on public.reviews;
create policy "reviews update self" on public.reviews for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
