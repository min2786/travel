/**
 * 도시 장소 자료 모양 검사 (lib/cityData 가 써요). React Native 를 안 불러서 테스트에서 바로 돌려요.
 */
import { parseTags, type PlaceTag } from '../trip/recoPrep';
import type { Media, StopContent } from '../data/daegu';
import type { PlaceDetail, Review } from '../data/daeguDetails';
import type { NearCat, NearPlace, Tone } from '../data/scenario';
import { hm } from '../engine/time';
import type { Leg, TravelMode } from '../engine/types';
import type { Localized } from '../i18n';

/* ---------- 모양 검사 ---------- */
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
export const isStr = (x: unknown): x is string => typeof x === 'string';
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** 다국어 글: ja 필수, ko · en · zh-Hans · zh-Hant 는 있으면 (중국어 칸 2026-12-17) */
const loc = (x: unknown): Localized | undefined =>
  isObj(x) && isStr(x.ja) && (x.ko === undefined || isStr(x.ko)) && (x.en === undefined || isStr(x.en))
    ? {
        ja: x.ja,
        ko: (x.ko as string | undefined) || x.ja,
        ...(isStr(x.en) && x.en ? { en: x.en } : {}),
        ...(isStr(x['zh-Hans']) && x['zh-Hans'] ? { 'zh-Hans': x['zh-Hans'] } : {}),
        ...(isStr(x['zh-Hant']) && x['zh-Hant'] ? { 'zh-Hant': x['zh-Hant'] } : {}),
      }
    : undefined;
const MEDIA: Media[] = ['yt', 'blog', 'cafe', 'ct', 'ig'];
const CATS: NearCat[] = ['eat', 'cafe', 'see', 'shop'];
const TONES: Tone[] = ['g', 'y', 'r'];
const MODES: TravelMode[] = ['walk', 'taxi', 'bus', 'train', 'subway'];
const isHttps = (x: unknown): x is string => isStr(x) && /^https:\/\/[^\s]+$/.test(x) && x.length < 500;

/** 서버에서 받은 장소 한 줄 */
interface PlaceRow {
  id: string;
  kind: string;
  name: Localized;
  lat: number | null;
  lng: number | null;
  curators: number;
  editor_pick: boolean;
  detail: Record<string, unknown>;
}

/** 검사한 뒤 앱이 쓰는 모양 */
export interface CityPlace {
  id: string;
  kind: string;
  name: Localized;
  geo?: [number, number];
  content?: StopContent;
  info?: PlaceDetail;
  near?: { area: string; order: number; place: NearPlace };
  /** 분위기 태그 (서버 detail.tags: 조용함 · 현지인 · 실내 · 창가 · 노을 …) */
  tags?: PlaceTag[];
  /** 마스터플랜 표준 태그 (서버 detail.mtags · 없으면 src/masterplan/tags.ts) */
  mtags?: string[];
  /** 덜 알려진 곳 (서버 detail.minor): 일정을 자동으로 짤 때 유명한 곳을 먼저 골라요 */
  minor?: true;
}

function toContent(r: PlaceRow, c: unknown): StopContent | undefined {
  if (!isObj(c)) return undefined;
  const note = loc(c.note) ?? { ja: '', ko: '' };
  const stamp = loc(c.stamp) ?? { ja: '', ko: '' };
  const media = Array.isArray(c.media) ? (c.media.filter((m) => MEDIA.includes(m as Media)) as Media[]) : [];
  // 별점은 출처가 확인된 값만 쓰는 원칙 (민 2026-12-20): 서버 자료에 옛 샘플 별점이 남아 있어도 보여주지 않아요
  return {
    name: r.name,
    note,
    stamp,
    stampColor: isStr(c.stampColor) && /^#[0-9a-fA-F]{3,8}$/.test(c.stampColor) ? c.stampColor : '#0b6e69',
    ...(r.curators > 0 || r.editor_pick ? { evidence: { curators: r.curators, editorPick: r.editor_pick, media } } : {}),
    ...(isStr(c.art) && c.art ? { art: c.art } : {}),
  };
}

