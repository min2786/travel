-- 공공데이터 탭 '앱에 있는 곳' 수를 장소 id(kto-%)로 세요 (이전엔 detail ? 'kto' 라서 전부 0으로 나왔어요). 2026-12-20 적용됨.
do $$ declare d text; begin
  d := pg_get_functiondef('public.admin_kto_status'::regproc);
  if position($q$p.detail ? 'kto'$q$ in d) = 0 then raise exception 'pattern not found'; end if;
  execute replace(d, $q$p.detail ? 'kto'$q$, $q$p.id like 'kto-%'$q$);
end $$;
