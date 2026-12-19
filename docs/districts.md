# 온보딩 지역구 지도 데이터

온보딩 1단계 "여행하고 싶은 자세한 구역" 지도(src/trip/DistrictMap.tsx)가 쓰는 경계 · 이름 · 랜드마크.

- 경계: `src/data/districtShapes.ts` (자동 생성, 손으로 고치지 않기)
- 이름(5개 언어) · 랜드마크 좌표 · 처음 보여 줄 중심부: `src/data/districts.json`
- 계산(투영 · 어느 구인지 · 추천 점수): `src/lib/districts.ts`

## 출처 · 라이선스 (꼭 유지)

본 데이터는 통계청 통계지리정보서비스(SGIS, https://sgis.kostat.go.kr)에서 공공누리 제1유형으로 개방한 행정동 경계를
가공한 것이며(가공: vuski/admdongkor, https://github.com/vuski/admdongkor), CC BY 4.0으로 배포됩니다.
앱 지도 아래에 짧은 출처 줄이 보여요.

## 다시 만들기

1. `parquet/simplified/sgg_20261001_light.parquet`, `emd_20261001_light.parquet` 를
   https://raw.githubusercontent.com/vuski/admdongkor/master/ 에서 받아 `/tmp/geo/sgg.parquet`, `/tmp/geo/emd.parquet` 로 저장
2. `pip install pyarrow shapely`
3. `python scripts/districts/build.py /tmp/geo/out.json` → `python scripts/districts/emit.py /tmp/geo/out.json src/data/districtShapes.ts`

- 서울 25구 · 대구 8구군(군위군은 시내에서 멀고 커서 뺌) · 부산 16구군 · 경주(읍면동을 여행 구역 8곳으로 묶음, build.py 의 GJ)
- 구 id = 행정 시군구 코드 (경주는 gj-*). 사용자가 고른 구는 `TripSetup.areas` 에 저장돼요.
- 새 도시를 넣으려면 build.py 에 도시를 더하고, districts.json 에 이름 · 랜드마크를 넣어요. 지도가 없는 도시만 고르면 이 단계는 건너뛰어요.
