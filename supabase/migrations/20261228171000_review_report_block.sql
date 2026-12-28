-- 후기 신고·차단 (App Store 심사 기준 1.2). 2026-12-28 서버에 올림 (민 "둘 다 올리기").
-- 새 표는 없다. 여행공유 게시판이 쓰는 share_reports · share_blocks 를 같이 써서, 한 번 차단한 사람은 게시판과 후기 모두에서 안 보인다.

alter table public.share_reports drop constraint share_reports_target_kind_check;
alter table public.share_reports add constraint share_reports_target_kind_check check (target_kind in ('log', 'comment', 'review'));

-- 이 사람에게 보일 후기인지: 내가 신고했거나 차단한 사람의 글, 운영자가 막은 사람의 글은 안 보인다
create function public.review_seen(p_id uuid, p_author uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select not exists (select 1 from public.share_blocks b where b.blocked_id = p_author and (b.user_id = auth.uid() or b.user_id is null))
     and not exists (select 1 from public.share_reports r where r.target_id = p_id and r.user_id = auth.uid())
$$;
revoke all on function public.review_seen(uuid, uuid) from public;
grant execute on function public.review_seen(uuid, uuid) to anon, authenticated, service_role;

alter policy "reviews read visible" on public.reviews
  using ((user_id = (select auth.uid())) or (not hidden and public.review_seen(id, user_id)));

-- 신고: 서로 다른 세 사람이 신고하면 관리자가 볼 때까지 저절로 숨긴다 (게시판과 같은 규칙)
create function public.review_report(p_id uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare u uuid := public.share_me(); n int;
begin
  if not exists (select 1 from public.reviews where id = p_id and user_id <> u) then raise exception 'gone'; end if;
  if (select count(*) from public.share_reports where user_id = u and created_at > now() - interval '1 day') >= 50 then raise exception 'too_many'; end if;
  insert into public.share_reports (target_kind, target_id, user_id) values ('review', p_id, u) on conflict (target_id, user_id) do update set created_at = now();
  select count(*) into n from public.share_reports where target_id = p_id;
  if n >= 3 then
    update public.reviews set hidden = true, hidden_reason = '신고 ' || n || '번', hidden_by = 'reports', hidden_at = now() where id = p_id and not hidden;
  end if;
end $$;

-- 차단: 앱은 쓴 사람을 모르므로 후기 번호로 막는다
create function public.review_block(p_id uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare a uuid;
begin
  select user_id into a from public.reviews where id = p_id;
  if a is null then raise exception 'gone'; end if;
  perform public.share_block(a);
end $$;
revoke all on function public.review_report(uuid), public.review_block(uuid) from public, anon;
grant execute on function public.review_report(uuid), public.review_block(uuid) to authenticated, service_role;

-- 관리자가 "다시 보이기"를 누르면 앞선 신고는 끝난 일로 본다. 후기를 지우면 신고도 지운다
create function public.review_reports_done() returns trigger
language plpgsql security definer set search_path to '' as $$
begin delete from public.share_reports where target_kind = 'review' and target_id = old.id; return null; end $$;
revoke all on function public.review_reports_done() from public, anon, authenticated;
create trigger reviews_shown_again after update of hidden on public.reviews for each row when (old.hidden and not new.hidden) execute function public.review_reports_done();
create trigger reviews_gone after delete on public.reviews for each row execute function public.review_reports_done();

-- 관리자 후기 목록에 신고 수를 더한다
drop function public.admin_reviews();
create function public.admin_reviews()
returns table (id uuid, user_id uuid, email text, place_id text, place_name jsonb, stars integer, body text, photos text[], created_at timestamptz,
  hidden boolean, hidden_reason text, hidden_by text, hidden_at timestamptz, lang text, home_city text, region text, reports integer)
language sql stable security definer set search_path to 'public', 'auth' as $$
  select r.id, r.user_id, u.email::text, r.place_id, pl.name, r.stars, r.body, r.photos, r.created_at,
         r.hidden, r.hidden_reason, r.hidden_by, r.hidden_at, r.lang, r.home_city, pl.region,
         (select count(*)::int from share_reports s where s.target_id = r.id)
  from reviews r left join auth.users u on u.id = r.user_id left join places pl on pl.id = r.place_id
  order by r.created_at desc
$$;
revoke all on function public.admin_reviews() from public, anon, authenticated;
grant execute on function public.admin_reviews() to service_role;
