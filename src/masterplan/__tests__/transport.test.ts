import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../config';
import { legBetween, makeCands, planDay } from '../day';
import { dayKind, tripDay } from '../hours';
import { runMasterplan, type MasterRequest } from '../server';
import { airRide, checkTransport, cityRide, DEFAULT_TRANSPORT as T, movesOf, STOPS, type LL, type Ride, type TransportInfo } from '../transport';

const local = (move: 'transit' | 'taxi') => (a: LL, b: LL) => legBetween(DEFAULT_CONFIG, a, b, move).minutes;
const bus = local('transit');
const whole = (r?: Ride) => r!.leg.minutes + r!.after;
const HOTEL: Record<string, LL> = { 서면: [129.0592, 35.1577], 해운대: [129.1636, 35.1631], 명동: [126.9838, 37.5636], 잠실: [127.1001, 37.5133], 홍대: [126.9236, 37.5563], 동성로: [128.594, 35.869], 경주: [129.2119, 35.8397] };

describe('교통정보 (정보 모듈)', () => {
  it('들어 있는 기본값의 모양이 맞아요', () => {
    assert.equal(checkTransport(T), null);
    for (const h of T.hops) assert.ok(h.total >= h.ride + 10, `${h.from} ${h.to}: 기다리는 시간이 빠졌어요`);
  });
  it('숙소에서 가까운 역과 터미널을 골라요', () => {
    const far = cityRide(T, 'busan', 'gyeongju', HOTEL.해운대, HOTEL.경주, bus)!;
    assert.equal(far.leg.mode, 'bus');
    assert.deepEqual(far.at, STOPS.busGyeongju.geo);
    assert.equal(cityRide(T, 'busan', 'gyeongju', HOTEL.서면, HOTEL.경주, bus)!.leg.mode, 'train');
    const ride = (h: LL) => whole(cityRide(T, 'seoul', 'busan', h, HOTEL.서면, bus));
    assert.ok(ride(HOTEL.잠실) < 183 + bus(HOTEL.잠실, STOPS.seoul.geo) + bus(STOPS.busan.geo, HOTEL.서면), '잠실에서는 수서역이 빨라요');
  });
  it('가는 길과 오는 길이 같은 시간이에요', () => {
    for (const [a, b, x, y] of [['seoul', 'gyeongju', '명동', '경주'], ['daegu', 'busan', '동성로', '해운대']])
      assert.equal(whole(cityRide(T, a, b, HOTEL[x], HOTEL[y], bus)), whole(cityRide(T, b, a, HOTEL[y], HOTEL[x], bus)));
  });
  it('공항에서 가는 시간은 숙소가 멀수록 길어요', () => {
    const icn = (h: string) => whole(airRide(T, 'ICN', 'seoul', HOTEL[h], bus));
    assert.ok(icn('홍대') < icn('명동') && icn('명동') < icn('잠실'), [icn('홍대'), icn('명동'), icn('잠실')].join());
    assert.ok(whole(airRide(T, 'PUS', 'busan', HOTEL.서면, bus)) < whole(airRide(T, 'PUS', 'busan', HOTEL.해운대, bus)));
  });
  it('다른 도시의 공항: 바로 가는 버스가 빠르면 버스, 먼 곳은 역에서 기차', () => {
    const g = airRide(T, 'PUS', 'gyeongju', HOTEL.경주, bus)!;
    assert.equal(g.leg.mode, 'bus');
    assert.ok(whole(g) > 100 && whole(g) < 140, String(whole(g)));
    assert.equal(airRide(T, 'ICN', 'busan', HOTEL.서면, bus)!.leg.mode, 'train');
  });
  it('택시로 다녀도 도시 사이는 기차를 타고, 공항에서는 택시를 타요', () => {
    const taxi = local('taxi');
    assert.equal(airRide(T, 'ICN', 'seoul', HOTEL.명동, taxi, true)!.leg.mode, 'taxi');
    assert.ok(whole(airRide(T, 'ICN', 'seoul', HOTEL.명동, taxi, true)) < whole(airRide(T, 'ICN', 'seoul', HOTEL.명동, bus)));
    assert.equal(airRide(T, 'ICN', 'busan', HOTEL.서면, taxi, true)!.leg.mode, 'train');
    assert.ok(cityRide(T, 'seoul', 'busan', HOTEL.명동, HOTEL.서면, taxi)!.leg.minutes < cityRide(T, 'seoul', 'busan', HOTEL.명동, HOTEL.서면, bus)!.leg.minutes);
  });
  it('이상한 자료는 받지 않아요', () => {
    const bad = (f: (x: TransportInfo) => unknown) => {
      const x = structuredClone(T);
      f(x);
      return checkTransport(x);
    };
    assert.ok(checkTransport(null) && checkTransport({}) && checkTransport({ asOf: '2026-12-25', hops: [], air: [] }));
    assert.ok(bad((x) => (x.hops[0].total = 0)));
    assert.ok(bad((x) => (x.hops[0].ride = NaN)));
    assert.ok(bad((x) => (x.hops[0].from = '없는 역')));
    assert.ok(bad((x) => (x.air[0].total = 9999)));
    assert.ok(bad((x) => (x.asOf = '어제')));
  });
});

