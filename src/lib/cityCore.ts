/**
 * 도시 장소 자료 모양 검사 (lib/cityData 가 써요). React Native 를 안 불러서 테스트에서 바로 돌려요.
 */
import { parseTags } from '../trip/recoPrep';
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
const loc = (x: unknown): Localized | undefined =>
  isObj(x) && isStr(x.ja) && (x.ko === undefined || isStr(x.ko)) && (x.en === undefined || isStr(x.en))
    ? { ja: x.ja, ko: (x.ko as string | undefined) || x.ja, ...(isStr(x.en) && x.en ? { en: x.en } : {}) }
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
}

function toContent(r: PlaceRow, c: unknown): StopContent | undefined {
  if (!isObj(c)) return undefined;
  const note = loc(c.note) ?? { ja: '', ko: '' };
  const stamp = loc(c.stamp) ?? { ja: '', ko: '' };
  const media = Array.isArray(c.media) ? (c.media.filter((m) => MEDIA.includes(m as Media)) as Media[]) : [];
  const rating =
    isObj(c.rating) && isNum(c.rating.score) && isNum(c.rating.count)
      ? { score: c.rating.score, count: c.rating.count }
      : undefined;
  return {
    name: r.name,
    note,
    stamp,
    stampColor: isStr(c.stampColor) && /^#[0-9a-fA-F]{3,8}$/.test(c.stampColor) ? c.stampColor : '#0b6e69',
    ...(r.curators > 0 || r.editor_pick ? { evidence: { curators: r.curators, editorPick: r.editor_pick, media } } : {}),
    ...(rating ? { rating } : {}),
    ...(isStr(c.art) && c.art ? { art: c.art } : {}),
  };
}

function toInfo(i: unknown): PlaceDetail | undefined {
  if (!isObj(i)) return undefined;
  const desc = loc(i.desc);
  if (!desc) return undefined;
  const reviews: Review[] = Array.isArray(i.reviews)
    ? i.reviews.flatMap((v) => {
        const text = isObj(v) ? loc(v.text) : undefined;
        return isObj(v) && text && isStr(v.name) && isNum(v.stars)
          ? [{ name: v.name, color: isStr(v.color) ? v.color : '#8a939c', stars: v.stars, text }]
          : [];
      })
    : [];
  const photos = Array.isArray(i.photos) ? i.photos.filter(isHttps).slice(0, 10) : [];
  const hours = loc(i.hours);
  const price = loc(i.price);
  const where = loc(i.where);
  return {
    desc,
    reviews,
    ...(hours ? { hours } : {}),
    ...(price ? { price } : {}),
    ...(where ? { where } : {}),
    ...(photos.length ? { photos } : {}),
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
      ...(parseTags(n.tags) ? { tags: parseTags(n.tags) } : {}),
    },
  };
}

/** 서버 한 줄 → 앱 모양. 이름·id 가 이상하면 그 줄은 버려요 (나머지는 그대로 써요) */
export function parsePlace(x: unknown): CityPlace | null {
  if (!isObj(x) || !isStr(x.id) || !x.id || x.id.length > 80 || !isStr(x.kind)) return null;
  const name = loc(x.name);
  if (!name) return null;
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
    info: toInfo(r.detail.info),
    near: toNear(r, r.detail.near),
  };
}

