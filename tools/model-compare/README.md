# Haiku 5.5 vs Sonnet 5.5 전체 일정 비교

앱 코드는 건드리지 않는 시험용 도구예요. 같은 여행 조건 4개를 같은 프롬프트로 두 모델에 보내고, 결과 일정을 자동으로 채점해요.

- 조건: `cases.ts` (서울 2박3일, 부산·경주 3박4일, 서울+대전 당일치기, 대구 1박2일. 경복궁 화요일 같은 휴무일이 일부러 걸려 있어요)
- 방식 두 가지: 전체를 AI가 / 규칙 엔진(`buildCityPlans`)이 장소를 고르고 AI는 순서·시간·문구만
- 채점: `checks.ts` (지어낸 장소, 휴무일, 영업시간, 시간 계산, 공항 시간, 이동 시간, 식사, 교통 선호, 취향, 하루 장소 수) + 토큰 · 응답 시간 · 비용

## 실행

```bash
cd tools/model-compare
npm install

# 1) 로그인 (둘 중 하나). 키나 코드는 채팅에 붙여 넣지 마세요.
ant auth login            # 브라우저로 Claude Console 로그인 (claude.ai 계정과 별개)
# export ANTHROPIC_API_KEY=...   # 또는 Console에서 만든 키

# 2) 돈 안 드는 점검: 프롬프트, 규칙 엔진 기준선, 예상 비용
npm run dry

# 3) 실제 비교 (기본 32번 호출, 약 $1.1 · 1,600원 안팎)
npm run compare
npm run compare -- --repeats=1          # 절반 비용
npm run compare -- --models=haiku --cases=seoul-3d --modes=full   # 일부만
```

`ant` 설치: macOS `brew install anthropics/tap/ant`, Go가 있으면 `go install github.com/anthropics/anthropic-cli/v2/cmd/ant@latest`. 확인은 `ant models list`.

Claude Code 안에서 돌린다면: Claude Code가 자기 `/login`이 곧 끝난다고 알려 주면 먼저 `/login`부터 하세요. 그대로 두면 Claude Code가 이 Console 로그인으로 바뀌어 대화 비용이 Console 조직으로 청구될 수 있어요.

결과는 `results/<시각>/report.md` (표)와 `raw.json` (일정 원본, 문구 확인용)에 저장돼요.

## 참고

- 장소는 서버(`places`)에서 바로 읽고, 안 되면 `places.snapshot.json` (2026-12-17 저장본)을 써요. `--snapshot`으로 저장본을 강제할 수 있어요.
- 생각 깊이는 `--effort=medium`이 기본이에요 (Haiku 5.5 기본값). Sonnet 5.5 기본값은 high라서, 필요하면 `--effort=high`로 한 번 더 돌려 보세요.
- 안전 필터로 거절되면 다른 모델로 넘기지 않고 실패로 셉니다. 각 모델 자체를 재기 위해서예요.
