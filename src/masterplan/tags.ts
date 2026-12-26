/**
 * 마스터플랜 표준 태그 (민 2026-12-20: 선택지마다 꼭 있어야 · 빼 주세요 · 있으면 좋아요 태그로 장소를 걸러요).
 * 서울 장소 태그는 Claude 가 공공데이터 설명을 읽고 붙였어요(민 검수 전). 서버 detail.mtags 가 있으면 그것을 먼저 써요.
 */
export interface TagDef {
  id: string;
  ko: string;
  ja: string;
}

export const TAG_DEFS: TagDef[] = [
  { id: 'kids', ko: '아이와 OK', ja: '子ども連れOK' },
  { id: 'group', ko: '4인 이상 OK', ja: '4人以上OK' },
  { id: 'nokids', ko: '노키즈존', ja: 'ノーキッズゾーン' },
  { id: 'spicy', ko: '매운 메뉴', ja: '辛いメニュー' },
  { id: 'raw', ko: '날것·회', ja: '生もの・刺身' },
  { id: 'play', ko: '체험·놀이', ja: '体験・遊び' },
  { id: 'park', ko: '넓은 공원', ja: '広い公園' },
  { id: 'walk', ko: '산책', ja: '散歩' },
  { id: 'nature', ko: '자연 (바다·산·숲·공원)', ja: '自然（海・山・森・公園）' },
  { id: 'night', ko: '야경', ja: '夜景' },
  { id: 'date', ko: '데이트 코스', ja: 'デートコース' },
  { id: 'mood', ko: '분위기 좋음', ja: '雰囲気◎' },
  { id: 'quiet', ko: '조용함', ja: '静か' },
  { id: 'hot', ko: '요즘 핫플', ja: '今話題' },
  { id: 'famous', ko: '유명 맛집', ja: '有名店' },
  { id: 'pricey', ko: '가격 높음', ja: '高め' },
  { id: 'cheap', ko: '가격 낮음', ja: '手頃' },
  { id: 'heritage', ko: '문화재·유적', ja: '文化財・史跡' },
  { id: 'hanok', ko: '한옥', ja: '韓屋' },
  { id: 'museum', ko: '박물관·미술관', ja: '博物館・美術館' },
  { id: 'market', ko: '전통시장', ja: '市場' },
  { id: 'mall', ko: '쇼핑몰·백화점', ja: 'モール・百貨店' },
  { id: 'beauty', ko: '뷰티·드럭스토어', ja: 'コスメ・ドラッグストア' },
  { id: 'indoor', ko: '실내 (비 와도 OK)', ja: '屋内' },
  { id: 'show', ko: '공연 (시간 맞춰야)', ja: '公演' },
  { id: 'kpop', ko: 'K-POP', ja: 'K-POP' },
  { id: 'celeb', ko: '연예인·촬영지', ja: '芸能人・ロケ地' },
];

