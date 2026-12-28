-- 여행공유: 내 글 모아 보기·고치기, 다른 사람이 하루 일정을 바꿔 추천하기, 글쓴이가 골라 적용하기 (민 2026-12-28 "시안대로 만들고 배포")

alter table public.share_logs add column suggests int not null default 0;

create table public.share_suggests (
  id uuid primary key default gen_random_uuid(),
  log_id uuid not null references public.share_logs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  day int not null check (day between 0 and 13),
  note text not null default '' check (char_length(note) <= 200),
  base jsonb not null, stops jsonb not null,   -- 추천할 때의 그날과, 바꾼 그날
  links int[] not null,                        -- 새 일정의 칸마다 원래 몇 번째 칸이었는지. 새로 넣은 곳은 -1
  status text not null default 'live' check (status in ('live','hidden')),
  hidden_by text, checked_at timestamptz,
  seen boolean not null default false,         -- 글쓴이가 봤는지
  applied int not null default 0,              -- 글쓴이가 적용한 가짓수
  told_owner boolean not null default false, told_maker boolean not null default false,
  created_at timestamptz not null default now()
);
create index share_suggests_log on public.share_suggests (log_id, created_at desc);
create index share_suggests_user on public.share_suggests (user_id, created_at desc);
alter table public.share_suggests enable row level security;
revoke all on public.share_suggests from public, anon, authenticated;
grant select, insert, update, delete on public.share_suggests to service_role;

alter table public.share_reports drop constraint share_reports_target_kind_check;
alter table public.share_reports add constraint share_reports_target_kind_check check (target_kind in ('log','comment','suggest'));
create trigger share_suggests_gone after delete on public.share_suggests for each row execute function public.share_drop_reports();

create function public.share_suggest_count() returns trigger language plpgsql security definer set search_path = '' as $$
declare lid uuid := coalesce(new.log_id, old.log_id);
begin
  update public.share_logs l set suggests = (select count(*) from public.share_suggests s where s.log_id = lid and s.status = 'live') where l.id = lid;
  return null;
end $$;
create trigger share_suggests_count after insert or delete or update of status on public.share_suggests for each row execute function public.share_suggest_count();

create or replace function public.share_json(l public.share_logs, u uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', l.id, 'kind', l.kind, 'title', l.title, 'word', l.word, 'maker', coalesce(case when l.kind = 'user' then p.display_name else l.maker end, ''),
    'makerId', l.owner_id, 'emoji', case when l.kind = 'user' then p.avatar_emoji else l.emoji end, 'job', l.job, 'cities', l.cities, 'days', l.days, 'visited', l.visited,
    'likes', l.likes, 'views', l.views, 'comments', l.comments, 'suggests', l.suggests, 'liked', coalesce(m.liked, false), 'takesComments', l.takes_comments, 'ad', l.ad,
    'date', to_char(l.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD')))
  from (select 1) o left join public.profiles p on p.id = l.owner_id left join public.share_marks m on m.log_id = l.id and m.user_id = u $$;

create function public.share_suggest_json(s public.share_suggests) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', s.id, 'logId', s.log_id, 'logTitle', l.title, 'userId', s.user_id, 'name', coalesce(p.display_name, ''), 'emoji', p.avatar_emoji,
    'note', s.note, 'day', s.day, 'base', s.base, 'stops', s.stops, 'links', to_jsonb(s.links), 'applied', s.applied, 'fresh', not s.seen,
    'at', to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
  from public.share_logs l left join public.profiles p on p.id = s.user_id where l.id = s.log_id $$;

create function public.share_suggests_of(p_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.share_suggest_json(s) order by s.created_at desc), '[]') from (
    select s.* from public.share_suggests s join public.share_logs l on l.id = s.log_id
    where s.log_id = p_id and s.status = 'live' and (public.share_seen(l, auth.uid()) or l.owner_id = auth.uid())
      and not exists (select 1 from public.share_blocks b where b.blocked_id = s.user_id and (b.user_id = auth.uid() or b.user_id is null))
    order by s.created_at desc limit 100) s $$;

-- 같은 장소인지: 번호가 있으면 번호, 없으면 이름
create function public.share_keys(d jsonb) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(coalesce(x->>'placeId', (x->'name')::text) order by i), '{}') from jsonb_array_elements(d) with ordinality e(x, i) $$;

