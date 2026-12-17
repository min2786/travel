-- 관리 페이지 > 앱 관리 > 데이터 탭: 장소·후기 편집 (민 2026-12-17)
-- 1) 후기 숨김: 숨긴 후기는 쓴 사람만 보여요. 숨김 칸은 관리자 서버(service_role)만 바꿀 수 있어요.
alter table public.reviews
  add column if not exists hidden boolean not null default false,
  add column if not exists hidden_reason text,
  add column if not exists hidden_by text,
  add column if not exists hidden_at timestamptz;

drop policy if exists "reviews read all" on public.reviews;
drop policy if exists "reviews read visible" on public.reviews;
create policy "reviews read visible" on public.reviews for select
  using (not hidden or user_id = (select auth.uid()));

create or replace function public.reviews_keep_moderation() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.hidden := false; new.hidden_reason := null; new.hidden_by := null; new.hidden_at := null;
    else
      new.hidden := old.hidden; new.hidden_reason := old.hidden_reason; new.hidden_by := old.hidden_by; new.hidden_at := old.hidden_at;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists reviews_keep_moderation on public.reviews;
create trigger reviews_keep_moderation before insert or update on public.reviews
  for each row execute function public.reviews_keep_moderation();

-- 2) 장소 사진: [{url, path, by, at}] 순서대로, 첫 장이 대표 사진
alter table public.places add column if not exists photos jsonb not null default '[]'::jsonb;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('place-photos', 'place-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- 3) 수정 기록 (관리자 서버만 읽고 써요)
create table if not exists public.admin_data_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor text not null,
  target text not null,          -- place | review
  target_id text not null,
  action text not null,          -- create | update | delete | hide | unhide | photo_add | photo_remove | photo_order | restore
  before jsonb,
  after jsonb,
  note text
);
create index if not exists admin_data_log_target on public.admin_data_log (target, target_id, id desc);
alter table public.admin_data_log enable row level security;
revoke all on public.admin_data_log from anon, authenticated;

-- 4) 관리자 후기 목록에 숨김 정보 더하기
drop function if exists public.admin_reviews();
create function public.admin_reviews()
 returns table(id uuid, user_id uuid, email text, place_id text, place_name jsonb, stars integer, body text, photos text[],
               created_at timestamptz, hidden boolean, hidden_reason text, hidden_by text, hidden_at timestamptz, lang text, home_city text, region text)
 language sql stable security definer set search_path to 'public', 'auth'
as $$
  select r.id, r.user_id, u.email::text, r.place_id, pl.name, r.stars, r.body, r.photos, r.created_at,
         r.hidden, r.hidden_reason, r.hidden_by, r.hidden_at, r.lang, r.home_city, pl.region
  from reviews r left join auth.users u on u.id = r.user_id left join places pl on pl.id = r.place_id
  order by r.created_at desc
$$;
revoke all on function public.admin_reviews() from public, anon, authenticated;
grant execute on function public.admin_reviews() to service_role;
