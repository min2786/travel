import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { StopContent } from '../data/daegu';
import { fmt, type TimelineStop } from '../engine';
import { useI18n } from '../i18n';
import { colors, feasibilityColors, kindColors, kindEmoji } from './theme';

interface Props {
  item: TimelineStop;
  content: StopContent;
  isNext: boolean;
  onToggleSkip: () => void;
}

/** 이동 줄 (이전 블록 → 이 블록). 신호등 색으로 무리 여부를 보여줘요. */
export function LegRow({ item }: { item: TimelineStop }) {
  const { t } = useI18n();
  if (!item.legIn || item.status === 'skipped') return null;
  const c = feasibilityColors[item.legIn.feasibility];
  return (
    <View style={styles.legRow}>
      <View style={styles.legLine} />
      <View style={[styles.legChip, { backgroundColor: c.bg }]}>
        <Text style={[styles.legText, { color: c.fg }]}>
          {t(item.legIn.leg.mode)} {t('min', { n: item.legIn.leg.minutes })} · {t(item.legIn.feasibility)}
        </Text>
      </View>
    </View>
  );
}

export function StopCard({ item, content, isNext, onToggleSkip }: Props) {
  const { t, pick } = useI18n();
  const { stop, status } = item;
  const done = status === 'done';
  const skipped = status === 'skipped';
  const current = status === 'current';
  const fc = feasibilityColors[item.feasibility];

  return (
    <View
      style={[
        styles.card,
        current && styles.cardCurrent,
        (done || skipped) && styles.cardPast,
      ]}
    >
      <View style={styles.timeCol}>
        <Text style={[styles.time, (done || skipped) && styles.textPast]}>{fmt(item.start)}</Text>
        {item.deltaVsPlan !== 0 && !done && !skipped ? (
          <Text style={[styles.delta, { color: item.deltaVsPlan > 0 ? '#a12a1e' : '#17673a' }]}>
            {item.deltaVsPlan > 0 ? '+' : '−'}
            {Math.abs(item.deltaVsPlan)}
          </Text>
        ) : null}
      </View>

      <View style={[styles.icon, { backgroundColor: done || skipped ? '#c4cad1' : kindColors[stop.kind] }]}>
        <Text style={styles.iconText}>{kindEmoji[stop.kind]}</Text>
      </View>

      <View style={[styles.body, done && styles.bodyWithStamp]}>
        <Text style={[styles.name, (done || skipped) && styles.textPast, skipped && styles.strike]} numberOfLines={done ? 1 : 2}>
          {pick(content.name)}
        </Text>
        <Text style={styles.note} numberOfLines={done ? 1 : undefined}>
          {pick(content.note)}
        </Text>

        {content.evidence && !done && !skipped ? (
          <View style={styles.evidence}>
            {content.evidence.editorPick ? (
              <Text style={styles.editor}>🏅 {t('editorPick')}</Text>
            ) : null}
            <Text style={styles.curators}>{t('curators', { n: content.evidence.curators })}</Text>
          </View>
        ) : null}

        {!done && !skipped && item.issues.length > 0 ? (
          <View style={[styles.issue, { backgroundColor: fc.bg }]}>
            {item.issues.map((i) => (
              <Text key={i.code} style={[styles.issueText, { color: fc.fg }]}>
                {t(i.code, { n: i.minutes })}
              </Text>
            ))}
          </View>
        ) : null}

        {isNext || skipped ? (
          <Pressable onPress={onToggleSkip} hitSlop={8} style={styles.skipBtn}>
            <Text style={styles.skipText}>{skipped ? t('undoSkip') : t('skip')}</Text>
          </Pressable>
        ) : null}
      </View>

      {done ? (
        <View style={[styles.stamp, { borderColor: content.stampColor }]}>
          <Text style={[styles.stampText, { color: content.stampColor }]}>{pick(content.stamp)}</Text>
        </View>
      ) : null}
      {skipped ? <Text style={styles.skippedLabel}>{t('skipped')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cardCurrent: { borderColor: colors.coral, borderWidth: 2 },
  cardPast: { backgroundColor: '#f8f9fa' },
  timeCol: { width: 46, alignItems: 'flex-start' },
  time: { fontSize: 15, fontWeight: '800', color: colors.navy, fontVariant: ['tabular-nums'] },
  delta: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 14, color: '#fff' },
  body: { flex: 1, gap: 3 },
  bodyWithStamp: { paddingRight: 96 },
  name: { fontSize: 15, fontWeight: '800', color: colors.navy },
  note: { fontSize: 12, color: colors.sub },
  textPast: { color: '#8b96a2' },
  strike: { textDecorationLine: 'line-through' },
  evidence: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  editor: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7a5400',
    backgroundColor: '#fdf1d6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  curators: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.teal,
    backgroundColor: '#e2f1f0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  issue: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, marginTop: 4 },
  issueText: { fontSize: 12, fontWeight: '700' },
  skipBtn: { alignSelf: 'flex-start', marginTop: 6 },
  skipText: { fontSize: 12, fontWeight: '700', color: colors.sub, textDecorationLine: 'underline' },
  stamp: {
    position: 'absolute',
    right: 12,
    top: 10,
    borderWidth: 2,
    borderRadius: 30,
    paddingHorizontal: 9,
    paddingVertical: 5,
    transform: [{ rotate: '-12deg' }],
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  stampText: { fontSize: 13, fontWeight: '900' },
  skippedLabel: { fontSize: 11, fontWeight: '700', color: '#8b96a2' },
  legRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 72, height: 34 },
  legLine: {
    position: 'absolute',
    left: 85,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: colors.line,
  },
  legChip: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  legText: { fontSize: 11, fontWeight: '800' },
});
