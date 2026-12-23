# 데이터 탭 목록 (React)
- `src/main.jsx` 를 묶은 결과가 `admin/public/datatab.js` 예요. 고친 뒤 `npm ci && npm run build` 로 다시 묶어서 함께 커밋해요 (Cloudflare 는 묶지 않아요).
- 서버: `admin-places` 의 `page`(50곳씩)·`count` → 데이터베이스 `admin_places_page`·`admin_places_count` (표 `places_idx`, places 가 바뀌면 저절로 맞춰져요).
