# ミチクサ韓国 (미치쿠사 칸코쿠)

일본인 여행자를 위한 한국 여행 앱. 한국 사람들이 실제로 가는 곳을 골라, 하루 일정이 무리 없는지 신호등 색으로 보여주고, 여행 중에는 머문 시간에 맞춰 뒤 일정을 다시 짜 줘요.

지금 들어 있는 것: **여행 모드 첫 화면** (대구 1박 2일 샘플 데이터, 일본어 기본 · 한국어 전환).

## 아이폰(Expo Go)에서 열어 보기

Mac 이 없어도 돼요. Windows 컴퓨터와 아이폰만 있으면 돼요.

### 처음 한 번만 준비

1. 컴퓨터에 [Node.js LTS](https://nodejs.org/ja) 를 설치해요 (설치 프로그램에서 계속 "Next").
2. 컴퓨터에 [Git](https://git-scm.com/download/win) 을 설치해요.
3. 아이폰 App Store 에서 **Expo Go** 를 설치하고 로그인해요 (완료).

### 실행

컴퓨터에서 "명령 프롬프트"(또는 PowerShell)를 열고 한 줄씩 입력해요.

```bash
git clone https://github.com/min2786/travel.git
cd travel
npm install
npx expo start
```

- 화면에 QR 코드가 나오면, 아이폰 **기본 카메라 앱**으로 QR 을 찍고 뜨는 알림을 눌러요. Expo Go 에서 앱이 열려요.
- 컴퓨터와 아이폰이 **같은 와이파이**여야 해요. 회사·카페 와이파이라 안 열리면 `npx expo start --tunnel` 로 실행해요.
- 코드를 고치면 아이폰 화면이 저절로 바뀌어요. 끄려면 명령 창에서 `Ctrl + C`.

### 화면에서 해 볼 것

1. 아래 **この旅に出発!** → 대구공항 도착으로 시작.
2. 아래 큰 버튼을 누를 때마다 지금 있는 곳을 마치고 다음 장소에 도착해요. 버튼 문구는 장소마다 달라요 (관광지 見終わった! · 식당 満喫した! · 쇼핑 買い物完了! · 카페 ゆっくりできた! · 이동·숙소 到着しました). 지나간 곳은 회색 + 여권 도장.
3. 가운데 **デモ時計** 를 누르면 15분씩 시간이 흘러요 (가만히 둬도 1초에 1분씩). 오래 머물면 위의 "滞在時間"이 빨개지고, 뒤 일정이 밀리며 신호등 색(余裕 / ギリギリ / 間に合わない)이 바뀌어요.
4. 다음 장소의 **スキップ** 로 건너뛰면 뒤 일정이 당겨져요.
5. 오른쪽 위 **JA / KO** 로 언어 전환.

※ 시간·운영시간·추천 수는 시안용 샘플이에요.

## 구조

```
src/
  app/          화면 (Expo Router: 파일 하나 = 화면 하나)
  engine/       일정 엔진 · React 를 쓰지 않는 순수 TypeScript
  data/         대구 샘플 데이터 (나중에 Supabase 로)
  trip/         여행 모드 화면과 상태(데모 시계)
  ui/           카드 등 공용 화면 부품, 색
  i18n/         일본어 · 한국어 문구
  lib/          Supabase 클라이언트 (.env 없으면 꺼져 있음)
```

### 일정 엔진 (`src/engine`)

화면과 분리해 두어서, 나중에 위젯(Swift/Kotlin)이나 서버에서도 같은 규칙을 쓸 수 있어요.

- `computeTimeline(plan, actuals, { now })`: 각 장소의 도착·시작·떠남 시각, 처음 계획 대비 몇 분 밀렸는지, 신호등 색(ok / tight / impossible)과 이유(문 닫음, 라스트오더, 버스 놓침 등).
- `mustLeaveBy(timeline)`: 지금 있는 곳에서 늦어도 몇 시에 떠나야 다음 고정 일정(버스·출국)을 지키는지.
- `insertAfter` / `removeStop` / `replaceStop`: 들르기(寄り道)·건너뛰기·식당 바꾸기.
- `dwellMinutes`: 머문 시간.

테스트: `npm test` · 타입 검사: `npm run typecheck`

## Supabase

아직 프로젝트를 만들지 않았어요. 만들면 `.env.example` 을 `.env` 로 복사해 URL 과 anon key 를 넣어요. 비어 있으면 샘플 데이터로만 돌아가요.

## 다음 단계: 설치형 앱 (dev build)

GPS 백그라운드·푸시 알림을 시험할 때는 Expo Go 대신 개발용 빌드가 필요해요. Mac 없이 EAS 클라우드 빌드를 써요 (`eas.json` 준비됨).

```bash
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform ios
```

iOS 빌드에는 Apple Developer 계정(연 $99)이 필요해요. `app.json` 의 `bundleIdentifier`(`com.min2786.michikusa`)는 임시 값이에요.
