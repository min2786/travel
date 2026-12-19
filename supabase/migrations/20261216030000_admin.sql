-- 관리자 페이지 (2026-12-16): 관리자 명단 + 관리자만 쓰는 읽기/관리 함수 + 문의·공지·비용 표
-- 보안은 화면이 아니라 DB 가 지켜요: 관리자가 아니면 아래 함수·정책이 전부 거절해요.

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
create policy "admins read self" on public.admins for select using (user_id = auth.uid());

create function public.is_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 후기 숨김 (삭제 대신 앱에서만 가리기)
alter table public.reviews
  add column hidden boolean not null default false,
  add column hidden_reason text;
drop policy "reviews read all" on public.reviews;
create policy "reviews read visible" on public.reviews for select
  using (hidden = false or user_id = auth.uid() or public.is_admin());
create policy "reviews admin update" on public.reviews for update
  using (public.is_admin()) with check (public.is_admin());
create policy "reviews admin delete" on public.reviews for delete using (public.is_admin());

-- 문의
create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  category text not null default 'etc' check (category in ('bug', 'place', 'account', 'etc')),
  body text not null check (char_length(body) between 1 and 2000),
  lang text,
  contact text,
  status text not null default 'new' check (status in ('new', 'doing', 'done')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.inquiries enable row level security;
create policy "inquiries insert self" on public.inquiries for insert
  with check (user_id = auth.uid() or user_id is null);
create policy "inquiries read own or admin" on public.inquiries for select
  using (user_id = auth.uid() or public.is_admin());
create policy "inquiries admin update" on public.inquiries for update
  using (public.is_admin()) with check (public.is_admin());
create policy "inquiries admin delete" on public.inquiries for delete using (public.is_admin());

-- 공지·홍보 (앱·공식 홈페이지가 published 만 읽어요)
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'notice' check (kind in ('notice', 'promo', 'event')),
  title jsonb not null default '{}'::jsonb,   -- {ja, ko, en}
  body jsonb not null default '{}'::jsonb,
  link_url text,
  published boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
create policy "announcements read published" on public.announcements for select
  using (public.is_admin() or (published and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())));
create policy "announcements admin write" on public.announcements for all
  using (public.is_admin()) with check (public.is_admin());

-- 비용 기록 (API·서버 요금은 자동으로 못 가져와서 직접 적어요)
create table public.admin_costs (
  id uuid primary key default gen_random_uuid(),
  month date not null,                 -- 해당 월 1일
  service text not null,               -- Supabase, Cloudflare, Claude API, Apple Developer …
  amount_krw integer not null default 0,
  note text,
  created_at timestamptz not null default now()
);
alter table public.admin_costs enable row level security;
create policy "costs admin all" on public.admin_costs for all
  using (public.is_admin()) with check (public.is_admin());

-- 사용자 목록 (이메일·로그인 방식은 auth 에 있어서 함수로)
create function public.admin_users() returns table (
  id uuid, email text, provider text, display_name text, lang text,
  created_at timestamptz, last_sign_in_at timestamptz,
  trips bigint, stamps bigint, reviews bigint)
  language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select u.id, u.email::text, coalesce(u.raw_app_meta_data ->> 'provider', '')::text,
         p.display_name, p.lang, u.created_at, u.last_sign_in_at,
         (select count(*) from trips t where t.owner_id = u.id),
         (select count(*) from stamps s where s.user_id = u.id),
         (select count(*) from reviews r where r.user_id = u.id)
  from auth.users u left join profiles p on p.id = u.id
  order by u.created_at desc;
end $$;

-- 한눈에 보는 숫자 (용량 포함)
create function public.admin_stats() returns jsonb
  language plpgsql stable security definer set search_path = public, auth, storage as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'active_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'providers', coalesce((select jsonb_object_agg(p, c) from (
        select coalesce(raw_app_meta_data ->> 'provider', '?') p, count(*) c from auth.users group by 1) x), '{}'::jsonb),
    'langs', coalesce((select jsonb_object_agg(l, c) from (
        select coalesce(lang, '?') l, count(*) c from profiles group by 1) x), '{}'::jsonb),
    'trips', (select count(*) from trips),
    'items', (select count(*) from items),
    'stamps', (select count(*) from stamps),
    'reviews', (select count(*) from reviews),
    'reviews_hidden', (select count(*) from reviews where hidden),
    'inquiries_new', (select count(*) from inquiries where status = 'new'),
    'db_bytes', pg_database_size(current_database()),
    'storage_bytes', coalesce((select sum((metadata ->> 'size')::bigint) from storage.objects), 0),
    'storage_files', (select count(*) from storage.objects),
    'signups_by_day', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d) from (
        select created_at::date d, count(*) n from auth.users
        where created_at > now() - interval '30 days' group by 1) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;

revoke all on function public.admin_users() from public, anon;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_users() to authenticated;
grant execute on function public.admin_stats() to authenticated;

-- 후기 목록(작성자 이메일 포함)
create function public.admin_reviews() returns table (
  id uuid, user_id uuid, email text, place_id text, place_name jsonb, stars int, body text,
  photos text[], hidden boolean, hidden_reason text, created_at timestamptz)
  language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select r.id, r.user_id, u.email::text, r.place_id, pl.name, r.stars, r.body, r.photos,
         r.hidden, r.hidden_reason, r.created_at
  from reviews r left join auth.users u on u.id = r.user_id left join places pl on pl.id = r.place_id
  order by r.created_at desc;
end $$;
revoke all on function public.admin_reviews() from public, anon;
grant execute on function public.admin_reviews() to authenticated;

-- 민 계정을 관리자로
insert into public.admins (user_id, note)
select id, '민 (대표)' from auth.users where email = 'sungmin8410@gmail.com'
on conflict do nothing;

create trigger inquiries_touch before update on public.inquiries for each row execute function public.touch();
create trigger announcements_touch before update on public.announcements for each row execute function public.touch();
