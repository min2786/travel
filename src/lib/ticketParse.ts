/**
 * 사진·e티켓·예약 확인 캡처에서 뽑은 글자(OCR/PDF)를 규칙으로 읽어요 (무료, AI 없음 · 민 2026-12-16).
 * 항공사마다 모양이 달라 틀릴 수 있으니 화면에서 꼭 확인받아요.
 */

export interface ParsedFlight {
  no: string;
  from?: string;
  to?: string;
  dep?: string;
  arr?: string;
  /** MM-DD */
  date?: string;
}

/** 한국·일본 노선에 자주 나오는 항공사 코드 */
const AIRLINES = new Set(
  'KE OZ 7C LJ TW BX ZE RS YP RF 4V JL NH MM GK ZG BC IJ 6J 7G HD NU JW UO CX CI BR TR VJ SQ MU CA CZ HX PR'.split(' '),
);

/** 공항 이름 → IATA (한국어·일본어·영어) */
const AIRPORT_NAMES: [RegExp, string][] = [
  [/成田|나리타|NARITA/, 'NRT'],
  [/羽田|하네다|HANEDA/, 'HND'],
  [/関西|간사이|KANSAI/, 'KIX'],
  [/中部|セントレア|주부|CHUBU|NAGOYA/, 'NGO'],
  [/福岡|후쿠오카|FUKUOKA/, 'FUK'],
  [/新千歳|札幌|신치토세|삿포로|SAPPORO|CHITOSE/, 'CTS'],
  [/那覇|沖縄|나하|오키나와|NAHA|OKINAWA/, 'OKA'],
  [/仁川|インチョン|인천|INCHEON/, 'ICN'],
  [/金浦|キンポ|김포|GIMPO/, 'GMP'],
  [/金海|釜山|キメ|김해|부산|GIMHAE|BUSAN/, 'PUS'],
  [/大邱|テグ|대구|DAEGU/, 'TAE'],
  [/済州|チェジュ|제주|JEJU/, 'CJU'],
  [/清州|청주|CHEONGJU/, 'CJJ'],
];
const IATA = new Set([
  'NRT',
  'HND',
  'KIX',
  'NGO',
  'FUK',
  'CTS',
  'OKA',
  'ICN',
  'GMP',
  'PUS',
  'TAE',
  'CJU',
  'CJJ',
  'KOJ',
  'HIJ',
  'SDJ',
  'KMQ',
  'OIT',
  'KMJ',
  'TAK',
  'MYJ',
  'OKJ',
]);
export const KOREA_AIRPORTS = new Set(['ICN', 'GMP', 'PUS', 'TAE', 'CJU', 'CJJ']);

const MON: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

/** OCR 이 일본어·한국어 글자 사이에 넣는 빈칸 없애기 ("ホテ ル" → "ホテル") */
const CJK = '\\u3040-\\u30ff\\u3400-\\u9fff';
export function squeeze(t: string) {
  return t.replace(new RegExp(`(?<=[${CJK}])[ \\t]+(?=[${CJK}])`, 'g'), '');
}

/** 전각 → 반각, 대문자, 오타 비슷한 글자 정리 */
export function normalize(t: string) {
  return t
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/　/g, ' ')
    .replace(/[：]/g, ':')
    .toUpperCase();
}

const pad = (n: number) => String(n).padStart(2, '0');

function findDate(s: string): string | undefined {
  let m = s.match(/(?:20\d\d)\s*[./\-年]\s*(\d{1,2})\s*[./\-月]\s*(\d{1,2})/);
  if (m) return `${pad(+m[1])}-${pad(+m[2])}`;
  m = s.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/) || s.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (m) return `${pad(+m[1])}-${pad(+m[2])}`;
  m = s.match(/\b(\d{1,2})\s?(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/);
  if (m) return `${pad(MON[m[2]])}-${pad(+m[1])}`;
  m = s.match(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s?(\d{1,2})\b/);
  if (m) return `${pad(MON[m[1]])}-${pad(+m[2])}`;
  return undefined;
}

/** 앞 글에서 가장 가까운(마지막) 날짜: 줄 단위로 뒤에서부터 */
function lastDate(s: string): string | undefined {
  const lines = s.split('\n');
  for (let k = lines.length - 1; k >= 0; k--) {
    const d = findDate(lines[k]);
    if (d) return d;
  }
  return undefined;
}

