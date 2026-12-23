-- 데이터 탭용 가벼운 찾아보기 표 (아직 적용 안 함). 원본은 places 이고, 이 표는 찾기·거르기·세기에만 써요. 관리자 서버만 읽어요.
create table public.places_idx (
  id text primary key references public.places(id) on update cascade on delete cascade,
  region text not null, kind text not null, t text not null,  -- t: 이름·ID·주소를 이은 글 (소문자)
  miss text[] not null, photos int not null, verdict text
);
alter table public.places_idx enable row level security;
revoke all on public.places_idx from anon, authenticated;
create index places_idx_order on public.places_idx (region, kind, id);

-- miss 는 화면의 DT_MISS 와 같은 규칙이에요 (대구 3,664곳으로 11개 항목의 수가 같은 것을 확인)
create function public.places_idx_put() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare n jsonb := new.name; d jsonb := new.detail; de jsonb := d#>'{info,desc}'; nt jsonb := d#>'{content,note}'; un jsonb := d#>'{src,unverified}';
  np int := case when jsonb_typeof(new.photos) = 'array' then jsonb_array_length(new.photos) else 0 end;
  no_de boolean := coalesce(de::text, 'null') in ('null', '""');
begin
  insert into places_idx values (new.id, new.region, new.kind,
    lower(concat_ws(' ', new.id, n->>'ko', n->>'ja', n->>'en', n->>'zh-Hans', n->>'zh-Hant', d->>'addr')),
    array_remove(array[
      case when np = 0 then 'photo' end,
      case when coalesce(n->>'ja', '') = '' then 'ja' end,
      case when coalesce(n->>'en', '') = '' then 'en' end,
      case when coalesce(n->>'zh-Hans', '') = '' or coalesce(n->>'zh-Hant', '') = '' then 'zh' end,
      case when coalesce(new.hours::text, 'null') in ('null', '""', 'false', '0') and coalesce((d#>'{info,hours}')::text, 'null') in ('null', '""', 'false', '0') then 'hours' end,
      case when no_de then 'desc' end,
      case when not no_de and coalesce(de->>'en', '') = '' then 'descen' end,
      case when not no_de and (coalesce(de->>'zh-Hans', '') = '' or coalesce(de->>'zh-Hant', '') = '') then 'desczh' end,
      case when coalesce(nt::text, 'null') not in ('null', '""') and coalesce(nt->>'en', '') = '' then 'noteen' end,
      case when jsonb_typeof(un) = 'array' and un <> '[]'::jsonb then 'unv' end,
      case when d#>>'{verify,verdict}' in ('위치어긋남', '못찾음') then 'nv' end], null),
    np, d#>>'{verify,verdict}')
  on conflict (id) do update set region = excluded.region, kind = excluded.kind, t = excluded.t, miss = excluded.miss, photos = excluded.photos, verdict = excluded.verdict;
  return null;
end $$;
create trigger places_idx_put after insert or update on public.places for each row execute function public.places_idx_put();

-- 한 쪽(기본 50곳)과 다음 쪽 표시. "마지막으로 본 곳 다음부터"라서 뒤쪽도 느려지지 않아요
create function public.admin_places_page(p_region text, p_kind text, p_miss text, p_q text, p_after text[], p_limit int default 50)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  with k as (
    select region, kind, id from places_idx i
    where (coalesce(p_region, '') = '' or region = p_region) and (coalesce(p_kind, '') = '' or kind = p_kind)
      and (coalesce(p_miss, '') = '' or p_miss = any (miss)) and (coalesce(p_q, '') = '' or strpos(t, lower(p_q)) > 0)
      and (p_after is null or (region, kind, id) > (p_after[1], p_after[2], p_after[3]))
    order by region, kind, id limit least(greatest(p_limit, 1), 200) + 1),
  v as (select * from k order by region, kind, id limit least(greatest(p_limit, 1), 200))
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(to_jsonb(p) order by v.region, v.kind, v.id) from v join places p using (id)), '[]'::jsonb),
    'next', case when (select count(*) from k) > (select count(*) from v) then (select jsonb_build_array(region, kind, id) from v order by region desc, kind desc, id desc limit 1) end)
$$;
-- 위쪽 숫자 칸과 거른 결과 수
create function public.admin_places_count(p_region text, p_kind text, p_miss text, p_q text)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'total', count(*), 'photos', count(*) filter (where photos > 0), 'photo_n', coalesce(sum(photos), 0), 'missing', count(*) filter (where miss <> '{}'),
    'verified', count(verdict), 'moved', count(*) filter (where verdict = '위치어긋남'), 'lost', count(*) filter (where verdict = '못찾음'),
    'match', count(*) filter (where (coalesce(p_kind, '') = '' or kind = p_kind) and (coalesce(p_miss, '') = '' or p_miss = any (miss)) and (coalesce(p_q, '') = '' or strpos(t, lower(p_q)) > 0)),
    'kinds', coalesce(jsonb_agg(distinct kind), '[]'::jsonb))
  from places_idx where coalesce(p_region, '') = '' or region = p_region
$$;
revoke all on function public.places_idx_put(), public.admin_places_page(text, text, text, text, text[], int), public.admin_places_count(text, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_places_page(text, text, text, text, text[], int), public.admin_places_count(text, text, text, text) to service_role;
-- 처음 한 번 채우기는 따로, 도시별로 나눠서 해요 (서버가 밀리지 않게)
