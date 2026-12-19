-- 앱 관리 (민 2026-12-16): 관리자 사이트에서 고친 값을 임시본(자동 저장) → 게시본으로 내보내고, 모든 변경을 기록해요.
--  app_config_drafts   임시본. 자동 저장·저장하기가 여기에 써요. 앱은 못 봐요.
--  app_config          게시본. 앱은 읽기만 해요(아직 앱 연결 전).
--  app_config_releases 게시 기록. 게시·되돌리기마다 버전 번호 1개, 바뀐 항목과 그때의 전체 게시본(snapshot).
--  app_config_log      변경 로그. 누가·언제·어느 화면 항목을·이전 값→새 값, 자동 저장/저장/게시/되돌리기/버리기/사진.
-- 관리자 표는 RLS 켜고 정책 없음 + anon/authenticated 권한 회수 = service_role(edge function admin-api)만.

create table public.app_config_releases (
  version int primary key,
  kind text not null default 'publish' check (kind in ('publish', 'rollback')),
  rollback_of int,
  note text check (char_length(note) <= 500),
  changes jsonb not null default '[]'::jsonb,   -- [{screen,item,before,after}]
  snapshot jsonb not null default '{}'::jsonb,  -- {"screen.item": value} 게시 직후 전체
  published_by text not null,
  published_at timestamptz not null default now()
);
create table public.app_config (
  screen text not null check (screen ~ '^[a-z0-9_]{1,40}$'),
  item text not null check (item ~ '^[a-z0-9_]{1,60}$'),
  value jsonb not null,
  version int not null references public.app_config_releases (version),
  updated_at timestamptz not null default now(),
  primary key (screen, item)
);
create table public.app_config_drafts (
  screen text not null check (screen ~ '^[a-z0-9_]{1,40}$'),
  item text not null check (item ~ '^[a-z0-9_]{1,60}$'),
  value jsonb not null,
  updated_by text not null,
  updated_at timestamptz not null default now(),
  primary key (screen, item)
);
create table public.app_config_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null check (action in ('autosave', 'save', 'publish', 'rollback', 'discard', 'upload', 'note')),
  screen text,
  item text,
  before jsonb,
  after jsonb,
  version int,
  note text check (char_length(note) <= 500)
);
create index app_config_log_at on public.app_config_log (at desc);
create index app_config_log_item on public.app_config_log (actor, screen, item, id desc);

alter table public.app_config_releases enable row level security;
alter table public.app_config enable row level security;
alter table public.app_config_drafts enable row level security;
alter table public.app_config_log enable row level security;
revoke all on public.app_config_releases, public.app_config_drafts, public.app_config_log from anon, authenticated;
revoke all on public.app_config from anon, authenticated;
revoke all on sequence public.app_config_log_id_seq from anon, authenticated;
-- 게시본은 앱이 읽기만
grant select on public.app_config to anon, authenticated;
create policy "app config read" on public.app_config for select to anon, authenticated using (true);

-- 앱이 켤 때 비교할 게시 버전 번호
create function public.app_config_version() returns int
  language sql stable security definer set search_path = public as $$
  select coalesce(max(version), 0) from public.app_config_releases
$$;

-- 게시 전 변경: 임시본과 게시본이 다른 항목
create function public.admin_app_pending() returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('screen', d.screen, 'item', d.item, 'before', c.value, 'after', d.value)
                            order by d.screen, d.item), '[]'::jsonb)
  from public.app_config_drafts d
  left join public.app_config c on c.screen = d.screen and c.item = d.item
  where c.value is distinct from d.value
$$;

-- 임시본 저장. 자동 저장은 같은 사람이 같은 항목을 10분 안에 또 고치면 로그 한 줄로 합쳐요(처음 이전 값은 그대로).
create function public.admin_app_draft_save(p_actor text, p_items jsonb, p_manual boolean) returns int
  language plpgsql security definer set search_path = public as $$
declare it jsonb; s text; i text; v jsonb; old jsonb; n int := 0; lid bigint;
begin
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    s := it ->> 'screen'; i := it ->> 'item'; v := it -> 'value';
    if s is null or i is null or v is null or s !~ '^[a-z0-9_]{1,40}$' or i !~ '^[a-z0-9_]{1,60}$' then
      raise exception 'bad item';
    end if;
    old := null;
    select value into old from public.app_config_drafts where screen = s and item = i;
    if not found then select value into old from public.app_config where screen = s and item = i; end if;
    if old is not distinct from v then continue; end if;
    insert into public.app_config_drafts (screen, item, value, updated_by, updated_at) values (s, i, v, p_actor, now())
      on conflict (screen, item) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
    lid := null;
    if not p_manual then
      select id into lid from public.app_config_log
       where actor = p_actor and screen = s and item = i and action = 'autosave' and at > now() - interval '10 minutes'
       order by id desc limit 1;
    end if;
    if lid is not null then
      update public.app_config_log set after = v, at = now() where id = lid;
    else
      insert into public.app_config_log (actor, action, screen, item, before, after)
      values (p_actor, case when p_manual then 'save' else 'autosave' end, s, i, old, v);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- 게시: 임시본에서 바뀐 항목을 한 번에 게시본으로. 버전 번호 +1, 기록·로그 남김.
