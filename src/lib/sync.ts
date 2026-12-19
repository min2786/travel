/**
 * 서버 저장 · 같이 편집 연결층.
 *
 * 모든 함수는 Supabase 키가 없거나 로그인 전이면 조용히 아무것도 안 해요 (데모 그대로).
 * 화면은 기다리지 않아요: 저장은 "보내고 잊기", 실패해도 앱은 계속 돌아가요.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { currentUserId } from './auth';
import { reportFailure } from './online';
import { isLang, type Lang } from '../i18n/lookup';

type Json = Record<string, unknown>;

async function ready() {
  return supabase && (await currentUserId()) ? supabase : null;
}

function quiet<T>(p: PromiseLike<{ error: { message: string } | null } & T>, what: string) {
  Promise.resolve(p).then(
    (r) => {
      if (r.error) {
        console.warn(`[sync] ${what}:`, r.error.message);
        reportFailure();
      }
    },
    () => reportFailure(),
  );
}

/* ── 프로필 · 여행 취향 ─────────────────────────── */
export async function saveTaste(taste: Json) {
  const db = await ready();
  if (!db) return;
  quiet(
    db
      .from('profiles')
      .update({ taste })
      .eq('id', (await currentUserId())!),
    'taste',
  );
}

export async function saveLang(lang: Lang) {
  const db = await ready();
  if (!db) return;
  quiet(
    db
      .from('profiles')
      .update({ lang })
      .eq('id', (await currentUserId())!),
    'lang',
  );
}

/** 로그인 직후: 계정에 저장된 언어 (처음 가입이면 null) */
export async function loadLang(): Promise<Lang | null> {
  const db = await ready();
  if (!db) return null;
  const { data } = await db
    .from('profiles')
    .select('lang')
    .eq('id', (await currentUserId())!)
    .single();
  return isLang(data?.lang) ? data.lang : null;
}

/* ── 이모지 캐릭터 · 닉네임 (민 2026-12-17) ──────────────
 * profiles.avatar_emoji 칸이 아직 서버에 없으면 (마이그레이션 전) 그 칸 없이 다시 읽고,
 * 고른 캐릭터는 이 기기에만 저장해 둬요. 칸이 생기면 다음 저장부터 서버로 가요. */
const EMOJI_KEY = 'avatarEmoji';
let emojiCol = true;
const noCol = (e: { message?: string } | null) => !!e && /avatar_emoji/.test(e.message ?? '');

async function profileRows(cols: string, filter: (q: any) => any): Promise<any[] | null> {
  const db = supabase;
  if (!db) return null;
  if (emojiCol) {
    const r = await filter(db.from('profiles').select(`${cols}, avatar_emoji`));
    if (!noCol(r.error)) return r.error ? null : ((Array.isArray(r.data) ? r.data : r.data ? [r.data] : []) as any[]);
    emojiCol = false;
  }
  const r = await filter(db.from('profiles').select(cols));
  return r.error ? null : ((Array.isArray(r.data) ? r.data : r.data ? [r.data] : []) as any[]);
}

/** 닉네임: 앞뒤 빈칸 빼고 20글자까지 */
export const NAME_MAX = 20;
export const cleanName = (v: string) => Array.from(v.replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX).join('');

export async function saveDisplayName(name: string) {
  const db = await ready();
  const n = cleanName(name);
  if (!db || !n) return;
  quiet(
    db
      .from('profiles')
      .update({ display_name: n })
      .eq('id', (await currentUserId())!),
    'name',
  );
}

/** 고른 캐릭터 (null = 첫 글자로 돌아가기) */
export async function saveAvatarEmoji(emoji: string | null) {
  await (emoji ? AsyncStorage.setItem(EMOJI_KEY, emoji) : AsyncStorage.removeItem(EMOJI_KEY)).catch(() => {});
  const db = await ready();
  if (!db || !emojiCol) return;
  const r = await db
    .from('profiles')
    .update({ avatar_emoji: emoji })
    .eq('id', (await currentUserId())!);
  if (noCol(r.error)) emojiCol = false;
  else if (r.error) console.warn('[sync] avatar:', r.error.message);
}

