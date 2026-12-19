-- 마스터플랜(일정 엔진) 규칙 값 서버 저장 (민 2026-12-19)
-- 흐름: 임시본(시험용, 자동 저장) → "실제 적용"하면 새 버전으로 기록 → 앱 · 서버 엔진은 가장 최근 적용본만 읽어요.
-- 되돌리기 = 옛 버전의 값으로 새 버전을 만들어요 (기록은 지우지 않아요).
-- 관리자 서버(admin-api, service_role)만 읽고 써요. 앱(anon · 로그인 사용자)은 접근 못 해요.

-- 1) 임시본 (한 줄)
create table if not exists public.engine_config_draft (
  id integer primary key default 1 check (id = 1),
  config jsonb not null,
  updated_by text not null,
  updated_at timestamptz not null default now()
);

-- 2) 실제 적용 기록 (버전마다 전체 값 + 바뀐 항목)
create table if not exists public.engine_config_releases (
  version integer primary key,
  kind text not null default 'publish' check (kind in ('publish', 'rollback')),
  rollback_of integer references public.engine_config_releases (version),
  config jsonb not null,
  changes jsonb not null default '[]'::jsonb,   -- [{path, before, after}]
  note text,
  published_by text not null,
  published_at timestamptz not null default now()
);
create index if not exists engine_config_releases_at on public.engine_config_releases (published_at desc);

alter table public.engine_config_draft enable row level security;
alter table public.engine_config_releases enable row level security;
revoke all on public.engine_config_draft from anon, authenticated;
revoke all on public.engine_config_releases from anon, authenticated;

-- 3) 가장 최근 적용본 (앱 · 서버 엔진이 나중에 읽을 자리. 지금은 service_role 만 쓸 수 있고, 앱에 열 때 grant 를 따로 추가해요)
create or replace function public.engine_config_live()
 returns jsonb language sql stable security definer set search_path to 'public'
as $$ select config from public.engine_config_releases order by version desc limit 1 $$;
revoke all on function public.engine_config_live() from public, anon, authenticated;
