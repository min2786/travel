# Local-Picks (일본어·중국어 이름은 아직 정하는 중, 지금은 ミチクサ韓国)

일본인 여행자를 위한 한국 여행 앱. 한국 사람들이 실제로 가는 곳을 골라, 하루 일정이 무리 없는지 신호등 색으로 보여주고, 여행 중에는 머문 시간에 맞춰 뒤 일정을 다시 짜 줘요.

지금 들어 있는 것: **여행 모드 첫 화면** (대구 1박 2일 샘플 데이터, 일본어 기본 · 한국어 전환).

## 아이폰(Expo Go)에서 열어 보기 (Windows)

Mac 이 없어도 돼요. Windows 컴퓨터와 아이폰만 있으면 돼요.

> 아래 회색 상자 안의 **명령 한 줄씩**만 복사해서 붙여 넣고 Enter 를 눌러요.
> 상자 위아래의 ```` ``` ```` 같은 기호는 복사하지 마세요.

### 1. 처음 한 번만 준비

1. **Node.js** 설치: [nodejs.org](https://nodejs.org/ko) 에서 "LTS" 를 내려받아 설치 (계속 "Next").
2. **Git** 설치: [git-scm.com/download/win](https://git-scm.com/download/win) 에서 내려받아 설치 (설정은 바꾸지 말고 계속 "Next").
3. 설치가 끝나면 **열려 있던 PowerShell 창을 모두 닫아요** (새로 열어야 git 이 인식돼요).
4. 시작 메뉴에서 **PowerShell** 을 검색해 그냥 클릭해서 열어요 ("관리자 권한으로 실행" 아님).
5. 아래 명령을 붙여 넣고 Enter. 물어보면 `Y` 를 누르고 Enter.
   (npm 실행이 막혀 있는 Windows 기본 설정을 내 계정에서만 풀어 줘요.)

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

6. 아이폰 App Store 에서 **Expo Go** 를 설치하고 로그인 (완료).

### 2. 코드 받기 (처음 한 번)

PowerShell 에서 한 줄씩 입력해요.

```powershell
cd $HOME\Documents
git clone https://github.com/min2786/travel.git
cd travel
git checkout claude/project-thread-4ufk19
npm install
```

- `git checkout ...` 줄은 PR 이 아직 머지되기 전이라 필요해요. 머지된 뒤에는 이 줄을 빼도 돼요.
- `npm install` 은 1~3분 걸려요. 노란 `WARN` 글자는 무시해도 돼요.

### 3. 실행 (볼 때마다)

```powershell
cd $HOME\Documents\travel
npx expo start
```

- 처음엔 `Ok to proceed? (y)` 라고 물으면 `y` 후 Enter. Windows 방화벽 창이 뜨면 **허용**.
- 화면에 QR 코드가 나오면, 아이폰 **기본 카메라 앱**으로 QR 을 찍고 뜨는 알림을 눌러요. Expo Go 에서 앱이 열려요.
- 컴퓨터와 아이폰이 **같은 와이파이**여야 해요. 안 열리면 `Ctrl + C` 로 끄고 아래처럼 `--tunnel` 로 다시 실행해요. `--tunnel` 은 Expo 로그인이 먼저 필요해요 (처음 한 번, Expo Go 와 같은 계정).

```powershell
npx expo login
npx expo start --tunnel
```
- 끄려면 PowerShell 에서 `Ctrl + C`.

### 최신 코드로 바꾸기

```powershell
cd $HOME\Documents\travel
git pull
npm install
npx expo start
```

### 자주 나오는 오류

| 오류 문구 | 해결 |
| --- | --- |
| `'git' 용어가 ... 인식되지 않습니다` | Git 설치 후 PowerShell 창을 닫고 새로 열기 |
| `스크립트를 실행할 수 없으므로 ... npm.ps1` | 1번의 `Set-ExecutionPolicy` 명령 실행 |
| `C:\WINDOWS\system32\travel 경로는 존재하지 않으므로` | 관리자 권한 창이에요. 일반 PowerShell 로 열고 `cd $HOME\Documents` 부터 |
| `'ash' 용어가 ... 인식되지 않습니다` | 상자 위아래의 기호 줄까지 복사한 것. 명령 줄만 복사 |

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

## 기능 이름

여행 경비 정산 기능: 일본어 割り勘, 한국어 여행정산, 영어 Trip Settle-up, 중국어 旅行结算(간체)·旅行結算(번체).
