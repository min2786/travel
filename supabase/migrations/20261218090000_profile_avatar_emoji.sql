-- 프로필 이모지 캐릭터 (민 2026-12-17 "이모지캐릭터로 하자"): 고른 이모지 글자 하나를 저장해요.
-- 기존 칸(avatar_url 등)과 자료는 그대로. 비어 있으면 앱이 이름 첫 글자를 보여요.
-- 읽기·쓰기 권한은 기존 정책 그대로: 나와 같은 여행 사람만 읽고, 나만 고쳐요.
alter table public.profiles add column if not exists avatar_emoji text;
alter table public.profiles drop constraint if exists profiles_avatar_emoji_check;
alter table public.profiles add constraint profiles_avatar_emoji_check
  check (avatar_emoji is null or char_length(avatar_emoji) between 1 and 16);

-- 닉네임은 앱에서 20글자로 자르지만, 서버에서도 너무 긴 이름은 막아요 (기존 이름은 건드리지 않게 not valid)
alter table public.profiles drop constraint if exists profiles_display_name_len;
alter table public.profiles add constraint profiles_display_name_len
  check (display_name is null or char_length(display_name) <= 40) not valid;
