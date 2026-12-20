-- 앱이 관리자에서 공개한 마스터플랜 설정(선택지·디자인)을 읽게 열어요 (민 2026-12-20 승인).
-- 초안·이력 표는 계속 잠겨 있고, 이 함수는 "가장 최근 공개본" 한 줄만 돌려줘요.
grant execute on function public.engine_config_live() to anon, authenticated;
