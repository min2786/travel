-- 출처별 자료 현황 (관리 사이트 > 공공데이터). 관리자 서버 함수만 읽고 써요.
-- 2026-12-23 서버에 적용됨. 처음 넣은 출처 6곳의 수량은 서버의 migration 기록(data_sources)에 있어요.
create table if not exists public.data_sources (
  id text primary key,
  ord int not null default 0,
  name text not null,
  note text,
  url text,
  license text,
  cities jsonb not null default '{}'::jsonb, -- { 도시: {received, picked, translated, inserted} }
  log jsonb not null default '[]'::jsonb,    -- [ {at, msg} ]
  updated_at timestamptz not null default now()
);
alter table public.data_sources enable row level security;
revoke all on public.data_sources from anon, authenticated;
grant select, insert, update, delete on public.data_sources to service_role;
