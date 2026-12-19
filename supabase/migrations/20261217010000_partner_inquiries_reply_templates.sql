-- 제휴문의 (공식 홈페이지 사업제휴 폼) + 고객문의 답변 틀.
-- 둘 다 관리자 전용이에요: RLS 를 켜고 공개 정책은 두지 않아요.
-- 쓰기는 partner-inquiry 함수(접수)와 admin-api(관리) 가 service role 로만 해요.

create table if not exists public.partner_inquiries (
  id uuid primary key default gen_random_uuid(),
  company text not null check (char_length(btrim(company)) between 1 and 100),
  name text not null check (char_length(btrim(name)) between 1 and 50),
  email text not null check (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or char_length(phone) <= 30),
  industry text check (industry is null or industry ~ '^i[1-8]$'),
  kind text not null default 'etc' check (kind in ('ad', 'partner', 'etc')),
  message text not null check (char_length(btrim(message)) between 1 and 4000),
  lang text check (lang is null or lang in ('ko', 'ja', 'en')),
  country text check (country is null or country ~ '^[A-Z]{2}$'),
  ip_hash text check (ip_hash is null or char_length(ip_hash) <= 64),
  status text not null default 'new' check (status in ('new', 'checking', 'done')),
  memo text check (memo is null or char_length(memo) <= 2000),
  handled_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists partner_inquiries_created_idx on public.partner_inquiries (created_at desc);
create index if not exists partner_inquiries_status_idx on public.partner_inquiries (status, created_at desc);
create index if not exists partner_inquiries_ip_idx on public.partner_inquiries (ip_hash, created_at desc);

alter table public.partner_inquiries enable row level security;
revoke all on public.partner_inquiries from anon, authenticated;

create table if not exists public.support_reply_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 60),
  body_ko text check (body_ko is null or char_length(body_ko) <= 4000),
  body_ja text check (body_ja is null or char_length(body_ja) <= 4000),
  body_en text check (body_en is null or char_length(body_en) <= 4000),
  sort int not null default 0,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint support_reply_templates_has_body check (
    coalesce(nullif(btrim(body_ko), ''), nullif(btrim(body_ja), ''), nullif(btrim(body_en), '')) is not null
  )
);
alter table public.support_reply_templates enable row level security;
revoke all on public.support_reply_templates from anon, authenticated;

create or replace function public.admin_touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.admin_touch_updated_at() from public, anon, authenticated;

drop trigger if exists partner_inquiries_touch on public.partner_inquiries;
create trigger partner_inquiries_touch before update on public.partner_inquiries
  for each row execute function public.admin_touch_updated_at();
drop trigger if exists support_reply_templates_touch on public.support_reply_templates;
create trigger support_reply_templates_touch before update on public.support_reply_templates
  for each row execute function public.admin_touch_updated_at();
