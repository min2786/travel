/**
 * 영업시간 글 읽기 (요일·날짜를 봐요).
 * 예) "[월요일~목요일/일요일]- 10:00~21:00 (입장 마감 20:00)[금요일~토요일]- 10:00~22:00 (입장 마감 21:00)"
 *     "- 평일 10:00~18:00 - 주말/공휴일/성수기 10:00~19:30"
 *     "10:00~17:00 / 매주 일요일, 월요일, 1월 1일, 설·추석 연휴, 법정공휴일 휴무"
 *     "매월 둘째, 넷째 일요일 휴무" · "매주 월요일 (공휴일인 경우 다음날 휴관) 휴무"
 */
import { parseHours, yearOf } from '../lib/cityPlan';
import type { OpeningHours } from '../engine/types';

const D = '일월화수목금토';
export interface DayHours {
  hours?: OpenHours;
  /** 이 날은 쉬는 날 */
  closed?: boolean;
}
/** 여행 하루: 요일(0 = 일요일)과, 날짜를 알면 그 날짜 (UTC 자정) */
export interface PlanDay {
  wd: number;
  date?: Date;
}
const DAY = 86400000;
/** 'MM.DD' → 여행 하루. 날짜가 없으면 수요일로 봐요 */
export function tripDay(md?: string, today = new Date()): PlanDay {
  if (!md) return { wd: 3 };
  const [m, d] = md.split('.').map(Number);
  const date = new Date(Date.UTC(yearOf(md, today), m - 1, d));
  return { wd: date.getUTCDay(), date };
}

/** 해 지는 시각 (분, 매달 15일 · 달 사이는 이어서 어림). 여름에는 부산이 서울보다 15분쯤 빨라요. 날짜를 모르면 18:30 */
const SUNSETS: Record<string, number[]> = {
  seoul: [1056, 1091, 1119, 1147, 1174, 1195, 1193, 1166, 1121, 1075, 1042, 1035],
  busan: [1054, 1086, 1111, 1136, 1160, 1179, 1179, 1153, 1111, 1069, 1039, 1033],
  daegu: [1054, 1087, 1113, 1138, 1163, 1183, 1182, 1156, 1114, 1070, 1039, 1033],
  gyeongju: [1052, 1084, 1110, 1136, 1161, 1181, 1180, 1154, 1111, 1068, 1037, 1031],
  jeju: [1068, 1097, 1120, 1143, 1166, 1185, 1184, 1159, 1118, 1077, 1050, 1048],
};
/** 장소가 어느 도시인지는 위도와 경도로 봐요 */
export const cityAt = (geo?: [number, number]) => (!geo || geo[1] > 36.6 ? 'seoul' : geo[1] < 34 ? 'jeju' : geo[1] < 35.45 ? 'busan' : geo[0] < 128.95 ? 'daegu' : 'gyeongju');
export function sunset(day: number | PlanDay, geo?: [number, number]): number {
  const SUNSET = SUNSETS[cityAt(geo)];
  const t = typeof day === 'number' ? undefined : day.date;
  if (!t) return 1110;
  const x = t.getUTCMonth() + (t.getUTCDate() - 15) / 30;
  const a = Math.floor(x);
  const at = (m: number) => SUNSET[(m + 12) % 12];
  return Math.round(at(a) + (x - a) * (at(a + 1) - at(a)));
}

/* ---------- 공휴일 (대체공휴일 포함, 천문연 달력자료와 맞춤). 해마다 다음 해를 더해 주세요 ---------- */
const HOLIDAYS = new Set(
  ('2026-12-25 2027-01-01 2027-02-06 2027-02-07 2027-02-08 2027-02-09 2027-03-01 2027-05-01 2027-05-03 2027-05-05 2027-05-13 2027-06-06 2027-07-17 2027-07-19 2027-08-15 2027-08-16 ' +
    '2027-09-14 2027-09-15 2027-09-16 2027-10-03 2027-10-04 2027-10-09 2027-10-11 2027-12-25 2027-12-27').split(' '),
);
/** 설날 · 추석 당일 */
const SEOL = ['2027-02-07'];
const CHUSEOK = ['2027-09-15'];
const iso = (t: Date) => t.toISOString().slice(0, 10);
const add = (t: Date, k: number) => new Date(t.getTime() + k * DAY);
const isHoliday = (t: Date) => HOLIDAYS.has(iso(t));
/** 길이 막히는 모양으로 나눈 날: 0 월~목 · 1 금 · 2 토 · 3 일요일과 공휴일 */
export const dayKind = (d: PlanDay): number => (d.wd === 0 || (d.date && isHoliday(d.date)) ? 3 : d.wd === 6 ? 2 : d.wd === 5 ? 1 : 0);