/** 로그인한 사람의 프로필: 이름 · 메일 · 계정에 저장된 취향 (민 2026-12-17 "내 정보랑 연동") */
export interface MyProfile {
  id: string;
  name: string | null;
  email: string | null;
  avatar: string | null;
  /** 고른 이모지 캐릭터 (없으면 이름 첫 글자) */
  emoji: string | null;
  taste: Json | null;
}
export async function loadProfile(): Promise<MyProfile | null> {
  const db = await ready();
  if (!db) return null;
  const { data: ses } = await db.auth.getSession();
  const u = ses.session?.user;
  if (!u) return null;
  const rows = await profileRows('display_name, avatar_url, taste', (q) => q.eq('id', u.id).maybeSingle());
  const data = rows?.[0] as { display_name?: string; avatar_url?: string; taste?: Json; avatar_emoji?: string } | undefined;
  const localEmoji = await AsyncStorage.getItem(EMOJI_KEY).catch(() => null);
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const email = u.email ?? str(meta.email);
  return {
    id: u.id,
    name:
      str(data?.display_name) ??
      str(meta.full_name) ??
      str(meta.name) ??
      str(meta.nickname) ??
      str(meta.preferred_username) ??
      (email ? email.split('@')[0] : null),
    email,
    avatar: str(data?.avatar_url) ?? str(meta.avatar_url) ?? str(meta.picture),
    emoji: emojiCol ? str(data?.avatar_emoji) : str(localEmoji),
    taste: data?.taste && typeof data.taste === 'object' && Object.keys(data.taste).length ? (data.taste as Json) : null,
  };
}

/** 계정에 저장된 여행이 하나라도 있는지 (로그인 뒤 지역 고르기를 건너뛸지 정할 때) */
export async function hasMyTrip(): Promise<boolean> {
  const db = await ready();
  if (!db) return false;
  const { data } = await db.from('trips').select('id').limit(1);
  return !!data?.length;
}

/* ── 여행 · 일정 ────────────────────────────────── */
export interface TripInput {
  title: string;
  regions: string[];
  start_date: string; // 2026-12-21
  end_date: string;
  trip_type?: 'all' | 'team' | 'sep';
  arrival?: Json | null;
  departure?: Json | null;
  hotel?: Json | null;
}
export interface ItemInput {
  day: number;
  position: number;
  start_min?: number | null;
  stay_min: number;
  fixed?: boolean;
  visibility?: 'shared' | 'private';
  team?: string | null;
  status?: 'upcoming' | 'current' | 'done' | 'skipped';
  leg?: Json | null;
  app_key?: string | null;
  detail: { kind: string; place_id?: string | null; name: Json; sub?: Json | null; note?: string | null };
}

/* ── 내 여행 통째로 저장 · 불러오기 (민 2026-12-16) ──
 * app_state = 앱이 그대로 복원하는 진행 상태, items = 친구 공유·함께 편집용 정리본.
 * 로그인 전·서버 없음이면 아무 일도 안 해요. 저장은 차례대로 하나씩 (겹치지 않게). */
let serverTrip: string | null = null;
let chain: Promise<void> = Promise.resolve();

export function forgetServerTrip() {
  serverTrip = null;
}

/** 이 기기에서 보낸 저장인지 알아보는 표시 (실시간으로 돌아온 내 저장은 무시) */
export const CLIENT_ID = Math.random().toString(36).slice(2, 10);

export const currentTripId = () => serverTrip;

export type LoadedTrip = { id: string; owner_id: string; app_state: Json | null };

/**
 * 불러올 여행: preferId(마지막으로 연 여행)가 있으면 그것, 없으면 내가 볼 수 있는 가장 최근 여행
 * (내가 만든 것 + 친구가 초대해 준 것. RLS 가 멤버인 여행만 돌려줘요)
 */
export async function loadMyTrip(preferId?: string | null): Promise<LoadedTrip | null> {
  const db = await ready();
  if (!db) return null;
  const pick = (q: any) => q.select('id, owner_id, app_state');
  let data: LoadedTrip | null = null;
  if (preferId) {
    const r = await pick(db.from('trips')).eq('id', preferId).maybeSingle();
    if (r.error && !r.data) {
      reportFailure();
      throw new Error(r.error.message); // 못 읽은 것과 "여행이 없다"를 구분해요 (오프라인이면 새 여행을 만들지 않게)
    }
    data = r.data ?? null;
  }
  if (!data) {
    const r = await pick(db.from('trips')).order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (r.error) {
      console.warn('[sync] load trip:', r.error.message);
      reportFailure();
      throw new Error(r.error.message);
    }
    data = r.data ?? null;
  }
  if (data) serverTrip = data.id;
  return data;
}

