-- 대구 카페·전통찻집(관광공사 FD05) 67곳을 places 에 추가 (민 2026-12-20 승인).
-- 출처: 한국관광공사 TourAPI (kto_list 에 받아 둔 전체 음식점 목록 중 카페). 공공누리 표시는 detail.src.cpyrht.
-- 같은 id·같은 도시 같은 이름·약 150m 안 중복은 건너뛰고, 다시 실행해도 안전함(on conflict do nothing).
-- 이름·설명은 한국어만 있어요 (다른 언어 칸은 앱이 한국어로 대체). 별점·평점 없음.
-- DRYRUN: select count(*) from src;
with src as (
  select l.content_id as kid, l.item as i,
    btrim(regexp_replace(l.item->>'title', '\s*\([^)]*\)\s*$', '')) as nm,
    (l.item->>'mapy')::float8 as lat, (l.item->>'mapx')::float8 as lng,
    substring(l.item->>'addr1' from '\s([가-힣0-9]+[구군])(\s|$)') as gu
  from kto_list l
  where l.city='daegu' and l.type='food' and l.lang='ko' and l.item->>'lclsSystm2'='FD05'
    and coalesce(l.item->>'mapy','')<>'' and coalesce(l.item->>'mapx','')<>''
    and l.item->>'title' ~ '[가-힣]'
)
insert into places (id, region, kind, name, lat, lng, hours, curators, editor_pick, detail, updated_at)
select 'kto-'||kid, 'daegu', 'cafe', jsonb_build_object('ko', nm, 'ja', nm, 'en', nm), lat, lng, null, 0, false,
  jsonb_strip_nulls(jsonb_build_object(
    'gu', gu,
    'info', jsonb_build_object('where', jsonb_build_object('ko', i->>'addr1', 'ja', i->>'addr1', 'en', i->>'addr1'), 'gu', gu),
    'content', jsonb_build_object(
      'note', jsonb_build_object('ja', 'コーヒーでひと休み', 'ko', '커피 한잔 쉬어가기'),
      'stamp', jsonb_build_object('ja', 'ひと息', 'ko', '한 모금'),
      'stampColor', '#8a5f00', 'art', 'coffee'),
    'src', jsonb_build_object('kto', jsonb_build_object('ko', kid), 'image', nullif(i->>'firstimage',''),
      'cpyrht', i->>'cpyrhtDivCd', 'tel', nullif(i->>'tel',''), 'unverified', '["hours"]'::jsonb),
    'fill', jsonb_build_object('at','2026-12-20','by','kto-cafe-import'))),
  now()
from src s
where not exists (
  select 1 from places x where x.region='daegu' and x.id <> 'kto-'||s.kid and (
    x.name->>'ko' = s.nm or (x.lat is not null and abs(x.lat-s.lat)<0.0015 and abs(x.lng-s.lng)<0.0015)))
on conflict (id) do nothing;
