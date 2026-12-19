/**
 * 언어 고르기 (민 2026-12-15): 아래에서 올라오는 시트, 라디오 줄. 기본은 일본어.
 * 2026-12-17 简体中文 · 繁體中文 (대만) 추가.
 */
import { StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';

import { useI18n, type Lang } from '../i18n';
import { colors } from '../ui/theme';
import { Sheet } from './Sheet';

const LANGS: [Lang, string, string][] = [
  ['ja', '日本語', '標準・日本の方向け'],
  ['ko', '한국어', 'Korean'],
  ['en', 'English', 'ほかの国の旅行者向け'],
  ['zh-Hans', '简体中文', '中国大陸の旅行者向け'],
  ['zh-Hant', '繁體中文', '台湾・香港の旅行者向け'],
];
/** 바꾼 뒤 알림 (그 언어로) */
const SWITCHED: Record<Lang, string> = {
  ja: '日本語に切り替えました',
  ko: '한국어로 바꿨어요',
  en: 'Switched to English',
  'zh-Hans': '已切换为简体中文',
  'zh-Hant': '已切換為繁體中文',
};

export const LANG_NAME: Record<Lang, string> = {
  ja: '日本語',
  ko: '한국어',
  en: 'English',
  'zh-Hans': '简体中文',
  'zh-Hant': '繁體中文',
};

export function LangSheet({ onClose, onNote }: { onClose: () => void; onNote?: (ja: string, ko: string) => void }) {
  const { lang, setLang, tx } = useI18n();
  const SUB_KO: Record<string, string> = {
    標準・日本の方向け: '기본 · 일본 사용자용',
    Korean: 'Korean',
    ほかの国の旅行者向け: '다른 나라 여행자용',
    中国大陸の旅行者向け: '중국 본토 여행자용',
    '台湾・香港の旅行者向け': '대만 · 홍콩 여행자용',
  };
  const sub = (ja: string) => (ja === 'Korean' ? ja : tx(ja, SUB_KO[ja] ?? ja));
  return (
    <Sheet onClose={onClose} maxHeight={0.75}>
      <View style={s.wrap}>
        <Text style={s.title}>言語 · 언어 · Language · 语言</Text>
        {LANGS.map(([l, name, d]) => {
          const on = lang === l;
          return (
            <Pressable
              key={l}
              style={[s.row, on && s.rowOn]}
              onPress={() => {
                setLang(l);
                onNote?.(SWITCHED[l], SWITCHED[l]);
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
