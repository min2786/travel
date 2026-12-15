// 시뮬레이터의 손그림 아바타·브랜드 타일을 그대로 옮김 (실제 출시 때는 각 회사 공식 에셋으로 교체)
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

const FACE_SVG: [string, string][] = [
  [
    '#ffd6c9',
    '<path d="M5 24c.6-3.6 3.4-5.6 7-5.6s6.4 2 7 5.6z" fill="#e0623f"/><circle cx="12" cy="12.6" r="5" fill="#f6d3b3"/><path d="M7 12c0-3.6 2.2-5.4 5-5.4s5 1.8 5 5.4c-1-1.6-2.6-2.4-5-2.4s-4 .8-5 2.4z" fill="#3a2a22"/><circle cx="10" cy="13" r=".9" fill="#2b2220"/><circle cx="14" cy="13" r=".9" fill="#2b2220"/><path d="M10.6 15.6q1.4 1 2.8 0" stroke="#b5574a" stroke-width=".8" fill="none" stroke-linecap="round"/>',
  ],
  [
    '#cdeee8',
    '<path d="M5 24c.6-3.6 3.4-5.6 7-5.6s6.4 2 7 5.6z" fill="#2f8f8a"/><circle cx="12" cy="12.6" r="5" fill="#e9b48e"/><path d="M6.6 14.8c-.6-5 1.6-8.4 5.4-8.4s6 3.4 5.4 8.4l-1.4-.2c.2-2.4-.4-4.2-1.6-4.8-1.4 1-3.6 1.4-5.6 1.2-.6.8-.9 2-.8 3.6z" fill="#7a4b2a"/><circle cx="10" cy="13" r=".9" fill="#2b2220"/><circle cx="14" cy="13" r=".9" fill="#2b2220"/><path d="M10.6 15.6q1.4 1 2.8 0" stroke="#b5574a" stroke-width=".8" fill="none" stroke-linecap="round"/>',
  ],
  [
    '#e4dbf5',
    '<path d="M5 24c.6-3.6 3.4-5.6 7-5.6s6.4 2 7 5.6z" fill="#6d5bb8"/><circle cx="12" cy="12.6" r="5" fill="#f3c7a0"/><circle cx="12" cy="5.6" r="2.2" fill="#1f1b1a"/><path d="M7 12.4c0-3.8 2.2-5.6 5-5.6s5 1.8 5 5.6c-1.2-1.8-3-2.6-5-2.6s-3.8.8-5 2.6z" fill="#1f1b1a"/><circle cx="10" cy="13" r=".9" fill="#2b2220"/><circle cx="14" cy="13" r=".9" fill="#2b2220"/><path d="M10.6 15.6q1.4 1 2.8 0" stroke="#b5574a" stroke-width=".8" fill="none" stroke-linecap="round"/>',
  ],
  [
    '#fde9b0',
    '<path d="M5 24c.6-3.6 3.4-5.6 7-5.6s6.4 2 7 5.6z" fill="#f2b632"/><circle cx="12" cy="12.6" r="5" fill="#d99c74"/><path d="M7 11.6c0-3.4 2.2-5 5-5s5 1.6 5 5c-1.4-1.2-3-1.8-5-1.8s-3.6.6-5 1.8z" fill="#5a3c28"/><g stroke="#2b2220" stroke-width=".7" fill="none"><circle cx="10" cy="13" r="1.6"/><circle cx="14" cy="13" r="1.6"/><path d="M11.6 13h.8"/></g><path d="M10.6 15.6q1.4 1 2.8 0" stroke="#b5574a" stroke-width=".8" fill="none" stroke-linecap="round"/>/>',
  ],
  [
    '#d3e5f7',
    '<path d="M5 24c.6-3.6 3.4-5.6 7-5.6s6.4 2 7 5.6z" fill="#2f6f9f"/><circle cx="12" cy="12.6" r="5" fill="#f8dcc2"/><path d="M6.6 11.4c.2-3.4 2.4-5 5.4-5s5.2 1.6 5.4 5z" fill="#2b2b33"/><path d="M15.6 11.2h3.2" stroke="#2b2b33" stroke-width="1.4" stroke-linecap="round"/><circle cx="10" cy="13" r=".9" fill="#2b2220"/><circle cx="14" cy="13" r=".9" fill="#2b2220"/><path d="M10.6 15.6q1.4 1 2.8 0" stroke="#b5574a" stroke-width=".8" fill="none" stroke-linecap="round"/>',
  ],
  [
    '#fbd3e3',
    '<path d="M5 24c.6-3.6 3.4-5.6 7-5.6s6.4 2 7 5.6z" fill="#e07aa0"/><circle cx="12" cy="12.6" r="5" fill="#eab38b"/><path d="M6.2 18c-1-6.4 1.4-11.4 5.8-11.4s6.8 5 5.8 11.4l-1.6-.6c.4-3 .2-5.6-1.4-7.2-1.6 1-4.6 1.4-7 1.2-.8 1.6-.8 3.6-.4 6z" fill="#a0623a"/><circle cx="10" cy="13" r=".9" fill="#2b2220"/><circle cx="14" cy="13" r=".9" fill="#2b2220"/><path d="M10.6 15.6q1.4 1 2.8 0" stroke="#b5574a" stroke-width=".8" fill="none" stroke-linecap="round"/>',
  ],
];

