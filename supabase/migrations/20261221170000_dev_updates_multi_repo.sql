-- 업데이트 기록을 git 기반으로 개편: trip-ios(Swift 앱) 저장소도 같이 보여줘요 (민 2026-12-21)
-- travel 은 지금처럼 PR 기준, trip-ios 는 PR 을 안 쓰고(가지에서 작업 후 민이 직접 main 에 병합·push) 커밋 기준으로 기록해요.
-- 그래서 pr 이 없는 줄(커밋)도 저장할 수 있게 pr 을 primary key 에서 빼고, 대신 surrogate id 를 둬요. 기존 데이터는 그대로 두는 추가(ADD)·변경(ALTER) 뿐이에요.

alter table public.dev_updates add column if not exists repo text not null default 'min2786/travel';
alter table public.dev_updates add column if not exists app text not null default '웹 체험판';
alter table public.dev_updates add column if not exists build integer; -- trip-ios 커밋이 "빌드 번호 N" 이면 N, 아니면 비워둠

alter table public.dev_updates add column if not exists id bigint generated always as identity;
alter table public.dev_updates drop constraint if exists dev_updates_pkey;
alter table public.dev_updates add primary key (id);
alter table public.dev_updates alter column pr drop not null;

alter table public.dev_updates drop constraint if exists dev_updates_repo_pr_uniq;
alter table public.dev_updates add constraint dev_updates_repo_pr_uniq unique (repo, pr);
create unique index if not exists dev_updates_repo_sha_uniq on public.dev_updates (repo, sha) where sha is not null;
