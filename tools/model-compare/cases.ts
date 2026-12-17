/**
 * 비교용 테스트 여행 4개. 서버 장소(places 표)에 있는 도시만 써요.
 * 날짜는 일부러 휴무일이 걸리게 골랐어요 (모델이 요일 휴무를 지키는지 보려고).
 *  - 서울: 창덕궁 월요일 휴궁 · 경복궁 화요일 휴궁 · 광장시장 일요일 휴무(먹자골목은 열어요)
 *  - 부산: 자갈치시장 첫째·셋째·다섯째 화요일 휴무 (2027-01-19 = 셋째 화요일)
 *  - 경주: 도솔마을 화·수 휴무
 *  - 대전: 한빛탑·국립중앙과학관 월요일 휴무
 * 겨울 날짜라 영업시간 글의 동절기 시간과 맞아요.
 */
import type { PlanTaste } from '../../src/lib/cityPlan';

export interface TestCase {
  id: string;
  title: string;
  /** 첫날 날짜 (YYYY-MM-DD) */
  start: string;
  /** 날짜마다 도시 (고른 순서). 하루에 두 도시면 그 순서로 옮겨 다녀요 */
  days: string[][];
  /** 밤마다 숙소 이름 (0 = 첫날 밤) */
  hotels: string[];
  fin: { no: string; airport: string; at: string };
  fout: { no: string; airport: string; at: string };
  taste: PlanTaste & { who: string };
}

export const CASES: TestCase[] = [
  {
    id: 'seoul-3d',
    title: '서울 2박3일 · 커플 · 볼거리+맛집 · 대중교통 · 보통',
    start: '2027-01-18',
    days: [['seoul'], ['seoul'], ['seoul']],
    hotels: ['명동 호텔', '명동 호텔'],
    fin: { no: 'KE2102', airport: 'ICN', at: '10:30' },
    fout: { no: 'KE2105', airport: 'ICN', at: '18:30' },
    taste: { who: 'couple', expect: 'sight', likes: ['sight', 'food'], pace: 1, move: 'transit' },
  },
  {
    id: 'busan-gyeongju-4d',
    title: '부산·경주 3박4일 · 친구 · 카페+자연 · 택시 · 느긋',
    start: '2027-01-18',
    days: [['busan'], ['busan'], ['gyeongju'], ['gyeongju']],
    hotels: ['해운대 호텔', '해운대 호텔', '경주 보문 한옥스테이'],
    fin: { no: 'BX1121', airport: 'PUS', at: '09:40' },
    fout: { no: 'BX1122', airport: 'PUS', at: '19:10' },
    taste: { who: 'friends', expect: 'local', likes: ['cafe', 'nature'], pace: 0, move: 'taxi' },
  },
  {
    id: 'seoul-daejeon-4d',
    title: '서울 3박4일 + 대전 당일치기 · 가족 · 먹거리+쇼핑 · 대중교통 · 알차게',
    start: '2027-02-14',
    days: [['seoul'], ['daejeon', 'seoul'], ['seoul'], ['seoul']],
    hotels: ['동대문 호텔', '동대문 호텔', '동대문 호텔'],
    fin: { no: 'OZ1035', airport: 'ICN', at: '11:20' },
    fout: { no: 'OZ1045', airport: 'ICN', at: '17:40' },
    taste: { who: 'family', expect: 'food', likes: ['food', 'shop', 'market'], pace: 2, move: 'transit' },
  },
  {
    id: 'daegu-2d',
    title: '대구 1박2일 · 혼자 · 야경+K팝 · 걷기 · 보통',
    start: '2027-01-23',
    days: [['daegu'], ['daegu']],
    hotels: ['동성로 호텔'],
    fin: { no: '7C1401', airport: 'TAE', at: '10:05' },
    fout: { no: '7C1402', airport: 'TAE', at: '19:50' },
    taste: { who: 'solo', expect: 'local', likes: ['night', 'kpop', 'cafe'], pace: 1, move: 'walk' },
  },
];