create function public.share_suggest(p_id uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.share_me(); l public.share_logs; s public.share_suggests; dn int; b jsonb; n jsonb; k int[];
begin
  select * into l from public.share_logs x where x.id = p_id and x.kind = 'user' and x.takes_comments and public.share_seen(x, u)
    and not exists (select 1 from public.share_blocks q where q.user_id = x.owner_id and q.blocked_id = u);
  if l.id is null then raise exception 'gone'; end if;
  if l.owner_id = u then raise exception 'self'; end if;
  if jsonb_typeof(p->'day') is distinct from 'number' or jsonb_typeof(p->'links') is distinct from 'array' then raise exception 'bad_days'; end if;
  dn := (p->>'day')::numeric::int; b := l.days->dn;
  if dn < 0 or b is null then raise exception 'changed'; end if;
  if public.share_keys(b) is distinct from public.share_keys(public.share_days(jsonb_build_array(p->'base'))->0) then raise exception 'changed'; end if;   -- 보는 사이 글쓴이가 고쳤어요
  n := public.share_days(jsonb_build_array(p->'stops'))->0;
  if exists (select 1 from jsonb_array_elements(p->'links') x where jsonb_typeof(x) <> 'number') then raise exception 'bad_days'; end if;
  select coalesce(array_agg((x #>> '{}')::numeric::int order by i), '{}') into k from jsonb_array_elements(p->'links') with ordinality e(x, i);
  if cardinality(k) <> jsonb_array_length(n) or exists (select 1 from unnest(k) x where x < -1 or x >= jsonb_array_length(b))
    or exists (select 1 from unnest(k) x where x >= 0 group by x having count(*) > 1) then raise exception 'bad_days'; end if;
  if public.share_keys(b) = public.share_keys(n) then raise exception 'empty'; end if;
  perform pg_advisory_xact_lock(hashtext('share' || u::text));
  if (select count(*) from public.share_suggests where user_id = u and created_at > now() - interval '1 day') >= 20 then raise exception 'too_many'; end if;
  insert into public.share_suggests (log_id, user_id, day, note, base, stops, links) values (p_id, u, dn, left(btrim(coalesce(p->>'note', '')), 200), b, n, k) returning * into s;
  return public.share_suggest_json(s);
end $$;

create function public.share_unsuggest(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin delete from public.share_suggests where id = p_id and user_id = auth.uid(); if not found then raise exception 'gone'; end if; end $$;

-- 내 글과 내가 보낸 추천
create function public.share_mine() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'login_needed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('log', public.share_json(l, u), 'hidden', l.status <> 'live',
        'fresh', (select count(*) from public.share_suggests s where s.log_id = l.id and s.status = 'live' and not s.seen)) order by l.created_at desc), '[]')
      from (select * from public.share_logs where owner_id = u order by created_at desc limit 100) q join public.share_logs l on l.id = q.id),
    'sent', (select coalesce(jsonb_agg(public.share_suggest_json(s) order by s.created_at desc), '[]')
      from (select * from public.share_suggests where user_id = u order by created_at desc limit 50) q join public.share_suggests s on s.id = q.id));
end $$;

