import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import type { StopContent } from '../data/daegu';
import { fmt, type TimelineStop } from '../engine';
import { useI18n } from '../i18n';
import { colors, feasibilityColors, kindColors, kindIcons, mediaMarks, modeEmoji } from './theme';

/** 네이버 지도에서 장소 검색 (지도·길찾기는 앱 안에서 만들지 않고 넘겨요) */
function openMap(name: string) {
  Linking.openURL(`https://map.naver.com/p/search/${encodeURIComponent(name)}`).catch(() => {});
}

/** 이동 줄 (이전 블록 → 이 블록). 신호등 색 + 길찾기. */
export function LegRow({ item, content }: { item: TimelineStop; content: StopContent }) {
  const { t } = useI18n();
  if (!item.legIn || item.status === 'skipped') return null;
  const c = feasibilityColors[item.legIn.feasibility];
  const { leg } = item.legIn;
  return (
    <View style={styles.legRow}>
      <View style={styles.legBar} />
      <View style={[styles.legChip, { backgroundColor: c.bg }]}>
        <Text style={[styles.legText, { color: c.fg }]} numberOfLines={1}>
          {modeEmoji[leg.mode]} {t('legAbout', { mode: t(leg.mode), n: leg.minutes })}
        </Text>
      </View>
      {item.status === 'upcoming' ? (
        <Pressable style={styles.routeBtn} onPress={() => openMap(content.name.ko)} hitSlop={6}>
          <Text style={styles.routeText}>{t('route')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

interface Props {
  item: TimelineStop;
  content: StopContent;
  date: string;
  isNext: boolean;
  onToggleSkip: () => void;
  /** 장소 이름을 누르면 세부창 */
  onOpen: () => void;
}

/** 에디터 픽 + 현지인 추천 아바타 + 언급 매체 */
export function Evidence({ ev }: { ev: NonNullable<StopContent['evidence']> }) {
  const { t } = useI18n();
  return (
    <View style={styles.evidence}>
      {ev.editorPick ? (
        <View style={styles.editor}>
          <Text style={styles.editorText}>🏅 {t('editorPick')}</Text>
        </View>
      ) : null}
      <View style={styles.avatars}>
        {['#e0623f', '#2f8f8a', '#6d5bb8'].map((c, i) => (
          <View key={c} style={[styles.avatar, { backgroundColor: c, marginLeft: i ? -7 : 0 }]}>
            <Ionicons name="person" size={11} color="#fff" />
          </View>
        ))}
        <View style={[styles.avatar, styles.avatarMore]}>
          <Text style={styles.avatarMoreText}>+{ev.curators - 3}</Text>
        </View>
      </View>
      <Text style={styles.curators}>{t('curators', { n: ev.curators })}</Text>
      <View style={styles.avatars}>
        {ev.media.map((m, i) => (
          <View key={m} style={[styles.media, { backgroundColor: mediaMarks[m][1], marginLeft: i ? -5 : 0 }]}>
            <Text style={styles.mediaText}>{mediaMarks[m][0]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function StopCard({ item, content, date, isNext, onToggleSkip, onOpen }: Props) {
  const { t, pick } = useI18n();
  const { stop, status } = item;
  const done = status === 'done';
  const skipped = status === 'skipped';
  const current = status === 'current';
  const past = done || skipped;
  const fc = feasibilityColors[item.feasibility];
  const ev = content.evidence;

  return (
    <View style={[styles.card, current && styles.cardCurrent]}>
      <View style={[styles.main, past && styles.mainPast]}>
        <View style={[styles.icon, { backgroundColor: past ? '#8b9096' : kindColors[stop.kind] }]}>
          <Ionicons name={kindIcons[stop.kind]} size={22} color="#fff" />
        </View>

        <View style={styles.timeCol}>
          <Text style={[styles.time, past && styles.textPast]} numberOfLines={1}>
            {fmt(item.start)}
          </Text>
          {item.deltaVsPlan !== 0 && !past ? (
            <Text
              numberOfLines={1}
              style={[styles.delta, { color: item.deltaVsPlan > 0 ? '#a12a1e' : '#17673a' }]}
            >
              {item.deltaVsPlan > 0 ? '+' : '−'}
              {t('min', { n: Math.abs(item.deltaVsPlan) })}
            </Text>
          ) : null}
        </View>

        <View style={[styles.body, done && styles.bodyWithStamp]}>
          {current ? (
            <View style={styles.herePill}>
              <Text style={styles.herePillText}>{t('nowHere')}</Text>
            </View>
          ) : null}
          <Text
            style={[styles.name, past && styles.namePast]}
            numberOfLines={past ? 1 : 2}
            onPress={onOpen}
            suppressHighlighting
          >
            {pick(content.name)}
          </Text>
          <Text style={[styles.note, past && styles.textPast]} numberOfLines={past ? 1 : 2}>
            {pick(content.note)}
            {content.rating && !past ? (
              <Text>
                {'  ·  '}
                <Text style={styles.star}>★ </Text>
                <Text style={styles.score}>{content.rating.score.toFixed(1)}</Text>
                <Text style={styles.count}> ({content.rating.count})</Text>
              </Text>
            ) : null}
          </Text>

          {ev && !past ? <Evidence ev={ev} /> : null}

          {!past && item.issues.length > 0 ? (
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
            <View style={[styles.stampInner, { borderColor: content.stampColor }]}>
              <Text
                style={[styles.stampText, { color: content.stampColor, fontSize: pick(content.stamp).length > 4 ? 10 : 13 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {pick(content.stamp)}
              </Text>
              <Text style={[styles.stampDate, { color: content.stampColor }]}>{date}</Text>
            </View>
          </View>
        ) : null}
      </View>

      {done ? (
        <View style={styles.reviewRow}>
          <Text style={styles.reviewCount}>{t('reviews', { n: 0 })}</Text>
          <Text style={styles.reviewLink}>{t('reviewWrite')}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  cardCurrent: { borderColor: colors.teal },
  main: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14 },
  mainPast: { backgroundColor: '#eef0f2' },
  icon: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  timeCol: { width: 58, paddingTop: 9 },
  time: { fontSize: 16, fontWeight: '800', color: colors.navy, fontVariant: ['tabular-nums'] },
  delta: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  body: { flex: 1, gap: 3, paddingTop: 6 },
  bodyWithStamp: { paddingRight: 70 },
  herePill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.tealSoft,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 2,
  },
  herePillText: { fontSize: 11, fontWeight: '800', color: colors.teal },
  name: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.navy,
    textDecorationLine: 'underline',
    textDecorationColor: '#c9ced4',
  },
  namePast: { color: '#8b96a2', textDecorationLine: 'line-through', textDecorationColor: '#8b96a2' },
  note: { fontSize: 12.5, color: colors.sub, lineHeight: 18 },
  textPast: { color: '#9aa3ad' },
  star: { color: '#e0a100' },
  score: { fontWeight: '800', color: colors.navy },
  count: { fontSize: 11, color: colors.sub },
  evidence: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 },
  editor: { backgroundColor: '#fbecb6', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  editorText: { fontSize: 11, fontWeight: '800', color: '#7a5400' },
  avatars: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMore: { backgroundColor: colors.navy, width: 30, marginLeft: -7 },
  avatarMoreText: { fontSize: 9, fontWeight: '800', color: '#fff' },
  curators: { fontSize: 12, fontWeight: '700', color: colors.navy },
  media: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaText: { fontSize: 8, fontWeight: '900', color: '#fff' },
  issue: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, marginTop: 4 },
  issueText: { fontSize: 12, fontWeight: '700' },
  skipBtn: { alignSelf: 'flex-start', marginTop: 6 },
  skipText: { fontSize: 12, fontWeight: '700', color: colors.sub, textDecorationLine: 'underline' },
  stamp: {
    position: 'absolute',
    right: 10,
    top: 6,
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2.5,
    padding: 3,
    transform: [{ rotate: '-10deg' }],
  },
  stampInner: {
    flex: 1,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  stampText: { fontSize: 13, fontWeight: '900' },
  stampDate: { fontSize: 9, fontWeight: '700' },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    borderStyle: 'dashed',
  },
  reviewCount: { fontSize: 12, fontWeight: '700', color: colors.sub },
  reviewLink: { fontSize: 12, fontWeight: '800', color: colors.teal },
  legRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 50, height: 40 },
  legBar: { width: 2, height: 18, borderRadius: 1, backgroundColor: '#c9ced4', marginRight: 4 },
  legChip: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  legText: { fontSize: 12, fontWeight: '800' },
  routeBtn: { backgroundColor: colors.naver, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 },
  routeText: { fontSize: 12, fontWeight: '800', color: '#fff' },
});
