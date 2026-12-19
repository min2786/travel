-- ミチクサ韓国 · 첫 스키마 (2026-12-15)
-- 사용자 · 여행 · 멤버/역할 · 일정(함께/나만) · 초대 · 위치 공유 · 후기 · 도장 · 푸시 토큰 · 장소
-- 모든 표에 RLS. 친구의 "나만" 일정은 시간만 보이고 이름·장소는 item_details 에서 막혀요.

create extension if not exists pgcrypto;

-- ───────── 프로필 ─────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  lang text check (lang in ('ja', 'ko', 'en')),  -- null = 아직 안 고름 (앱이 기기 지역으로 정함)
  -- 여행 취향 (앱 tasteStore 와 같은 모양: who, expect, likes, pace, avoid, budget)
  taste jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 가입하면 프로필 자동 생성
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name'),
          new.raw_user_meta_data ->> 'avatar_url');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────── 장소 (큐레이션 데이터, 모두 읽기 전용) ─────────
create table public.places (
  id text primary key,
  region text not null,               -- daegu, seoul, busan, gyeongju …
  kind text not null,                 -- eat, cafe, see, shop, stay, transit
  name jsonb not null,                -- {ja, ko, en}
  lat double precision,
  lng double precision,
  hours jsonb,                        -- {open:"10:00", close:"22:00", lastOrder:"21:30", closedDays:[…]}
  curators int not null default 0,    -- 현지인 N명 추천
  editor_pick boolean not null default false,
  detail jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ───────── 여행 ─────────
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '',
  regions text[] not null default '{}',
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  trip_type text not null default 'all' check (trip_type in ('all', 'team', 'sep')),
  arrival jsonb,                      -- {flight:"TW241", at:"2026-12-21T11:05+09:00"}
  departure jsonb,
  hotel jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  team text,                          -- 팀으로: A, B …
  color text,                         -- 멤버마다 고정 링 색
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

-- 이 사용자가 여행 멤버인지 / 편집할 수 있는지 (RLS 재귀를 피하려고 security definer)
create function public.is_member(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from trip_members where trip_id = t and user_id = auth.uid())
$$;
create function public.can_edit(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from trip_members where trip_id = t and user_id = auth.uid() and role in ('owner', 'editor'))
$$;
create function public.is_owner(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from trips where id = t and owner_id = auth.uid())
$$;

-- 여행을 만들면 만든 사람이 방장 멤버
create function public.handle_new_trip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into trip_members (trip_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end $$;
create trigger on_trip_created after insert on public.trips
  for each row execute function public.handle_new_trip();

-- ───────── 일정 ─────────
-- 시간·순서·공개 범위만. 이름·장소는 item_details (나만 일정은 본인만 읽어요)
create table public.items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  day int not null check (day >= 1),
  position int not null,
  start_min int,                      -- 0시부터 분
  stay_min int not null default 60,
  fixed boolean not null default false,          -- 꼭 지킬 일정
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  team text,                                     -- 팀으로: 이 팀만 (null = 전체)
  status text not null default 'upcoming' check (status in ('upcoming', 'current', 'done', 'skipped')),
  leg jsonb,                                     -- 이 카드로 오는 이동 {mode, minutes, art}
  created_by uuid not null default auth.uid() references auth.users (id),
  updated_by uuid default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_trip_day on public.items (trip_id, day, position);

create table public.item_details (
  item_id uuid primary key references public.items (id) on delete cascade,
  kind text not null,                 -- eat, cafe, must, shop, stay, transit, end
  place_id text references public.places (id),
  name jsonb not null,                -- {ja, ko, en}
  sub jsonb,
  note text
);

-- ───────── 초대 (LINE 링크 · QR) ─────────
create table public.trip_invites (
  token text primary key default encode(gen_random_bytes(12), 'hex'),
  trip_id uuid not null references public.trips (id) on delete cascade,
  role text not null default 'editor' check (role in ('editor', 'viewer')),
  created_by uuid not null default auth.uid() references auth.users (id),
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now()
);

-- 초대 받은 사람이 참가 (토큰 확인 후 멤버 추가)
create function public.join_trip(invite text) returns uuid
language plpgsql security definer set search_path = public as $$
declare r trip_invites;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select * into r from trip_invites where token = invite and expires_at > now();
  if not found then raise exception 'invalid or expired invite'; end if;
  insert into trip_members (trip_id, user_id, role) values (r.trip_id, auth.uid(), r.role)
  on conflict (trip_id, user_id) do nothing;
  return r.trip_id;
end $$;

-- ───────── 위치 공유 (기본 꺼짐 · 여행 끝나면 자동 종료) ─────────
create table public.location_shares (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  precision text not null default 'near' check (precision in ('near', 'exact')),
  lat double precision,
  lng double precision,
  updated_at timestamptz not null default now(),
  -- 여행 마지막 날 23:59 (KST) 지나면 아무에게도 안 보여요
  expires_at timestamptz not null,
  primary key (trip_id, user_id)
);

create function public.set_location_expiry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select (t.end_date::timestamp + interval '23 hours 59 minutes') at time zone 'Asia/Seoul'
    into new.expires_at from trips t where t.id = new.trip_id;
  -- '근처만'이면 좌표를 약 300m 단위로 흐려서 저장
  if new.precision = 'near' and new.lat is not null then
    new.lat := round(new.lat::numeric, 3);
    new.lng := round(new.lng::numeric, 3);
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger location_expiry before insert or update on public.location_shares
  for each row execute function public.set_location_expiry();

-- ───────── 도장 · 후기 ─────────
create table public.stamps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid references public.trips (id) on delete set null,
  item_id uuid references public.items (id) on delete set null,
  place_id text references public.places (id),
  kind text not null,                 -- entry, stay, eat, see, shop, cafe, souvenir, depart
  gps_verified boolean not null default false,
  stamped_at timestamptz not null default now(),
  unique (user_id, item_id)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  place_id text not null references public.places (id),
  stars int not null check (stars between 1 and 5),
  body text not null default '' check (char_length(body) <= 200),
  lang text not null default 'ja',
  home_city text,                     -- 東京, 大阪 …
  created_at timestamptz not null default now(),
  unique (user_id, place_id)
);

-- ───────── 푸시 토큰 ─────────
create table public.push_tokens (
  token text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform text not null,
  prefs jsonb not null default '{}'::jsonb,   -- AI 알림 종류별 on/off, 조용한 시간
  updated_at timestamptz not null default now()
);

-- ═════════ RLS ═════════
alter table public.profiles enable row level security;
alter table public.places enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.items enable row level security;
alter table public.item_details enable row level security;
alter table public.trip_invites enable row level security;
alter table public.location_shares enable row level security;
alter table public.stamps enable row level security;
alter table public.reviews enable row level security;
alter table public.push_tokens enable row level security;

-- 프로필: 나 + 같은 여행 멤버만 보기, 수정은 나만
create policy "profiles read self or co-members" on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from trip_members a join trip_members b on a.trip_id = b.trip_id
    where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy "profiles update self" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- 장소: 누구나 읽기 (쓰기는 서버 키로만)
create policy "places read all" on public.places for select using (true);

-- 여행
create policy "trips read members" on public.trips for select using (owner_id = auth.uid() or public.is_member(id));
create policy "trips insert self" on public.trips for insert with check (owner_id = auth.uid());
create policy "trips update editors" on public.trips for update using (public.can_edit(id));
-- 여행 형식(trip_type)은 방장만: 아래 트리거에서 막아요
create policy "trips delete owner" on public.trips for delete using (owner_id = auth.uid());

create function public.guard_trip_type() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.trip_type is distinct from old.trip_type and old.owner_id <> auth.uid() then
    raise exception 'only the organizer can change the trip type';
  end if;
  return new;
end $$;
create trigger trips_type_guard before update on public.trips
  for each row execute function public.guard_trip_type();

-- 멤버
create policy "members read same trip" on public.trip_members for select using (public.is_member(trip_id));
create policy "members owner manages" on public.trip_members for update using (public.is_owner(trip_id));
create policy "members leave or removed" on public.trip_members for delete
  using (user_id = auth.uid() or public.is_owner(trip_id));
-- 참가는 join_trip() 으로만 (직접 insert 정책 없음)

-- 일정: 멤버는 모든 줄(시간·길이)을 봐요. 편집은 편집자, 나만 일정은 만든 사람만
create policy "items read members" on public.items for select using (public.is_member(trip_id));
create policy "items insert editors" on public.items for insert
  with check (public.can_edit(trip_id) and created_by = auth.uid());
create policy "items update" on public.items for update using (
  public.can_edit(trip_id) and (visibility = 'shared' or created_by = auth.uid()));
create policy "items delete" on public.items for delete using (
  public.can_edit(trip_id) and (visibility = 'shared' or created_by = auth.uid()));

-- 이름·장소: 함께 일정은 멤버 모두, 나만 일정은 본인만 → 친구 화면엔 "자유 시간"만
create policy "details read" on public.item_details for select using (exists (
  select 1 from items i where i.id = item_details.item_id and public.is_member(i.trip_id)
    and (i.visibility = 'shared' or i.created_by = auth.uid())));
create policy "details write" on public.item_details for all using (exists (
  select 1 from items i where i.id = item_details.item_id and public.can_edit(i.trip_id)
    and (i.visibility = 'shared' or i.created_by = auth.uid())))
  with check (exists (
  select 1 from items i where i.id = item_details.item_id and public.can_edit(i.trip_id)
    and (i.visibility = 'shared' or i.created_by = auth.uid())));

-- 초대: 편집자가 만들고 같은 여행 멤버만 봐요 (토큰으로 참가는 join_trip)
create policy "invites read members" on public.trip_invites for select using (public.is_member(trip_id));
create policy "invites create editors" on public.trip_invites for insert
  with check (public.can_edit(trip_id) and created_by = auth.uid());
create policy "invites delete editors" on public.trip_invites for delete using (public.can_edit(trip_id));

-- 위치: 내 줄만 쓰기. 다른 멤버는 켜져 있고 기한 안일 때만 보여요
create policy "loc read" on public.location_shares for select using (
  user_id = auth.uid() or (public.is_member(trip_id) and enabled and expires_at > now()));
create policy "loc insert self" on public.location_shares for insert
  with check (user_id = auth.uid() and public.is_member(trip_id));
create policy "loc update self" on public.location_shares for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "loc delete self" on public.location_shares for delete using (user_id = auth.uid());

-- 도장: 나 + 같은 여행 멤버가 보기, 쓰기는 나만
create policy "stamps read" on public.stamps for select using (
  user_id = auth.uid() or (trip_id is not null and public.is_member(trip_id)));
create policy "stamps insert self" on public.stamps for insert with check (user_id = auth.uid());
create policy "stamps delete self" on public.stamps for delete using (user_id = auth.uid());

-- 후기: 누구나 읽기, 쓰기는 그 장소 도장을 찍은 사람만 (방문 인증)
create policy "reviews read all" on public.reviews for select using (true);
create policy "reviews insert visited" on public.reviews for insert with check (
  user_id = auth.uid() and exists (
    select 1 from stamps s where s.user_id = auth.uid() and s.place_id = reviews.place_id));
create policy "reviews update self" on public.reviews for update using (user_id = auth.uid());
create policy "reviews delete self" on public.reviews for delete using (user_id = auth.uid());

-- 푸시 토큰: 나만
create policy "push self" on public.push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- updated_at 자동
create function public.touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger trips_touch before update on public.trips for each row execute function public.touch();
create trigger items_touch before update on public.items for each row execute function public.touch();
create trigger profiles_touch before update on public.profiles for each row execute function public.touch();

-- 실시간 함께 편집 · 위치
alter publication supabase_realtime add table public.items, public.item_details, public.trip_members,
  public.location_shares, public.trips;
