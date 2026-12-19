-- 여행정산 (割り勘 · Trip Settle-up) 여행 경비 정산 · 1차 (민 기획안 2026-12-17, 코드 2026-12-19)
-- 아직 적용 안 함: 민 확인 후 적용해요.
--
-- 표 6개 + 변경 기록: ledgers, ledger_people, ledger_entries, ledger_shares, ledger_results, ledger_marks, ledger_entry_history
-- 금액은 모두 통화 최소 단위 정수 (원 1원, 엔 1엔, 달러 1센트).
-- 계산 엔진은 앱(src/engine/ledger.ts). 앱이 기록마다 몫(share_amount)까지 계산해 저장하고,
-- 마감 때 ledger_close 가 같은 규칙으로 잔액을 다시 계산해 합 0 · 앱 결과와 같은지 확인한 뒤 결과를 고정해요.
-- 앱은 금액 표시와 공유만 해요. 실제 송금은 하지 않아요.

-- ───────── 장부 (여행마다 하나) ─────────
create table public.ledgers (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  mode text not null default 'after' check (mode in ('pool', 'after')),          -- pool 선입금 / after 후정산
  currency text not null default 'KRW' check (currency in ('KRW', 'JPY', 'USD', 'CNY', 'HKD', 'TWD', 'EUR')),
  treasurer uuid references auth.users (id) on delete set null,                -- 총무 (기본 방장)
  round_unit int not null default 10 check (round_unit >= 1),                   -- 송금 반올림 (원 10, 엔 1)
  pair_method text not null default 'min' check (pair_method in ('min', 'treasurer')),
  status text not null default 'open' check (status in ('open', 'closed', 'done')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.is_treasurer(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from ledgers where trip_id = t and treasurer = auth.uid())
$$;
create function public.ledger_open(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from ledgers where trip_id = t and status = 'open')
$$;

-- ───────── 정산에 들어가는 사람 ─────────
create table public.ledger_people (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.ledgers (trip_id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,   -- 앱 사용자면 연결, 이름만이면 비움
  name text not null check (char_length(name) between 1 and 40),
  color text,
  team text,
  from_date date,                                               -- 중간 합류
  to_date date,                                                 -- 먼저 떠남
  created_at timestamptz not null default now(),
  check (to_date is null or from_date is null or to_date >= from_date)
);
create unique index ledger_people_user on public.ledger_people (trip_id, user_id) where user_id is not null;

-- ───────── 기록 ─────────
create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.ledgers (trip_id) on delete cascade,
  seq bigint not null default (extract(epoch from now()) * 1000)::bigint,   -- 1원 나눠 주기 시작 위치
  kind text not null check (kind in ('contribution', 'expense', 'refund', 'transfer')),
  paid_by uuid references public.ledger_people (id),            -- 회비에서 냈으면 비움
  from_pool boolean not null default false,
  amount bigint not null check (amount > 0),                    -- 원래 금액 (원래 통화 최소 단위)
  currency text not null check (currency in ('KRW', 'JPY', 'USD', 'CNY', 'HKD', 'TWD', 'EUR')),
  fx jsonb,                                                     -- {rate, at, manual} 기록한 날 환율 고정
  settle_amount bigint not null check (settle_amount > 0),      -- 정산 통화 금액 (직접 고친 값 우선)
  settle_override boolean not null default false,
  split text not null default 'equal' check (split in ('equal', 'weight', 'exact')),
  refund_of uuid references public.ledger_entries (id),
  category text check (category in ('meal', 'cafe', 'move', 'stay', 'ticket', 'shop')),
  title text not null default '' check (char_length(title) <= 60),
  memo text not null default '' check (char_length(memo) <= 300),
  spent_at date not null default (now() at time zone 'Asia/Seoul')::date,
  item_id uuid references public.items (id) on delete set null,  -- 일정 카드 연결 (2차)
  receipt_path text,                                             -- 영수증 사진 (2차)
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  created_by uuid not null default auth.uid() references auth.users (id),
  updated_by uuid default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (from_pool = (paid_by is null)),
  check (kind <> 'contribution' or not from_pool)
);
create index ledger_entries_trip on public.ledger_entries (trip_id, spent_at);

-- ───────── 기록별 몫 ─────────
create table public.ledger_shares (
  entry_id uuid not null references public.ledger_entries (id) on delete cascade,
  person_id uuid not null references public.ledger_people (id) on delete cascade,
  weight numeric not null default 1 check (weight >= 0),
  exact_amount bigint,
  share_amount bigint not null,                                  -- 계산된 몫 (정산 통화, 환불도 +로 저장)
  primary key (entry_id, person_id)
);

-- ───────── 마감 결과 · 주고받기 확인 ─────────
create table public.ledger_results (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.ledgers (trip_id) on delete cascade,
  version int not null,
  currency text not null,
  balances jsonb not null,           -- {person_id: 잔액(반올림 전)}
  rounded jsonb not null,            -- {person_id: 반올림한 잔액}
  transfers jsonb not null,          -- [{from, to, amount}]
  rounding jsonb not null,           -- {unit, max_diff}
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  unique (trip_id, version)
);

create table public.ledger_marks (
  result_id uuid not null references public.ledger_results (id) on delete cascade,
  from_person uuid not null references public.ledger_people (id) on delete cascade,
  to_person uuid not null references public.ledger_people (id) on delete cascade,
  amount bigint not null check (amount > 0),
  sent_at timestamptz,
  received_at timestamptz,
  primary key (result_id, from_person, to_person)
);

-- ───────── 변경 기록 ─────────
create table public.ledger_entry_history (
  id bigint generated always as identity primary key,
  entry_id uuid not null references public.ledger_entries (id) on delete cascade,
  trip_id uuid not null,
  action text not null check (action in ('insert', 'update', 'delete', 'restore')),
  old jsonb,
  new jsonb,
  by_user uuid default auth.uid(),
  at timestamptz not null default now()
);

create function public.ledger_entry_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare act text;
begin
  if tg_op = 'INSERT' then
    insert into ledger_entry_history (entry_id, trip_id, action, new) values (new.id, new.trip_id, 'insert', to_jsonb(new));
    return new;
  end if;
  act := case when old.deleted_at is null and new.deleted_at is not null then 'delete'
              when old.deleted_at is not null and new.deleted_at is null then 'restore'
              else 'update' end;
  new.updated_at := now();
  new.updated_by := auth.uid();
  insert into ledger_entry_history (entry_id, trip_id, action, old, new) values (new.id, new.trip_id, act, to_jsonb(old), to_jsonb(new));
  return new;
end $$;
create trigger ledger_entry_log_ins after insert on public.ledger_entries for each row execute function public.ledger_entry_log();
create trigger ledger_entry_log_upd before update on public.ledger_entries for each row execute function public.ledger_entry_log();

-- 마감된 장부는 쓰기 막기 (총무가 마감을 풀어야 다시 고칠 수 있어요)
create function public.ledger_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if tg_table_name = 'ledger_shares' then
    select e.trip_id into t from ledger_entries e where e.id = coalesce(new.entry_id, old.entry_id);
  else
    t := coalesce(new.trip_id, old.trip_id);
  end if;
  -- 닫힌 장부만 막아요 (여행을 지울 때 함께 지워지는 건 막지 않게)
  if t is not null and exists (select 1 from ledgers where trip_id = t and status <> 'open') then
    raise exception 'ledger is closed' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;
create trigger ledger_guard_entries before insert or update or delete on public.ledger_entries
  for each row execute function public.ledger_guard();
create trigger ledger_guard_shares before insert or update or delete on public.ledger_shares
  for each row execute function public.ledger_guard();
create trigger ledger_guard_people before insert or update or delete on public.ledger_people
  for each row execute function public.ledger_guard();

-- 기록을 고치거나 지울 때 바꿀 수 없는 칸
create function public.ledger_entry_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.trip_id <> old.trip_id or new.created_by <> old.created_by or new.kind <> old.kind then
    raise exception 'cannot change trip, kind or author';
  end if;
  -- 나만 보기 → 공유하기는 만든 사람만 (총무도 남의 나만 보기는 못 봐요)
  return new;
end $$;
create trigger ledger_entry_fixed before update on public.ledger_entries for each row execute function public.ledger_entry_fixed();

-- ───────── 장부 열기 · 멤버 자동 등록 ─────────
-- 방장이 처음 열 때: 장부 + 여행 멤버 전원을 사람으로 (총무 기본 = 방장)
create function public.ledger_start(t uuid, p_mode text default 'after', p_currency text default 'KRW')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if not is_owner(t) then raise exception 'only the trip owner starts the ledger'; end if;
  insert into ledgers (trip_id, mode, currency, treasurer, round_unit)
  values (t, p_mode, p_currency, auth.uid(), case when p_currency = 'KRW' then 10 else 1 end)
  on conflict (trip_id) do nothing;
  insert into ledger_people (trip_id, user_id, name, color, team)
  select m.trip_id, m.user_id,
         left(coalesce(nullif(p.display_name, ''), '?'), 40), m.color, m.team
    from trip_members m left join profiles p on p.id = m.user_id
   where m.trip_id = t
  on conflict do nothing;
end $$;

-- 나중에 들어온 멤버도 자동으로 (장부가 있을 때만, 마감 중이면 다시 열 때까지 기다려요)
create function public.ledger_member_joined() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from ledgers where trip_id = new.trip_id and status = 'open') then
    insert into ledger_people (trip_id, user_id, name, color, team)
    select new.trip_id, new.user_id, left(coalesce(nullif(p.display_name, ''), '?'), 40), new.color, new.team
      from (select 1) x left join profiles p on p.id = new.user_id
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger ledger_member_joined after insert on public.trip_members
  for each row execute function public.ledger_member_joined();

-- 이름만 있던 동행이 가입해 들어오면 "이 이름이 나예요" → 그 이름에 연결 (자동으로 생긴 내 줄은 합쳐요)
create function public.ledger_claim_person(p uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r ledger_people; mine uuid;
begin
  select * into r from ledger_people where id = p;
  if not found or r.user_id is not null then raise exception 'not a name-only person'; end if;
  if not is_member(r.trip_id) then raise exception 'not a member'; end if;
  if not ledger_open(r.trip_id) then raise exception 'ledger is closed'; end if;
  select id into mine from ledger_people where trip_id = r.trip_id and user_id = auth.uid();
  if mine is not null then
    update ledger_entries set paid_by = p where paid_by = mine;
    update ledger_shares s set person_id = p where person_id = mine
      and not exists (select 1 from ledger_shares x where x.entry_id = s.entry_id and x.person_id = p);
    delete from ledger_people where id = mine;
  end if;
  update ledger_people set user_id = auth.uid() where id = p;
end $$;

-- ───────── 마감 · 다시 열기 · 주고받기 체크 ─────────
-- 앱이 보낸 결과를 서버가 다시 계산해서 확인해요:
--  1) 공유된 기록마다 몫의 합 = 정산 금액
--  2) 사람별 잔액 = 낸 회비 + 자기 돈으로 낸 지출 − 몫 (환불은 −), 총무는 회비 잔고를 빼요 → 합 0 · 앱 값과 같음
--  3) 반올림 잔액: 단위의 배수, 합 0, 원래 잔액과 차이 < 단위
--  4) 송금 목록이 반올림 잔액을 정확히 맞춤
create function public.ledger_close(t uuid, p_balances jsonb, p_rounded jsonb, p_transfers jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  l ledgers; ver int; bad uuid; treas uuid; pool bigint; s bigint; x record; rid uuid; maxd bigint := 0;
begin
  select * into l from ledgers where trip_id = t for update;
  if not found then raise exception 'no ledger'; end if;
  if l.treasurer is distinct from auth.uid() then raise exception 'only the treasurer closes'; end if;
  if l.status <> 'open' then raise exception 'already closed'; end if;

  -- 1) 몫 합 검사
  select e.id into bad from ledger_entries e
   where e.trip_id = t and e.deleted_at is null and e.visibility = 'shared' and e.kind <> 'contribution'
     and e.settle_amount <> coalesce((select sum(share_amount) from ledger_shares where entry_id = e.id), 0)
   limit 1;
  if bad is not null then raise exception 'shares do not add up: %', bad; end if;

  -- 2) 잔액 다시 계산
  create temp table _bal on commit drop as
  select p.id as person,
         coalesce((select sum(e.settle_amount) from ledger_entries e
                    where e.paid_by = p.id and e.deleted_at is null and e.visibility = 'shared'), 0)
       - coalesce((select sum(e.settle_amount) from ledger_entries e
                    where e.paid_by = p.id and e.deleted_at is null and e.visibility = 'shared' and e.kind = 'refund'), 0) * 2
       - coalesce((select sum(case when e.kind = 'refund' then -sh.share_amount else sh.share_amount end)
                     from ledger_shares sh join ledger_entries e on e.id = sh.entry_id
                    where sh.person_id = p.id and e.deleted_at is null and e.visibility = 'shared'), 0) as bal
    from ledger_people p where p.trip_id = t;

  select coalesce(sum(case when kind = 'contribution' then settle_amount
                           when from_pool and kind = 'refund' then settle_amount
                           when from_pool then -settle_amount else 0 end), 0)
    into pool from ledger_entries where trip_id = t and deleted_at is null and visibility = 'shared';
  select id into treas from ledger_people where trip_id = t and user_id = l.treasurer;
  if pool <> 0 then
    if treas is null then raise exception 'pool without treasurer'; end if;
    update _bal set bal = bal - pool where person = treas;
  end if;

  select coalesce(sum(bal), 0) into s from _bal;
  if s <> 0 then raise exception 'balances do not sum to zero: %', s; end if;
  for x in select b.person, b.bal, (p_balances ->> b.person::text)::bigint as app,
                  (p_rounded ->> b.person::text)::bigint as rnd from _bal b loop
    if x.app is distinct from x.bal then raise exception 'balance mismatch for %', x.person; end if;
    -- 3) 반올림
    if x.rnd is null or x.rnd % l.round_unit <> 0 or abs(x.rnd - x.bal) >= l.round_unit then
      raise exception 'bad rounding for %', x.person;
    end if;
    maxd := greatest(maxd, abs(x.rnd - x.bal));
  end loop;
  if (select coalesce(sum((value)::bigint), 0) from jsonb_each_text(p_rounded)) <> 0 then
    raise exception 'rounded balances do not sum to zero';
  end if;

  -- 4) 송금이 반올림 잔액을 맞추는지
  create temp table _net on commit drop as
  select person, sum(amt) as v from (
    select (tr ->> 'from')::uuid as person, -(tr ->> 'amount')::bigint as amt from jsonb_array_elements(p_transfers) tr
    union all
    select (tr ->> 'to')::uuid, (tr ->> 'amount')::bigint from jsonb_array_elements(p_transfers) tr
  ) z group by person;
  if exists (select 1 from jsonb_array_elements(p_transfers) tr where (tr ->> 'amount')::bigint <= 0) then
    raise exception 'bad transfer amount';
  end if;
  -- 받은 돈 − 보낸 돈 = 반올림 잔액 (받을 돈 +)
  if exists (
    select 1 from _bal b left join _net n on n.person = b.person
     where coalesce(n.v, 0) <> (p_rounded ->> b.person::text)::bigint
  ) or exists (select 1 from _net n where not exists (select 1 from _bal b where b.person = n.person)) then
    raise exception 'transfers do not settle the balances';
  end if;

  select coalesce(max(version), 0) + 1 into ver from ledger_results where trip_id = t;
  insert into ledger_results (trip_id, version, currency, balances, rounded, transfers, rounding)
  values (t, ver, l.currency, p_balances, p_rounded, p_transfers,
          jsonb_build_object('unit', l.round_unit, 'max_diff', maxd))
  returning id into rid;
  insert into ledger_marks (result_id, from_person, to_person, amount)
  select rid, (tr ->> 'from')::uuid, (tr ->> 'to')::uuid, sum((tr ->> 'amount')::bigint)
    from jsonb_array_elements(p_transfers) tr group by 1, 2, 3;
  update ledgers set status = case when jsonb_array_length(p_transfers) = 0 then 'done' else 'closed' end,
                     closed_at = now(), updated_at = now()
   where trip_id = t;
  return ver;
