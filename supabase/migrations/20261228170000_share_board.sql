-- 여행공유 게시판과 여행기 템플릿 (민 2026-12-28 "만들고 배포")
-- 표 다섯 개는 모두 잠겨 있고(정책 없음), 앱은 아래 share_* 함수로만 읽고 써요. 관리 페이지는 서버 함수 admin-share 가 다뤄요.

create table public.share_logs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('star','pick','user')),
  owner_id uuid references auth.users(id) on delete cascade,
  status text not null default 'live' check (status in ('live','hidden','draft')),
  title jsonb not null default '{}', word jsonb not null default '{}',
  maker text not null default '', job jsonb not null default '{}', emoji text, ad boolean not null default false,
  cities text[] not null default '{}', days jsonb not null default '[]',
  visited boolean not null default false, takes_comments boolean not null default true,
  likes int not null default 0, views int not null default 0, comments int not null default 0,
  src jsonb,                 -- 템플릿 편집기에 적은 그대로 (앱에는 보내지 않음)
  hidden_by text, checked_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((kind = 'user') = (owner_id is not null)),
  check (octet_length(days::text) <= 200000)
);
create index share_logs_live on public.share_logs (kind, created_at desc) where status = 'live';
create index share_logs_owner on public.share_logs (owner_id);

create table public.share_comments (
  id uuid primary key default gen_random_uuid(),
  log_id uuid not null references public.share_logs(id) on delete cascade,
  parent uuid references public.share_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  status text not null default 'live' check (status in ('live','hidden')),
  hidden_by text, checked_at timestamptz,
  created_at timestamptz not null default now()
);
create index share_comments_log on public.share_comments (log_id, created_at);
create index share_comments_parent on public.share_comments (parent);
create index share_comments_user on public.share_comments (user_id, created_at);

-- 한 사람이 한 글에 남긴 표시: 봤는지(줄이 있음), 좋아요인지
create table public.share_marks (
  log_id uuid not null references public.share_logs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  liked boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (log_id, user_id)
);
create index share_marks_user on public.share_marks (user_id);

create table public.share_reports (
  target_kind text not null check (target_kind in ('log','comment')),
  target_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (target_id, user_id)
);
create index share_reports_user on public.share_reports (user_id);

-- user_id 가 비어 있으면 관리자가 게시판 전체에서 막은 사람
create table public.share_blocks (
  user_id uuid references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, blocked_id)
);
create index share_blocks_blocked on public.share_blocks (blocked_id);

do $$ declare t text; begin
  foreach t in array array['share_logs','share_comments','share_marks','share_reports','share_blocks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- 좋아요·조회·댓글 수는 늘 다시 세요
create function public.share_recount() returns trigger language plpgsql security definer set search_path = '' as $$
declare l uuid := coalesce(new.log_id, old.log_id);
begin
  if tg_table_name = 'share_marks' then
    update public.share_logs s set likes = m.l, views = m.v from (select count(*) filter (where liked) l, count(*) v from public.share_marks where log_id = l) m where s.id = l;
  else
    update public.share_logs set comments = (select count(*) from public.share_comments c left join public.share_comments p on p.id = c.parent
      where c.log_id = l and c.status = 'live' and coalesce(p.status, 'live') = 'live') where id = l;
  end if;
  return null;
end $$;
create trigger share_marks_count after insert or update or delete on public.share_marks for each row execute function public.share_recount();
create trigger share_comments_count after insert or update or delete on public.share_comments for each row execute function public.share_recount();

create function public.share_drop_reports() returns trigger language plpgsql security definer set search_path = '' as $$
begin delete from public.share_reports where target_id = old.id; return null; end $$;
create trigger share_logs_gone after delete on public.share_logs for each row execute function public.share_drop_reports();
create trigger share_comments_gone after delete on public.share_comments for each row execute function public.share_drop_reports();

-- 5개 언어 글에서 아는 열쇠만, 길이를 맞춰서
create function public.share_text(j jsonb, n int) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, left(btrim(j->>k), n)), '{}'::jsonb) from unnest(array['ja','ko','en','zhHans','zhHant']) k
  where jsonb_typeof(j) = 'object' and jsonb_typeof(j->k) = 'string' and btrim(j->>k) <> '' $$;