export const FACE_COUNT = FACE_SVG.length;

export function Face({ i, size = 28 }: { i: number; size?: number }) {
  const [bg, inner] = FACE_SVG[i % FACE_SVG.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, overflow: 'hidden' }}>
      <SvgXml xml={`<svg viewBox="0 0 24 24">${inner}</svg>`} width={size} height={size} />
    </View>
  );
}

const TILES: { svg: string; bg: string[]; size: number }[] = [
  {
    svg: '<svg width="32" height="32" viewBox="0 0 24 24"><path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.6 1.1-.5 6-3.5 8.2-6 1.5-1.7 2.2-3.3 2.2-5C22 6.6 17.5 3 12 3z" fill="#fff"/><text x="12" y="12.9" text-anchor="middle" font-size="5.4" font-weight="900" fill="#06c755" font-family="Arial,Helvetica,sans-serif">LINE</text></svg>',
    bg: ['#06c755'],
    size: 32,
  },
  {
    svg: '<svg width="32" height="32" viewBox="0 0 24 24"><path d="M12 4C6.8 4 2.8 7.4 2.8 11.5c0 2.3 1.2 4.3 3.2 5.7-.2 1.3-.9 2.5-1.8 3.3 1.8 0 3.5-.6 4.8-1.6 1 .3 2 .4 3 .4 5.2 0 9.2-3.4 9.2-7.6S17.2 4 12 4z" fill="#fff"/></svg>',
    bg: ['#5bf675', '#0cbd2a'],
    size: 32,
  },
  {
    svg: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6l8.5 7 8.5-7"/></svg>',
    bg: ['#1e9bff', '#1658e6'],
    size: 32,
  },
  {
    svg: '<svg width="32" height="32" viewBox="0 0 24 24"><path d="M12 4C6.8 4 2.6 7.3 2.6 11.4c0 2.6 1.7 4.9 4.3 6.2l-1 3.6c-.1.3.3.6.5.4l4.3-2.8c.4 0 .9.1 1.3.1 5.2 0 9.4-3.3 9.4-7.4S17.2 4 12 4z" fill="#3c1e1e"/><text x="12" y="13.4" text-anchor="middle" font-size="5" font-weight="900" fill="#fee500" font-family="Arial,Helvetica,sans-serif">TALK</text></svg>',
    bg: ['#fee500'],
    size: 32,
  },
  {
    svg: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1"/><path d="M14 10a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1"/></svg>',
    bg: ['#5b6876'],
    size: 21,
  },
];