end $$;

create function public.ledger_reopen(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_treasurer(t) then raise exception 'only the treasurer reopens'; end if;
  update ledgers set status = 'open', closed_at = null, updated_at = now() where trip_id = t;
end $$;

-- 보냈어요(보내는 사람) · 받았어요(받는 사람). 모두 받으면 정산 완료
create function public.ledger_mark(p_result uuid, p_from uuid, p_to uuid, p_what text, p_on boolean default true)
returns text language plpgsql security definer set search_path = public as $$
declare t uuid; latest uuid; who uuid; st text;
begin
  select r.trip_id into t from ledger_results r where r.id = p_result;
  if t is null or not is_member(t) then raise exception 'not a member'; end if;
  select id into latest from ledger_results where trip_id = t order by version desc limit 1;
  if latest <> p_result then raise exception 'old result'; end if;
  if (select status from ledgers where trip_id = t) = 'open' then raise exception 'ledger reopened'; end if;
  select user_id into who from ledger_people where id = case when p_what = 'sent' then p_from else p_to end;
  if who is distinct from auth.uid() then raise exception 'only the sender (sent) or receiver (received) can check'; end if;
  if p_what = 'sent' then
    update ledger_marks set sent_at = case when p_on then now() end
     where result_id = p_result and from_person = p_from and to_person = p_to;
  elsif p_what = 'received' then
    update ledger_marks set received_at = case when p_on then now() end
     where result_id = p_result and from_person = p_from and to_person = p_to;
  else
    raise exception 'bad mark';
  end if;
  st := case when exists (select 1 from ledger_marks where result_id = p_result and received_at is null) then 'closed' else 'done' end;
  update ledgers set status = st, updated_at = now() where trip_id = t;
  return st;
end $$;

-- ───────── RLS (로그인한 사람만) ─────────
alter table public.ledgers enable row level security;
alter table public.ledger_people enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.ledger_shares enable row level security;
alter table public.ledger_results enable row level security;
alter table public.ledger_marks enable row level security;
alter table public.ledger_entry_history enable row level security;

create policy "ledger read members" on public.ledgers for select to authenticated using (public.is_member(trip_id));
-- 방식 · 통화 · 총무 · 짝짓기는 방장만. 상태(마감)는 함수로만 바꿔요
create policy "ledger owner updates" on public.ledgers for update to authenticated
  using (public.is_owner(trip_id)) with check (public.is_owner(trip_id));
revoke update on public.ledgers from authenticated, anon;
grant update (mode, currency, treasurer, round_unit, pair_method, updated_at) on public.ledgers to authenticated;

create policy "people read members" on public.ledger_people for select to authenticated using (public.is_member(trip_id));
-- 이름만 추가 · 날짜 고치기: 방장 · 총무
create policy "people add" on public.ledger_people for insert to authenticated
  with check (user_id is null and (public.is_owner(trip_id) or public.is_treasurer(trip_id)));
create policy "people edit" on public.ledger_people for update to authenticated
  using (public.is_owner(trip_id) or public.is_treasurer(trip_id) or user_id = auth.uid());
create policy "people remove" on public.ledger_people for delete to authenticated
  using (user_id is null and (public.is_owner(trip_id) or public.is_treasurer(trip_id))
         and not exists (select 1 from public.ledger_shares s where s.person_id = ledger_people.id)
         and not exists (select 1 from public.ledger_entries e where e.paid_by = ledger_people.id));

-- 공유 기록 = 멤버 모두, 나만 보기 = 만든 사람만
create policy "entries read" on public.ledger_entries for select to authenticated using (
  public.is_member(trip_id) and (visibility = 'shared' or created_by = auth.uid()));
-- 추가: 멤버 누구나 (보기 전용 포함). 회비 입금은 총무만
create policy "entries add" on public.ledger_entries for insert to authenticated with check (
  public.is_member(trip_id) and created_by = auth.uid()
  and (kind <> 'contribution' or public.is_treasurer(trip_id)));
-- 고치기 · 지우기(deleted_at): 만든 사람과 총무. 남의 나만 보기는 총무도 안 돼요
create policy "entries edit" on public.ledger_entries for update to authenticated using (
  public.is_member(trip_id) and (created_by = auth.uid() or (visibility = 'shared' and public.is_treasurer(trip_id))))
  with check (kind <> 'contribution' or public.is_treasurer(trip_id) or created_by = auth.uid());
-- 바로 지우지 않아요 (delete 정책 없음 → deleted_at 으로만)

create policy "shares read" on public.ledger_shares for select to authenticated using (exists (
  select 1 from public.ledger_entries e where e.id = entry_id
    and public.is_member(e.trip_id) and (e.visibility = 'shared' or e.created_by = auth.uid())));
create policy "shares write" on public.ledger_shares for all to authenticated using (exists (
  select 1 from public.ledger_entries e where e.id = entry_id and public.is_member(e.trip_id)
    and (e.created_by = auth.uid() or (e.visibility = 'shared' and public.is_treasurer(e.trip_id)))))
  with check (exists (
  select 1 from public.ledger_entries e where e.id = entry_id and public.is_member(e.trip_id)
    and (e.created_by = auth.uid() or (e.visibility = 'shared' and public.is_treasurer(e.trip_id)))));

create policy "results read" on public.ledger_results for select to authenticated using (public.is_member(trip_id));
create policy "marks read" on public.ledger_marks for select to authenticated using (exists (
  select 1 from public.ledger_results r where r.id = result_id and public.is_member(r.trip_id)));
create policy "history read" on public.ledger_entry_history for select to authenticated using (
  public.is_member(trip_id) and exists (
    select 1 from public.ledger_entries e where e.id = entry_id and (e.visibility = 'shared' or e.created_by = auth.uid())));

revoke all on function public.ledger_start(uuid, text, text) from public, anon;
revoke all on function public.ledger_close(uuid, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.ledger_reopen(uuid) from public, anon;
revoke all on function public.ledger_mark(uuid, uuid, uuid, text, boolean) from public, anon;
revoke all on function public.ledger_claim_person(uuid) from public, anon;
grant execute on function public.ledger_start(uuid, text, text), public.ledger_close(uuid, jsonb, jsonb, jsonb),
  public.ledger_reopen(uuid), public.ledger_mark(uuid, uuid, uuid, text, boolean), public.ledger_claim_person(uuid)
  to authenticated;

-- 실시간: 다른 사람이 기록하면 바로 보여요 (마감 · 주고받기 체크도)
alter publication supabase_realtime add table public.ledgers, public.ledger_people, public.ledger_entries,
  public.ledger_shares, public.ledger_results, public.ledger_marks;
