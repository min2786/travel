-- 카카오 연결 해제 웹훅 (민 2026-12-16): 사용자가 카카오 쪽에서 앱 연결을 끊거나 카카오 계정을 지우면
-- 그 카카오 계정으로 만든 우리 회원 정보를 지워요.
--  - 카카오로만 가입한 회원: 계정 통째로 삭제 (프로필·여행·도장·후기·푸시 토큰은 on delete cascade 로 같이 지워짐)
--  - 다른 로그인(Google 등)도 연결된 회원: 카카오 연결만 지우고 계정은 남겨요
-- 서버(edge function kakao-unlink, service_role)만 부를 수 있어요.
create function public.kakao_unlink(kakao_id text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid; others int;
begin
  select user_id into uid from auth.identities where provider = 'kakao' and provider_id = kakao_id limit 1;
  if uid is null then return 'not_found'; end if;
  select count(*) into others from auth.identities where user_id = uid and provider <> 'kakao';
  if others > 0 then
    delete from auth.identities where user_id = uid and provider = 'kakao';
    return 'identity_removed';
  end if;
  delete from auth.users where id = uid;
  return 'user_deleted';
end $$;
revoke execute on function public.kakao_unlink(text) from public, anon, authenticated;
grant execute on function public.kakao_unlink(text) to service_role;
