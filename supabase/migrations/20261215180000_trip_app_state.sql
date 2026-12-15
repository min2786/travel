-- 일정 서버 저장 (민 2026-12-16): 앱 진행 상태를 그대로 저장해 다른 기기·다시 로그인해도 이어지게.
-- items 는 친구 공유·함께 편집용 정리본, app_state 는 앱이 그대로 복원하는 원본이에요.
alter table public.trips add column app_state jsonb;
alter table public.items add column app_key text;  -- 앱 안의 장소 id (kgs, apsan …). places 에 없는 것도 있어요
create index trips_owner_updated on public.trips (owner_id, updated_at desc);
