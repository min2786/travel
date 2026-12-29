/**
 * 친구에게 공유: LINE 보내기 + 일정표 PDF 만들어 보내기 + 그 밖의 앱.
 * 받는 사람은 앱이 없어도 글·링크·PDF로 볼 수 있어요 (공유 = 설치 유도).
 */
import * as Linking from 'expo-linking';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

export type PdfRow = { day: number; date: string; time: string; name: string; note?: string };

/** 초대 링크. 서버 초대 토큰이 있으면 그걸로, 없으면(데모) 앱 열기 링크만 */
export const inviteLink = (token?: string | null) => Linking.createURL(token ? `join/${token}` : '');

/** LINE 공유 화면 열기 (LINE 공식 URL 스킴, 앱이 없으면 웹 LINE) */
export const lineShareUrl = (text: string) => `https://line.me/R/share?text=${encodeURIComponent(text)}`;

/** 웹: 누른 순간 빈 창을 먼저 열어 둬요 (초대 링크를 만드는 동안 기다리면 브라우저가 팝업을 막아요) */
export function preopenWindow(): { go: (url: string) => void } | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window.open('', '_blank');
  if (!w) return null;
  return {
    go: (url) => {
      try {
        w.location.href = url;
      } catch {
        window.location.href = url;
      }
    },
  };
}

export async function shareToLine(text: string) {
  const url = lineShareUrl(text);
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

/** 링크 복사: 웹은 클립보드, 앱은 시스템 공유 시트(복사 포함) */
export async function copyText(text: string) {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    await Share.share({ message: text });
    return true;
  } catch {
    return false;
  }
}

/** 시스템 공유 (메일·메시지·카카오톡 등) */
export async function shareOther(text: string) {
  try {
    await Share.share({ message: text });
  } catch {
    /* 취소 */
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 날짜별 시간표 HTML (A4). 앱 색: 코랄 #FC573F, 네이비 #1f2d3d */
export function itineraryHtml(title: string, rows: PdfRow[], footer: string, brand: string) {
  const days = [...new Set(rows.map((r) => r.day))];
  const body = days
    .map((d) => {
      const rs = rows.filter((r) => r.day === d);
      return `<section><h2>Day ${d + 1}<small>${esc(rs[0]?.date ?? '')}</small></h2><table>${rs
        .map(
          (r) =>
            `<tr><td class="t">${esc(r.time)}</td><td><b>${esc(r.name)}</b>${r.note ? `<div class="n">${esc(r.note)}</div>` : ''}</td></tr>`,
        )
        .join('')}</table></section>`;
    })
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  @page{size:A4;margin:18mm 16mm}
  body{font-family:-apple-system,"Hiragino Sans","Noto Sans JP","Apple SD Gothic Neo",sans-serif;color:#1f2d3d}
  header{border-bottom:3px solid #FC573F;padding-bottom:8px;margin-bottom:14px}
  header h1{margin:0;font-size:22px}header p{margin:2px 0 0;color:#FC573F;font-weight:700;font-size:12px}
  section{break-inside:avoid;margin-bottom:16px}
  h2{font-size:16px;margin:0 0 6px;color:#FC573F}h2 small{color:#5b6876;font-weight:400;margin-left:8px;font-size:12px}
  table{width:100%;border-collapse:collapse}td{padding:7px 6px;border-bottom:1px solid #e6e9ee;vertical-align:top;font-size:13px}
  td.t{width:54px;font-weight:700;color:#0b6e69}.n{color:#5b6876;font-size:11.5px;margin-top:2px}
  footer{margin-top:18px;color:#5b6876;font-size:11px}
  </style></head><body><header><h1>${esc(title)}</h1><p>${esc(brand)}</p></header>${body}<footer>${esc(footer)}</footer></body></html>`;
}

/** PDF 만들고 공유 시트 열기 (LINE·메일 등에 첨부). 웹은 인쇄 창 */
export async function sharePdf(html: string, fileTitle: string) {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return true;
  }
  const { uri } = await Print.printToFileAsync({ html });
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: fileTitle });
  return true;
}
