# ミチクサ韓国 공식 홈페이지
- 앱(Expo)·관리자 사이트와 별개: 별도 Worker `travel-home`, 정적 페이지 + 접속 국가를 넣어 주는 작은 Worker.
- 페이지: `public/index.html` (홈), `public/business.html` (비즈니스 모델), `public/biz.js` (비즈니스 메뉴·사업제휴 폼), `public/i18n.js` (언어).
- 언어: 직접 고른 언어(브라우저에 저장) > 접속 국가(KR·모름 한국어, JP 일본어, 그 밖 영어) > 시간대·브라우저 언어 > 한국어.
- 사업제휴 폼: `/api/partner` 로 보내면 Worker 가 `PARTNER_ENDPOINT`(Supabase 공개 함수 partner-inquiry)로 넘기고, 관리자 페이지 "제휴문의" 게시판에서 봐요. 함수와 게시판은 관리자 작업에서 만들어요.
- 배포: Cloudflare → Workers → 새 Worker `travel-home` → 이 저장소 연결, Production branch `claude/project-thread-npi2av` (main 은 비어 있어요), Root directory `homepage`, Build command 비움, Deploy `npx wrangler deploy`, Build watch paths include = homepage/*

## 이용약관 · 개인정보 처리방침
- `terms.html`, `privacy.html` (App Store 등에 적을 주소: `/terms.html`, `/privacy.html`)
- 글은 `public/legal-data.js` 에 있어요. 앱의 `src/data/legal.ts` 와 같은 글이니 고칠 때 둘 다 고쳐 주세요.
- 시행일은 `legal-data.js` 의 `EFFECTIVE` (지금 2026년 12월 17일, 페이지를 처음 올린 날). 비우면 줄을 숨겨요.