/** 장소 id → 태그 (서울) */
export const PLACE_MTAGS: Record<string, string[]> = {
  'se-bukchon': ['heritage', 'hanok', 'quiet', 'walk', 'date', 'kids', 'group'], // 북촌한옥마을
  'se-gwangjangmarket': ['market', 'famous', 'cheap', 'group', 'kids', 'hot'], // 광장시장
  'se-jinokhwa': ['famous', 'cheap', 'group', 'kids'], // 진옥화할매원조닭한마리
  'se-londonbagel-anguk': ['hot', 'mood', 'date'], // 런던베이글뮤지엄 안국점
  'se-myeongdongkyoja': ['famous', 'cheap', 'kids'], // 명동교자 본점
  'se-oliveyoung-myeongdong': ['beauty', 'indoor', 'kids', 'group'], // 올리브영 명동 플래그십
  'se-onion-anguk': ['hanok', 'hot', 'mood', 'date'], // 어니언 안국
  'se-seoultower': ['night', 'date', 'kids', 'group', 'indoor'], // YTN서울타워 (옛 N서울타워)
  'se-thehyundai-seoul': ['mall', 'hot', 'indoor', 'kids', 'group'], // 더현대 서울
  'se-tosokchon': ['famous', 'hanok', 'kids', 'group'], // 토속촌삼계탕
  'se-changdeokgung': ['heritage', 'walk', 'quiet', 'kids', 'group'], // 창덕궁
  'se-gyeongbokgung': ['heritage', 'walk', 'kids', 'group'], // 경복궁
  'kto-775394': ['walk', 'night', 'kids', 'group'], // 광화문광장
  'kto-2946494': ['mood', 'date', 'celeb', 'quiet'], // 힐즈앤유로파
  'kto-781031': ['hot', 'walk', 'night', 'date', 'group'], // 홍대
  'kto-2946096': ['celeb', 'group', 'kids'], // 하하&김종국의 401정육식당
  'kto-2946704': ['celeb', 'kids'], // 테이스티버거
  'kto-2929179': [], // 칼린 홍대직영점
  'kto-2922977': ['indoor'], // 인터넷안경 명동지하쇼핑센터점
  'kto-2910145': [], // 이태원포스트
  'kto-3058015': ['kids', 'play', 'park'], // 월드컵공원 유아숲체험원
  'kto-2946540': ['mood', 'hot', 'play', 'kids', 'group', 'indoor'], // 에이비카페
  'kto-2946512': ['celeb', 'cheap', 'kids', 'quiet'], // 스카이피자
  'kto-754052': ['park', 'walk', 'night', 'date', 'kids', 'group'], // 석촌호수
  'kto-2900115': ['night', 'date', 'indoor', 'pricey', 'kids', 'group'], // 서울스카이 롯데백화점 잠실 에비뉴엘점
  'kto-2946087': ['celeb', 'quiet', 'indoor'], // 마우스래빗
  'kto-398384': ['famous', 'cheap', 'kids'], // 찬양집
  'kto-2946079': ['famous', 'pricey', 'group', 'kids', 'celeb'], // 조선화로구이
  'kto-699279': ['famous', 'group', 'kids'], // 장충동 족발 골목
  'kto-2929374': ['mall', 'pricey', 'indoor'], // 신세계백화점 본점 더 리저브
  'kto-250252': ['park', 'walk', 'quiet', 'kids', 'group'], // 광나루한강공원
  'kto-2709706': ['cheap', 'kids', 'quiet'], // 황금콩밭
  'kto-1939691': ['museum', 'heritage', 'indoor', 'kids', 'group', 'quiet'], // 한양도성박물관
  'kto-2720179': ['walk', 'park', 'quiet', 'date', 'kids', 'group'], // 하늘공원 메타세쿼이아 숲길
  'kto-1993515': ['museum', 'play', 'indoor', 'kids', 'group'], // 피규어뮤지엄W
  'kto-2488359': ['museum', 'play', 'indoor', 'kids', 'group'], // 풋볼 팬타지움
  'kto-2870076': ['mood', 'date', 'pricey'], // 파시0914
  'kto-229901': ['indoor', 'kids', 'group', 'mall'], // 코엑스
  'kto-2027870': ['hot', 'kids', 'group'], // 커먼그라운드
  'kto-2782140': ['famous', 'kids'], // 진미평양냉면
  'kto-2745582': ['raw', 'famous'], // 진미식당
  'kto-264353': ['heritage', 'walk', 'kids', 'group'], // 인사동
  'kto-2650046': ['hanok', 'hot', 'date', 'walk', 'mood'], // 익선동 한옥거리
  'kto-2782173': ['famous', 'kids', 'group'], // 외고집설렁탕
  'kto-2833050': ['cheap', 'kids'], // 신의주찹쌀순대
  'kto-1984944': ['mall', 'indoor', 'kids', 'group'], // 스타필드 코엑스몰
  'kto-2899749': ['hot', 'group', 'raw'], // 성수노루
  'kto-2763875': ['night', 'walk', 'date', 'park', 'kids', 'group'], // 반포한강공원 달빛광장
  'kto-250364': ['museum', 'heritage', 'indoor', 'quiet', 'kids', 'group'], // 문화역 서울 284
  'kto-2544497': ['raw', 'pricey', 'quiet'], // 스시 카이신(鮨海信)
  'kto-2561208': ['play', 'kids', 'indoor', 'group'], // 디키디키
  'kto-2608977': ['museum', 'heritage', 'kids', 'indoor', 'group'], // 국립민속박물관
  'kto-2782690': ['quiet', 'mood', 'play'], // 티테라피
  'kto-2894073': ['pricey'], // 클로체쥬얼리
  'kto-2544584': ['pricey', 'group', 'quiet', 'kids'], // 일품당프리미엄
  'kto-2499807': ['market', 'cheap', 'kids', 'group', 'hot'], // 망원시장
  'kto-2841742': ['famous', 'cheap', 'kids', 'group'], // 마포양지설렁탕
  'kto-2492348': ['night', 'date', 'indoor', 'pricey', 'kids', 'group'], // 롯데월드타워 서울스카이
  'kto-2033802': ['museum', 'play', 'kids', 'indoor', 'group'], // 둘리뮤지엄
  'kto-273756': ['mall', 'indoor', 'group'], // 두타몰
  'kto-2894065': [], // 먼데이에디션
  'kto-2476731': ['play', 'indoor', 'kids', 'group', 'date'], // 롯데월드 아쿠아리움
  'kto-1366921': ['night', 'date', 'walk', 'kids', 'group'], // 광진교 8번가
  'kto-1837041': ['quiet'], // 호국충혼위령비
  'kto-132670': ['mall', 'pricey', 'indoor'], // 현대백화점 압구정본점
  'kto-1590323': ['market', 'cheap', 'kids'], // 통인시장
  'kto-1310950': ['pricey'], // 청담패션거리
  'kto-130448': ['museum', 'play', 'kids', 'indoor', 'group'], // 서대문자연사박물관
  'kto-130688': ['museum', 'quiet', 'indoor'], // 세계장신구박물관
  'kto-130823': ['museum', 'park', 'walk', 'quiet', 'kids', 'group'], // 소마미술관
  'kto-130881': ['museum', 'quiet', 'indoor'], // 서울대학교 미술관
  'kto-130886': ['show', 'indoor'], // 샤롯데씨어터
  'kto-1439094': ['show', 'indoor'], // 블루스퀘어
  'kto-1754832': ['market', 'cheap'], // 서울풍물시장
  'kto-132241': ['market', 'cheap'], // 방산 종합시장
  'kto-132558': ['mall', 'indoor'], // 밀리오레 명동점
  'kto-1367251': ['walk', 'quiet', 'date', 'mood'], // 부암동
  'kto-1710166': ['play', 'quiet', 'heritage'], // 국제선센터
  'kto-1849416': ['museum', 'indoor', 'kids', 'group'], // 대한민국역사박물관
  'kto-1866427': ['museum', 'park', 'kids', 'indoor', 'group'], // 서울시립 북서울미술관
  'kto-1897833': ['play', 'kids', 'indoor', 'group'], // 서울상상나라
  'kto-1934593': ['museum', 'indoor', 'date', 'quiet'], // 국립현대미술관 서울
  'kto-130525': ['museum', 'heritage', 'indoor', 'quiet', 'pricey'], // 리움미술관
  'kto-130459': ['museum', 'indoor', 'date', 'hot'], // 대림미술관
  'kto-132180': ['market', 'cheap', 'kids', 'group'], // 남대문시장
  'kto-132213': ['cheap'], // 남대문 안경상가
  'kto-132668': ['mall', 'pricey', 'indoor', 'kids', 'group'], // 롯데백화점 본점
  'kto-129811': ['museum', 'heritage', 'indoor', 'kids', 'group'], // 국립고궁박물관
  'kto-130272': ['museum', 'quiet', 'indoor'], // 토탈미술관
  'kto-126533': ['walk', 'quiet'], // 청와대 앞길
  'kto-126511': ['heritage', 'walk', 'quiet', 'kids', 'group'], // 창경궁
  'kto-130431': ['museum', 'indoor', 'kids', 'group'], // 전쟁기념관
  'kto-129747': ['show', 'museum', 'group'], // 예술의전당
  'kto-128553': ['play', 'kids'], // 쌈지길
  'kto-128611': ['park', 'walk', 'kids', 'group', 'date'], // 서울숲
  'kto-128968': ['park', 'kids', 'group'], // 서울광장
  'kto-127220': ['park', 'walk'], // 북한산국립공원
  'kto-129735': ['show', 'indoor', 'group'], // 세종문화회관
  'kto-129792': ['museum', 'heritage', 'indoor', 'kids', 'quiet'], // 세종대왕박물관
  'kto-129794': ['museum', 'indoor', 'quiet'], // 안중근의사기념관
  'kto-129815': ['museum', 'quiet', 'indoor'], // 이화여자대학교 박물관
  'kto-130152': ['heritage', 'museum', 'group'], // 서대문형무소역사관
  'kto-130230': ['show', 'indoor'], // 아르코예술극장
  'kto-130275': ['museum', 'quiet', 'indoor'], // 서울대학교병원 의학박물관
  'kto-130361': ['museum', 'indoor', 'kids', 'group', 'play'], // 서울역사박물관
  'kto-126521': ['quiet', 'walk', 'heritage'], // 국립서울현충원
  'kto-126747': ['hanok', 'heritage', 'play', 'kids', 'group'], // 남산골한옥마을
  'kto-129186': ['walk', 'date', 'heritage', 'kids'], // 덕수궁 돌담길
  'kto-129501': ['night', 'walk', 'date', 'heritage'], // 낙산공원
  'kto-126480': ['park', 'walk'], // 관악산
  'kto-126484': ['heritage', 'quiet', 'walk'], // 경희궁
  'kto-126485': ['park', 'walk', 'night', 'kids', 'group'], // 남산공원
  'kto-1019271': ['show', 'indoor'], // 코엑스아티움 우리은행홀
  'kto-126510': ['heritage', 'quiet', 'walk'], // 종묘 [유네스코 세계유산]
  'kto-1059479': ['park', 'walk', 'night', 'kids', 'group'], // 여의도한강공원
  'kto-1245865': ['show', 'indoor', 'quiet'], // 심산기념문화센터
  'kto-1187220': ['cheap', 'kids'], // 동대문 문구완구거리
  'kto-1221790': ['mall', 'indoor', 'kids', 'group'], // 센트럴시티
  'kto-126479': ['walk', 'night'], // 인왕산
  'kto-1091608': ['play', 'kids', 'indoor', 'group'], // 보라매안전체험관
  'kto-1198901': ['museum', 'heritage', 'quiet', 'indoor'], // 배재학당역사박물관
  'kto-126490': ['park', 'play', 'kids', 'group'], // 서울어린이대공원
  'kto-126504': ['heritage', 'quiet', 'play'], // 봉은사
  'kto-126509': ['heritage', 'walk', 'date', 'kids', 'group'], // 덕수궁
  'kto-1059638': ['park', 'walk', 'kids', 'group'], // 망원한강공원
  'kto-1131275': ['park', 'walk', 'quiet', 'kids', 'group'], // 매헌시민의 숲
  'kto-126498': ['play', 'indoor', 'kids', 'group', 'date', 'pricey'], // 롯데월드 어드벤처
  'kto-1030763': ['park', 'walk', 'night', 'kids', 'group', 'play'], // 뚝섬한강공원
  'kto-1177980': ['museum', 'play', 'kids', 'indoor', 'group'], // 국립중앙박물관 어린이박물관
  'kto-948730': ['market', 'cheap'], // 경동시장
  'kto-2832918': ['hanok', 'mood', 'quiet', 'date', 'group'], // 한옥카페 선운각
  'kto-403081': ['famous'], // 필동면옥
  'kto-992130': ['play', 'kids', 'indoor', 'group', 'pricey'], // 키자니아 서울
  'kto-1019041': ['park', 'walk', 'quiet'], // 와룡공원
  'kto-1019182': ['walk'], // 이태원 앤틱 가구거리
  'kto-134752': ['famous', 'kids'], // 광화문미진
  'kto-402998': ['quiet', 'kids'], // 온마을
  'kto-987720': ['hot', 'walk', 'date'], // 신사동 가로수길
  'kto-1017547': ['heritage', 'quiet'], // 덕수궁 중명전
};