describe('서버: 정보 모듈의 교통정보', () => {
  const row = (id: string, kind: string, lng: number, lat: number) => ({ id, kind, name: { ko: id, ja: id }, lat, lng, detail: { info: { hours: '상시 개방' } } });
  const rows = { busan: [1, 2, 3].map((k) => row(`b${k}`, 'must', 129.05 + k / 100, 35.15)), gyeongju: [1, 2, 3].map((k) => row(`g${k}`, 'must', 129.2 + k / 100, 35.835)) };
  const req = { days: [['busan'], ['gyeongju'], ['gyeongju']], dates: ['01.13', '01.14', '01.15'], hotels: [{ name: '서면 숙소', lat: 35.1577, lng: 129.0592 }, { name: '경주 숙소', lat: 35.8397, lng: 129.2119 }], fin: { airport: 'PUS', at: 665 }, fout: { airport: 'PUS', at: 1140 }, taste: { likes: ['sight'], pace: 1, move: 'transit' } } as unknown as MasterRequest;
  const leg = (m?: unknown, r: unknown = req) => runMasterplan(r as MasterRequest, rows, null, m as never).plans[1].stops[0].legToNext!.minutes;
  it('새 버전을 넣으면 그 시간으로, 이상한 버전이면 기본값으로 짜요', () => {
    const slow = structuredClone(T);
    for (const h of slow.hops) h.total += 40;
    const base = leg();
    assert.equal(leg({ info: { version: 1, payload: T } }), base);
    assert.ok(leg({ info: { version: 2, payload: slow } }) >= base + 30);
    assert.equal(leg({ info: { version: 3, payload: { asOf: 'x' } } }), base);
  });
  it('요청에 실려 온 교통정보는 안 써요', () => {
    const slow = structuredClone(T);
    for (const h of slow.hops) h.total += 40;
    assert.equal(leg(undefined, { ...req, transport: slow }), leg());
  });
});

describe('택시 시간 (도시 · 요일 · 시간대)', () => {
  const A: LL = [126.9838, 37.5636];
  const B: LL = [127.0276, 37.4979];
  const taxi = (city: string, md: string, hour: number) => legBetween(DEFAULT_CONFIG, A, B, 'taxi', movesOf(T, city, dayKind(tripDay(md, new Date('2026-12-25')))), hour * 60).minutes;
  it('금요일 저녁이 일요일 아침보다 오래 걸리고, 공휴일은 일요일처럼 봐요', () => {
    assert.ok(taxi('seoul', '01.15', 18) >= taxi('seoul', '01.17', 10) + 10);
    assert.equal(taxi('seoul', '03.01', 14), taxi('seoul', '03.07', 14));
    assert.equal(dayKind(tripDay('03.01', new Date('2026-12-25'))), 3);
    assert.ok(taxi('seoul', '01.13', 13) > taxi('gyeongju', '01.13', 13));
  });
  it('모르는 도시는 엔진 설정의 값을 써요', () => {
    assert.equal(movesOf(T, 'daejeon', 0), undefined);
    assert.equal(legBetween(DEFAULT_CONFIG, A, B, 'taxi').minutes, taxi('daejeon', '01.13', 18));
  });
  it('일정을 짤 때 쓴 시간과 화면에 보이는 이동 시간이 같아요', () => {
    // 장소가 멀리 흩어진 가짜 도시라, 먼 이동 감점은 약하게 두고 시간 셈만 봐요
    const cfg = { ...DEFAULT_CONFIG, search: { ...DEFAULT_CONFIG.search, legPer: 0.2, dayPer: 0.5 } };
    const P = (id: string, kind: string, k: number) => ({ id, kind, name: { ko: id, ja: id }, geo: [126.93 + ((k * 37) % 20) / 100, 37.5 + ((k * 13) % 9) / 100] as LL });
    const all = Array.from({ length: 60 }, (_, i) => P(`곳${i}`, ['must', 'eat', 'cafe', 'shop'][i % 4], i));
    for (const move of ['taxi', 'transit'] as const) for (const md of ['01.13', '01.15', '01.17']) {
      const taste = { pace: 1 as const, likes: ['night'], move };
      const day = tripDay(md, new Date('2026-12-25'));
      const moves = movesOf(T, 'seoul', dayKind(day));
      const r = planDay(makeCands(all, new Set(), taste, DEFAULT_CONFIG, day, () => 0), { start: 600, startPos: A, deadline: 1290, finish: () => ({ minutes: 20 }), taste, weekday: day.wd, moves }, cfg);
      let t = 600;
      let pos = A;
      assert.ok(r.picks.length > 3);
      for (const p of r.picks) {
        assert.equal(p.arrive - t, p.leg!.minutes);
        assert.equal(p.leg!.minutes, legBetween(DEFAULT_CONFIG, pos, p.c.p.geo, move, moves, t).minutes);
        t = p.end;
        pos = p.c.p.geo!;
      }
    }
  });
  it('이상한 값은 넣지 못해요', () => {
    const bad = (local: TransportInfo['local']) => checkTransport({ ...T, local });
    assert.ok(bad({ seoul: { taxi: [10, 0] } }));
    assert.ok(bad({ seoul: { taxi: [10, 3], busy: [[1]] } }));
    assert.equal(bad(undefined), null);
  });
});

