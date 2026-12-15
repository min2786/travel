/**
 * 사진·e티켓(PDF)에서 글자 꺼내기 · 무료, 서버 없음 (민 2026-12-16).
 * 웹: 이미지는 Tesseract.js (public/ocr, 처음 한 번만 내려받음), PDF 는 pdf.js 로 글자층을 바로 읽어요.
 * 앱(iOS Vision / Android ML Kit)은 개발 빌드용 모듈이 필요해서 Expo Go 에선 아직 안 돼요 → null.
 */
import { Platform } from 'react-native';

export const ocrSupported = Platform.OS === 'web';

type Lang = 'eng' | 'kor' | 'jpn';

/** 파일 고르기 (이미지 또는 PDF). 취소하면 null */
export function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') return resolve(null);
    const el = document.createElement('input');
    el.type = 'file';
    el.accept = 'image/*,application/pdf';
    el.style.display = 'none';
    el.onchange = () => {
      resolve(el.files?.[0] ?? null);
      el.remove();
    };
    // 취소는 이벤트가 없어서 포커스가 돌아오면 정리
    window.addEventListener('focus', () => setTimeout(() => resolve(null), 1500), { once: true });
    document.body.appendChild(el);
    el.click();
  });
}

let scriptP: Promise<any> | null = null;
function loadTesseract(): Promise<any> {
  const w = window as any;
  if (w.Tesseract) return Promise.resolve(w.Tesseract);
  scriptP ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/ocr/tesseract.min.js';
    s.onload = () => resolve(w.Tesseract);
    s.onerror = () => {
      scriptP = null;
      reject(new Error('tesseract load'));
    };
    document.head.appendChild(s);
  });
  return scriptP;
}

async function imageText(file: Blob, langs: Lang[]): Promise<string> {
  const T = await loadTesseract();
  const worker = await T.createWorker(langs, 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core',
    langPath: '/ocr/lang',
    gzip: true,
  });
  try {
    const { data } = await worker.recognize(file);
    return String(data?.text ?? '');
  } finally {
    worker.terminate();
  }
}

// 번들러가 URL import 를 건드리지 않게
const dynImport = new Function('u', 'return import(u)') as (u: string) => Promise<any>;

async function pdfText(file: Blob): Promise<string> {
  const pdfjs = await dynImport('/ocr/pdf/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/ocr/pdf/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const out: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 4); i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    // 같은 줄(y) 글자끼리 묶어 줄바꿈 유지
    let lastY: number | null = null;
    let line = '';
    for (const it of tc.items as { str: string; transform: number[] }[]) {
      const y = Math.round(it.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 3) {
        out.push(line);
        line = '';
      }
      line += (line ? ' ' : '') + it.str;
      lastY = y;
    }
    if (line) out.push(line);
  }
  return out.join('\n');
}

/** 파일에서 글자 꺼내기. 글자층이 없는 PDF 는 빈 문자열 */
export async function readText(file: File, langs: Lang[] = ['eng', 'jpn', 'kor']): Promise<string> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return pdfText(file);
  return imageText(file, langs);
}