-- 날짜별 장소: 정해진 칸만 다시 담아요. 숙소·비행기 같은 종류는 받지 않아요
create function public.share_days(d jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare r jsonb;
begin
  if jsonb_typeof(d) is distinct from 'array' or jsonb_array_length(d) not between 1 and 14 then raise exception 'bad_days'; end if;
  if exists (select 1 from jsonb_array_elements(d) x where jsonb_typeof(x) <> 'array' or jsonb_array_length(x) > 30) then raise exception 'bad_days'; end if;
  if exists (select 1 from jsonb_array_elements(d) x, jsonb_array_elements(x) s where jsonb_typeof(s) <> 'object' or coalesce(s->>'kind','') not in ('must','eat','cafe','shop')
      or public.share_text(s->'name', 120) = '{}' or jsonb_typeof(s->'start') is distinct from 'number' or jsonb_typeof(s->'stay') is distinct from 'number') then raise exception 'bad_stop'; end if;
  select jsonb_agg((select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'placeId', case when s->>'placeId' ~ '^[A-Za-z0-9_-]{1,60}$' then s->>'placeId' end, 'kind', s->>'kind',
      'name', public.share_text(s->'name', 120), 'memo', public.share_text(s->'memo', 120),
      'lat', case when g.ok then s->'lat' end, 'lng', case when g.ok then s->'lng' end,
      'art', case when s->>'art' ~ '^[A-Za-z0-9_-]{1,40}$' then s->>'art' end,
      'start', least(greatest((s->>'start')::numeric, 0), 1439)::int, 'stay', least(greatest((s->>'stay')::numeric, 10), 720)::int)) order by i), '[]')
    from jsonb_array_elements(x) with ordinality e(s, i),
    lateral (select case when jsonb_typeof(s->'lat') = 'number' and jsonb_typeof(s->'lng') = 'number' then (s->>'lat')::numeric between 32 and 39.5 and (s->>'lng')::numeric between 124 and 132.5 else false end ok) g) order by o)
    into r from jsonb_array_elements(d) with ordinality a(x, o);
  if not exists (select 1 from jsonb_array_elements(r) x where jsonb_array_length(x) > 0) then raise exception 'bad_days'; end if;
  return r;
end $$;

-- 로그인했고 관리자가 막지 않은 사람
create function public.share_me() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then raise exception 'login_needed' using errcode = '42501'; end if;
  if exists (select 1 from public.share_blocks where user_id is null and blocked_id = u) then raise exception 'banned' using errcode = '42501'; end if;
  return u;
end $$;

