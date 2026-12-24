# place-collector (시험용)
장소별로 한국 블로그 검색 공개 화면을 사람 속도로 열어 **단어 빈도와 출처 링크만** 저장합니다. 글·사진 원문은 저장하지 않습니다.

실행 (Windows, Node 설치돼 있으면 됨 — Edge/Chrome 사용, 별도 브라우저 다운로드 없음)
```
cd tools\place-collector
npm install
npm start
```
- 끄기: 창에서 Ctrl+C, 또는 이 폴더에 `STOP` 이름의 빈 파일 만들기.
- 캡차/차단이 보이면 우회하지 않고 즉시 멈춥니다.
- 결과: `out/notes-날짜.json` (git에는 올라가지 않음). 이 파일을 Claude에게 보여 주면 4개 언어 요약을 만듭니다.