/**
 * 여행 지우기 (민 2026-12-17, 설정): 내가 만든 여행이면 통째로 지워요 (일정 · 멤버 · 초대 · 위치 공유는 서버가 같이 지움).
 * 이 여행에서 찍은 내 도장도 지워요. 장소 후기는 여행이 아니라 장소에 달린 글이라 남겨요.
 * 친구가 초대한 여행이면 나만 빠져요 (친구 일정은 그대로).
 */
export async function deleteOrLeaveTrip(tripId: string): Promise<'deleted' | 'left' | null> {
  const db = await ready();
  if (!db) return null;
  const uid = await currentUserId();
  if (!uid) return null;
  const { data: t } = await db.from('trips').select('owner_id').eq('id', tripId).maybeSingle();
  if (!t) return null;
  if (t.owner_id === uid) {
    await db.from('stamps').delete().eq('trip_id', tripId).eq('user_id', uid);
    const { error } = await db.from('trips').delete().eq('id', tripId);
    if (error) return void console.warn('[sync] delete trip:', error.message), null;
    if (serverTrip === tripId) serverTrip = null;
    return 'deleted';
  }
  const { error } = await db.from('trip_members').delete().eq('trip_id', tripId).eq('user_id', uid);
  if (error) return void console.warn('[sync] leave trip:', error.message), null;
  if (serverTrip === tripId) serverTrip = null;
  return 'left';
}

/** 함께 여행하는 사람들 (나 포함). 이름은 프로필에서 */
export type Member = {
  id: string;
  role: 'owner' | 'editor' | 'viewer';
  name: string | null;
  avatar: string | null;
  /** 고른 이모지 캐릭터 */
  emoji: string | null;
  me: boolean;
};
export async function tripMembers(tripId: string): Promise<Member[]> {
  const db = await ready();
  if (!db) return [];
  const uid = await currentUserId();
  const { data: ms } = await db.from('trip_members').select('user_id, role').eq('trip_id', tripId);
  if (!ms?.length) return [];
  const ps = await profileRows('id, display_name, avatar_url', (q) =>
    q.in(
      'id',
      ms.map((m) => m.user_id),
    ),
  );
  const by = new Map(
    (ps ?? []).map((p: { id: string; display_name: string | null; avatar_url: string | null; avatar_emoji?: string | null }) => [
      p.id,
      p,
    ]),
  );
  return ms.map((m) => ({
    id: m.user_id,
    role: m.role,
    name: by.get(m.user_id)?.display_name ?? null,
    avatar: by.get(m.user_id)?.avatar_url ?? null,
    emoji: by.get(m.user_id)?.avatar_emoji ?? null,
    me: m.user_id === uid,
  }));
}

/** 같은 여행의 다른 사람이 일정을 바꾸면 onState, 사람이 들어오거나 나가면 onMembers */
export function watchTrip(tripId: string, on: { onState: (s: Json) => void; onMembers: () => void }): () => void {
  if (!supabase) return () => {};
  const ch: RealtimeChannel = supabase
    .channel(`trip-live:${tripId}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` }, (p) => {
      const st = (p.new as { app_state?: Json | null })?.app_state;
      if (st && st._client !== CLIENT_ID) on.onState(st);
    })
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'trip_members', filter: `trip_id=eq.${tripId}` },
      () => on.onMembers(),
    )
    .subscribe();
  return () => {
    supabase!.removeChannel(ch);
  };
}

/** true = 서버에 저장됨 · false = 실패 (나중에 다시 보내야 함) · null = 서버를 안 쓰는 중 (로그인 전) */
export function saveMyTrip(meta: TripInput, appState: Json, items: ItemInput[]): Promise<boolean | null> {
  const p = chain.then(() => doSave(meta, appState, items)).catch((e) => {
    console.warn('[sync] save trip:', e);
    reportFailure();
    return false as boolean | null;
  });
  chain = p.then(() => {});
  return p;
}

