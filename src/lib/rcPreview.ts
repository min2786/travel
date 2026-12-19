/**
 * 관리자 사이트 "미리 실행" (민 2026-12-16): 관리자가 업데이트 게시 전에, 게시 전 값을 넣은 실제 앱을 폰 모양 창에서 눌러 봐요.
 *
 * - 웹앱을 관리자 사이트 안의 창(iframe)으로 `?rcpreview=1` 을 붙여 열 때만 켜져요.
 * - 값은 서버를 거치지 않고, 관리자 페이지가 이 창에 직접 건네줘요(postMessage). 그래서 게시 전 값은 관리자 브라우저 밖으로 안 나가요.
 * - 관리자 사이트(travel-admin)에서 온 메시지만 받아요. 다른 곳에서 띄우면 아무 값도 안 받고 평소 앱처럼 기본값만 보여요.
 * - 미리 실행 중에는 게시본을 받거나 저장하지 않고, 서버 기록도 안 남겨요.
 */
import { Platform } from 'react-native';

const ADMIN_ORIGIN =
  /^https:\/\/([a-z0-9-]+-)?travel-admin\.min-d85\.workers\.dev$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/** 앱이 처음 열릴 때 한 번만 봐요 (주소가 바뀌어도 그대로) */
export const PREVIEW =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  window.parent !== window &&
  /[?&]rcpreview=1(&|$)/.test(window.location.search);

export const isAdminOrigin = (o: string) => ADMIN_ORIGIN.test(o);

let adminOrigin = '';

export type PreviewMsg = { values?: unknown; lang?: unknown };

/** 관리자 창이 보내는 값을 받아요. 준비되면 관리자 창에 알려요. 반환값은 듣기를 그만두는 함수 */
export function listenPreview(cb: (m: PreviewMsg) => void): () => void {
  if (!PREVIEW) return () => {};
  const on = (e: MessageEvent) => {
    if (e.source !== window.parent || !isAdminOrigin(e.origin)) return;
    const d = e.data as { type?: unknown } & PreviewMsg;
    if (!d || typeof d !== 'object' || d.type !== 'rc-preview') return;
    adminOrigin = e.origin;
    cb(d);
  };
  window.addEventListener('message', on);
  // 준비 알림에는 아무 정보도 없어서, 받는 곳을 가리지 않아도 돼요
  window.parent.postMessage({ type: 'rc-preview-ready' }, '*');
  return () => window.removeEventListener('message', on);
}

/** 관리자 창에 결과를 알려요 (값 검사 실패 · 화면 오류). 값을 보내 준 관리자 사이트에만 보내요 */
export function tellAdmin(msg: Record<string, unknown>) {
  if (!PREVIEW || !adminOrigin) return;
  window.parent.postMessage({ type: 'rc-preview-result', ...msg }, adminOrigin);
}
