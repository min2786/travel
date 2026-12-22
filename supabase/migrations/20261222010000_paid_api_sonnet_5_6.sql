-- AI 빈 시간 채우기 재시도 모델을 최신 Sonnet 5.6 으로 (변경 이력도 남김). Haiku 는 이미 최신 5.5
with b as (select * from paid_api_config where service = 'ai_fill' and escalate_model = 'claude-sonnet-5-5'),
u as (update paid_api_config c set escalate_model = 'claude-sonnet-5-6', updated_by = 'Claude (민 요청)', updated_at = now() from b where c.service = b.service returning c.*)
insert into paid_api_config_log (service, old_value, new_value, changed_by)
select u.service, to_jsonb(b), to_jsonb(u), 'Claude (민 요청)' from u join b on b.service = u.service;
