-- 회원 삭제가 막히던 문제 고침 (2026-12-16, 카카오 연결 해제 웹훅 실제 호출에서 발견)
-- items.created_by / updated_by / trip_invites.created_by 가 auth.users 를 on delete 없이 참조해서
-- 일정이 있는 회원은 지울 수 없었어요 (items_created_by_fkey 위반).
--  - 본인 여행은 trips.owner_id cascade 로 통째로 지워져요.
--  - 친구 여행에 넣은 '함께' 일정은 남기고 작성자만 비워요 (set null).
--  - 친구 여행에 넣은 '나만' 일정은 본인만 보던 것이라 같이 지워요 (아래 트리거).
--  - 본인이 만든 초대 링크는 같이 지워요.
alter table public.items alter column created_by drop not null;

alter table public.items drop constraint items_created_by_fkey,
  add constraint items_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.items drop constraint items_updated_by_fkey,
  add constraint items_updated_by_fkey foreign key (updated_by) references auth.users (id) on delete set null;
alter table public.trip_invites drop constraint trip_invites_created_by_fkey,
  add constraint trip_invites_created_by_fkey foreign key (created_by) references auth.users (id) on delete cascade;

create function public.on_user_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.items where created_by = old.id and visibility <> 'shared';
  return old;
end $$;
revoke execute on function public.on_user_delete() from public, anon, authenticated;

create trigger on_auth_user_deleted before delete on auth.users
  for each row execute function public.on_user_delete();
