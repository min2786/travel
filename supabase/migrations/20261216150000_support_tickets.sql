-- 고객문의 (앱 설정 → 문의). 기존 inquiries 표와는 따로 써요.
-- 사용자는 자기 문의만 보고, 제목·내용만 써서 보내요. 답변·상태는 관리자(admin-api, service role)만 바꿔요.
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  status text not null default 'received' check (status in ('received','checking','answered')),
  answer text check (answer is null or char_length(answer) <= 4000),
  answered_by text,
  answered_at timestamptz,
  user_seen_at timestamptz,
  lang text check (lang is null or lang in ('ja','ko','en')),
  platform text check (platform is null or char_length(platform) <= 20),
  app_version text check (app_version is null or char_length(app_version) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_tickets_user_idx on public.support_tickets (user_id, created_at desc);
create index if not exists support_tickets_status_idx on public.support_tickets (status, created_at desc);

alter table public.support_tickets enable row level security;

revoke all on public.support_tickets from anon, authenticated;
grant select on public.support_tickets to authenticated;
grant insert (title, body, lang, platform, app_version) on public.support_tickets to authenticated;
grant update (user_seen_at) on public.support_tickets to authenticated;

create policy "support own read" on public.support_tickets
  for select to authenticated using (user_id = (select auth.uid()));
create policy "support own insert" on public.support_tickets
  for insert to authenticated with check (user_id = (select auth.uid()) and status = 'received' and answer is null);
create policy "support own seen" on public.support_tickets
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 하루 10건까지 (같은 사람)
create or replace function public.support_tickets_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.support_tickets t
        where t.user_id = new.user_id and t.created_at > now() - interval '1 day') >= 10 then
      raise exception 'too many tickets';
    end if;
  else
    new.updated_at := now();
  end if;
  return new;
end $$;
drop trigger if exists support_tickets_guard on public.support_tickets;
create trigger support_tickets_guard before insert or update on public.support_tickets
  for each row execute function public.support_tickets_guard();
revoke all on function public.support_tickets_guard() from public, anon, authenticated;

-- 관리자 목록 (이메일·닉네임 포함). service role 만 불러요.
create or replace function public.admin_support_tickets()
returns table(id uuid, user_id uuid, email text, display_name text, title text, body text, status text,
  answer text, answered_by text, answered_at timestamptz, user_seen_at timestamptz, lang text,
  platform text, app_version text, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = public, auth as $$
  select t.id, t.user_id, u.email::text, p.display_name, t.title, t.body, t.status, t.answer, t.answered_by,
         t.answered_at, t.user_seen_at, t.lang, t.platform, t.app_version, t.created_at, t.updated_at
  from public.support_tickets t
  left join auth.users u on u.id = t.user_id
  left join public.profiles p on p.id = t.user_id
  order by t.created_at desc
  limit 1000
$$;
revoke all on function public.admin_support_tickets() from public, anon, authenticated;
grant execute on function public.admin_support_tickets() to service_role;
