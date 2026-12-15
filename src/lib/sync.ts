/**
 * 서버 저장 · 같이 편집 연결층.
 *
 * 모든 함수는 Supabase 키가 없거나 로그인 전이면 조용히 아무것도 안 해요 (데모 그대로).
 * 화면은 기다리지 않아요: 저장은 "보내고 잊기", 실패해도 앱은 계속 돌아가요.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { currentUserId } from './auth';

type Json = Record<string, unknown>;

async function ready() {
  return supabase && (await currentUserId()) ? supabase : null;
}

function quiet<T>(p: PromiseLike<{ error: { message: string } | null } & T>, what: string) {
  Promise.resolve(p).then((r) => r.error && console.warn(`[sync] ${what}:`, r.error.message));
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

export async function saveLang(lang: 'ja' | 'ko' | 'en') {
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
export async function loadLang(): Promise<'ja' | 'ko' | 'en' | null> {
  const db = await ready();
  if (!db) return null;
  const { data } = await db
    .from('profiles')
    .select('lang')
    .eq('id', (await currentUserId())!)
    .single();
  return data?.lang ?? null;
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

/** 내가 만든 가장 최근 여행 (없으면 null) */
export async function loadMyTrip(): Promise<{ id: string; app_state: Json | null } | null> {
  const db = await ready();
  if (!db) return null;
  const uid = await currentUserId();
  const { data, error } = await db
    .from('trips')
    .select('id, app_state')
    .eq('owner_id', uid!)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) console.warn('[sync] load trip:', error.message);
  if (data) serverTrip = data.id;
  return data ?? null;
}

export function saveMyTrip(meta: TripInput, appState: Json, items: ItemInput[]) {
  chain = chain.then(() => doSave(meta, appState, items)).catch((e) => console.warn('[sync] save trip:', e));
  return chain;
}

async function doSave(meta: TripInput, appState: Json, items: ItemInput[]) {
  const db = await ready();
  if (!db) return;
  if (!serverTrip) {
    const { data, error } = await db
      .from('trips')
      .insert({ ...meta, app_state: appState })
      .select('id')
      .single();
    if (error || !data) return void console.warn('[sync] new trip:', error?.message);
    serverTrip = data.id;
  } else {
    const { error } = await db.from('trips').update({ app_state: appState }).eq('id', serverTrip);
    if (error) return void console.warn('[sync] trip state:', error.message);
  }
  const tripId = serverTrip!;
  // 일정 정리본은 통째로 바꿔요 (나만 일정은 친구 것까지 지우지 않게 RLS 가 막아 줘요)
  await db.from('items').delete().eq('trip_id', tripId);
  if (!items.length) return;
  const { data: rows, error } = await db
    .from('items')
    .insert(items.map(({ detail, ...row }) => ({ ...row, trip_id: tripId })))
    .select('id, day, app_key');
  if (error || !rows) return void console.warn('[sync] items:', error?.message);
  const idOf = new Map(rows.map((r) => [`${r.day}-${r.app_key}`, r.id as string]));
  const details = items
    .map((it) => ({ ...it.detail, item_id: idOf.get(`${it.day}-${it.app_key}`) }))
    .filter((d) => d.item_id);
  quiet(db.from('item_details').insert(details), 'item details');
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
export async function createInvite(tripId: string, role: 'editor' | 'viewer' = 'editor'): Promise<string | null> {
  const db = await ready();
  if (!db) return null;
  const { data } = await db.from('trip_invites').insert({ trip_id: tripId, role }).select('token').single();
  return data?.token ?? null;
}

export async function joinTrip(token: string): Promise<string | null> {
  const db = await ready();
  if (!db) return null;
  const { data, error } = await db.rpc('join_trip', { invite: token });
  return error ? null : (data as string);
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
export async function addReview(r: { place_id: string; stars: number; body?: string; lang?: string }) {
  const db = await ready();
  if (!db) return;
  quiet(db.from('reviews').upsert(r, { onConflict: 'user_id,place_id' }), 'review');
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
