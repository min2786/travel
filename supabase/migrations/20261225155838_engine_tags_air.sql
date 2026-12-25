-- 비 오는 날 바꾸기 (민 2026-12-26 "비오는날일정도 일단 적용해줘"): 일정 서버가 읽는 태그에 실내·밖(air)을 더해요.
--   air: 볼거리·가게 id → 0 실내 / 1 섞임 / 2 밖. 모르는 곳은 없음. 전망대와 먹자골목은 지붕이 있어도 1 로 봐요 (비 오는 날 권하지 않게).
--   평소 일정은 air 를 안 봐요. 앱이 비 오는 날 바꾸기(swap)를 보낼 때만 써요.
-- 되돌리기: insert into engine_module_applied(module, version, kind, applied_by) values ('tags', 1, 'rollback', …)
create or replace function public.engine_tags_payload() returns jsonb
language sql stable security definer set search_path = public as $f$
  with map(tag, no) as (values
    ('국밥',0),('곰탕설렁탕',0),('해장국감자탕',0),('냉면막국수',2),('밀면',2),('동남아',4),('국수메밀',5),('칼국수수제비',5),('치킨',6),('삼계탕백숙',7),('오리',8),('양고기',9),
    ('곱창막창',10),('족발보쌈',11),('육회뭉티기',12),('추어탕매운탕',13),('회',14),('초밥',14),('파스타이탈리아',15),('스테이크양식',15),('피자',15),('버거샌드위치',15),('브런치',15),('샐러드건강식',15),
    ('돼지구이',16),('생선구이조림',17),('아귀찜해물찜',17),('낙지문어',17),('조개굴새우',17),('중식',18),('만두',19),('일식',20),('찌개전골',21),('전빈대떡',22),('두부묵',23),('분식',24),
    ('한정식백반',25),('비빔밥솥밥',25),('죽',25),('소고기구이',26),('불고기',26),('갈비찜',26),('닭갈비찜닭',27),('게장대게',28),('장어',29),('인도중동',30)),
  s as materialized (
    select p.id, p.kind, t.tags x, t.tags->'t'->>0 a from places p join place_tags t on t.place_id = p.id
    where p.detail->'plan' is null and coalesce(p.detail->>'hidden','') <> 'true'),
  menu as (
    select id, (select m.no from jsonb_array_elements_text(s.x->'t') with ordinality e(tag, o) join map m using (tag) order by o limit 1) no from s where kind = 'eat'),
  no as (
    select id, array_remove(array[
      case when x->>'seafood' = 'main' or a in ('회','초밥','게장대게','조개굴새우','생선구이조림','아귀찜해물찜','장어','낙지문어','추어탕매운탕') then 'sea' end,
      case when x->>'raw' = 'main' or a in ('회','초밥','육회뭉티기') then 'raw' end,
      case when x->>'offal' = 'main' or a = '곱창막창' then 'offal' end,
      case when x->>'pork' = 'main' or x->>'beef' = 'main' or x->>'offal' = 'main' or a in ('돼지구이','소고기구이','불고기','갈비찜','곱창막창','육회뭉티기','족발보쌈','곰탕설렁탕','해장국감자탕','삼계탕백숙','닭갈비찜닭','치킨','오리','양고기') then 'meat' end
    ], null) v from s),
  air as (
    select id, case x->>'in' when 'outdoor' then 2 when 'both' then 1 when 'indoor' then case when a in ('전망대','야시장먹거리골목') then 1 else 0 end end v from s where kind in ('must','shop'))
  select jsonb_build_object(
    'menu', (select jsonb_object_agg(id, no) from menu where no is not null),
    'no', (select jsonb_object_agg(id, to_jsonb(v)) from no where cardinality(v) > 0),
    'air', (select jsonb_object_agg(id, v) from air where v is not null));
$f$;
revoke all on function public.engine_tags_payload() from public, anon, authenticated;
grant execute on function public.engine_tags_payload() to service_role;

insert into public.engine_module_releases(module, version, payload, note, created_by)
  values ('tags', 2, public.engine_tags_payload(), '실내·밖 표시를 더함 (비 오는 날 바꾸기에만 써요)', '마스터플랜엔진');
insert into public.engine_module_applied(module, version, kind, applied_by) values ('tags', 2, 'update', '마스터플랜엔진');