/* ---------- 쉬는 날 ---------- */
const NTH: [RegExp, number][] = [
  [/첫\s*번?째|1\s*째|첫(?=\s*주)/, 1],
  [/둘째|두\s*번째|2\s*째/, 2],
  [/셋째|세\s*번째|3\s*째/, 3],
  [/넷째|네\s*번째|4\s*째/, 4],
  [/다섯\s*번?째|5\s*째/, 5],
  [/마지막/, -1],
];
const WD = '(?<![가-힣\\d])[일월화수목금토](?:요일)?(?![가-힣]|\\s*\\d+\\s*회)';
const RANGE = new RegExp(`(${WD})(?:\\s*[~\\-–]\\s*(${WD}))?`, 'g');
/** 쉬는 날 글에 나오는 말. 이것 말고 다른 말이 있으면(예: "전시관 월요일") 일부만 쉬는 것이라 건너뛰어요 */
const KNOWN =
  /매년|매주|매월|매달|정기|휴일|및|당일|전날|다음날|연휴|기간|법정|국경일|대체|임시|관공서의?|첫\s*번?째|[두세네]\s*번째|다섯\s*번?째|둘째|셋째|넷째|째|마지막|첫|격주|주말|평일|주|설날|설|추석|명절|신정|구정|새해|날|공|근로자의|노동절|성탄절|크리스마스|모든|음력|월|일|회|[과와은는에등]/g;

const span = (a: number, b: number) => {
  const s = new Set<number>();
  for (let i = a; ; i = (i + 1) % 7) {
    s.add(i);
    if (i === b) return s;
  }
};
const near = (days: string[], t: Date, from: number, to: number) =>
  days.some((x) => {
    const k = Math.round((t.getTime() - Date.parse(x)) / DAY);
    return k >= from && k <= to;
  });

/** 쉬는 날 글 한 덩어리("매주 월요일, 1월 1일, 설·추석 당일")가 이 날에 맞는지 */
function clauseHits(clause: string, day: PlanDay): { any: boolean; weekly: boolean; fixed: boolean } {
  const out = { any: false, weekly: false, fixed: false };
  const t = day.date;
  const long = /연휴/.test(clause);
  const eve = /전날/.test(clause);
  let nth: number[] = [];
  let months: [number, number][] = [];
  let unsure = false;
  // "3월, 6월, 9월, 12월 둘째 월요일" · "3·6·9·12월 둘째 월요일": 달 목록은 한 덩어리로 붙여요
  const text = clause.replace(/(\d)\s*,\s*(?=\d\s*째)/g, '$1째 ').replace(/(?<!\d)(\d{1,2})월?\s*[,·]\s*(?=\d{1,2}\s*(?:월(?!\s*\d)|[,·]\s*\d{1,2}))/g, '$1월·');
  for (const piece of text.split(/[,、/]|(?:^|\s)-\s*|\s및\s/)) {
    const rest = piece.replace(RANGE, ' ').replace(KNOWN, ' ');
    if (/[가-힣A-Za-z]/.test(rest)) continue;
    if (t) {
      const m = t.getUTCMonth() + 1;
      const d = t.getUTCDate();
      if (/공휴일|국경일/.test(piece) && isHoliday(t)) out.fixed = true;
      if (/1월\s*1일|신정|새해/.test(piece) && m === 1 && d === 1) out.fixed = true;
      if (/성탄절|크리스마스/.test(piece) && m === 12 && d === 25) out.fixed = true;
      if (/근로자의|노동절/.test(piece) && m === 5 && d === 1) out.fixed = true;
      const [a, b] = long ? [-1, 1] : eve ? [-1, 0] : [0, 0];
      if (/설|명절|구정/.test(piece) && near(SEOL, t, a, b)) out.fixed = true;
      if (/추석|명절/.test(piece) && near(CHUSEOK, t, a, b)) out.fixed = true;
    }
    if (/공휴일|국경일|1월\s*1일|신정|새해|성탄절|크리스마스|근로자의|노동절|설|추석|명절|구정/.test(piece)) out.any = true;
    for (const x of piece.matchAll(/(\d{1,2})월\s*~\s*(\d{1,2})월(?!\s*\d)/g)) months.push([+x[1], +x[2]]);
    for (const x of piece.matchAll(/(?<![\d~]|~\s)(\d{1,2})월(?!\s*[\d~])/g)) months.push([+x[1], +x[1]]);
    if (/매주/.test(piece)) nth = [];
    for (const [re, n] of NTH) if (re.test(piece)) nth.push(n);
    if (/격주|\d\s*회/.test(piece)) unsure = true;
    const wds = new Set<number>();
    for (const x of piece.matchAll(RANGE)) for (const w of span(D.indexOf(x[1][0]), D.indexOf((x[2] ?? x[1])[0]))) wds.add(w);
    if (/주말/.test(piece)) [0, 6].forEach((w) => wds.add(w));
    if (/평일/.test(piece)) [1, 2, 3, 4, 5].forEach((w) => wds.add(w));
    if (!wds.size) continue;
    out.any = true;
    if (wds.has(day.wd) && !unsure) {
      let ok = true;
      if (nth.length) {
        const d = t?.getUTCDate();
        ok = !!t && nth.some((n) => (n > 0 ? Math.ceil(d! / 7) === n : add(t, 7).getUTCMonth() !== t.getUTCMonth()));
      }
      if (months.length) ok = ok && !!t && inMonths(months, t.getUTCMonth() + 1);
      if (ok) out.weekly = true;
    }
    nth = [];
    months = [];
    unsure = false;
  }
  // "11월~3월 휴무": 요일 없이 달만 적은 곳
  if (months.length) {
    out.any = true;
    if (t && inMonths(months, t.getUTCMonth() + 1)) out.fixed = true;
  }
  return out;
}
const inMonths = (ms: [number, number][], m: number) => ms.some(([a, b]) => (a <= b ? m >= a && m <= b : m >= a || m <= b));

