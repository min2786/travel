# 연관 관광지 자료 새로 뽑기 (src/data/relatedSpots.ts)

한국관광공사 `B551011/TarRlteTarService1/areaBasedList1` 을 도시의 시군구 코드마다 호출해요
(`baseYm=202504&areaCd=<시도>&signguCd=<시군구>&numOfRows=1000&_type=json`, 인증키는 DATA_GO_KR_KEY).
받은 행(tAtsNm → rlteTatsNm, rlteRank, 분류)에서 숙박을 빼고 1~10위만 남겨요.
이름은 `[...]`·`(...)`·띄어쓰기를 빼고 끝의 "본점·플래그십·직영점"을 떼어 맞춰요 (src/masterplan/related.ts 의 normName 과 같은 규칙).
기준월(baseYm)이 새로 나오면 다시 뽑아요.