describe('지하철과 버스 시간', () => {
  const go = (city: string, a: LL, b: LL, at = 600) => legBetween(DEFAULT_CONFIG, a, b, 'transit', movesOf(T, city, 0), at);
  it('역 앞에서 역 앞까지: 열차 시각표로 계산한 시간과 비슷해요', () => {
    // [도시, 출발, 도착, 가장 짧게, 가장 길게] · 기다리고 걷는 시간까지
    const rows: [string, LL, LL, number, number][] = [
      ['busan', STOPS.haeundae.geo, STOPS.busan.geo, 48, 65],
      ['busan', STOPS.haeundae.geo, STOPS.seomyeon.geo, 32, 45],
      ['seoul', STOPS.gangnam.geo, STOPS.hongdae.geo, 40, 55],
      ['daegu', STOPS.daegu.geo, [128.594, 35.869], 13, 28],
    ];
    for (const [c, a, b, lo, hi] of rows) {
      const m = go(c, a, b);
      assert.equal(m.mode, 'subway');
      assert.ok(m.minutes >= lo && m.minutes <= hi, `${c} ${m.minutes}분`);
      assert.equal(go(c, b, a).minutes, m.minutes);
    }
  });
  it('지하철이 없는 경주는 버스, 가까운 곳은 걸어요', () => {
    assert.equal(go('gyeongju', HOTEL.경주, STOPS.gyeongju.geo).mode, 'bus');
    assert.equal(go('seoul', HOTEL.명동, [126.9870, 37.5650]).mode, 'walk');
  });
  it('멀어질수록 시간이 갑자기 뛰지 않아요 (걷기에서 버스로 바뀌는 곳)', () => {
    let last = 0;
    for (let k = 1; k <= 40; k++) {
      const m = go('gyeongju', HOTEL.경주, [HOTEL.경주[0] + k * 0.001, HOTEL.경주[1]]).minutes;
      assert.ok(m >= last && m <= last + 6, `${k}: ${last} → ${m}`);
      last = m;
    }
  });
  it('버스 값이 없으면 예전 어림식을 써요', () => {
    const old = structuredClone(T);
    delete old.local!.seoul.bus;
    const a = HOTEL.명동;
    const b = HOTEL.잠실;
    assert.deepEqual(legBetween(DEFAULT_CONFIG, a, b, 'transit', movesOf(old, 'seoul', 0), 600), legBetween(DEFAULT_CONFIG, a, b, 'transit'));
  });
  it('이상한 버스 값은 넣지 못해요', () => {
    assert.ok(checkTransport({ ...T, local: { seoul: { taxi: [10, 3], bus: [10, 0] } } }));
    assert.ok(checkTransport({ ...T, local: { seoul: { taxi: [10, 3], bus: [10, 5, 0] } } }));
  });
});
