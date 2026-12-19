-- 민 2026-12-19 보관 기간 확정에 맞춘 자동 삭제 + 탈퇴 처리 (아직 적용 안 함: 민이 SQL Editor 에서 직접 실행해요)
--  1) 이용·오류 기록(app_events, app_errors) 90일 지나면 매일 삭제
--  2) 문의(support_tickets)·제휴 문의(partner_inquiries) 답변 후 3년 지나면 매일 삭제
--  3) 탈퇴 시 여행정산에 입력된 이름을 "탈퇴한 사용자"로 바꿔 남김
--  4) 여행정산 기록을 쓴 사람이 탈퇴해도 계정 삭제가 막히지 않게 (created_by/updated_by on delete set null)

-- 1·2) 매일 15:40·15:50 UTC (= 00:40·00:50 KST). pg_cron 은 이미 쓰고 있어요 (usage-snapshot 등).
select cron.schedule('app-events-prune', '40 15 * * *',
  $$delete from public.app_events where at < now() - interval '90 days'$$);
select cron.schedule('app-errors-prune', '41 15 * * *',
  $$delete from public.app_errors where at < now() - interval '90 days'$$);
select cron.schedule('support-prune', '50 15 * * *',
  $$delete from public.support_tickets
     where coalesce(answered_at, created_at) < now() - interval '3 years'$$);
select cron.schedule('partner-inquiries-prune', '51 15 * * *',
  $$delete from public.partner_inquiries where updated_at < now() - interval '3 years'$$);

-- 4) 장부 기록의 작성자 칸이 auth.users 를 지우지 못하게 막고 있었어요 → 탈퇴하면 작성자만 비워요
alter table public.ledger_entries alter column created_by drop not null;
alter table public.ledger_entries drop constraint ledger_entries_created_by_fkey,
  add constraint ledger_entries_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.ledger_entries drop constraint ledger_entries_updated_by_fkey,
  add constraint ledger_entries_updated_by_fkey foreign key (updated_by) references auth.users (id) on delete set null;
alter table public.ledger_results alter column created_by drop not null;
alter table public.ledger_results drop constraint ledger_results_created_by_fkey,
  add constraint ledger_results_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;

-- 이 칸이 비면 "작성자는 못 바꾼다" 검사가 null 비교로 지나가도록 (이미 null 이면 통과)
create or replace function public.ledger_entry_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.trip_id <> old.trip_id or new.kind <> old.kind
     or new.created_by is distinct from old.created_by then
    -- 탈퇴로 작성자가 비는 경우(user 삭제 중)는 허용
    if not (new.created_by is null and current_setting('app.user_delete', true) = '1'
            and new.trip_id = old.trip_id and new.kind = old.kind) then
      raise exception 'cannot change trip, kind or author';
    end if;
  end if;
  return new;
end $$;

-- 닫힌 장부 보호 검사: 탈퇴 처리 중에는 건너뛰어요 (이름 가리기·연결 끊기가 막히지 않게)
create or replace function public.ledger_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if current_setting('app.user_delete', true) = '1' then
    return coalesce(new, old);
  end if;
  if tg_table_name = 'ledger_shares' then
    select e.trip_id into t from ledger_entries e where e.id = coalesce(new.entry_id, old.entry_id);
  else
    t := coalesce(new.trip_id, old.trip_id);
  end if;
  if t is not null and exists (select 1 from ledgers where trip_id = t and status <> 'open') then
    raise exception 'ledger is closed' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;

-- 3) 탈퇴 직전 처리: 기존(나만 보는 일정 삭제)에 정산 이름 가리기를 더해요
create or replace function public.on_user_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.user_delete', '1', true);   -- 이 트랜잭션 안에서만
  delete from public.items where created_by = old.id and visibility <> 'shared';
  update public.ledger_people set name = '탈퇴한 사용자' where user_id = old.id;
  return old;
end $$;
revoke execute on function public.on_user_delete() from public, anon, authenticated;