function findAirports(s: string): string[] {
  const hits: { at: number; code: string }[] = [];
  for (const m of s.matchAll(/\b([A-Z]{3})\b/g)) if (IATA.has(m[1])) hits.push({ at: m.index!, code: m[1] });
  for (const [re, code] of AIRPORT_NAMES) {
    const g = new RegExp(re.source, 'g');
    for (const m of s.matchAll(g)) hits.push({ at: m.index!, code });
  }
  hits.sort((a, b) => a.at - b.at);
  const out: string[] = [];
  for (const h of hits) if (out[out.length - 1] !== h.code) out.push(h.code);
  return out;
}

function findTimes(s: string): string[] {
  return [...s.matchAll(/(?<!\d)([01]?\d|2[0-3])\s?[:時시]\s?([0-5]\d)(?!\d)/g)].map((m) => `${pad(+m[1])}:${m[2]}`);
}

/** 항공편 여러 개 (가는 편·오는 편) */
export function parseFlights(raw: string): ParsedFlight[] {
  const s = normalize(squeeze(raw));
  const found: { at: number; no: string }[] = [];
  for (const m of s.matchAll(/(?<![A-Z0-9])([A-Z][A-Z0-9]|[0-9][A-Z])\s?-?\s?(\d{2,4})(?!\d)/g)) {
    if (!AIRLINES.has(m[1])) continue;
    const no = `${m[1]}${m[2].replace(/^0+(?=\d{2})/, '')}`;
    if (!found.some((f) => f.no === no)) found.push({ at: m.index!, no });
  }
  return found.map((f, i) => {
    const end = found[i + 1]?.at ?? s.length;
    const seg = s.slice(Math.max(0, f.at - 60), Math.min(s.length, Math.max(end, f.at + 40) + 0));
    const after = s.slice(f.at, Math.min(s.length, end + 0));
    const aps = findAirports(after.length > 20 ? after : seg);
    const times = findTimes(after.length > 10 ? after : seg);
    return {
      no: f.no,
      from: aps[0],
      to: aps[1],
      dep: times[0],
      arr: times[1],
      date: findDate(after.split('\n')[0]) ?? lastDate(s.slice(Math.max(0, f.at - 80), f.at)) ?? findDate(after),
    };
  });
}

/** 한국으로 오는 편 / 한국에서 나가는 편 고르기 */
export function pickInOut(list: ParsedFlight[]) {
  // 한국에 내리는 편 = 도착, 한국에서 뜨는 편 = 출국 (민 2026-12-16: 오는 편만 찍으면 출국 칸으로)
  let inb: ParsedFlight | undefined = list.find((f) => f.to && KOREA_AIRPORTS.has(f.to));
  let out: ParsedFlight | undefined = list.find((f) => f !== inb && f.from && KOREA_AIRPORTS.has(f.from));
  // 공항을 하나도 못 읽었을 때만 순서대로 (첫 편 = 도착, 둘째 편 = 출국)
  if (!inb && !out) {
    inb = list[0];
    out = list[1];
  }
  return { inb, out };
}

export interface ParsedHotel {
  name?: string;
  checkIn?: string;
  checkOut?: string;
}

const HOTEL_WORD =
  /(HOTEL|INN|HOSTEL|STAY|RESIDENCE|SUITES?|ホテル|旅館|ゲストハウス|호텔|모텔|게스트하우스|레지던스|스테이|리조트)/;

/** 숙소 예약 확인 화면: 숙소 이름 · 체크인 · 체크아웃 시각 */
export function parseHotel(text: string): ParsedHotel {
  const raw = squeeze(text);
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: ParsedHotel = {};
  const nameLine = lines.find(
    (l) => HOTEL_WORD.test(normalize(l)) && !/(予約|확인|CONFIRM|チェック|체크|CHECK|번호|番号)/.test(normalize(l)),
  );
  if (nameLine) out.name = nameLine.replace(/^[\s\-•·:]+|[\s\-•·:]+$/g, '').slice(0, 60);
  const flat = normalize(raw).replace(/\n/g, ' ');
  const ci = flat.match(
    /(チェックイン|체크인|CHECK[\s-]?IN)[^0-9]{0,30}?(?:\d{1,4}[./\-年月]\d{1,2}[^0-9]{0,8})*?(\d{1,2}\s?:\s?\d{2})/,
  );
  const co = flat.match(
    /(チェックアウト|체크아웃|CHECK[\s-]?OUT)[^0-9]{0,30}?(?:\d{1,4}[./\-年月]\d{1,2}[^0-9]{0,8})*?(\d{1,2}\s?:\s?\d{2})/,
  );
  if (ci) out.checkIn = findTimes(ci[2])[0];
  if (co) out.checkOut = findTimes(co[2])[0];
  return out;
}