create function public.share_edit(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.share_me(); t jsonb := public.share_text(p->'title', 40);
begin
  if t = '{}' then raise exception 'bad_title'; end if;
  update public.share_logs set title = t, word = public.share_text(p->'word', 200), days = public.share_days(p->'days'), visited = coalesce((p->>'visited')::boolean, visited),
    takes_comments = coalesce((p->>'takesComments')::boolean, takes_comments), updated_at = now() where id = p_id and owner_id = u;
  if not found then raise exception 'gone'; end if;
end $$;

create function public.share_suggests_seen(p_id uuid) returns void language sql security definer set search_path = '' as $$
  update public.share_suggests s set seen = true, told_owner = true from public.share_logs l where s.log_id = p_id and l.id = p_id and l.owner_id = auth.uid() and not s.seen $$;

-- 글쓴이가 고른 만큼 적용(0이면 되돌림). p_days 가 있으면 올린 글도 같이 바꿔요
create function public.share_suggest_apply(p_id uuid, p_n int, p_days jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.share_me(); lid uuid;
begin
  select l.id into lid from public.share_suggests s join public.share_logs l on l.id = s.log_id where s.id = p_id and l.owner_id = u;
  if lid is null then raise exception 'gone'; end if;
  if p_days is not null and jsonb_typeof(p_days) <> 'null' then update public.share_logs set days = public.share_days(p_days), updated_at = now() where id = lid; end if;
  update public.share_suggests set applied = least(greatest(coalesce(p_n, 0), 0), 60), seen = true, told_owner = true, told_maker = false where id = p_id;
end $$;

-- 종 알림에 넣을 새 소식. 한 번 알려 준 것은 다시 주지 않아요
create function public.share_news() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); a jsonb; b jsonb;
begin
  if u is null then return '[]'; end if;
  with n as (update public.share_suggests s set told_owner = true from public.share_logs l where l.id = s.log_id and l.owner_id = u and not s.told_owner and s.status = 'live'
      and not exists (select 1 from public.share_blocks x where x.blocked_id = s.user_id and (x.user_id = u or x.user_id is null)) returning s.id, s.user_id, s.log_id, l.title)
    select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', 'suggest', 'logId', n.log_id, 'name', coalesce(p.display_name, ''), 'title', n.title)), '[]') into a from n left join public.profiles p on p.id = n.user_id;
  with n as (update public.share_suggests s set told_maker = true from public.share_logs l where l.id = s.log_id and s.user_id = u and s.applied > 0 and not s.told_maker returning s.id, s.log_id, l.title, l.owner_id)
    select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', 'applied', 'logId', n.log_id, 'name', coalesce(p.display_name, ''), 'title', n.title)), '[]') into b from n left join public.profiles p on p.id = n.owner_id;
  return a || b;
end $$;

create or replace function public.share_report(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.share_me(); k text; chk timestamptz;
begin
  select 'log', checked_at into k, chk from public.share_logs where id = p_id and status <> 'draft';
  if k is null then select 'comment', checked_at into k, chk from public.share_comments where id = p_id; end if;
  if k is null then select 'suggest', checked_at into k, chk from public.share_suggests where id = p_id; end if;
  if k is null then raise exception 'gone'; end if;
  if (select count(*) from public.share_reports where user_id = u and created_at > now() - interval '1 day') >= 50 then raise exception 'too_many'; end if;
  insert into public.share_reports (target_kind, target_id, user_id) values (k, p_id, u) on conflict (target_id, user_id) do update set created_at = now();
  if (select count(*) from public.share_reports where target_id = p_id and (chk is null or created_at > chk)) >= 3 then
    if k = 'log' then update public.share_logs set status = 'hidden', hidden_by = 'reports' where id = p_id and status = 'live' and kind = 'user';
    elsif k = 'comment' then update public.share_comments set status = 'hidden', hidden_by = 'reports' where id = p_id and status = 'live';
    else update public.share_suggests set status = 'hidden', hidden_by = 'reports' where id = p_id and status = 'live'; end if;
  end if;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s, p.proname n from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('share_suggest_count','share_suggest_json','share_suggests_of','share_keys','share_suggest','share_unsuggest','share_mine','share_edit','share_suggests_seen','share_suggest_apply','share_news') loop
    execute 'revoke all on function ' || f.s || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f.s || ' to service_role';
    if f.n = 'share_suggests_of' then execute 'grant execute on function ' || f.s || ' to anon, authenticated'; end if;
    if f.n in ('share_suggest','share_unsuggest','share_mine','share_edit','share_suggests_seen','share_suggest_apply','share_news') then execute 'grant execute on function ' || f.s || ' to authenticated'; end if;
  end loop;
end $$;