/** "월요일이 공휴일인 경우 …" 안내 */
const COND =
  /[(（※*]?\s*(?:단,?\s*)?(?:[일월화수목금토]요일이?\s*)?(?:법정\s*)?(?:공휴일|휴일)이?\s*(?:[일월화수목금토]요일)?\s*(?:(?:인|일)\s*(?:경우|때)|이면)[^)/\d]*\)?/g;

/** 휴무 글에서 날짜와 상관없이 정해지는 것 (글마다 한 번만 읽어요) */
interface Shuts {
  /** 임시 휴무 기간 (UTC 밀리초) */
  off?: [number, number];
  /** 쉬는 날을 적은 토막 */
  clauses: string[];
  /** 쉬는 요일이 공휴일이면 열어요 */
  openOnHoliday: boolean;
  /** 그 다음 날 쉬어요 */
  nextDay: boolean;
}
/**
 * 공공 자료에는 "10:00~18:00 / 월요일, 1월 1일" 처럼 '휴무' 라는 말 없이 쉬는 날만 적은 곳이 많아요.
 * 시간이 먼저 나오고, 그 뒤 토막이 요일로 시작하고 시각이 하나도 없으면 쉬는 날로 읽어요.
 */
const BARE = /^\s*[-*※]*\s*(?:공휴일[을를]?\s*제외한\s*)?(?:1월\s*1일\s*,\s*)?(?:매주\s*)?[일월화수목금토](?:요일)?(?![가-힣])/;
export function markShut(text: string): string {
  if (!/\d\s*:\s*\d{2}|\d\s*시/.test(text)) return text;
  const seg = text.split(/(\s\/\s|[\r\n]+)/);
  let seen = false;
  for (let i = 0; i < seg.length; i += 2) {
    const s = seg[i];
    if (/\d\s*:\s*\d{2}|\d\s*시(?!\D*[휴관])/.test(s)) seen = true;
    else if (seen && BARE.test(s) && !/휴[무관궁점업]|영업|운영\s*(?:합니다|해요)|상담|예약/.test(s.replace(/\([^)]*\)/g, '').replace(COND, ''))) {
      // 괄호 안 "공휴일이면 다음 날 쉬어요" 안내는 그대로 두고, 맨 앞 토막에만 말을 붙여요
      const m = /^([^(※]*?)(\s*(?:\(|※|월요일이\s*(?:공휴일|휴일)).*)?$/s.exec(s);
      seg[i] = m ? `${m[1].trimEnd()} 휴무${m[2] ? ' ' + m[2] : ''}` : s + ' 휴무';
    }
  }
  return seg.join('');
}
function shutsOf(text: string): Shuts {
  const m = text.match(/(\d{4})\.(\d{1,2})\.(\d{1,2})\s*~\s*(\d{4})\.(\d{1,2})\.(\d{1,2})\s*(?:임시\s*)?휴[관무]/);
  let off: Shuts['off'];
  if (m) {
    const [y, mo, d, y2, m2, d2] = m.slice(1).map(Number);
    off = [Date.UTC(y, mo - 1, d), Date.UTC(y2, m2 - 1, d2)];
  }
  let openOnHoliday = false;
  let nextDay = false;
  const t = text
    .replace(/[\r\n]+/g, ' / ')
    .replace(COND, (m) => {
      openOnHoliday = true;
      if (/다음|익일|[일월화수목금토]요일\s*휴/.test(m)) nextDay = true;
      return ' ';
    })
    .replace(/공휴일[을은]?\s*제외(?:한|하고)/g, () => {
      openOnHoliday = true;
      return ' ';
    })
    .replace(/[일월화수목금토]요일을?\s*제외한/g, ' ')
    .replace(/\((?![^)]*휴[무관궁점업])[^)]*\)/g, ' ');
  const clauses: string[] = [];
  let from = 0;
  for (const m of t.matchAll(/휴(?:무|관|궁|점|업)일?/g)) {
    const end = m.index! + m[0].length;
    const before = t.slice(from, m.index).split(/\d{1,2}:\d{2}|[()[\]]|연중\s*무휴|\s\/\s|[:：]/).pop()!;
    from = end;
    const after = t.slice(end);
    if (/^\s*없/.test(after)) continue;
    if (hitsOf(before, ANY_DAY).any) clauses.push(before);
    // "휴관일: 월요일" · "휴무 일-월" 처럼 뒤에 적은 곳
    else clauses.push(after.replace(/^\s*[:：]?/, '').split(/\d{1,2}:\d{2}|[()[\]]|휴[무관궁점업]|연중\s*무휴/)[0]);
  }
  return { off, clauses, openOnHoliday, nextDay };
}
/** 적힌 글이 쉬는 날 이야기인지만 볼 때 쓰는 날 (그 답은 날짜와 상관없어요) */
const ANY_DAY: PlanDay = { wd: 1 };
type Hits = ReturnType<typeof clauseHits>;
const HITS = new Map<string, Map<number, Hits>>();
/** clauseHits 와 같아요. "월요일" 같은 토막은 여러 곳이 똑같이 써서 읽은 것을 기억해요 */
function hitsOf(clause: string, day: PlanDay): Hits {
  let m = HITS.get(clause);
  if (!m) {
    if (HITS.size > 5000) HITS.clear();
    HITS.set(clause, (m = new Map()));
  }
  const key = dayKey(day);
  let h = m.get(key);
  if (!h) m.set(key, (h = clauseHits(clause, day)));
  return h;
}
const dayKey = (x: PlanDay) => (x.date ? x.date.getTime() : x.wd);

