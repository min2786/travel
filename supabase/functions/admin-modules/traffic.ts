/**
 * 정보 모듈의 교통정보 (민 2026-12-25): 정부 시간표(국토교통부 TAGO 열차 · 시외버스, 무료)를 받아 걸리는 시간을 계산하고, 지금 버전과 견줘요.
 * 달라졌을 때만 새 버전을 만들어요. 조금 바뀐 것은 설정에 따라 바로 앱에 넣고, 크게 바뀌었거나 못 받은 길이 있으면 사람이 확인해요.
 * 공항철도·경전철·공항버스는 받을 곳이 없어서 관리자 화면에서 직접 고쳐요 (여기서는 지금 값을 그대로 둬요).
 * 받는 방법과 저장하는 곳은 밖에서 받아서 따로 시험할 수 있어요.
 */
// deno-lint-ignore no-explicit-any
type Any = any;
export interface Row {
  from?: string;
  to: string;
  code?: string;
  by: string;
  ride: number;
  total: number;
  every?: number;
  runs?: number;
}
export interface Traffic {
  asOf: string;
  hops: Row[];
  air: Row[];
  /** 도시 안에서 다니는 시간. 정부 시간표에는 없어서 여기서는 지금 값을 그대로 둬요 */
  local?: Any;
}

/** 타고 내리는 곳: 엔진(src/masterplan/transport.ts)의 STOPS 와 같은 이름표예요. [화면 이름, 시간표에서 찾는 이름들, 시·도] */
export const PLACES: Record<string, [string, string[]?, string?]> = {
  seoul: ['서울역', ['서울'], '서울'],
  suseo: ['수서역', ['수서'], '서울'],
  busan: ['부산역', ['부산'], '부산'],
  daegu: ['동대구역', ['동대구'], '대구'],
  gyeongju: ['경주역', ['경주', '신경주'], '경상북도'],
  busGyeongju: ['경주시외버스터미널', ['경주시외버스터미널', '경주터미널', '경주']],
  busDaegu: ['동대구터미널', ['동대구터미널', '동대구']],
  busNopo: ['부산종합버스터미널', ['부산종합버스터미널', '부산종합터미널', '부산동부']],
  busSasang: ['부산서부버스터미널', ['부산서부사상버스터미널', '부산서부버스터미널', '부산서부']],
  busHaeundae: ['해운대시외버스정류소', ['부산해운대시외버스정류소', '해운대시외버스정류소', '해운대']],
  hongdae: ['홍대입구역'],
  sinnonhyeon: ['신논현역'],
  myeongdong: ['명동'],
  gangnam: ['강남역'],
  jamsil: ['잠실'],
  sasang: ['사상역'],
  seomyeon: ['서면역'],
  nampo: ['남포역'],
  haeundae: ['해운대역'],
  daeguAirport: ['대구공항 버스정류장'],
};
/** 김해공항은 공항 자리에 따로 있어서 이름만 적어 둬요 */
const GIMHAE = ['김해공항정류소', '김해공항'];
const AIR = ['ICN', 'GMP', 'PUS', 'TAE'];
const nameOf = (r: Row) => `${r.code ? { ICN: '인천공항', GMP: '김포공항', PUS: '김해공항', TAE: '대구공항' }[r.code] : PLACES[r.from!]?.[0]} → ${PLACES[r.to]?.[0]}`;
const keyOf = (r: Row) => `${r.code ?? r.from}>${r.to}:${r.by}`;
const num = (v: unknown, a: number, b: number) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;

/** 엔진의 checkTransport 와 같은 규칙 (검사에서 둘이 같은지 봐요). 괜찮으면 null */
export function checkTraffic(p: Any): string | null {
  if (!p || typeof p !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(p.asOf ?? '')) return '시간표 날짜가 없어요';
  if (!Array.isArray(p.hops) || !p.hops.length || !Array.isArray(p.air) || !p.air.length) return '교통 자료가 비어 있어요';
  for (const h of p.hops) if (!PLACES[h?.from] || !PLACES[h?.to] || !['train', 'bus'].includes(h.by) || !num(h.ride, 5, 400) || !num(h.total, h.ride, 600)) return `교통 자료를 확인해 주세요: ${nameOf(h ?? {})}`;
  for (const w of p.air) if (!AIR.includes(w?.code) || !PLACES[w?.to] || !['subway', 'bus'].includes(w.by) || !num(w.ride, 0, 400) || !num(w.total, w.ride, 600)) return `공항 자료를 확인해 주세요: ${nameOf(w ?? {})}`;
  for (const [c, m] of Object.entries<Any>(p.local ?? {})) {
    if (!Array.isArray(m?.taxi) || !num(m.taxi[0], 0, 40) || !num(m.taxi[1], 0.5, 12)) return `택시 시간을 확인해 주세요: ${c}`;
    if (m.bus && (!num(m.bus[0], 0, 60) || !num(m.bus[1], 0.5, 15) || (m.bus[2] != null && !num(m.bus[2], 1, 50)))) return `버스 시간을 확인해 주세요: ${c}`;
    if (m.busy && (m.busy.length !== 4 || m.busy.some((r: Any) => !Array.isArray(r) || r.length !== 13 || r.some((x) => !num(x, 0.3, 3))))) return `택시 시간대 값을 확인해 주세요: ${c}`;
  }
  return null;
}

