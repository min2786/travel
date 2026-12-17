# 장소 수집 도구 (place-collect)

관광공사 공공데이터(TourAPI)의 일본어 · 영어 · 한국어판에서 도시의 기본 장소(관광지 · 문화시설 · 음식점 · 쇼핑)를 받아,
지금 서버(places 표)에 있는 장소와 맞추고, 빈칸(영어 번역 · 소개 · 태그)을 채운 뒤, 서버에 넣을 SQL 미리보기까지 만드는 도구예요.
돈 드는 AI 호출은 없어요. 번역 · 소개글 · 태그는 Claude Duet 대화에서 Claude 가 `fill/<도시>.json` 으로 써요.

## 흐름

| 단계 | 어디서 | 명령 | 결과 |
|---|---|---|---|
| 1. 공공데이터 받기 | **내 컴퓨터** | `node collect.mjs city busan` | `out/busan/kto.json` |
| 2. 서버 장소와 맞추기 | Claude | `node match.mjs busan` | `match.json` · `todo.json` |
| 3. 빈칸 채우기 | Claude | `fill/busan.json` 작성 → `node check-fill.mjs busan` | 검사 통과 |
| 4. 결과 만들기 | Claude | `node build.mjs busan` | `rows.json` · `upsert.sql` · `report.md` |
| 5. 서버에 넣기 | 사용자가 예라고 한 뒤 | `upsert.sql` 실행 | places 표 |

1단계만 내 컴퓨터에서 해요. 공공데이터 서버가 Claude 작업 환경에서는 막혀 있어서예요.
나온 `kto.json` 파일을 대화에 올려 주면 나머지는 Claude 가 해요.

## 1단계 준비 (처음 한 번)

1. [공공데이터포털](https://www.data.go.kr) 에 로그인해요.
2. 아래 세 서비스를 **각각** 활용신청해요. 개발계정은 자동 승인이고 하루 1,000번까지 불러요.
   검색창에 `한국관광공사 영문 관광정보`, `한국관광공사 일문 관광정보`, `한국관광공사 국문 관광정보` 로 찾으면 나와요.
   (주소가 EngService2 · JpnService2 · KorService2 로 끝나는 것)
3. 마이페이지의 개발계정 화면에 나오는 **일반 인증키** 를 복사해요. Encoding · Decoding 어느 쪽이든 돼요. 세 서비스 모두 같은 키예요.
4. 이 폴더에 `.env` 파일을 만들고 한 줄 적어요. (`.env.example` 참고)
   ```
   KTO_SERVICE_KEY=복사한키
   ```

> 키는 대화창에 붙이지 마세요. 이 폴더의 `.env` 에만 두면 돼요. `.env` 는 git 에 올라가지 않아요.

## 1단계 실행

Node 18 이상이면 따로 설치할 것은 없어요.

```
cd tools/place-collect
node collect.mjs codes            # (선택) 도시 코드 확인
node collect.mjs city busan       # 부산 받기 (기본 80곳, 하루 한도 안에서)
```

- 옵션: `--max 120` (몇 곳까지), `--types sight,culture,food,shop`, `--budget 900` (이번에 쓸 호출 수)
- 받은 응답은 `cache/` 에 저장돼서, 다시 돌려도 호출 수가 거의 안 들어요. 새로 받고 싶으면 `--fresh`.
- 끝나면 `out/busan/kto.json` 을 대화에 올려 주세요.

## 업데이트 (매주)

```
node collect.mjs changes busan --since 20261210
```

바뀐 장소 목록(`changes.json`)만 받아요. 올려 주면 바뀐 곳만 다시 맞추고 채워요.
축제는 매일, 가게 정보는 3개월쯤에 한 번 다시 보는 걸 권해요.

## 서버 자료에 들어가는 모양 (표 구조는 안 바꿔요)

| 칸 | 위치 | 내용 |
|---|---|---|
| 영어 | `name.en`, `detail.info.{desc,hours,price,where}.en`, `detail.content.{note,stamp}.en` | 기존 `{ja, ko}` 옆에 `en` 추가 |
| 태그 | `detail.tags` (+ `detail.near` 가 있으면 `detail.near.tags`) | 앱 `PLACE_TAGS` 와 같은 값만: indoor, outdoor, seated, quiet, lively, locals, view, sunset, window, night |
| 공공데이터 연결 | `detail.kto` | 언어별 contentId, 타입 번호, 수정일, 확인일, 사진(출처 유형과 함께) |
| AI 표시 | `detail.fill` | `{by: "claude", at, fields}` 누가 언제 어떤 칸을 채웠는지 |

- 사람이 이미 쓴 일본어 · 한국어 글은 덮지 않아요. 빈칸만 채워요.
- 사진은 공공누리 1유형(출처 표시) · 3유형(출처 표시, 변경 금지)이라, 앱이 출처를 보여 줄 때까지 `info.photos` 에 넣지 않고 `detail.kto.images` 에만 둬요.
- `upsert.sql` 은 기존 장소를 `updated_at` 이 스냅숏과 같을 때만 바꿔요. 그사이 누가 고쳤으면 그 줄은 건너뛰어요.
- `data/places.snapshot.json` 은 서버 places 표를 뜬 사본이에요. 넣기 직전에 다시 떠요.

## 파일

- `config.mjs` 도시 코드 · 타입 · 태그 · 그림 목록 · 도시마다 먼저 받을 이름난 곳(FAMOUS)
- `collect.mjs` 공공데이터 받기 (내 컴퓨터)
- `match.mjs` 서버 장소와 맞추기 · 빈칸 목록
- `check-fill.mjs` 채우기 파일 검사 (모르는 태그, 빠진 언어, 링크, 시간 · 금액 숫자 불일치)
- `build.mjs` 결과 · SQL 미리보기 · 보고서
- `fill/<도시>.json` Claude 가 쓴 번역 · 태그
