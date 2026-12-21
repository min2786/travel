-- 유료 API(AI 빈칸 채우기 등) 설정 + 변경 이력 + 사용자별 하루 호출 집계
-- 관리자 서버(admin-api, service_role)와 각 edge function(service_role)만 읽고 써요. 앱(anon·로그인 사용자)은 접근 못 해요.
-- 나중에 번역·푸시 등 다른 유료 API도 같은 표에 service 값만 다르게 넣어 추가해요.
create table if not exists paid_api_config (
  service text primary key,
  enabled boolean not null default true,
  model text not null,
  escalate_model text,
  escalate_rule text,
  daily_limit_per_user int,
  daily_limit_total int,
  monthly_budget_krw int,
  monthly_auto_stop boolean not null default true,
  max_output_tokens int,
  limit_message jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists paid_api_config_log (
  id bigint generated always as identity primary key,
  service text not null,
  old_value jsonb,
  new_value jsonb,
  changed_by text,
  changed_at timestamptz not null default now()
);

create table if not exists paid_api_user_usage (
  service text not null,
  user_id uuid not null,
  day date not null,
  calls int not null default 0,
  primary key (service, user_id, day)
);

alter table paid_api_config enable row level security;
alter table paid_api_config_log enable row level security;
alter table paid_api_user_usage enable row level security;

-- 사용자별 하루 호출 수를 1씩 안전하게 올려요 (edge function이 성공 응답마다 호출)
create or replace function log_paid_api_user_call(p_service text, p_user uuid)
returns int
language sql
security definer
set search_path = public
as $$
  insert into paid_api_user_usage (service, user_id, day, calls)
  values (p_service, p_user, (now() at time zone 'Asia/Seoul')::date, 1)
  on conflict (service, user_id, day) do update set calls = paid_api_user_usage.calls + 1
  returning calls;
$$;

insert into paid_api_config (service, enabled, model, escalate_model, escalate_rule, daily_limit_per_user, daily_limit_total, monthly_budget_krw, monthly_auto_stop, max_output_tokens, limit_message)
values (
  'ai_fill',
  true,
  'claude-haiku-5-5',
  'claude-sonnet-5-5',
  'haiku 결과가 비거나 안전필터 거절(refusal)이면 1번만 sonnet으로 재시도',
  20,
  null,
  null,
  true,
  4000,
  jsonb_build_object(
    'ko', '지금은 이 추천 기능을 쓸 수 없어요. 잠시 후 다시 시도해 주세요.',
    'ja', '今はこのおすすめ機能を利用できません。しばらくしてからもう一度お試しください。',
    'en', 'This recommendation feature is unavailable right now. Please try again later.',
    'zh-Hans', '现在无法使用此推荐功能，请稍后再试。',
    'zh-Hant', '現在無法使用此推薦功能，請稍後再試。'
  )
)
on conflict (service) do nothing;
