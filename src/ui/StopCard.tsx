import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { StopContent } from '../data/daegu';
import { fmt, type TimelineStop } from '../engine';
import { useI18n } from '../i18n';
import { StampArt, stampKindOf } from './StampArt';
import { artOf } from './art';
import { moveArt } from './move';
import { colors, feasibilityColors, kindColors, kindIcons, mediaMarks } from './theme';

/** 이동 줄 (이 블록 → 다음 블록). 누르면 "이동 방법 고르기" 시트. */
export function LegRow({ item, done, onPress }: { item: TimelineStop; done: boolean; onPress: () => void }) {
  const { t } = useI18n();
  if (!item.legIn) return null;
  const c = feasibilityColors[item.legIn.feasibility];
  const { leg } = item.legIn;
  return (
    <View style={styles.legRow}>
      {/* 일정 사이 연결선 B안 (민 확정 2026-12-15): 아이콘 가운데를 지나는 노선도 색 줄. 좋음 = 초록 실선, 빠듯 = 노랑 점선 */}
      <LegLine tone={done ? 'past' : item.legIn.feasibility} />
      <Pressable
        style={[
          styles.legChip,
          done
            ? { backgroundColor: '#eceef1', borderWidth: 1.5, borderColor: '#d3d8de' }
            : { backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.border },
        ]}
        onPress={onPress}
        disabled={done}
        hitSlop={4}
      >
        <Image source={moveArt(leg.mode, leg.art)} style={[styles.legArt, done && styles.artPast]} />
        <Text style={[styles.legText, { color: done ? '#8a939d' : c.fg }]} numberOfLines={1}>
          {t('legAbout', { mode: t(leg.mode), n: leg.minutes })}
        </Text>
        {!done ? (
          <View style={styles.routeBtn}>
            <Text style={styles.routeText}>{t('route')}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

function LegLine({ tone }: { tone: 'past' | 'ok' | 'tight' | 'impossible' }) {
  if (tone === 'ok' || tone === 'past') {
    return <View style={[styles.legLine, { backgroundColor: tone === 'past' ? '#c4cbd3' : '#2fb36a' }]} />;
  }
  const col = tone === 'tight' ? '#f0b429' : '#e5533d';
  return (
    <View style={[styles.legLine, { backgroundColor: 'transparent', overflow: 'hidden', gap: 4 }]}>
      {Array.from({ length: 4 }, (_, i) => (
        <View key={i} style={{ width: '100%', height: 6, borderRadius: 3, backgroundColor: col }} />
      ))}
    </View>
  );
}

/** 카드 아이콘 가운데 x (줄 기준) */
const LINE_X = 34;
/** 이동 줄 칸 높이 */
const LEG_H = 42;

interface Props {
  item: TimelineStop;
  content: StopContent;
  date: string;
  status: 'done' | 'current' | 'upcoming';
  /** 이동 중 (도착하면 자동 확인) */
  moving?: boolean;
  /** 방금 도장이 찍힌 카드 */
  popped?: boolean;
  /** 방금 추가된 카드 */
  flash?: boolean;
  /** 들르기로 끼워 넣은 카드 (들여쓰기 + 점선) */
  branch?: boolean;
  /** 장소 이름을 누르면 세부창 */
  onOpen: () => void;
  /** 카드 테두리 안 아래쪽에 붙는 내용 (여행자 후기) */
  footer?: ReactNode;
  /** 이름 뒤 태그 (친구가 넣은 일정 등) */
  nameTag?: ReactNode;
  /** 설명 줄 아래 추가 줄 (친구 한마디, 참가 인원 등) */
  below?: ReactNode;
  /** 따로 또 같이: 나만의 자유시간 카드 (보라 점선) */
  mine?: boolean;
  /** ⋯ 메뉴로 건너뛴 장소: 도장 대신 회색 "건너뜀" */
  skipped?: boolean;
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

export function StopCard({
  item,
  content,
  date,
  status,
  moving,
  popped,
  flash,
  branch,
  onOpen,
  footer,
  nameTag,
  below,
  mine,
  skipped,
}: Props) {
  const { t, pick, tx } = useI18n();
  const { stop } = item;
  const done = status === 'done';
  const current = status === 'current';
  const past = done;
  const fc = feasibilityColors[item.feasibility];
  const ev = content.evidence;
  const art = artOf(stop.id, content.art);

  // 도장 쾅 (scale 2.6 → 1) + 카드 흔들림
  const pop = useRef(new Animated.Value(popped ? 0 : 1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!popped) return;
    pop.setValue(0);
    Animated.timing(pop, {
      toValue: 1,
      duration: 450,
      easing: Easing.bezier(0.2, 1.6, 0.4, 1),
      useNativeDriver: true,
    }).start();
    Animated.sequence([
      Animated.delay(300),
      Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }, [popped, pop, shake]);
  // 방금 추가: 코랄 테두리가 퍼졌다 사라짐
  const fl = useRef(new Animated.Value(flash ? 0 : 1)).current;
  useEffect(() => {
    if (!flash) return;
    fl.setValue(0);
    Animated.timing(fl, { toValue: 1, duration: 1600, useNativeDriver: true }).start();
  }, [flash, fl]);
  const rot = ((pick(content.name).length * 37) % 24) - 12;

  return (
    <View style={branch ? styles.branchWrap : undefined}>
      {branch ? <View style={styles.branchLine} /> : null}
      <Animated.View
        style={[
          styles.card,
          current && styles.cardCurrent,
          mine && !current && styles.cardMine,
          flash && styles.cardFlash,
          {
            transform: [
              { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-3, 3] }) },
              { scale: fl.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.96, 1.01, 1] }) },
            ],
          },
        ]}
      >
        <View style={[styles.main, past && styles.mainPast]}>
          {art ? (
            <View style={styles.icon}>
              <Image source={art} style={[styles.artImg, past && styles.artPast]} />
            </View>
          ) : (
            <View style={[styles.icon, { backgroundColor: past ? '#8b9096' : kindColors[stop.kind] }]}>
              <Ionicons name={kindIcons[stop.kind]} size={22} color="#fff" />
            </View>
          )}

          <View style={styles.timeCol}>
            <Text style={[styles.time, past && styles.textPast]} numberOfLines={1}>
              {fmt(item.start)}
            </Text>
            {branch ? <Text style={styles.branchTag}>{tx('寄り道', '들르기')}</Text> : null}
            {item.deltaVsPlan !== 0 && !past ? (
              <Text numberOfLines={1} style={[styles.delta, { color: item.deltaVsPlan > 0 ? '#a12a1e' : '#17673a' }]}>
                {item.deltaVsPlan > 0 ? '+' : '−'}
                {t('min', { n: Math.abs(item.deltaVsPlan) })}
              </Text>
            ) : null}
          </View>

          <View style={[styles.body, done && styles.bodyWithStamp]}>
            {current ? (
              <View style={[styles.herePill, moving && styles.movingPill]}>
                <Text style={[styles.herePillText, moving && { color: '#7a5400' }]}>
                  {moving ? tx('移動中・着いたら自動で確認', '이동 중 · 도착하면 자동 확인') : t('nowHere')}
                </Text>
              </View>
            ) : null}
            <Text
              style={[styles.name, past && styles.namePast]}
              numberOfLines={past ? 1 : 2}
              onPress={onOpen}
              suppressHighlighting
            >
              {pick(content.name)}
              {flash ? <Text style={styles.flashTag}> {tx(' いま追加 ', ' 방금 추가 ')} </Text> : null}
            </Text>
            {nameTag}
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

            {below}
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
          </View>

          {done && skipped ? (
            <View style={styles.skippedChip}>
              <Text style={styles.skippedText}>{tx('スキップ', '건너뜀')}</Text>
            </View>
          ) : done ? (
            <Animated.View
              style={[
                styles.stamp,
                {
                  opacity: pop,
                  transform: [
                    { rotate: `${rot}deg` },
                    { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [2.6, 1] }) },
                  ],
                },
              ]}
            >
              <StampArt
                kind={stampKindOf(
                  item.stop.id,
                  item.stop.kind,
                  content.name.ja + content.name.ko + content.stamp.ja + content.stamp.ko,
                )}
                text={pick(content.stamp)}
                date={date}
                size={70}
              />
            </Animated.View>
          ) : null}
        </View>
        {footer}
      </Animated.View>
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
  skippedChip: {
    position: 'absolute',
    right: 12,
    top: 10,
    backgroundColor: '#f2f4f6',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  skippedText: { fontSize: 11, fontWeight: '800', color: '#8a939c' },
  cardMine: { borderColor: '#b9a3e6', borderStyle: 'dashed', backgroundColor: '#f6f1ff' },
  main: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14 },
  mainPast: { backgroundColor: '#eef0f2' },
  artImg: { width: '100%', height: '100%' },
  artPast: { opacity: 0.5, filter: 'grayscale(1)' },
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
    right: 8,
    top: 4,
  },
  cardFlash: { borderColor: colors.coral },
  flashTag: { fontSize: 10, fontWeight: '900', color: '#fff', backgroundColor: colors.coral },
  movingPill: { backgroundColor: '#fdf1d6' },
  branchWrap: { paddingLeft: 22 },
  branchLine: {
    position: 'absolute',
    left: 8,
    top: -12,
    width: 14,
    height: 40,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.coral,
    borderStyle: 'dashed',
    borderBottomLeftRadius: 10,
  },
  branchTag: { fontSize: 9, fontWeight: '900', color: colors.coral, marginTop: 1 },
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
  // iPhone에서 줄이 위아래 박스 위로 올라가던 문제 (민 2026-12-15): 줄을 이 칸 안에서만 그리도록 높이 고정 + 잘라내기
  legRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 44, height: LEG_H, overflow: 'hidden' },
  legLine: { position: 'absolute', left: LINE_X - 1.25, top: 3, height: LEG_H - 6, width: 2.5, borderRadius: 3 },
  legChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 4,
  },
  legText: { fontSize: 12, fontWeight: '800' },
  legArt: { width: 18, height: 18, borderRadius: 5, marginRight: -3 },
  routeBtn: {
    boxShadow: '0 2px 0 #027a37',
    backgroundColor: colors.naver,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  routeText: { fontSize: 12, fontWeight: '800', color: '#fff' },
});
