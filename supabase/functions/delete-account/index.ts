/**
 * 계정 탈퇴 (민 2026-12-17 "계정탈퇴버튼 진행"). 앱 설정 → 계정 탈퇴에서 불러요.
 * 로그인한 본인만 지울 수 있어요 (요청의 로그인 토큰으로 사람을 정해요. 몸통의 id 는 믿지 않아요).
 *
 * 순서
 *  1. Apple 연결 끊기: 앱이 보낸 일회용 코드(apple_code)로 Apple 토큰을 받아 바로 취소해요.
 *     (애플 심사 규칙: Sign in with Apple 계정을 지우면 토큰을 취소해야 해요)
 *     비밀: APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY(.p8 내용), APPLE_CLIENT_ID(앱 번들 ID)
 *  2. 카카오 연결 끊기: 카카오로도 로그인한 계정이면 카카오 어드민 키로 연결을 끊어요 (KAKAO_ADMIN_KEY).
 *  3. 함께 쓰는 여행: 내가 만든 여행에 다른 멤버가 있으면 가장 먼저 들어온 멤버에게 넘겨요 (여행이 친구에게 남아요).
 *     혼자 쓰던 여행은 아래 5번에서 함께 지워져요.
 *  4. 후기 사진: review-photos 버킷의 내 폴더({user id}/...)를 지워요.
 *  5. 계정 지우기: auth 사용자 삭제 → 연결된 표가 함께 지워져요 (profiles, trips, 멤버, 도장, 후기, 위치 공유, 푸시 토큰 등).
 *     함께 쓰는 일정에 내가 넣은 항목은 작성자 없이 남고, 탈퇴 기록(user_exits)에는 시각과 로그인 방식만 남아요 (기존 트리거).
 * 1·2번이 실패해도 계정은 지워요 (실패는 로그에만 남겨요). 비밀이 없으면 그 단계는 건너뛰어요.
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SignJWT, importPKCS8 } from 'npm:jose@5';

import { cors, json, requireUser } from '../_shared/http.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

async function appleClientSecret(): Promise<string | null> {
  const team = env('APPLE_TEAM_ID');
  const kid = env('APPLE_KEY_ID');
  const pem = env('APPLE_PRIVATE_KEY').replace(/\\n/g, '\n');
  const sub = env('APPLE_CLIENT_ID');
  if (!team || !kid || !pem || !sub) return null;
  const key = await importPKCS8(pem, 'ES256');
  return await new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid })
    .setIssuer(team)
    .setIssuedAt()
    .setExpirationTime('5m')
    .setAudience('https://appleid.apple.com')
    .setSubject(sub)
    .sign(key);
}

async function revokeApple(code: string) {
  const secret = await appleClientSecret();
  if (!secret) return 'apple: not configured';
  const client_id = env('APPLE_CLIENT_ID');
  const form = (o: Record<string, string>) => new URLSearchParams(o);
  const t = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form({
      client_id,
      client_secret: secret,
      code,
      grant_type: 'authorization_code',
    }),
  });
  const tj = await t.json().catch(() => ({}));
  const token = tj.refresh_token ?? tj.access_token;
  if (!token) return `apple: token ${t.status}`;
  const r = await fetch('https://appleid.apple.com/auth/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form({
      client_id,
      client_secret: secret,
      token,
      token_type_hint: tj.refresh_token ? 'refresh_token' : 'access_token',
    }),
  });
  return r.ok ? 'apple: revoked' : `apple: revoke ${r.status}`;
}

async function unlinkKakao(kakaoId: string) {
  const key = env('KAKAO_ADMIN_KEY');
  if (!key) return 'kakao: not configured';
  const r = await fetch('https://kapi.kakao.com/v1/user/unlink', {
    method: 'POST',
    headers: {
      Authorization: `KakaoAK ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      target_id_type: 'user_id',
      target_id: kakaoId,
    }),
  });
  return r.ok ? 'kakao: unlinked' : `kakao: ${r.status}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await requireUser(req);
    if (!user) return json({ ok: false, error: 'login required' }, 401);
    const body = await req.json().catch(() => ({}));
    const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
    const uid = user.id;
    const log: string[] = [];

    // 1·2. 로그인 회사 연결 끊기
    const ids = user.identities ?? [];
    if (typeof body?.apple_code === 'string' && ids.some((i) => i.provider === 'apple')) {
      log.push(await revokeApple(body.apple_code).catch((e) => `apple: ${e}`));
    }
    const kakao = ids.find((i) => i.provider === 'kakao');
    if (kakao)
      log.push(await unlinkKakao(String(kakao.id ?? kakao.identity_data?.sub ?? '')).catch((e) => `kakao: ${e}`));

    // 3. 내가 만든 여행 중 다른 멤버가 있는 것은 넘기기
    const { data: owned } = await db.from('trips').select('id').eq('owner_id', uid);
    for (const t of owned ?? []) {
      const { data: next } = await db
        .from('trip_members')
        .select('user_id')
        .eq('trip_id', t.id)
        .neq('user_id', uid)
        .order('joined_at', { ascending: true })
        .limit(1);
      const heir = next?.[0]?.user_id;
      if (!heir) continue;
      await db.from('trips').update({ owner_id: heir }).eq('id', t.id);
      await db.from('trip_members').update({ role: 'owner' }).eq('trip_id', t.id).eq('user_id', heir);
      log.push('trip handed over');
    }

    // 4. 후기 사진: {user id}/{장소 id}/{파일} 이라 폴더를 한 단계 더 들어가요
    const bucket = db.storage.from('review-photos');
    const paths: string[] = [];
    const { data: top } = await bucket.list(uid, { limit: 1000 });
    for (const f of top ?? []) {
      if (f.id) paths.push(`${uid}/${f.name}`);
      else {
        const { data: inner } = await bucket.list(`${uid}/${f.name}`, {
          limit: 1000,
        });
        for (const g of inner ?? []) if (g.id) paths.push(`${uid}/${f.name}/${g.name}`);
      }
    }
    if (paths.length) {
      await bucket.remove(paths);
      log.push(`photos: ${paths.length}`);
    }

    // 5. 계정 지우기 (연결된 표는 함께 지워져요)
    const { error } = await db.auth.admin.deleteUser(uid);
    console.log('delete-account:', error ? `error ${error.message}` : 'deleted', log.join(', '));
    if (error) return json({ ok: false, error: error.message }, 500);
    return json({ ok: true });
  } catch (e) {
    console.error('delete-account:', e);
    return json({ ok: false, error: String((e as Error)?.message ?? e) }, 500);
  }
});
