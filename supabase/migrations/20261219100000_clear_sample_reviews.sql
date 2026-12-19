-- 시안용으로 넣어 둔 가짜 후기(ユイ·ハルカ 등)를 장소 자료에서 지워요.
-- 진짜 후기는 reviews 표에서 오고, places.detail.info.reviews 는 비워 둬요.
update public.places
set detail = jsonb_set(detail, '{info,reviews}', '[]'::jsonb)
where detail #> '{info,reviews}' is not null
  and jsonb_array_length(detail #> '{info,reviews}') > 0;