-- 앱의 Travelogue 모양 그대로
create function public.share_json(l public.share_logs, u uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', l.id, 'kind', l.kind, 'title', l.title, 'word', l.word, 'maker', coalesce(case when l.kind = 'user' then p.display_name else l.maker end, ''),
    'makerId', l.owner_id, 'emoji', case when l.kind = 'user' then p.avatar_emoji else l.emoji end, 'job', l.job, 'cities', l.cities, 'days', l.days, 'visited', l.visited,
    'likes', l.likes, 'views', l.views, 'comments', l.comments, 'liked', coalesce(m.liked, false), 'takesComments', l.takes_comments, 'ad', l.ad,
    'date', to_char(l.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD')))
  from (select 1) o left join public.profiles p on p.id = l.owner_id left join public.share_marks m on m.log_id = l.id and m.user_id = u $$;

create function public.share_seen(l public.share_logs, u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select l.status = 'live' and not exists (select 1 from public.share_blocks b where b.blocked_id = l.owner_id and (b.user_id = u or b.user_id is null)) $$;

-- 목록: 인기·조회·최신에서 각각 60편까지 (화면에서 다시 거르고 줄 세워요)
create function public.share_list(p_user boolean) returns jsonb language sql stable security definer set search_path = '' as $$
  with l as (select s.*, row_number() over (order by s.likes desc, s.created_at desc) a, row_number() over (order by s.views desc, s.created_at desc) b, row_number() over (order by s.created_at desc) c
    from public.share_logs s where (s.kind = 'user') = p_user and public.share_seen(s, auth.uid()))
  select coalesce(jsonb_agg(public.share_json(s, auth.uid()) order by l.c), '[]') from l join public.share_logs s on s.id = l.id where l.a <= 60 or l.b <= 60 or l.c <= 60 $$;

create function public.share_get(p_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select public.share_json(s, auth.uid()) from public.share_logs s where s.id = p_id and public.share_seen(s, auth.uid()) $$;

create function public.share_view(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.share_marks (log_id, user_id) select id, auth.uid() from public.share_logs where id = p_id and status = 'live' and owner_id is distinct from auth.uid() on conflict do nothing;
end $$;

create function public.share_like(p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.share_me();
begin
  insert into public.share_marks (log_id, user_id, liked) select id, u, coalesce(p_on, false) from public.share_logs s where id = p_id and public.share_seen(s, u)
    on conflict (log_id, user_id) do update set liked = excluded.liked;
  if not found then raise exception 'gone'; end if;
end $$;

create function public.share_post(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := public.share_me(); r uuid; t jsonb := public.share_text(p->'title', 40); c text[];
begin
  if t = '{}' then raise exception 'bad_title'; end if;
  select coalesce(array_agg(x), '{}') into c from (select x from jsonb_array_elements_text(p->'cities') x where x ~ '^[a-z-]{2,20}$' limit 8) q;
  if cardinality(c) = 0 then raise exception 'bad_city'; end if;
  perform pg_advisory_xact_lock(hashtext('share' || u::text));
  if (select count(*) from public.share_logs where owner_id = u and created_at > now() - interval '1 day') >= 5 then raise exception 'too_many'; end if;
  insert into public.share_logs (kind, owner_id, title, word, cities, days, visited, takes_comments)
    values ('user', u, t, public.share_text(p->'word', 200), c, public.share_days(p->'days'), coalesce((p->>'visited')::boolean, false), coalesce((p->>'takesComments')::boolean, true)) returning id into r;
  return r;
end $$;

create function public.share_unpost(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin delete from public.share_logs where id = p_id and owner_id = auth.uid(); if not found then raise exception 'gone'; end if; end $$;

create function public.share_comment_json(c public.share_comments) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', c.id, 'parent', c.parent, 'userId', c.user_id, 'name', coalesce(p.display_name, ''), 'emoji', p.avatar_emoji, 'text', c.body,
    'at', to_char(c.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'isMaker', coalesce(l.owner_id = c.user_id, false)))
  from public.share_logs l left join public.profiles p on p.id = c.user_id where l.id = c.log_id $$;

create function public.share_comments_of(p_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.share_comment_json(c) order by c.created_at), '[]') from (
    select c.* from public.share_comments c join public.share_logs l on l.id = c.log_id left join public.share_comments q on q.id = c.parent
    where c.log_id = p_id and public.share_seen(l, auth.uid()) and c.status = 'live' and coalesce(q.status, 'live') = 'live'
      and not exists (select 1 from public.share_blocks b where b.blocked_id in (c.user_id, q.user_id) and (b.user_id = auth.uid() or b.user_id is null))
    order by c.created_at desc limit 300) c $$;

create function public.share_say(p_id uuid, p_text text, p_parent uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.share_me(); c public.share_comments; t text := left(btrim(coalesce(p_text, '')), 300); q uuid;
begin
  if t = '' then raise exception 'empty'; end if;
  if not exists (select 1 from public.share_logs l where l.id = p_id and l.takes_comments and public.share_seen(l, u)
      and not exists (select 1 from public.share_blocks b where b.user_id = l.owner_id and b.blocked_id = u)) then raise exception 'gone'; end if;
  if p_parent is not null then
    select coalesce(parent, id) into q from public.share_comments where id = p_parent and log_id = p_id and status = 'live';
    if q is null then raise exception 'gone'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('share' || u::text));
  if (select count(*) from public.share_comments where user_id = u and created_at > now() - interval '1 day') >= 60 then raise exception 'too_many'; end if;
  insert into public.share_comments (log_id, parent, user_id, body) values (p_id, q, u, t) returning * into c;
  return public.share_comment_json(c);
end $$;

create function public.share_unsay(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin delete from public.share_comments where id = p_id and user_id = auth.uid(); if not found then raise exception 'gone'; end if; end $$;

-- 신고: 서로 다른 세 사람이 신고하면 관리자가 볼 때까지 숨겨요. 관리자가 확인한 뒤에는 그 뒤에 온 신고만 세요
create function public.share_report(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.share_me(); k text; chk timestamptz;
begin
  select 'log', checked_at into k, chk from public.share_logs where id = p_id and status <> 'draft';
  if k is null then select 'comment', checked_at into k, chk from public.share_comments where id = p_id; end if;
  if k is null then raise exception 'gone'; end if;
  if (select count(*) from public.share_reports where user_id = u and created_at > now() - interval '1 day') >= 50 then raise exception 'too_many'; end if;
  insert into public.share_reports (target_kind, target_id, user_id) values (k, p_id, u) on conflict (target_id, user_id) do update set created_at = now();
  if (select count(*) from public.share_reports where target_id = p_id and (chk is null or created_at > chk)) >= 3 then
    if k = 'log' then update public.share_logs set status = 'hidden', hidden_by = 'reports' where id = p_id and status = 'live' and kind = 'user';
    else update public.share_comments set status = 'hidden', hidden_by = 'reports' where id = p_id and status = 'live'; end if;
  end if;
end $$;

create function public.share_block(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.share_me();
begin if p_user is null or p_user = u then raise exception 'self'; end if;
  insert into public.share_blocks (user_id, blocked_id) values (u, p_user) on conflict do nothing; end $$;

-- 누가 무엇을 부를 수 있는지
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s, p.proname n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'share\_%' loop
    execute 'revoke all on function ' || f.s || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f.s || ' to service_role';
    if f.n in ('share_list','share_get','share_comments_of','share_view') then execute 'grant execute on function ' || f.s || ' to anon, authenticated'; end if;
    if f.n in ('share_like','share_post','share_unpost','share_say','share_unsay','share_report','share_block') then execute 'grant execute on function ' || f.s || ' to authenticated'; end if;
  end loop;
end $$;
