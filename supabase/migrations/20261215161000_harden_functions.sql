-- 보안 점검(advisor) 반영: security definer 함수를 로그인 안 한 사람(anon)이 직접 못 부르게.
-- 트리거 함수는 아무도 직접 못 부르고, RLS 도우미·참가 함수는 로그인한 사람만.
revoke execute on function public.handle_new_user(), public.handle_new_trip(), public.guard_trip_type(),
  public.set_location_expiry() from public, anon, authenticated;
revoke execute on function public.is_member(uuid), public.can_edit(uuid), public.is_owner(uuid),
  public.can_review(text), public.join_trip(text) from public, anon;
grant execute on function public.is_member(uuid), public.can_edit(uuid), public.is_owner(uuid),
  public.can_review(text), public.join_trip(text) to authenticated;
alter function public.touch() set search_path = public;