/* ── 계산 ── */
const middle = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return Math.round(s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2);
};
/** [출발 분, 타는 분] 목록 → 걸리는 시간. 낮(08~19시)에 아무 때나 와서 10분 준비하고 가장 먼저 내리는 편을 타는 것으로 봐요 */
export function measure(runs: [number, number][]): Pick<Row, 'ride' | 'every' | 'runs' | 'total'> | null {
  const waits: number[] = [];
  for (let t = 480; t <= 1140; t += 5) {
    const all = runs.filter(([dep]) => dep >= t + 10).map(([dep, ride]) => dep + ride);
    if (all.length) waits.push(Math.min(...all) - t);
  }
  const day = runs.filter(([dep]) => dep >= 480 && dep <= 1200).length;
  if (!waits.length || !day) return null;
  return { ride: middle(runs.map((r) => r[1])), every: Math.round(720 / day), runs: runs.length, total: middle(waits) };
}
const clock = (v: unknown) => {
  const s = String(v ?? '');
  return s.length >= 12 ? Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12)) / 6e4 : NaN;
};

/* ── 정부 시간표 받기 ── */
/** 주소를 받아 JSON 을 돌려주는 함수 (서버에서는 키를 붙여 부르고, 시험에서는 가짜를 넣어요) */
export type Ask = (path: string, params: Record<string, string>) => Promise<Any>;
export class Refused extends Error {}
const items = (j: Any): Any[] => {
  const code = j?.response?.header?.resultCode;
  if (code !== '00') throw new Refused(j?.response?.header?.resultMsg || j?.message || '시간표 서버가 거절했어요');
  const it = j.response.body?.items?.item;
  return Array.isArray(it) ? it : it ? [it] : [];
};
export const askGov = (key: string, get: typeof fetch = fetch): Ask => async (path, params) => {
  const q = new URLSearchParams({ serviceKey: key.includes('%') ? decodeURIComponent(key) : key, _type: 'json', numOfRows: '300', pageNo: '1', ...params });
  for (let n = 0; ; n++) {
    try {
      const r = await get(`https://apis.data.go.kr/1613000/${path}?${q}`, { signal: AbortSignal.timeout(15000) });
      const t = await r.text();
      if (r.status === 401 || r.status === 403 || /SERVICE_?KEY|NOT_REGISTERED|ACCESS_DENIED|Forbidden|Unauthorized/i.test(t)) throw new Refused('활용신청');
      return JSON.parse(t);
    } catch (e) {
      if (e instanceof Refused) throw e;
      // 연결 오류 글에는 키가 든 주소가 섞일 수 있어서 그대로 넘기지 않아요
      if (n >= 1) throw new Error('시간표 서버가 답하지 않아요');
      await new Promise((ok) => setTimeout(ok, 1000));
    }
  }
};
const flat = (s: unknown) => String(s ?? '').replace(/[\s()]/g, '');
/** 이름이 똑같은 것 먼저, 없으면 하나만 걸릴 때만 써요 */
function pickId(list: { id: string; name: string }[], want: string[]): string {
  for (const w of want) {
    const same = list.filter((x) => flat(x.name) === flat(w));
    if (same.length) return same[0].id;
  }
  for (const w of want) {
    const has = list.filter((x) => flat(x.name).includes(flat(w)));
    if (has.length === 1) return has[0].id;
  }
  throw new Error(`시간표에서 ${want[0]} 이름을 못 찾았어요`);
}
export interface Got {
  day: string;
  rows: Record<string, NonNullable<ReturnType<typeof measure>>>;
  /** 못 받은 길과 까닭 */
  fails: { name: string; why: string }[];
}
/** 지금 버전에 있는 길을 하나씩 다시 받아요. day: YYYY-MM-DD (한국 날짜) */
export async function collect(ask: Ask, now: Traffic, day: string): Promise<Got> {
  const ymd = day.replace(/-/g, '');
  const once = new Map<string, Promise<Any>>();
  const keep = <T>(k: string, f: () => Promise<T>): Promise<T> => {
    if (!once.has(k)) once.set(k, f());
    return once.get(k) as Promise<T>;
  };
  const station = (id: string) =>
    keep(`역 ${id}`, async () => {
      const [, want, area] = PLACES[id];
      const areas = await keep('시도', async () => items(await ask('TrainInfo/GetCtyCodeList', {})));
      const c = areas.find((x) => String(x.cityname ?? x.cityName).startsWith(area!));
      if (!c) throw new Error(`시간표에서 ${area} 지역을 못 찾았어요`);
      const code = String(c.citycode ?? c.cityCode);
      const list = await keep(`역 목록 ${code}`, async () => items(await ask('TrainInfo/GetCtyAcctoTrainSttnList', { cityCode: code })));
      return pickId(list.map((x) => ({ id: String(x.nodeid), name: String(x.nodename) })), want!);
    });
  const terminal = (id: string) =>
    keep(`터미널 ${id}`, async () => {
      const want = id === 'gimhae' ? GIMHAE : PLACES[id][1]!;
      // 터미널 이름은 자료마다 조금씩 달라서, 아는 이름을 차례로 찾아봐요
      let why: unknown;
      for (const w of want)
        try {
          const list = items(await ask('SuburbsBusInfo/GetSuberbsBusTrminlList', { terminalNm: w }));
          return pickId(list.map((x) => ({ id: String(x.terminalId), name: String(x.terminalNm) })), want);
        } catch (e) {
          if (e instanceof Refused) throw e;
          why = e;
        }
      throw why;
    });
  const out: Got = { day, rows: {}, fails: [] };
  const auto = [...now.hops, ...now.air.filter(isAuto)];
  // 한꺼번에 많이 부르지 않게 네 길씩 받아요
  for (let i = 0; i < auto.length; i += 4)
    await Promise.all(
      auto.slice(i, i + 4).map(async (r) => {
        try {
          const train = r.by === 'train';
          const find = train ? station : terminal;
          const [a, b] = await Promise.all([find(r.code ? 'gimhae' : r.from!), find(r.to)]);
          const list = items(
            train
              ? await ask('TrainInfo/GetStrtpntAlocFndTrainInfo', { depPlaceId: a, arrPlaceId: b, depPlandTime: ymd })
              : await ask('SuburbsBusInfo/GetStrtpntAlocFndSuberbsBusInfo', { depTerminalId: a, arrTerminalId: b, depPlandTime: ymd }),
          );
          const runs = list
            .filter((x) => !train || /KTX|SRT/i.test(String(x.traingradename)))
            .map((x): [number, number] => {
              const dep = clock(x.depplandtime ?? x.depPlandTime);
              return [((dep % 1440) + 1440) % 1440, clock(x.arrplandtime ?? x.arrPlandTime) - dep];
            })
            .filter(([dep, ride]) => Number.isFinite(dep) && ride >= 5 && ride <= 400);
          const m = measure(runs);
          if (!m) throw new Error('그날 다니는 편이 없어요');
          out.rows[keyOf(r)] = m;
        } catch (e) {
          out.fails.push({ name: nameOf(r), why: e instanceof Refused ? (e.message === '활용신청' ? '공공데이터포털에서 활용신청이 필요해요' : e.message) : String((e as Error)?.message ?? e).slice(0, 120) });
        }
      }),
    );
  return out;
}
/** 저절로 받는 길인지. 김해공항에서 다른 도시로 바로 가는 시외버스만 시간표가 있어요 */
export const isAuto = (r: Row) => !r.code || (r.code === 'PUS' && r.by === 'bus');

