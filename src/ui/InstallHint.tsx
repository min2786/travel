/**
 * 웹 체험판 전용: 휴대폰 브라우저로 열었을 때 "홈 화면에 추가"를 권하는 작은 카드.
 * 홈 화면에서 열면 주소창·툴바 없이 앱처럼 전체 화면으로 떠요 (민 2026-12-15).
 * - 앱(iOS/Android 네이티브), PC, 이미 홈 화면에서 연 경우에는 안 보여요.
 * - Android Chrome: 버튼 한 번으로 설치 창. iPhone: 공유 버튼 → 홈 화면에 추가 안내.
 * - LINE 등 앱 안 브라우저: 추가가 안 되니 Safari/Chrome으로 열라고 안내.
 * - 닫으면 3일 동안 다시 안 나와요 (localStorage 'installHintClosedAt').
 */
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '../i18n';
import { colors as C } from './theme';

const KEY = 'installHintClosedAt';
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

type Mode = 'android' | 'ios' | 'inapp';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

function detect(): Mode | null {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { standalone?: boolean };
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true;
  if (standalone) return null;
  const ua = nav.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua);
  const android = /Android/.test(ua);
  if (!ios && !android) return null;
  if (/ Line\/|FBAN|FBAV|Instagram|KAKAOTALK/i.test(ua)) return 'inapp';
  return ios ? 'ios' : 'android';
}

export function InstallHint() {
  const { tx } = useI18n();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode | null>(null);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const m = detect();
    if (!m) return;
    try {
      const at = Number(window.localStorage.getItem(KEY) || 0);
      if (at && Date.now() - at < SNOOZE_MS) return;
    } catch {}
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    const timer = setTimeout(() => setMode(m), 1500);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onPrompt);
    };
  }, []);

  if (Platform.OS !== 'web' || !mode) return null;

  const close = () => {
    try {
      window.localStorage.setItem(KEY, String(Date.now()));
    } catch {}
    setMode(null);
  };

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    setPrompt(null);
    close();
  };

  let body: string;
  if (mode === 'inapp') {
    body = tx(
      'この画面ではホーム画面に追加できません。右上のメニューから「Safariで開く」(Androidは「ブラウザで開く」)を選んでください。',
      '이 화면에서는 홈 화면에 추가할 수 없어요. 오른쪽 위 메뉴에서 "Safari로 열기"(안드로이드는 "브라우저로 열기")를 눌러 주세요.',
    );
  } else if (mode === 'ios') {
    body = tx(
      '下の共有ボタン(□に↑)をタップして、「ホーム画面に追加」を選んでください。',
      '아래 공유 버튼(□에 ↑)을 누르고 "홈 화면에 추가"를 골라 주세요.',
    );
  } else if (prompt) {
    body = tx('ボタンひとつでホーム画面に追加できます。', '버튼 하나로 홈 화면에 추가할 수 있어요.');
  } else {
    body = tx(
      '右上のメニュー(⋮)から「ホーム画面に追加」を選んでください。',
      '오른쪽 위 메뉴(⋮)에서 "홈 화면에 추가"를 골라 주세요.',
    );
  }

  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: Math.max(insets.bottom, 12) + 4 }]}>
      <View style={s.card}>
        <View style={s.row}>
          <Text style={s.title}>{tx('ホーム画面に追加すると、アプリのように全画面で使えます', '홈 화면에 추가하면 앱처럼 전체 화면으로 쓸 수 있어요')}</Text>
          <Pressable onPress={close} hitSlop={12} accessibilityLabel={tx('閉じる', '닫기')}>
            <Text style={s.x}>✕</Text>
          </Pressable>
        </View>
        <Text style={s.body}>{body}</Text>
        {mode === 'android' && prompt ? (
          <Pressable onPress={install} style={s.btn}>
            <Text style={s.btnText}>{tx('ホーム画面に追加', '홈 화면에 추가')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 1000 },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    boxShadow: '0 6px 24px rgba(31,45,61,0.22)',
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { flex: 1, fontSize: 14, fontWeight: '700', color: C.navy, lineHeight: 20 },
  x: { fontSize: 16, color: '#8a94a0', paddingHorizontal: 2 },
  body: { marginTop: 6, fontSize: 13, color: '#4a5563', lineHeight: 19 },
  btn: { marginTop: 10, backgroundColor: '#FC573F', borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
