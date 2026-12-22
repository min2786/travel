-- 사용 횟수 올리기 함수는 서버(service_role)만 부를 수 있게 해요. 앱 사용자가 남의 횟수를 올리지 못하게 막음.
revoke execute on function public.log_paid_api_user_call(text, uuid) from public, anon, authenticated;
grant execute on function public.log_paid_api_user_call(text, uuid) to service_role;
