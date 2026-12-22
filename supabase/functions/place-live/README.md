# place-live (장소 상세 실시간 카드, 네이버)

저장·캐시 없음. 배포 전 민 승인 필요 (`verify_jwt = false`, Secrets: NAVER_APIHUB_KEY_ID / NAVER_APIHUB_KEY).

요청 `POST /functions/v1/place-live`

```json
{ "name": "명동교자", "lat": 37.5628, "lng": 126.9858, "area": "명동", "nearby": "cafe" }
```

`nearby`(선택): meal | cafe | conv | pharmacy | atm. `area`(선택): 동네 이름.

응답

```json
{ "ok": true,
  "place": { "name": "명동교자 본점", "category": "음식점>칼국수,만두", "road": "서울 중구 명동10길 29", "addr": "...", "link": "https://...", "lat": 37.56, "lng": 126.98, "dist": 12 },
  "nearby": [ { "name": "...", "category": "...", "road": "...", "addr": "...", "link": "...", "lat": 0, "lng": 0, "dist": 230 } ] }
```

- `place` 없음 = 같은 가게로 확인 안 됨 → 카드를 만들지 않음.
- 실패 `{ "ok": false, "error": "rate" | "quota" | "upstream" | "bad_request" }` → 카드를 한 줄로 접고 [다시 시도].
- 값은 네이버 원문 그대로(태그·엔티티만 정리). 앱도 저장·캐시 금지. 출처 한 줄 "출처: NAVER 검색".