function closedOn({ off, clauses, openOnHoliday, nextDay }: Shuts, day: PlanDay): boolean {
  if (off && day.date && day.date.getTime() >= off[0] && day.date.getTime() <= off[1]) return true;
  const weekly = (x: PlanDay) => clauses.some((c) => hitsOf(c, x).weekly);
  if (clauses.some((c) => hitsOf(c, day).fixed)) return true;
  if (weekly(day) && !(openOnHoliday && day.date && isHoliday(day.date))) return true;
  if (nextDay && day.date && !isHoliday(day.date)) {
    // 쉬는 요일이 공휴일이라 열었으면 그 다음 (공휴일이 아닌) 날에 쉬어요
    for (let p = add(day.date, -1), k = 0; k < 5 && isHoliday(p); p = add(p, -1), k++)
      if (weekly({ wd: p.getUTCDay(), date: p })) return true;
  }
  return false;
}

/* ---------- 요일별 시간 ---------- */
/** 라벨 글에서 요일 집합 (0 = 일요일). 요일 말이 없으면 undefined */
function daysOf(label: string): Set<number> | undefined {
  const s = new Set<number>();
  if (/매일/.test(label)) return span(0, 6);
  for (const m of label.replace(/(?<=[일월화수목금토])\s*[~\-–]\s*(?=[일월화수목금토](?:요일)?(?![가-힣]))/g, '~').matchAll(RANGE))
    for (const w of span(D.indexOf(m[1][0]), D.indexOf((m[2] ?? m[1])[0]))) s.add(w);
  if (/평일|주중/.test(label)) [1, 2, 3, 4, 5].forEach((d) => s.add(d));
  if (/주말|공휴일/.test(label)) [0, 6].forEach((d) => s.add(d));
  return s.size ? s : undefined;
}
const W1 = '(?:(?<![가-힣\\d])[일월화수목금토](?:요일)?(?![가-힣])|평일|주중|주말|(?:법정)?공휴일|매일)';
/** 시간 바로 앞의 요일 말: "월요일~목요일 17:00", "평일 10:00", "토, 일 11:00" */
const LABEL = new RegExp(`${W1}(?:\\s*(?:[~\\-–,·/]|및)\\s*${W1})*\\s*[:：)]?\\s*(?=\\d{1,2}:\\d{2}\\s*[~〜\\-–])`, 'g');
/** 쉬는 시간·마지막 주문 앞에 붙은 요일은 영업시간이 아니에요 */
const NOT_OPEN = /(?:준비\s*시간|브레이크\s*타임|휴게\s*시간|break\s*time|주문|오더|입장|매표)[^\d)]{0,4}$/i;

