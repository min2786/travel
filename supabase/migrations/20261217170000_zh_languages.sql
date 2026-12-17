-- 중국어 간체·번체 추가 (민 2026-12-17): 언어 값에 zh-Hans · zh-Hant 허용. 기존 값은 그대로.
-- 장소(places)의 다국어 글은 jsonb 라서 표는 그대로, name · detail 안의 {ja, ko, en} 옆에 "zh-Hans" · "zh-Hant" 열쇠를 더해요.
alter table public.profiles drop constraint if exists profiles_lang_check;
alter table public.profiles add constraint profiles_lang_check
  check (lang = any (array['ja', 'ko', 'en', 'zh-Hans', 'zh-Hant']));

alter table public.support_tickets drop constraint if exists support_tickets_lang_check;
alter table public.support_tickets add constraint support_tickets_lang_check
  check (lang is null or lang = any (array['ja', 'ko', 'en', 'zh-Hans', 'zh-Hant']));

alter table public.partner_inquiries drop constraint if exists partner_inquiries_lang_check;
alter table public.partner_inquiries add constraint partner_inquiries_lang_check
  check (lang is null or lang = any (array['ko', 'ja', 'en', 'zh-Hans', 'zh-Hant']));

alter table public.app_events drop constraint if exists app_events_lang_check;
alter table public.app_events add constraint app_events_lang_check
  check (char_length(lang) <= 8);
