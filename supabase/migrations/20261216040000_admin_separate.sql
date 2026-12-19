-- 관리자 사이트를 앱 로그인과 완전히 분리 (민 2026-12-16): 자체 가입 → 승인제, 앱에는 아무 연결 없음.
-- 20261216030000_admin.sql 의 앱 쪽 변경(is_admin, reviews hidden/정책)은 여기서 되돌려요.
-- 관리자 표는 RLS 켜고 정책 없음 + anon/authenticated 권한 회수 = service_role(edge function admin-api)만 접근.
drop function if exists public.admin_users();
drop function if exists public.admin_stats();
drop function if exists public.admin_reviews();
drop policy if exists "reviews admin update" on public.reviews;
drop policy if exists "reviews admin delete" on public.reviews;
drop policy if exists "reviews read visible" on public.reviews;
create policy "reviews read all" on public.reviews for select using (true);
alter table public.reviews drop column if exists hidden, drop column if exists hidden_reason;
drop policy if exists "inquiries insert self" on public.inquiries;
drop policy if exists "inquiries read own or admin" on public.inquiries;
drop policy if exists "inquiries admin update" on public.inquiries;
drop policy if exists "inquiries admin delete" on public.inquiries;
drop policy if exists "announcements read published" on public.announcements;
drop policy if exists "announcements admin write" on public.announcements;
drop policy if exists "costs admin all" on public.admin_costs;
drop policy if exists "admins read self" on public.admins;
drop function if exists public.is_admin();
drop table public.admins;

create table public.admin_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null default '',
  pw_salt text not null,
  pw_hash text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  role text not null default 'admin' check (role in ('owner', 'admin')),
  must_change boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.admin_login_attempts (
  id bigserial primary key,
  email text not null,
  ok boolean not null,
  at timestamptz not null default now()
);
create table public.admin_secret (k text primary key, v text not null);  -- 토큰 서명 키는 DB 에 직접 넣어요(저장소에 없음)
alter table public.admin_accounts enable row level security;
alter table public.admin_login_attempts enable row level security;
alter table public.admin_secret enable row level security;
alter table public.inquiries enable row level security;
alter table public.announcements enable row level security;
alter table public.admin_costs enable row level security;
revoke all on public.admin_accounts, public.admin_login_attempts, public.admin_secret,
  public.inquiries, public.announcements, public.admin_costs from anon, authenticated;

create function public.admin_stats() returns jsonb
  language sql stable security definer set search_path = public, auth, storage as $$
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
    'inquiries_new', (select count(*) from inquiries where status = 'new'),
    'db_bytes', pg_database_size(current_database()),
    'storage_bytes', coalesce((select sum((metadata ->> 'size')::bigint) from storage.objects), 0),
    'storage_files', (select count(*) from storage.objects),
    'signups_by_day', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d) from (
        select created_at::date d, count(*) n from auth.users
        where created_at > now() - interval '30 days' group by 1) x), '[]'::jsonb)
  )
$$;
create function public.admin_users() returns table (
  id uuid, email text, provider text, display_name text, lang text,
  created_at timestamptz, last_sign_in_at timestamptz, trips bigint, stamps bigint, reviews bigint)
  language sql stable security definer set search_path = public, auth as $$
  select u.id, u.email::text, coalesce(u.raw_app_meta_data ->> 'provider', '')::text,
         p.display_name, p.lang, u.created_at, u.last_sign_in_at,
         (select count(*) from trips t where t.owner_id = u.id),
         (select count(*) from stamps s where s.user_id = u.id),
         (select count(*) from reviews r where r.user_id = u.id)
  from auth.users u left join profiles p on p.id = u.id order by u.created_at desc
$$;
create function public.admin_reviews() returns table (
  id uuid, user_id uuid, email text, place_id text, place_name jsonb, stars int, body text,
  photos text[], created_at timestamptz)
  language sql stable security definer set search_path = public, auth as $$
  select r.id, r.user_id, u.email::text, r.place_id, pl.name, r.stars, r.body, r.photos, r.created_at
  from reviews r left join auth.users u on u.id = r.user_id left join places pl on pl.id = r.place_id
  order by r.created_at desc
$$;
revoke all on function public.admin_stats(), public.admin_users(), public.admin_reviews() from public, anon, authenticated;
grant execute on function public.admin_stats(), public.admin_users(), public.admin_reviews() to service_role;
