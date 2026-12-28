-- 관리자 "가볼만한곳디비" 리스트. 서버 함수(admin-spotlist)만 읽어요. 정책을 만들지 않아서 앱·로그인 사용자는 못 봐요.
create table public.admin_spotlist (
  id text primary key,
  v text not null,
  updated_at timestamptz not null default now()
);
alter table public.admin_spotlist enable row level security;
revoke all on public.admin_spotlist from public, anon, authenticated;
