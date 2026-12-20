-- 관리자 사이트 "업데이트 기록" 탭 (민 2026-12-20)
-- GitHub main 에 반영(병합)된 PR 을 admin-api 가 가져와 저장해요. 확인(seen_*)은 관리자 누구나 하면 모두에게 확인 처리(공용).
-- RLS 만 켜고 정책 없음 = service_role(관리자 서버)만 읽고 써요. 앱(anon · 로그인 사용자)은 접근 못 해요.
create table if not exists public.dev_updates (
  pr integer primary key,
  title text not null,
  merged_at timestamptz not null,
  author text,
  sha text,
  url text,
  areas text[] not null default '{}',          -- 앱 · 관리자 · 서버 · 기타
  server_todo text[] not null default '{}',    -- 서버 반영 필요 내용: 'SQL 실행' · '함수 배포'
  files integer not null default 0,
  seen_at timestamptz,
  seen_by text,
  synced_at timestamptz not null default now()
);
create index if not exists dev_updates_merged on public.dev_updates (merged_at desc);

alter table public.dev_updates enable row level security;
revoke all on public.dev_updates from anon, authenticated;