/** 중간에 문을 닫는 시간 [부터, 까지] 이 있는 영업시간 */
export interface OpenHours extends OpeningHours {
  gap?: [number, number];
}
const SPAN = /(\d{1,2}):(\d{2})\s*[~〜\-–]\s*(\d{1,2}):(\d{2})/g;
const BREAK = '(?:브레이크\\s*타임|준비\\s*시간|휴게\\s*시간|break\\s*time)';
const BREAK_AT = new RegExp(`${BREAK}[^\\d]{0,6}(\\d{1,2}):(\\d{2})\\s*[~〜\\-–]\\s*(\\d{1,2}):(\\d{2})|(\\d{1,2}):(\\d{2})\\s*[~〜\\-–]\\s*(\\d{1,2}):(\\d{2})\\s*${BREAK}`, 'i');
/** "11:30~15:00 / 17:00~21:00" · "(브레이크타임 15:00~17:00)": 점심과 저녁 사이에 닫는 시간을 읽어요 */
function readHours(text: string): OpenHours | undefined {
  const h: OpenHours | undefined = readFirst(text);
  if (!h || h.open === undefined || h.close === undefined) return h;
  const b = text.match(BREAK_AT);
  if (b) {
    const [a, z] = b[1] ? [+b[1] * 60 + +b[2], +b[3] * 60 + +b[4]] : [+b[5] * 60 + +b[6], +b[7] * 60 + +b[8]];
    if (a > h.open && z > a && z < h.close) return { ...h, gap: [a, z] };
    if (a !== h.open) return h;
  }
  const two = [...text.matchAll(SPAN)].slice(0, 2);
  if (two.length < 2 || /[가-힣A-Za-z]/.test(text.slice(two[0].index! + two[0][0].length, two[1].index).replace(/\([^)]*\)|저녁|디너|점심|런치|및|dinner|lunch/gi, ''))) return h;
  const from = +two[1][1] * 60 + +two[1][2];
  let to = +two[1][3] * 60 + +two[1][4];
  if (to <= from) to += 1440;
  if (from <= h.close || from - h.close > 240 || h.close < 780) return h;
  // 점심 마지막 주문만 적힌 값이면 저녁까지 막지 않게 빼요
  const { lastEntry, ...rest } = h;
  return { ...rest, close: to, gap: [h.close, from], ...(lastEntry !== undefined && lastEntry > from ? { lastEntry } : {}) };
}
function readFirst(text: string): OpeningHours | undefined {
  return parseHours(
    text
      // 점심·저녁 마지막 주문이 따로 있으면 늦은 쪽을 봐요
      .replace(/(?:점심|런치)\s*(?:마지막\s*주문|라스트\s*오더)\s*\d{1,2}:\d{2}/g, ' ')
      .replace(/((?:주문|오더)\s*)\d{1,2}:\d{2}\s*[,·/]\s*(?=\d{1,2}:\d{2}(?!\s*[~\-–]))/g, '$1'),
  );
}

