/**
 * 미리보기 주소 바로가기 (민 2026-12-20): 매번 처음부터 눌러 찾아가지 않게, 주소 뒤에 ?demo=… 를 붙이면
 * 그 화면이 바로 열려요. 예) https://xxxx-travel.min-d85.workers.dev/?demo=place:seoul:kto-2544497
 *
 *   place:<도시>:<장소id>       장소 창 (예: place:seoul:se-gyeongbokgung)
 *   settings[:<칸>]            설정 (칸: sources · terms · privacy · lang · cur · notif)
 *   day:<번호>                 그 날 일정 (1부터)
 *   share                     공유예시작동 바로 재생 (다른 사람이 공유 활동했을 때 내 화면)
 *   trip:<도시들>:<M.D>:<일수>  새로 짠 여행 (예: trip:seoul:12.24:3, 도시는 쉼표로 여러 개)
 *   crowd                      붐빔 예측 카드를 샘플 값으로 보여줘요 (서버 함수 배포 전 시안용)
 *   stay:<번호>               샘플 일정의 n번째 장소(1부터)에 막 도착한 상태 (머문 자리 박스·카드 위치 확인용)
 *   friend                    친구 화면으로 보기 (하단 버튼 "내 일정으로 돌아가기")
 * 여러 개는 ,가 아니라 ; 로 이어요: ?demo=trip:daegu:12.24:3;day:2
 *
 * 안전: PR 미리보기 주소(해시-travel*.workers.dev)와 localhost 에서만 켜져요. 출시 주소에서는 아무 일도 안 해요.
 * 새 여행(trip) 은 이 브라우저에만 저장돼요 (미리보기 주소마다 저장소가 따로예요).
 */
import type { TripSetup } from '../trip/setup';

const PREVIEW_HOST = /^([0-9a-f]{8}-travel(-admin|-home)?\.min-d85\.workers\.dev|localhost|127\.0\.0\.1)$/;
const CITIES = ['daegu', 'seoul', 'busan', 'gyeongju', 'daejeon'];
export type DemoSettingsSub = 'sources' | 'terms' | 'privacy' | 'lang' | 'cur' | 'notif';
const SUBS: DemoSettingsSub[] = ['sources', 'terms', 'privacy', 'lang', 'cur', 'notif'];

export interface Demo {
  place?: { city: string; id: string };
  settings?: DemoSettingsSub | true;
  day?: number;
  /** 샘플 일정 n번째 장소에 도착한 상태 (0부터) */
  stay?: number;
  trip?: TripSetup;
  /** 붐빔 예측 카드를 샘플 값으로 */
  crowd?: boolean;
  share?: boolean;
  friend?: boolean;
}

/** 'M.D' 날짜를 k일 옮겨요 (12월 다음은 1월) */
function addDays(md: string, k: number) {
  const [m, d] = md.split('.').map(Number);
  const t = new Date(Date.UTC(m === 1 ? 2027 : 2026, m - 1, d + k));
  return `${t.getUTCMonth() + 1}.${t.getUTCDate()}`;
}

export function parseDemo(search: string, host: string): Demo | null {
  if (!PREVIEW_HOST.test(host)) return null;
  const raw = new URLSearchParams(search).get('demo');
  if (!raw) return null;
  const out: Demo = {};
  for (const part of raw.split(';')) {
    const [k, ...a] = part.split(':');
    if (k === 'place' && CITIES.includes(a[0]) && /^[\w-]{1,80}$/.test(a[1] ?? '')) out.place = { city: a[0], id: a[1] };
    else if (k === 'friend') out.friend = true;
    else if (k === 'settings') out.settings = SUBS.includes(a[0] as DemoSettingsSub) ? (a[0] as DemoSettingsSub) : true;
    else if (k === 'crowd') out.crowd = true;
    else if (k === 'share') out.share = true;
    else if (k === 'day' && /^\d{1,2}$/.test(a[0] ?? '')) out.day = Math.max(0, Number(a[0]) - 1);
    else if (k === 'stay' && /^\d{1,2}$/.test(a[0] ?? '')) out.stay = Math.max(0, Number(a[0]) - 1);
    else if (k === 'trip') {
      const cities = (a[0] ?? '').split(',').filter((c) => CITIES.includes(c));
      const md = a[1] ?? '';
      const n = Math.min(10, Math.max(1, Number(a[2] ?? 2)));
      if (cities.length && /^\d{1,2}\.\d{1,2}$/.test(md)) {
        const dates = Array.from({ length: n }, (_, i) => addDays(md, i));
        out.trip = { fixed: [], gen: true, dates, days: dates.map((_, i) => [cities[Math.min(i, cities.length - 1)]]) };
      }
    }
  }
  return Object.keys(out).length ? out : null;
}