/** 0 LINE · 1 메시지 · 2 메일 · 3 카카오톡 · 4 링크 복사 */
export function BrandTile({ i, size = 52, radius = 14 }: { i: number; size?: number; radius?: number }) {
  const t = TILES[i];
  const k = size / 52;
  const inner = <SvgXml xml={t.svg} width={t.size * k} height={t.size * k} />;
  const box = {
    width: size,
    height: size,
    borderRadius: radius,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  if (t.bg.length > 1)
    return (
      <LinearGradient colors={t.bg as [string, string]} style={box}>
        {inner}
      </LinearGradient>
    );
  return <View style={[box, { backgroundColor: t.bg[0] }]}>{inner}</View>;
}

/** LINE 말풍선 로고만 (흰색) */
export function LineLogo({ size = 32 }: { size?: number }) {
  return <SvgXml xml={TILES[0].svg} width={size} height={size} />;
}

const LINE_BUBBLE =
  '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.6 1.1-.5 6-3.5 8.2-6 1.5-1.7 2.2-3.3 2.2-5C22 6.6 17.5 3 12 3z" fill="#fff"/><text x="12" y="12.9" text-anchor="middle" font-size="5.4" font-weight="900" fill="#06c755" font-family="Arial,Helvetica,sans-serif">LINE</text></svg>';

/** 초록 버튼 위에 얹는 흰 말풍선 LINE 로고 */
export function LineBubble({ size = 20 }: { size?: number }) {
  return <SvgXml xml={LINE_BUBBLE} width={size} height={size} />;
}

const QR_SVG =
  '<svg width="62" height="62" viewBox="0 0 7 7" shape-rendering="crispEdges"><path fill="#1f2d3d" d="M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0zM4 4h1v1H4zM5 5h1v1H5zM6 4h1v1H6zM4 6h1v1H4zM6 6h1v1H6z"/><path fill="#fff" d="M1 1h1v1H1zM5 1h1v1H5zM1 5h1v1H1z"/></svg>';

export function QrMark({ size = 62 }: { size?: number }) {
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 6, padding: 4 }}>
      <SvgXml xml={QR_SVG} width={size - 8} height={size - 8} />
    </View>
  );
}

/** 로그인 버튼 로고 (시뮬레이터 손그림 그대로; 출시 전 공식 에셋으로 교체) */
const LOGIN_SVG: Record<string, string> = {
  // 카카오 로그인 심볼 (가이드: 검은 말풍선). 출시 전 카카오 디벨로퍼스 공식 버튼 리소스로 교체
  Kakao:
    '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 3.5C6.75 3.5 2.5 6.86 2.5 11c0 2.66 1.75 5 4.4 6.33l-.9 3.32c-.08.3.26.54.52.36l3.96-2.62c.5.06 1 .1 1.52.1 5.25 0 9.5-3.36 9.5-7.49S17.25 3.5 12 3.5z" fill="#000"/></svg>',
  LINE: '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.6 1.1-.5 6-3.5 8.2-6 1.5-1.7 2.2-3.3 2.2-5C22 6.6 17.5 3 12 3z" fill="#fff"/><text x="12" y="12.9" text-anchor="middle" font-size="5.4" font-weight="900" fill="#06c755" font-family="Arial,Helvetica,sans-serif">LINE</text></svg>',
  Apple:
    '<svg width="20" height="20" viewBox="0 0 24 24"><path fill="#fff" d="M16.37 12.6c-.02-2.3 1.88-3.4 1.97-3.46-1.07-1.57-2.74-1.78-3.33-1.8-1.42-.14-2.77.83-3.49.83-.72 0-1.83-.81-3.01-.79-1.55.02-2.98.9-3.78 2.29-1.61 2.8-.41 6.94 1.16 9.21.77 1.11 1.68 2.36 2.88 2.31 1.16-.05 1.59-.75 2.99-.75 1.4 0 1.79.75 3.01.72 1.24-.02 2.03-1.13 2.79-2.25.88-1.29 1.24-2.54 1.26-2.6-.03-.01-2.42-.93-2.45-3.71zM14.08 5.85c.64-.77 1.07-1.85.95-2.92-.92.04-2.03.61-2.69 1.38-.59.68-1.11 1.77-.97 2.82 1.02.08 2.07-.52 2.71-1.28z"/></svg>',
  Google:
    '<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  mail: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#1f2d3d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6l8.5 7 8.5-7"/></svg>',
};
export function LoginLogo({ p }: { p: string }) {
  const svg = LOGIN_SVG[p];
  if (!svg) return null;
  const w = Number(/width="([\d.]+)"/.exec(svg)?.[1] ?? 22);
  const h = Number(/height="([\d.]+)"/.exec(svg)?.[1] ?? 22);
  return <SvgXml xml={svg} width={w} height={h} />;
}

/** 타이틀바 들르기 아이콘 (시안 F: 선 두께 2.8, 2026-12-15) */
export function YoriIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <SvgXml
      width={size}
      height={size}
      xml={`<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11V3" stroke-dasharray="2 3"/><path d="M7 21v-6c0-4 3-7 7-7h1"/><circle cx="18" cy="8" r="2.7"/></svg>`}
    />
  );
}