/** 동네 인기 등급: 정해진 값만 받아요 (이상한 값은 버려요) */
function toPop(x: unknown): PlaceDetail['pop'] {
  if (!isObj(x)) return undefined;
  const f = x.f === 3 || x.f === 10 || x.f === 20 ? x.f : undefined;
  const s = x.s === 30 || x.s === 100 ? x.s : undefined;
  return f || s ? { ...(f ? { f } : {}), ...(s ? { s } : {}) } : undefined;
}

function toInfo(i: unknown, src?: unknown, pop?: unknown): PlaceDetail | undefined {
  if (!isObj(i)) return undefined;
  // 요약(info.summary, 2026-12-19)이 있으면 그걸 보여주고, 없는 언어(특히 중국어)는 공식 설명(info.desc)으로 채워요
  const full = loc(i.desc);
  const brief = loc(i.summary);
  const desc = brief
    ? {
        ...brief,
        ...(!brief['zh-Hans'] && full?.['zh-Hans'] ? { 'zh-Hans': full['zh-Hans'] } : {}),
        ...(!brief['zh-Hant'] && full?.['zh-Hant'] ? { 'zh-Hant': full['zh-Hant'] } : {}),
      }
    : full;
  if (!desc) return undefined;
  const reviews: Review[] = Array.isArray(i.reviews)
    ? i.reviews.flatMap((v) => {
        const text = isObj(v) ? loc(v.text) : undefined;
        return isObj(v) && text && isStr(v.name) && isNum(v.stars)
          ? [{ name: v.name, color: isStr(v.color) ? v.color : '#8a939c', stars: v.stars, text }]
          : [];
      })
    : [];
  let photos = Array.isArray(i.photos) ? i.photos.filter(isHttps).slice(0, 10) : [];
  // 공공데이터(한국관광공사) 대표 사진: 공공누리 1·3유형만 쓰고(출처 표시 필수 · 3유형은 변경 금지), http 는 https 로 바꿔요
  let photoCredit: 'kto' | undefined;
  const kimg = isObj(src) && isObj(src.image) ? src.image : undefined;
  if (!photos.length && kimg && isStr(kimg.url) && (kimg.cpyrht === 'Type1' || kimg.cpyrht === 'Type3')) {
    const u = kimg.url.replace(/^http:\/\//, 'https://');
    if (/^https:\/\/tong\.visitkorea\.or\.kr\/[^\s]+$/.test(u) && u.length < 500) {
      photos = [u];
      photoCredit = 'kto';
    }
  }
  // 일본어 글이 없는 곳도 영업시간은 읽어요 (엔진이 쉬는 날을 알 수 있게)
  const hours = loc(i.hours) ?? (isObj(i.hours) && isStr(i.hours.ko) ? loc({ ...i.hours, ja: i.hours.ko }) : undefined);
  const price = loc(i.price);
  const where = loc(i.where);
  const popv = toPop(pop);
  return {
    desc,
    reviews,
    ...(hours ? { hours } : {}),
    ...(price ? { price } : {}),
    ...(where ? { where } : {}),
    ...(photos.length ? { photos } : {}),
    ...(photoCredit ? { photoCredit } : {}),
    ...(popv ? { pop: popv } : {}),
  };
}

function toNear(r: PlaceRow, n: unknown): CityPlace['near'] {
  if (!isObj(n) || !isStr(n.area) || !CATS.includes(n.cat as NearCat)) return undefined;
  const leg: Leg | undefined =
    isObj(n.leg) && MODES.includes(n.leg.mode as TravelMode) && isNum(n.leg.minutes)
      ? { mode: n.leg.mode as TravelMode, minutes: n.leg.minutes }
      : undefined;
  if (!leg) return undefined;
  return {
    area: n.area,
    order: isNum(n.order) ? n.order : 0,
    place: {
      id: r.id,
      cat: n.cat as NearCat,
      name: r.name,
      dist: loc(n.dist) ?? { ja: '', ko: '' },
      hours: loc(n.hours) ?? { ja: '', ko: '' },
      tone: TONES.includes(n.tone as Tone) ? (n.tone as Tone) : 'g',
      curators: r.curators,
      leg,
      ...(isStr(n.close) && /^\d{1,2}:\d{2}$/.test(n.close) ? { close: hm(n.close) } : {}),
      // 장소 태그: near.tags 가 있으면 그걸, 없으면 장소 전체 태그(detail.tags)
      ...((parseTags(n.tags) ?? parseTags(r.detail.tags)) ? { tags: parseTags(n.tags) ?? parseTags(r.detail.tags) } : {}),
    },
  };
}

/** 서버 한 줄 → 앱 모양. 이름·id 가 이상하면 그 줄은 버려요 (나머지는 그대로 써요) */
export function parsePlace(x: unknown): CityPlace | null {
  if (!isObj(x) || !isStr(x.id) || !x.id || x.id.length > 80 || !isStr(x.kind)) return null;
  const name = loc(x.name);
  if (!name) return null;
  // 숨김(detail.hidden=true): 서버 행은 두고 앱에서만 안 보여요 (클리닉·명품 매장 등, 2026-12-20)
  if (isObj(x.detail) && x.detail.hidden === true) return null;
  const r: PlaceRow = {
    id: x.id,
    kind: x.kind,
    name,
    lat: isNum(x.lat) ? x.lat : null,
    lng: isNum(x.lng) ? x.lng : null,
    curators: isNum(x.curators) ? x.curators : 0,
    editor_pick: x.editor_pick === true,
    detail: isObj(x.detail) ? x.detail : {},
  };
  return {
    id: r.id,
    kind: r.kind,
    name,
    ...(r.lat != null && r.lng != null ? { geo: [r.lng, r.lat] as [number, number] } : {}),
    content: toContent(r, r.detail.content),
    info: toInfo(r.detail.info, r.detail.src, r.detail.pop),
    near: toNear(r, r.detail.near),
    ...(parseTags(r.detail.tags) ? { tags: parseTags(r.detail.tags) } : {}),
    ...(Array.isArray(r.detail.mtags)
      ? { mtags: r.detail.mtags.filter((t): t is string => isStr(t) && t.length <= 40).slice(0, 40) }
      : {}),
    ...(r.detail.minor === true ? { minor: true as const } : {}),
  };
}

/* ---------- 도시 장소로 추천 후보 만들기 ---------- */
const KIND_CAT: Record<string, NearCat> = { eat: 'eat', cafe: 'cafe', shop: 'shop', must: 'see' };

/** 두 좌표 사이 거리 (km) */
function km(a: [number, number], b: [number, number]) {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b[1] - a[1]);
  const dLng = r(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[1])) * Math.cos(r(b[1])) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/**
 * 같은 도시 서버 장소를 "내 주변" 모양으로: 기준 장소(뺀 · 바꿀 일정)에서 가까운 순서.
 * 1.5km 안은 걷기(분속 70m), 그보다 멀면 택시(어림). 태그는 그대로 넘겨 추천 순서 · 이유에 써요.
 */
