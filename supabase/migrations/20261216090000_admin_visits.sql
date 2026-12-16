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