async function doSave(meta: TripInput, state: Json, items: ItemInput[]): Promise<boolean | null> {
  const db = await ready();
  if (!db) return null;
  const appState = { ...state, _client: CLIENT_ID };
  if (!serverTrip) {
    const { data, error } = await db
      .from('trips')
      .insert({ ...meta, app_state: appState })
      .select('id')
      .single();
    if (error || !data) return console.warn('[sync] new trip:', error?.message), reportFailure(), false;
    serverTrip = data.id;
  } else {
    // 제목 · 날짜도 같이 바꿔요 (처음 만든 대구 샘플 제목이 그대로 남지 않게)
    const { error } = await db
      .from('trips')
      .update({ title: meta.title, start_date: meta.start_date, end_date: meta.end_date, app_state: appState })
      .eq('id', serverTrip);
    if (error) return console.warn('[sync] trip state:', error.message), reportFailure(), false;
  }
  const tripId = serverTrip!;
  // 일정 정리본은 통째로 바꿔요 (나만 일정은 친구 것까지 지우지 않게 RLS 가 막아 줘요)
  await db.from('items').delete().eq('trip_id', tripId);
  if (!items.length) return true;
  const { data: rows, error } = await db
    .from('items')
    .insert(items.map(({ detail, ...row }) => ({ ...row, trip_id: tripId })))
    .select('id, day, app_key');
  if (error || !rows) return console.warn('[sync] items:', error?.message), reportFailure(), false;
  const idOf = new Map(rows.map((r) => [`${r.day}-${r.app_key}`, r.id as string]));
  const details = items
    .map((it) => ({ ...it.detail, item_id: idOf.get(`${it.day}-${it.app_key}`) }))
    .filter((d) => d.item_id);
  quiet(db.from('item_details').insert(details), 'item details');
  return true;
}

/** 새 여행을 통째로 올려요. 돌려주는 값 = 서버 trip id (없으면 null) */
export async function uploadTrip(trip: TripInput, items: ItemInput[]): Promise<string | null> {
  const db = await ready();
  if (!db) return null;
  const { data, error } = await db.from('trips').insert(trip).select('id').single();
  if (error || !data) return null;
  for (const it of items) await addItem(data.id, it);
  return data.id;
}

export async function addItem(tripId: string, it: ItemInput): Promise<string | null> {
  const db = await ready();
  if (!db) return null;
  const { detail, ...row } = it;
  const { data, error } = await db
    .from('items')
    .insert({ ...row, trip_id: tripId })
    .select('id')
    .single();
  if (error || !data) return null;
  quiet(db.from('item_details').insert({ ...detail, item_id: data.id }), 'item detail');
  return data.id;
}

export async function updateItem(itemId: string, patch: Partial<Omit<ItemInput, 'detail'>>) {
  const db = await ready();
  if (!db) return;
  quiet(db.from('items').update(patch).eq('id', itemId), 'item');
}

export async function removeItem(itemId: string) {
  const db = await ready();
  if (!db) return;
  quiet(db.from('items').delete().eq('id', itemId), 'remove item');
}

/** 함께 편집: 일정·멤버·위치가 바뀌면 onChange 가 불려요. 끝나면 돌려준 함수로 끊어요 */
export function subscribeTrip(tripId: string, onChange: (table: string, payload: unknown) => void): () => void {
  if (!supabase) return () => {};
  const ch: RealtimeChannel = supabase.channel(`trip:${tripId}`);
  for (const table of ['items', 'item_details', 'trip_members', 'location_shares', 'trips'])
    ch.on(
      'postgres_changes',
      { event: '*', schema: 'public', table, filter: table === 'trips' ? `id=eq.${tripId}` : undefined },
      (p) => onChange(table, p),
    );
  ch.subscribe();
  return () => {
    supabase!.removeChannel(ch);
  };
}

/* ── 공유 · 초대 ────────────────────────────────── */
/** 초대 링크용 토큰. 링크 = https://…/join/<token> 또는 michikusa://join/<token> */
export async function createInvite(role: 'editor' | 'viewer' = 'editor', tripId?: string): Promise<string | null> {
  const db = await ready();
  if (!db) return null;
  await chain; // 막 로그인했으면 첫 저장(여행 만들기)이 끝날 때까지
  const id = tripId ?? serverTrip;
  if (!id) return null;
  const { data, error } = await db
    .from('trip_invites')
    .insert({ trip_id: id, role, created_by: await currentUserId() })
    .select('token')
    .single();
  if (error) console.warn('[sync] invite:', error.message);
  return data?.token ?? null;
}

