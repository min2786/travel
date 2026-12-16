-- 재방문(리텐션): 가입 후 1·7·30일 뒤에 다시 로그인한 비율. sid-collect DB에 "admin_retention" 로 적용됨.
-- 마지막 로그인 시각 기준이라 자동 로그인 유지(토큰 갱신)는 반영이 덜 돼서 실제보다 낮게 나와요.
create function public.admin_retention() returns jsonb
  language sql stable security definer set search_path = public, auth as $$
  select jsonb_build_object(
    'd1_base', count(*) filter (where created_at < now() - interval '1 day'),
    'd1_back', count(*) filter (where created_at < now() - interval '1 day' and last_sign_in_at > created_at + interval '1 day'),
    'd7_base', count(*) filter (where created_at < now() - interval '7 days'),
    'd7_back', count(*) filter (where created_at < now() - interval '7 days' and last_sign_in_at > created_at + interval '7 days'),
    'd30_base', count(*) filter (where created_at < now() - interval '30 days'),
    'd30_back', count(*) filter (where created_at < now() - interval '30 days' and last_sign_in_at > created_at + interval '30 days'),
    'weeks', coalesce((select jsonb_agg(w order by w->>'week') from (
      select jsonb_build_object('week', to_char(date_trunc('week', created_at), 'MM/DD'), 'n', count(*),
        'back', count(*) filter (where last_sign_in_at > created_at + interval '1 day')) as w
      from auth.users where created_at > now() - interval '8 weeks' group by date_trunc('week', created_at)) x), '[]'))
  from auth.users
$$;
revoke all on function public.admin_retention() from public, anon, authenticated;
grant execute on function public.admin_retention() to service_role;