/* ── 견주기 ── */
export interface Change {
  name: string;
  before: number;
  after: number;
}
/** 이보다 적게 바뀐 것은 요일이나 임시 열차 때문일 수 있어서 그대로 봐요 */
export const SAME = 3;
/** 자동으로 바로 넣어도 되는 가장 큰 차이 (분) */
export const SMALL = 20;
export function merge(now: Traffic, got: Got): Traffic {
  const put = (r: Row): Row => (got.rows[keyOf(r)] ? { ...r, ...(r.code ? { ride: got.rows[keyOf(r)].ride, total: got.rows[keyOf(r)].total } : got.rows[keyOf(r)]) } : r);
  return { ...now, asOf: got.day, hops: now.hops.map(put), air: now.air.map(put) };
}
export function changes(a: Traffic, b: Traffic): Change[] {
  const old = new Map([...a.hops, ...a.air].map((r) => [keyOf(r), r.total]));
  return [...b.hops, ...b.air]
    .map((r) => ({ name: nameOf(r), before: old.get(keyOf(r)) ?? 0, after: r.total }))
    .filter((c) => Math.abs(c.after - c.before) >= SAME)
    .sort((x, y) => Math.abs(y.after - y.before) - Math.abs(x.after - x.before));
}

/* ── 업데이트 ── */
export interface Settings {
  /** 얼마나 자주: 매주 · 매달 · 끄기 */
  every: 'week' | 'month' | 'off';
  /** 조금 바뀌면 바로 앱에 넣기(small) · 늘 물어보기(ask) */
  apply: 'small' | 'ask';
}
export const SETTINGS: Settings = { every: 'week', apply: 'small' };
export interface Check {
  at: string;
  by: string;
  /** same 그대로 · new 새 버전을 만들고 확인을 기다림 · applied 새 버전을 바로 앱에 넣음 · fail 못 받음 */
  result: 'same' | 'new' | 'applied' | 'fail';
  as_of: string;
  version: number | null;
  diff: Change[];
  fails: Got['fails'];
}
export interface Hooks {
  settings(): Promise<Settings>;
  checks(): Promise<Check[]>;
  addCheck(c: Omit<Check, 'at'>): Promise<void>;
  /** 지금 앱에 든 버전 */
  live(): Promise<{ version: number; payload: Traffic } | null>;
  /** 새 버전으로 저장하고 번호를 돌려줘요 */
  release(p: Traffic, note: string, by: string): Promise<number>;
  apply(version: number, by: string): Promise<void>;
  ask: Ask | null;
}
export const AUTO = '자동 업데이트';
const DAY = 864e5;
/** 자동으로 받을 때가 됐는지. 예약은 매주 한 번이지만 누가 여러 번 불러도 정한 만큼만 받아요 */
export function due(s: Settings, checks: Check[], now: Date): boolean {
  if (s.every === 'off') return false;
  const last = checks[0] ? Date.parse(checks[0].at) : 0;
  const good = checks.find((c) => c.result !== 'fail');
  if (now.getTime() - last < DAY / 2) return false;
  return !good || now.getTime() - Date.parse(good.at) >= (s.every === 'week' ? 6 : 27) * DAY;
}
export async function sync(h: Hooks, by: string, now = new Date()): Promise<Check | null> {
  const auto = by === AUTO;
  const [set, checks, live] = await Promise.all([h.settings(), h.checks(), h.live()]);
  if (auto && !due(set, checks, now)) return null;
  const day = new Date(now.getTime() + 9 * 36e5).toISOString().slice(0, 10);
  const done = async (c: Omit<Check, 'at' | 'by' | 'as_of'>) => {
    const row = { by, as_of: day, ...c };
    await h.addCheck(row);
    return { at: now.toISOString(), ...row };
  };
  const none = { version: null, diff: [] };
  if (!live) return done({ result: 'fail', ...none, fails: [{ name: '교통정보', why: '앱에 넣은 버전이 없어요. 먼저 한 버전을 넣어 주세요' }] });
  if (!h.ask) return done({ result: 'fail', ...none, fails: [{ name: '교통정보', why: '공공데이터 키가 서버에 없어요' }] });
  const got = await collect(h.ask, live.payload, day);
  if (!Object.keys(got.rows).length) return done({ result: 'fail', ...none, fails: got.fails });
  const next = merge(live.payload, got);
  const bad = checkTraffic(next);
  if (bad) return done({ result: 'fail', ...none, fails: [{ name: '교통정보', why: bad }] });
  const diff = changes(live.payload, next);
  if (!diff.length) return done({ result: 'same', ...none, fails: got.fails });
  const top = diff[0];
  const version = await h.release(next, `${day} 시간표: ${top.name} ${top.before}분에서 ${top.after}분${diff.length > 1 ? ` 외 ${diff.length - 1}곳` : ''}`, by);
  const small = !got.fails.length && diff.every((c) => Math.abs(c.after - c.before) <= SMALL);
  if (auto && set.apply === 'small' && small) {
    await h.apply(version, by);
    return done({ result: 'applied', version, diff, fails: [] });
  }
  return done({ result: 'new', version, diff, fails: got.fails });
}