export async function joinTrip(token: string): Promise<string | null> {
  const db = await ready();
  if (!db) return null;
  const { data, error } = await db.rpc('join_trip', { invite: token });
  if (error) {
    console.warn('[sync] join:', error.message);
    return null;
  }
  serverTrip = data as string;
  return serverTrip;
}

/* ── 위치 공유 (기본 꺼짐, 여행 끝나면 서버가 자동으로 끔) ── */
export async function shareLocation(
  tripId: string,
  on: boolean,
  pos?: { lat: number; lng: number },
  precision: 'near' | 'exact' = 'near',
) {
  const db = await ready();
  if (!db) return;
  quiet(
    db.from('location_shares').upsert({
      trip_id: tripId,
      user_id: (await currentUserId())!,
      enabled: on,
      precision,
      lat: on ? (pos?.lat ?? null) : null,
      lng: on ? (pos?.lng ?? null) : null,
    }),
    'location',
  );
}

/* ── 도장 · 후기 ────────────────────────────────── */
export async function addStamp(s: {
  kind: string;
  trip_id?: string | null;
  item_id?: string | null;
  place_id?: string | null;
  gps_verified?: boolean;
}) {
  const db = await ready();
  if (!db) return;
  quiet(db.from('stamps').insert({ trip_id: serverTrip, ...s }), 'stamp');
}

/** 도장을 찍었거나 지금 머무는 장소에만 쓸 수 있어요 (서버 규칙 can_review). 같은 장소는 고치기(upsert) */
export async function addReview(r: {
  place_id: string;
  stars: number;
  body?: string;
  lang?: string;
  photos?: string[];
}) {
  const db = await ready();
  if (!db) return false;
  const { error } = await db.from('reviews').upsert(r, { onConflict: 'user_id,place_id' });
  if (error) console.warn('[sync] review', error.message);
  return !error;
}

const PHOTO_BUCKET = 'review-photos';
const isRemote = (u: string) => /^https?:\/\//.test(u);

/** 후기 사진 올리기: 이 기기 사진(file:/blob:/data:)만 올리고 이미 올린 주소는 그대로. 실패한 사진은 빠져요 */
export async function uploadReviewPhotos(place_id: string, uris: string[]): Promise<string[] | null> {
  const db = await ready();
  const uid = db ? await currentUserId() : null;
  if (!db || !uid) return null;
  const out: string[] = [];
  for (let n = 0; n < uris.length; n++) {
    const u = uris[n];
    if (isRemote(u)) {
      out.push(u);
      continue;
    }
    try {
      const res = await fetch(u);
      const type = res.headers.get('content-type') || 'image/jpeg';
      const body = await res.arrayBuffer();
      const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : type.includes('hei') ? 'heic' : 'jpg';
      const path = `${uid}/${place_id}/${Date.now()}-${n}.${ext}`;
      const { error } = await db.storage.from(PHOTO_BUCKET).upload(path, body, { contentType: type, upsert: false });
      if (error) throw error;
      out.push(db.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl);
    } catch (e) {
      console.warn('[sync] photo upload', (e as Error)?.message);
    }
  }
  return out;
}

/** 후기에서 빠진 사진은 저장소에서도 지워요 (본인 폴더만) */
export async function deleteReviewPhotos(urls: string[]) {
  const db = await ready();
  if (!db) return;
  const mark = `/object/public/${PHOTO_BUCKET}/`;
  const paths = urls.filter((u) => u.includes(mark)).map((u) => decodeURIComponent(u.split(mark)[1]));
  if (paths.length) quiet(db.storage.from(PHOTO_BUCKET).remove(paths), 'photo delete');
}

export async function removeReview(place_id: string) {
  const db = await ready();
  if (!db) return;
  const uid = await currentUserId();
  if (!uid) return;
  quiet(db.from('reviews').delete().eq('user_id', uid).eq('place_id', place_id), 'review delete');
}

/* ── 푸시 토큰 ──────────────────────────────────── */
export async function savePushToken(token: string, platform: string) {
  const db = await ready();
  if (!db) return;
  quiet(db.from('push_tokens').upsert({ user_id: (await currentUserId())!, token, platform }), 'push token');
}