create function public.admin_app_publish(p_actor text, p_note text) returns int
  language plpgsql security definer set search_path = public as $$
declare ch jsonb; ver int; nt text := nullif(left(coalesce(p_note, ''), 500), '');
begin
  perform pg_advisory_xact_lock(hashtext('app_config_publish'));
  ch := public.admin_app_pending();
  if jsonb_array_length(ch) = 0 then raise exception 'nothing to publish'; end if;
  select coalesce(max(version), 0) + 1 into ver from public.app_config_releases;
  insert into public.app_config_releases (version, kind, note, changes, published_by) values (ver, 'publish', nt, ch, p_actor);
  insert into public.app_config (screen, item, value, version, updated_at)
    select x ->> 'screen', x ->> 'item', x -> 'after', ver, now() from jsonb_array_elements(ch) x
    on conflict (screen, item) do update set value = excluded.value, version = excluded.version, updated_at = now();
  update public.app_config_releases
     set snapshot = (select coalesce(jsonb_object_agg(screen || '.' || item, value), '{}'::jsonb) from public.app_config)
   where version = ver;
  insert into public.app_config_log (actor, action, screen, item, before, after, version, note)
    select p_actor, 'publish', x ->> 'screen', x ->> 'item', x -> 'before', x -> 'after', ver, nt from jsonb_array_elements(ch) x;
  return ver;
end $$;

-- 되돌리기: 예전 게시본으로 새 게시 버전을 하나 더 만들어요(기록은 지우지 않아요). 임시본도 그 값으로 맞춰요.
create function public.admin_app_rollback(p_actor text, p_to int) returns int
  language plpgsql security definer set search_path = public as $$
declare snap jsonb; ch jsonb; ver int; nt text := p_to || '번 버전으로 되돌림';
begin
  perform pg_advisory_xact_lock(hashtext('app_config_publish'));
  select snapshot into snap from public.app_config_releases where version = p_to;
  if snap is null then raise exception 'no such version'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'screen', split_part(coalesce(c.k, t.k), '.', 1), 'item', split_part(coalesce(c.k, t.k), '.', 2),
           'before', c.value, 'after', t.value)), '[]'::jsonb)
    into ch
    from (select screen || '.' || item k, value from public.app_config) c
    full join (select key k, value from jsonb_each(snap)) t on c.k = t.k
   where c.value is distinct from t.value;
  if jsonb_array_length(ch) = 0 then raise exception 'already same'; end if;
  select max(version) + 1 into ver from public.app_config_releases;
  insert into public.app_config_releases (version, kind, rollback_of, note, changes, snapshot, published_by)
    values (ver, 'rollback', p_to, nt, ch, snap, p_actor);
  delete from public.app_config where not (snap ? (screen || '.' || item));
  insert into public.app_config (screen, item, value, version, updated_at)
    select split_part(key, '.', 1), split_part(key, '.', 2), value, ver, now() from jsonb_each(snap)
    on conflict (screen, item) do update set value = excluded.value, version = excluded.version, updated_at = now()
      where public.app_config.value is distinct from excluded.value;
  delete from public.app_config_drafts where true;
  insert into public.app_config_drafts (screen, item, value, updated_by) select screen, item, value, p_actor from public.app_config;
  insert into public.app_config_log (actor, action, screen, item, before, after, version, note)
    select p_actor, 'rollback', x ->> 'screen', x ->> 'item', x -> 'before', x -> 'after', ver, nt from jsonb_array_elements(ch) x;
  return ver;
end $$;

-- 임시본 버리기: 게시 전 변경을 지금 게시본으로 되돌려요.
create function public.admin_app_discard(p_actor text) returns int
  language plpgsql security definer set search_path = public as $$
declare ch jsonb;
begin
  ch := public.admin_app_pending();
  insert into public.app_config_log (actor, action, screen, item, before, after)
    select p_actor, 'discard', x ->> 'screen', x ->> 'item', x -> 'after', x -> 'before' from jsonb_array_elements(ch) x;
  delete from public.app_config_drafts d
   where not exists (select 1 from public.app_config c where c.screen = d.screen and c.item = d.item);
  update public.app_config_drafts d set value = c.value, updated_by = p_actor, updated_at = now()
    from public.app_config c
   where c.screen = d.screen and c.item = d.item and c.value is distinct from d.value;
  return jsonb_array_length(ch);
end $$;

revoke all on function public.admin_app_pending(), public.admin_app_draft_save(text, jsonb, boolean),
  public.admin_app_publish(text, text), public.admin_app_rollback(text, int), public.admin_app_discard(text)
  from public, anon, authenticated;
revoke all on function public.app_config_version() from public;
grant execute on function public.app_config_version() to anon, authenticated;

-- 앱 화면 사진 (도시 카드 등). 누구나 보기만, 올리기는 관리자 서버가 서명한 주소로만. 덮어쓰지 않고 새 이름으로 저장.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('app-assets', 'app-assets', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
