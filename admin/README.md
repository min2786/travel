# ミチクサ韓国 관리자 사이트 (개발·비공개 관리 전용)
- 앱(Expo)과 완전히 별개: 별도 Worker `travel-admin`, 별도 관리자 계정(앱 로그인·Google 과 무관).
- 서버: Supabase edge function `admin-api` (supabase/functions/admin-api). 비밀번호는 PBKDF2 해시, 토큰 12시간.
- 가입하면 "승인 대기" → 이미 승인된 관리자가 [관리자 계정] 탭에서 승인해야 로그인 가능.
- 배포: Cloudflare → Workers → 새 Worker `travel-admin` → 이 저장소 연결, Root directory `admin`, Build command 비움, Deploy `npx wrangler deploy`.

배포 설정: Production branch = claude/project-thread-r8fn4v (병합 후 main), Root directory = admin, Build watch paths include = admin/*
(production 빌드 재시도)
