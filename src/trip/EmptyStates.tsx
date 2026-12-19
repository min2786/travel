/**
 * 빈 화면 · 오류 화면 6종 (민 ChatGPT 그림 2026-12-15).
 * 크림 바탕 + 가운데 그림 210px + 제목 20px + 회색 설명 두 줄 + 코랄 입체 버튼(C) + 회색 글자 버튼.
 * 시연: ⋯ 버튼을 길게 누르면 6종을 차례로 넘겨 볼 수 있어요.
 */
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n, type Localized } from '../i18n';
import { depthStyle } from '../ui/depth';

const L = (ja: string, ko: string): Localized => ({ ja, ko });

/* eslint-disable @typescript-eslint/no-require-imports */
export const EMPTY_ART = {
  noplan: { src: require('../../assets/empty/noplan.png'), ar: 360 / 340 },
  offline: { src: require('../../assets/empty/offline.png'), ar: 360 / 344 },
  nosearch: { src: require('../../assets/empty/nosearch.png'), ar: 360 / 317 },
  locoff: { src: require('../../assets/empty/locoff.png'), ar: 360 / 248 },
  error: { src: require('../../assets/empty/error.png'), ar: 360 / 292 },
  tripdone: { src: require('../../assets/empty/tripdone.png'), ar: 360 / 342 },
};
/* eslint-enable @typescript-eslint/no-require-imports */
export type EmptyKind = keyof typeof EMPTY_ART;

export const EMPTY_COPY: Record<EmptyKind, { title: Localized; body: Localized; main: Localized; sub: Localized }> = {
  noplan: {
    title: L('まだ予定がありません', '아직 일정이 없어요'),
    body: L(
      '行きたい場所をひとつ選ぶだけで\n1日の旅程をすぐに作ります。',
      '가고 싶은 곳을 하나만 골라도\n하루 일정을 바로 짜 드려요.',
    ),
    main: L('旅程を作る', '일정 만들기'),
    sub: L('あとで', '나중에 할게요'),
  },
  offline: {
    title: L('ネットにつながっていません', '인터넷이 연결되지 않았어요'),
    body: L(
      '保存した旅程と地図はそのまま見られます。\nつながったら自動で合わせ直します。',
      '저장한 일정과 지도는 그대로 볼 수 있어요.\n연결되면 자동으로 다시 맞춰요.',
    ),
    main: L('もう一度試す', '다시 시도'),
    sub: L('保存した旅程を見る', '저장된 일정 보기'),
  },
  nosearch: {
    title: L('見つかりませんでした', '찾는 곳이 없어요'),
    body: L(
      '韓国語か日本語でもう一度検索してみてください。\n例: ナプチャクマンドゥ · 납작만두',
      '한국어나 일본어로 다시 검색해 보세요.\n예: 납작만두 · ナプチャクマンドゥ',
    ),
    main: L('AIのおすすめを見る', 'AI 추천 받기'),
    sub: L('検索ワードを消す', '검색어 지우기'),
  },
  locoff: {
    title: L('位置情報がオフになっています', '위치 정보가 꺼져 있어요'),
    body: L(
      '位置情報をオンにすると、着いたときに\n自動でスタンプを押します。',
      '위치를 켜면 도착했을 때\n자동으로 도장을 찍어 드려요.',
    ),
    main: L('設定でオンにする', '설정에서 켜기'),
    sub: L('位置情報なしで使う', '위치 없이 쓰기'),
  },
  error: {
    title: L('あれ、問題が起きました', '앗, 문제가 생겼어요'),
    body: L(
      'しばらくしてからもう一度お試しください。\n旅程はちゃんと保存されています。',
      '잠시 후 다시 시도해 주세요.\n일정은 안전하게 저장되어 있어요.',
    ),
    main: L('もう一度試す', '다시 시도'),
    sub: L('お問い合わせ', '문의하기'),
  },
  tripdone: {
    title: L('旅が終わりました', '여행이 끝났어요'),
    body: L(
      '大邱の旅は楽しかったですか？\nパスポートのスタンプと写真をふり返りましょう。',
      '즐거운 대구 여행이었나요?\n여권 도장과 사진을 돌아봐요.',
    ),
    main: L('旅をふり返る', '여행 돌아보기'),
    sub: L('次の旅を計画する', '다음 여행 계획하기'),
  },
};

export const EMPTY_KINDS = Object.keys(EMPTY_ART) as EmptyKind[];

/** 빈 화면 · 오류 화면 한 장 (실제 화면에서 쓰는 단위) */
export function EmptyState({ kind, onMain, onSub }: { kind: EmptyKind; onMain?: () => void; onSub?: () => void }) {
  const { pick } = useI18n();
  const c = EMPTY_COPY[kind];
  const a = EMPTY_ART[kind];
  return (
    <View style={s.body}>
      <View style={[s.pic, { aspectRatio: a.ar }]}>
        <Image source={a.src} style={s.img} />
      </View>
      <Text style={s.title}>{pick(c.title)}</Text>
      <Text style={s.text}>{pick(c.body)}</Text>
      <Pressable
        onPress={onMain}
        style={({ pressed }) => [s.main, depthStyle('#8f2814', 4, 1)(pressed)]}
        testID="es-main"
      >
        <Text style={s.mainText}>{pick(c.main)}</Text>
      </Pressable>
      <Pressable onPress={onSub} hitSlop={8} testID="es-sub">
        <Text style={s.sub}>{pick(c.sub)}</Text>
      </Pressable>
    </View>
  );
}

/** 시연용: 6종을 넘겨 보는 전체 화면 */
export function EmptyGallery({ onClose }: { onClose: () => void }) {
  const { tx } = useI18n();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const next = () => setI((n) => (n + 1) % EMPTY_KINDS.length);
  return (
    <View style={[StyleSheet.absoluteFill, s.wrap]}>
      <Pressable style={[s.x, { top: insets.top + 10 }]} onPress={onClose} testID="es-close">
        <Text style={s.xText}>{tx('閉じる', '닫기')}</Text>
      </Pressable>
      <EmptyState key={EMPTY_KINDS[i]} kind={EMPTY_KINDS[i]} onMain={next} onSub={next} />
      <View style={[s.dots, { bottom: insets.bottom + 34 }]}>
        {EMPTY_KINDS.map((k, j) => (
          <View key={k} style={[s.dot, j === i && s.dotOn]} />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: '#FFF7F2', zIndex: 80, justifyContent: 'center' },
  body: { alignItems: 'center', paddingHorizontal: 30, backgroundColor: '#FFF7F2' },
  pic: { width: 210, marginBottom: 18 },
  img: { width: '100%', height: '100%' },
  title: { fontSize: 20, fontWeight: '900', color: '#102F5A', marginBottom: 8, textAlign: 'center' },
  text: { fontSize: 13.5, lineHeight: 22, color: '#5b6876', textAlign: 'center', marginBottom: 22 },
  main: {
    minWidth: 220,
    backgroundColor: '#cc3a1f',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 26,
    alignItems: 'center',
  },
  mainText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  sub: { fontSize: 13, color: '#5b6876', marginTop: 22 },
  x: {
    position: 'absolute',
    right: 16,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
    zIndex: 2,
  },
  xText: { fontSize: 12, fontWeight: '800', color: '#5b6876' },
  dots: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#e3d6cc' },
  dotOn: { width: 16, backgroundColor: '#FC573F' },
});
