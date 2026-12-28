create or replace function public.share_recount() returns trigger language plpgsql security definer set search_path = '' as $$
declare lid uuid := coalesce(new.log_id, old.log_id);
begin
  if tg_table_name = 'share_marks' then
    update public.share_logs s set likes = m.n, views = m.v from (select count(*) filter (where k.liked) n, count(*) v from public.share_marks k where k.log_id = lid) m where s.id = lid;
  else
    update public.share_logs s set comments = (select count(*) from public.share_comments c left join public.share_comments p on p.id = c.parent
      where c.log_id = lid and c.status = 'live' and coalesce(p.status, 'live') = 'live') where s.id = lid;
  end if;
  return null;
end $$;
