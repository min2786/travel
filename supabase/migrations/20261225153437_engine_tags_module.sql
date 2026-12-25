-- 장소 태그(place_tags)를 일정 만들기 서버가 읽게 해요 (민 2026-12-26 "메뉴부터 올리기").
-- 태그 표를 요청마다 읽지 않고, 일정에 쓰는 것만 작은 한 덩어리로 만들어 다른 모듈처럼 버전으로 남겨요 (engine_modules_live 가 같이 줘요).
--   menu: 식당 id → 메뉴 묶음 번호 (src/masterplan/placeTags.ts 의 MENU_NO 와 같은 표) · no: 장소 id → 대표 음식이 걸리는 못 먹는 것
--   실내·밖(air)은 아직 안 넣어요. 비 오는 날 규칙은 꺼져 있어요.
-- 태그를 고치면: insert into engine_module_releases(module, version, payload, ...) 로 새 버전을 만들고 engine_module_applied 에 넣어요. 끄기: engine_module_applied 의 tags 줄을 지워요.
alter table public.engine_module_releases drop constraint engine_module_releases_module_check;
alter table public.engine_module_releases add constraint engine_module_releases_module_check
  check (module = any (array['person','taste','ads','info','local','engine','tags']));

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
    ], null) v from s)
  select jsonb_build_object(
    'menu', (select jsonb_object_agg(id, no) from menu where no is not null),
    'no', (select jsonb_object_agg(id, to_jsonb(v)) from no where cardinality(v) > 0));
$f$;
revoke all on function public.engine_tags_payload() from public, anon, authenticated;
grant execute on function public.engine_tags_payload() to service_role;

insert into public.engine_module_releases(module, version, payload, note, created_by)
  values ('tags', 1, public.engine_tags_payload(), '장소 태그 첫 버전: 메뉴 묶음, 대표 음식이 걸리는 못 먹는 것', '마스터플랜엔진');
insert into public.engine_module_applied(module, version, kind, applied_by) values ('tags', 1, 'update', '마스터플랜엔진');
