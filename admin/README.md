# Local-Picks 관리자 사이트 (개발·비공개 관리 전용)
- 앱(Expo)과 완전히 별개: 별도 Worker `travel-admin`, 별도 관리자 계정(앱 로그인·Google 과 무관).
- 서버: Supabase edge function `admin-api` (supabase/functions/admin-api). 비밀번호는 PBKDF2 해시, 토큰 12시간.
- 가입하면 "승인 대기" → 이미 승인된 관리자가 [관리자 계정] 탭에서 승인해야 로그인 가능.
- 배포: Cloudflare → Workers → 새 Worker `travel-admin` → 이 저장소 연결, Root directory `admin`, Build command 비움, Deploy `npx wrangler deploy`.

배포 설정: Production branch = claude/project-thread-r8fn4v (병합 후 main), Root directory = admin, Build watch paths include = admin/*
(production 빌드 재시도)

## 데이터 탭 자동 동기화 (2026-12-23)
- 장소는 `admin-places` 함수에서 고른 도시만 받고, 브라우저(IndexedDB `mk-admin`)에 사본을 둬요. 원본은 늘 서버예요. 로그아웃하면 사본을 지워요.
- 탭이 보이는 동안 10초마다 `sync` 로 `updated_at` 이 바뀐 곳만 받아요. SQL 로 장소를 고칠 때는 `updated_at` 을 꼭 `now()` 로 바꿔 주세요.
- 고치던 장소를 다른 곳에서 고치면 알려 주고, 저장은 서버가 막아요(409).
