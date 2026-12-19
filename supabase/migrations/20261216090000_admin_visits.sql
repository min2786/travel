-- 방문·가입·접속·탈퇴 일별 집계 + 탈퇴 기록 (민 2026-12-16). sid-collect DB에 "admin_visits" 로 적용됨.
-- 탈퇴는 이 마이그레이션 이후 것만 기록돼요(user_exits, auth.users 삭제 트리거). 정의 전체는 DB 적용본 참고.
create table public.user_exits (id bigserial primary key, at timestamptz not null default now(), provider text);
alter table public.user_exits enable row level security;
revoke all on public.user_exits from anon, authenticated;
create function public.log_user_exit() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into user_exits (provider) values (coalesce(old.raw_app_meta_data->>'provider', '?')); return old; end $$;
revoke all on function public.log_user_exit() from public, anon, authenticated;
create trigger log_user_exit after delete on auth.users for each row execute function public.log_user_exit();
-- admin_visits(days): 일별 visits(app_events 세션)/signups/logins/exits, hours, platforms, 가입·탈퇴 경로, today/yesterday. DB 적용본이 원본.

-- 일별 요약(영구) + 90일 지난 원본 정리 + 비공개 백업 버킷. sid-collect DB에 "stats_daily_backup" 로 적용됨.
-- stats_daily(day, visits, signups, logins, exits, errors, screens jsonb), take_daily_rollup(back) / prune_raw_events(),
-- 크론 daily-rollup 15:12 UTC(=00:12 KST), 버킷 admin-backups(비공개, 정책 없음 = service_role만).

-- 백업 대상 표 목록(관리자 계정·비밀키·푸시 토큰·sid_ 표 제외): admin_backup_tables() — "admin_backup_tables" 로 적용됨(DB 본이 원본).

-- 관리자끼리 쓰는 수정요청·건의 (민 2026-12-16): admin_requests(kind 수정요청/건의, status 접수/진행중/완료/보류, author). RLS만 켜고 정책 없음 = service_role만.
create table public.admin_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind text not null default '수정요청' check (kind in ('수정요청', '건의')),
  title text not null check (char_length(title) between 1 and 120),
  body text check (char_length(body) <= 2000),
  status text not null default '접수' check (status in ('접수', '진행중', '완료', '보류')),
  author text
);
alter table public.admin_requests enable row level security;
revoke all on public.admin_requests from anon, authenticated;

-- 수정요청 v2 (민 2026-12-16): 상태 접수/진행중/완료/반려/대기, 긴급 표시(urgent), 댓글·답글 표. "admin_requests_v2" 로 적용됨.
alter table public.admin_requests drop constraint if exists admin_requests_status_check;
update public.admin_requests set status = '대기' where status = '보류';
alter table public.admin_requests add constraint admin_requests_status_check check (status in ('접수', '진행중', '완료', '반려', '대기'));
alter table public.admin_requests add column urgent boolean not null default false;
create table public.admin_request_comments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.admin_requests(id) on delete cascade,
  parent_id uuid references public.admin_request_comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  author text,
  created_at timestamptz not null default now()
);
create index admin_request_comments_req on public.admin_request_comments (request_id);
alter table public.admin_request_comments enable row level security;
revoke all on public.admin_request_comments from anon, authenticated;

-- 오류 묶음에 days_seen/c24 추가, 화면 문제점·특이사항 분석 admin_screen_issues(days) (민 2026-12-16). "screen_issues_errors_days" 로 적용됨(DB 본이 원본).
-- 판정: 종료율 50%↑(views≥10, login 제외) / 3초 안 이탈 50%↑ / 평균 3분↑ 머묾 / 한 세션 3번↑ 되돌아옴(3세션↑) / 오류 3건↑. 반복 = 조건이 3일 이상(되돌아옴·오류는 2일 이상).

-- admin_stats 에 유지관리 탭용 값 추가: mau(30일), photo_bytes, backup_bytes/files, events_rows, errors_rows ("admin_stats_usage" 로 적용됨)
-- admin_stats 에 snaps(최근 60일 usage_snapshots: day, db, st, users, events) 추가 ("admin_stats_snaps" 로 적용됨)
