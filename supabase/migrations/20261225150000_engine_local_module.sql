-- 고른 집 모듈 (민 2026-12-25 "올리고 켜기"): 우리가 고른 식당에 점수를 더해요
-- 모듈 이름에 local 을 더해요. 버전 저장 · 업데이트 · 되돌리기는 다른 모듈과 같은 표를 써요
alter table public.engine_module_drafts drop constraint if exists engine_module_drafts_module_check;
alter table public.engine_module_drafts add constraint engine_module_drafts_module_check check (module in ('person', 'taste', 'ads', 'info', 'local', 'engine'));
alter table public.engine_module_releases drop constraint if exists engine_module_releases_module_check;
alter table public.engine_module_releases add constraint engine_module_releases_module_check check (module in ('person', 'taste', 'ads', 'info', 'local', 'engine'));
