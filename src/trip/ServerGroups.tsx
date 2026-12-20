/**
 * 관리자 "마스터플랜 > 선택지"에서 만든 질문 묶음을 앱 카드로 그려요 (첫 실행 5단계 + 설정 → 여행 취향).
 * 앱에 원래 있는 묶음(builtin)은 여기서 안 그려요 (원래 카드 그대로). 서버에 없으면 아무것도 안 나와요.
 * 고른 값은 taste.picks[묶음 id] = 선택지 id 목록.
 */
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { Tap as Pressable } from '../ui/Tap';
import type { ChoiceDesign, ChoiceGroup } from '../masterplan/config';
import type { ServerChoices } from '../lib/engineConfig';
import type { Lang } from '../i18n/lookup';
import type { Taste } from './tasteStore';

const NAVY = '#102F5A';
const FALLBACK: ChoiceDesign = {
  card: 'grid',
  button: 'raised',
  line: 'thin',
  cols: 2,
  height: 48,
  radius: 14,
  accent: '#FC573F',
  icon: 'left',
  desc: false,
  numbers: false,
};

/** 관리자에서 비워 둔 언어는 일본어로 (민 2026-12-20), 그것도 없으면 한국어 */
export const serverText = (m: Record<string, string> | undefined, lang: Lang): string => {
  if (!m) return '';
  return m[lang] || (lang === 'zh-Hant' ? m['zh-Hans'] : '') || m.ko || m.ja || '';
};

/** 이 여행자 지역에서 보이는 묶음인지 */
export const regionOf = (lang: Lang): string => (lang === 'ja' ? 'jp' : lang === 'zh-Hant' ? 'tw' : lang === 'zh-Hans' ? 'zh' : 'en');

export const visibleGroups = (sc: ServerChoices | null, lang: Lang): ChoiceGroup[] =>
  (sc?.groups ?? []).filter(
    (g) => !g.builtin && !g.hidden && (!g.show?.length || g.show.includes(regionOf(lang))) && g.choices.some((c) => !c.hidden),
  );

export function ServerGroupCard({
  g,
  sc,
  t,
  set,
  lang,
}: {
  g: ChoiceGroup;
  sc: ServerChoices;
  t: Taste;
  set: (t: Taste) => void;
  lang: Lang;
}) {
  const { tx } = useI18n();
  const d = { ...FALLBACK, ...(sc.designs[g.design] ?? {}) };
  const picked = t.picks?.[g.id] ?? [];
  const toggle = (id: string) => {
    let next: string[];
    if (g.select === 'one') next = picked[0] === id ? [] : [id];
    else if (picked.includes(id)) next = picked.filter((x) => x !== id);
    else next = g.max && picked.length >= g.max ? [...picked.slice(1), id] : [...picked, id];
    set({ ...t, picks: { ...(t.picks ?? {}), [g.id]: next } });
  };
  const shown = g.choices.filter((c) => !c.hidden);
  const chip = d.card === 'chip';
  const row = d.card === 'row';
  const cols = chip ? 0 : row ? 1 : Math.max(1, Math.min(4, d.cols));
  return (
    <View style={s.card} testID={`group-${g.id}`}>
      <View style={[s.head, d.line === 'title' && { borderBottomWidth: 2, borderBottomColor: d.accent }]}>
        <Text style={s.title}>{serverText(g.title, lang)}</Text>
        {g.select === 'multi' ? <Text style={s.small}>{tx('複数OK', '여러 개 가능', 'Multiple OK')}</Text> : null}
      </View>
      <View style={s.wrap}>
        {shown.map((c, i) => {
          const on = picked.includes(c.id);
          const label = serverText(c.label, lang);
          const desc = d.desc ? serverText(c.desc, lang) : '';
          const border =
            d.line === 'none' ? 0 : d.line === 'thick' ? 2.5 : 1.5;
          return (
            <Pressable
              key={c.id}
              testID={`pick-${g.id}-${c.id}`}
              onPress={() => toggle(c.id)}
              style={[
                s.btn,
                {
                  borderRadius: chip ? 999 : d.radius,
                  minHeight: chip ? 38 : d.height,
                  borderWidth: border,
                  borderColor: on ? d.accent : '#eef0f3',
                  backgroundColor: d.button === 'outline' ? '#fff' : on ? '#fff4f1' : '#fff',
                  flexDirection: d.icon === 'top' ? 'column' : 'row',
                },
                cols > 0 && { flexBasis: `${Math.floor(100 / cols) - 3}%` as `${number}%`, flexGrow: 1 },
                d.button === 'raised' && !on && { boxShadow: '0 2px 0 rgba(16,47,90,0.08)' },
                on && { boxShadow: `inset 0 0 0 1px ${d.accent}` },
              ]}
            >
              {d.numbers ? <Text style={[s.num, { color: d.accent }]}>{i + 1}</Text> : null}
              {d.icon !== 'none' && c.icon ? <Text style={s.icon}>{c.icon}</Text> : null}
              <View style={{ flexShrink: 1, alignItems: d.icon === 'top' ? 'center' : 'flex-start' }}>
                <Text style={[s.label, on && { color: d.accent }]}>{label}</Text>
                {desc ? <Text style={s.desc}>{desc}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 22, boxShadow: '0 2px 12px rgba(16,47,90,0.07)', paddingBottom: 14, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 46, marginTop: 4 },
  title: { flex: 1, fontSize: 16, fontWeight: '900', color: NAVY },
  small: { fontSize: 11.5, fontWeight: '700', color: '#5b6876' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingHorizontal: 12 },
  btn: { alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 6 },
  icon: { fontSize: 22 },
  num: { fontSize: 12, fontWeight: '900' },
  label: { fontSize: 13.5, fontWeight: '800', color: NAVY, letterSpacing: -0.3 },
  desc: { fontSize: 11.5, fontWeight: '600', color: '#7a8794', marginTop: 1 },
});