export function cityNear(places: CityPlace[], anchorId: string, skipNames: Set<string>, max = 8): NearPlace[] {
  const anchor = places.find((p) => p.id === anchorId);
  if (!anchor?.geo) return [];
  const from = anchor.geo;
  return places
    .filter((p) => p.id !== anchorId && p.geo && KIND_CAT[p.kind] && !skipNames.has(p.name.ko))
    .map((p) => ({ p, d: km(from, p.geo!) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, max)
    .map(({ p, d }) => {
      const walk = d <= 1.5;
      const m = walk ? Math.max(3, Math.round((d * 1000) / 70)) : Math.round(d * 2.5 + 5);
      const leg: Leg = { mode: walk ? 'walk' : 'taxi', minutes: m };
      const dist: Localized = walk
        ? { ja: `徒歩${m}分`, ko: `도보 ${m}분`, en: `${m} min walk` }
        : { ja: `タクシー${m}分`, ko: `택시 ${m}분`, en: `${m} min by taxi` };
      return {
        id: p.id,
        cat: KIND_CAT[p.kind],
        name: p.name,
        dist,
        hours: p.info?.hours ?? { ja: '', ko: '' },
        tone: 'g' as Tone,
        curators: p.content?.evidence?.curators ?? 0,
        leg,
        ...(p.tags ? { tags: p.tags } : {}),
        ...(p.content?.rating ? { rating: p.content.rating.score } : {}),
      };
    });
}

