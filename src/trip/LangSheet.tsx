/**
 * 언어 고르기 (민 2026-12-15): 아래에서 올라오는 시트, 라디오 줄 3개. 기본은 일본어.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useI18n, type Lang } from '../i18n';
import { colors } from '../ui/theme';
import { Sheet } from './Sheet';

const LANGS: [Lang, string, [string, string, string]][] = [
  ['ja', '日本語', ['標準・日本の方向け', '기본 · 일본 사용자용', 'Default · for travelers from Japan']],
  ['ko', '한국어', ['Korean', 'Korean', 'Korean']],
  ['en', 'English', ['ほかの国の旅行者向け', '다른 나라 여행자용', 'For travelers from other countries']],
];

export const LANG_NAME: Record<Lang, string> = { ja: '日本語', ko: '한국어', en: 'English' };

export function LangSheet({ onClose, onNote }: { onClose: () => void; onNote?: (ja: string, ko: string) => void }) {
  const { lang, setLang, tx } = useI18n();
  const sub = (x: [string, string, string]) => (lang === 'ja' ? x[0] : lang === 'ko' ? x[1] : x[2]);
  return (
    <Sheet onClose={onClose} maxHeight={0.6}>
      <View style={s.wrap}>
        <Text style={s.title}>言語 · 언어 · Language</Text>
        {LANGS.map(([l, name, d]) => {
          const on = lang === l;
          return (
            <Pressable
              key={l}
              style={[s.row, on && s.rowOn]}
              onPress={() => {
                setLang(l);
                onNote?.(
                  l === 'ja' ? '日本語に切り替えました' : l === 'ko' ? '한국어로 바꿨어요' : 'Switched to English',
                  l === 'ja' ? '日本語に切り替えました' : l === 'ko' ? '한국어로 바꿨어요' : 'Switched to English',
                );
                onClose();
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              testID={`lang-${l}`}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.name}>{name}</Text>
                <Text style={s.sub}>{sub(d)}</Text>
              </View>
              <View style={[s.rd, on && s.rdOn]}>{on ? <View style={s.rdDot} /> : null}</View>
            </Pressable>
          );
        })}
        <Text style={s.note}>
          {tx(
            'アプリ全体の文字とAIの案内がこの言語に変わります。場所の名前は韓国語の原文も一緒に表示します。',
            '앱 전체 글자와 AI 안내가 이 언어로 바뀌어요. 장소 이름은 한국어 원문도 함께 보여요.',
            'All app text and AI guidance switch to this language. Place names also show the original Korean.',
          )}
        </Text>
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 18, paddingBottom: 10, gap: 8 },
  title: { fontSize: 17, fontWeight: '900', color: colors.navy, marginBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#eef0f3',
    backgroundColor: '#fff',
  },
  rowOn: { borderColor: colors.coral, backgroundColor: '#fff4f1' },
  name: { fontSize: 16, fontWeight: '900', color: colors.navy },
  sub: { fontSize: 12, color: '#7a8794' },
  rd: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#c4cbd3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rdOn: { borderColor: colors.coral },
  rdDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.coral },
  note: { fontSize: 11.5, color: '#7a8794', lineHeight: 17, marginTop: 4 },
});