/** 여는 요일이 이만큼 적혀 있어야 나머지를 쉬는 날로 봐요 */
const OPEN_DAYS = 5;
function hoursOn(text: string, day: PlanDay): OpenHours | 'closed' | undefined {
  // [라벨]본문 덩어리
  let segs: { label: string; body: string }[] = [];
  for (const m of text.matchAll(/\[([^\]]*)\]([^\[]*)/g)) segs.push({ label: m[1], body: m[2] });
  if (segs.length) {
    // "[하절기(3월~10월)]" 는 그 달만
    if (day.date) {
      const mon = day.date.getUTCMonth() + 1;
      const fit = segs.filter((s) => {
        const m = s.label.match(/(\d{1,2})월\s*~\s*(\d{1,2})월/);
        return !m || inMonths([[+m[1], +m[2]]], mon);
      });
      if (fit.length) segs = fit;
    }
    const hit = segs.find((s) => daysOf(s.label)?.has(day.wd)) ?? segs.find((s) => !daysOf(s.label)) ?? segs[0];
    return hoursOn(hit.body, day);
  }
  // "평일 ... 주말 ..." 꼴
  const at = [...text.matchAll(LABEL)].filter((m) => !NOT_OPEN.test(text.slice(0, m.index)));
  if (at.length) {
    const head = text.slice(0, at[0].index);
    const list = at.map((m, i) => ({ label: m[0], body: text.slice(m.index! + m[0].length, at[i + 1]?.index) }));
    const hit = list.find((s) => daysOf(s.label)?.has(day.wd));
    if (hit) return readHours(hit.body);
    if (/\d{1,2}:\d{2}\s*[~〜\-–]/.test(head)) return readHours(head);
    // "월~토 11:00~21:00" 처럼 여는 요일만 적은 곳은 나머지 요일에 쉬어요 (며칠만 따로 적은 글과, 평일만 적어서 주말을 알 수 없는 글은 빼고)
    const open = new Set(list.flatMap((s) => [...(daysOf(s.label) ?? [])]));
    const named = open.has(6) || open.has(0) || !list.some((s) => /평일|주중/.test(s.label));
    return named && open.size >= OPEN_DAYS && !/무휴|매일/.test(text) ? 'closed' : readHours(list[0].body);
  }
  return readHours(text);
}

const MARKED = new Map<string, string>();
function marked(t: string): string {
  let m = MARKED.get(t);
  if (m === undefined) {
    if (MARKED.size > 20000) MARKED.clear();
    MARKED.set(t, (m = markShut(t)));
  }
  return m;
}

/**
 * 밤새 여는 곳 (평화시장 "22:00 - 18:00"): 전날 저녁에 연 영업이 다음 날 낮까지 이어져요.
 * 저녁(from)부터 여는 곳만 봐요. 낮에 열어 다음 날 아침에 닫는다고 적힌 식당("11:00 - 10:40")은 잘못 적힌 글이 많아요.
 * 아침 7시(till) 전에 닫는 술집은 우리가 다니는 시간과 겹치지 않아 전과 똑같이 읽어요.
 */
const NIGHT = { from: 1020, till: 420 };
const overNight = (text: string) =>
  [...text.matchAll(SPAN)].some((m) => {
    const a = +m[1] * 60 + +m[2];
    const z = +m[3] * 60 + +m[4];
    return a >= NIGHT.from && z <= a && z > NIGHT.till;
  });

