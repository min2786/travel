-- 마스터플랜 모듈별 버전 (민 2026-12-25): 개인화(person) · 취향(taste) · 광고(ads) · 엔진 규칙(engine)
-- 모듈마다 따로: 고치기(임시본) → 새 버전으로 저장(releases) → 엔진에 업데이트(applied). 옛 버전으로 되돌리기도 applied 에 한 줄을 더해요.
-- 기록은 지우거나 고치지 않아요. 관리자 서버(admin-modules, service_role)만 읽고 써요.

create table if not exists public.engine_module_drafts (
  module text primary key check (module in ('person', 'taste', 'ads', 'engine')),
  payload jsonb not null,
  updated_by text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.engine_module_releases (
  module text not null check (module in ('person', 'taste', 'ads', 'engine')),
  version integer not null check (version > 0),
  payload jsonb not null,
  note text,
  created_by text not null,
  created_at timestamptz not null default now(),
  primary key (module, version)
);

create table if not exists public.engine_module_applied (
  id bigint generated always as identity primary key,
  module text not null,
  version integer not null,
  kind text not null check (kind in ('update', 'rollback')),
  applied_by text not null,
  applied_at timestamptz not null default now(),
  foreign key (module, version) references public.engine_module_releases (module, version)
);
create index if not exists engine_module_applied_last on public.engine_module_applied (module, id desc);

alter table public.engine_module_drafts enable row level security;
alter table public.engine_module_releases enable row level security;
alter table public.engine_module_applied enable row level security;
revoke all on public.engine_module_drafts, public.engine_module_releases, public.engine_module_applied from anon, authenticated;

-- 지금 엔진에 들어간 모듈들. 취향·광고에는 회사 안에서만 보는 값이 있어서 서버(service_role)만 읽어요
create or replace function public.engine_modules_live()
 returns jsonb language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_object_agg(a.module, jsonb_build_object('version', a.version, 'payload', r.payload)), '{}'::jsonb)
  from (select distinct on (module) module, version from public.engine_module_applied order by module, id desc) a
  join public.engine_module_releases r using (module, version)
$$;
revoke all on function public.engine_modules_live() from public, anon, authenticated;
grant execute on function public.engine_modules_live() to service_role;

-- 앱이 읽는 함수(온보딩 질문·디자인)는 이름과 모양 그대로 두고, 엔진 규칙 + 개인화만 합쳐서 줘요. 적용한 게 없으면 전과 같이 null
create or replace function public.engine_config_live()
 returns jsonb language sql stable security definer set search_path to 'public'
as $$
  select case when m ? 'engine' or m ? 'person'
    then coalesce(m->'engine'->'payload', '{}'::jsonb) || coalesce(m->'person'->'payload', '{}'::jsonb) end
  from (select public.engine_modules_live() as m) x
$$;
revoke all on function public.engine_config_live() from public;
grant execute on function public.engine_config_live() to anon, authenticated, service_role;

-- 지금까지 고치던 임시본을 개인화와 엔진 규칙으로 나눠 옮겨요 (옛 표는 그대로 둬요)
insert into public.engine_module_drafts (module, payload, updated_by, updated_at)
select v.module, v.payload, d.updated_by, d.updated_at
from public.engine_config_draft d,
  lateral (values
    ('person', (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(d.config) where key in ('groups', 'designs', 'cond', 'tags', 'profiles'))),
    ('engine', d.config - array['groups', 'designs', 'cond', 'tags', 'profiles'])
  ) as v (module, payload)
on conflict (module) do nothing;
