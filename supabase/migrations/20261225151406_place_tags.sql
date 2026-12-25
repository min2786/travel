-- 장소 태그 (민 2026-12-26 "셋 다 진행"). places.detail 에 넣지 않는 까닭: 48,005줄의 updated_at 이 모두 바뀌어 앱이 장소를 전부 다시 받고, 엔진이 읽는 양도 늘어요
-- 자료 48,005줄은 이 파일에 없어요 (서버에만). 일정에는 아직 안 써요.
create table if not exists public.place_tags (
  place_id text primary key references public.places(id) on delete cascade,
  tags jsonb not null,
  made_by text not null check (made_by in ('web','text','brand','rule','min')),
  updated_at timestamptz not null default now()
);
comment on table public.place_tags is '장소 태그. tags = t(종류) menu pork beef price reserve feel in walk stairs night season fee stay 들. 모르는 칸은 없음. made_by = web 인터넷, text 우리 글, brand 체인, rule 글의 낱말, min 민. 일정에는 아직 안 씀.';
alter table public.place_tags enable row level security;
revoke all on public.place_tags from anon, authenticated;
-- 되돌리기: drop table public.place_tags;