/** 그 날의 영업시간. 요일만 알 때는 숫자(0 = 일요일)로 넣어도 돼요 */
export function parseHoursFor(text: string | undefined, day: number | PlanDay): DayHours {
  const h = readOn(text, day);
  if (!text) return h;
  let over = OVER.get(text);
  if (over === undefined) {
    if (OVER.size > 20000) OVER.clear();
    OVER.set(text, (over = overNight(text)));
  }
  if (!over) return h;
  const x: PlanDay = typeof day === 'number' ? { wd: day } : day;
  const y = readOn(text, { wd: (x.wd + 6) % 7, ...(x.date ? { date: add(x.date, -1) } : {}) }).hours;
  if (y?.open === undefined || y.close === undefined || y.open < NIGHT.from) return h;
  // 전날 영업의 접수 마감이 있으면 그때까지로 봐요
  const end = Math.min(y.close, y.lastEntry ?? y.close) - 1440;
  if (end <= NIGHT.till) return h;
  // 오늘 밤에 다시 열지 않으면 (쉬는 날) 낮에 닫고 끝이에요
  if (h.closed) return { hours: { close: end } };
  const t = h.hours;
  if (t?.open === undefined || t.close === undefined) return h;
  // 닫자마자 다시 열면 하루 내내 여는 곳이에요
  return t.open <= end ? { hours: { close: t.close } } : { hours: { close: t.close, gap: [end, t.open], ...(t.lastEntry !== undefined ? { lastEntry: t.lastEntry } : {}) } };
}
const OVER = new Map<string, boolean>();
/** 밤새 여는 곳(여는 시각 없이 gap 만 있어요)은 그 시각이 든 쪽의 영업시간만 봐요: 낮이면 "18:00까지", 밤이면 "22:00부터" */
export function hoursAt(h: OpenHours | undefined, t: number): OpenHours | undefined {
  if (!h?.gap || h.open !== undefined) return h;
  const { gap, ...rest } = h;
  return t < gap[0] ? { close: gap[0] } : { open: gap[1], ...rest };
}

/** 그 날 새로 여는 영업만 읽어요 (전날 밤부터 이어진 것은 parseHoursFor 가 더해요) */
function readOn(text: string | undefined, day: number | PlanDay): DayHours {
  if (!text) return {};
  const x: PlanDay = typeof day === 'number' ? { wd: day } : day;
  // 오일장: "장날(끝자리 5일·0일)만 08:00~14:00" → 그 날이 아니거나 날짜를 모르면 닫은 것으로 봐요
  const fair = FAIR_DAY.exec(text);
  if (fair) {
    if (!x.date || !fair[1].match(/\d/g)!.includes(String(x.date.getUTCDate() % 10))) return { closed: true };
    text = text.replace(FAIR_DAY, ' ').trim();
  }
  text = marked(text);
  // 같은 글을 같은 날로 여러 번 읽어요 (여러 날 × 장소 수천 곳). 읽은 것을 기억해 서버 계산을 줄여요
  let r = READ.get(text);
  if (!r) {
    if (READ.size > 20000) READ.clear();
    READ.set(text, (r = { shuts: /휴[무관궁점업]/.test(text), byDay: DAYISH.test(text), days: new Map(), open: new Map() }));
  }
  if (!r.shuts && !r.byDay) return (r.plain ??= { hours: readHours(text) });
  const key = dayKey(x);
  let h = r.days.get(key);
  if (!h) {
    const o = r.shuts && closedOn((r.rules ??= shutsOf(text)), x) ? 'closed' : openOf(r, text, x);
    r.days.set(key, (h = o === 'closed' ? { closed: true } : { hours: o }));
  }
  return h;
}
/** 여는 시간은 요일과 달만 봐요. 날짜가 달라도 둘이 같으면 다시 읽지 않아요 */
function openOf(r: Read, text: string, x: PlanDay): OpenHours | 'closed' | undefined {
  const key = r.byDay ? x.wd * 13 + (x.date ? x.date.getUTCMonth() + 1 : 0) : -1;
  if (!r.open.has(key)) r.open.set(key, r.byDay ? hoursOn(text, x) : readHours(text));
  return r.open.get(key);
}
/** 장날만 여는 시장 (민 2026-12-28 "오일장은 장날에만 나오게") */
const FAIR_DAY = /장날\s*\(끝자리\s*(\d일(?:\s*[·,]\s*\d일)*)\)만/;
/** 장날만 여는 시장이고 마침 그 날이 장날인지 */
export const isFairDay = (text: string | undefined, day: PlanDay): boolean => !!text && FAIR_DAY.test(text) && !parseHoursFor(text, day).closed;
const DAYISH = /\[|요일|평일|주중|주말|공휴일|매일|(?<![가-힣\d])[일월화수목금토](?![가-힣])/;
type Read = { shuts: boolean; byDay: boolean; rules?: Shuts; plain?: DayHours; days: Map<number, DayHours>; open: Map<number, OpenHours | 'closed' | undefined> };
const READ = new Map<string, Read>();
