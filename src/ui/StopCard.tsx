import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from './Tap';

import type { StopContent } from '../data/daegu';
import { fmt, type Leg, type TimelineStop } from '../engine';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useI18n } from '../i18n';
import { StampArt, stampKindOf } from './StampArt';
import { artOf } from './art';
import { moveArt } from './move';
import { colors, feasibilityColors, kindColors, kindIcons, mediaMarks } from './theme';

/** 이동 줄 (이 블록 → 다음 블록). 누르면 "이동 방법 고르기" 시트. */
export function LegRow({
  item,
  done,
  onPress,
  nav,
  toName,
  onNav,
  onNavEnd,
  transit,
}: {
  item: TimelineStop;
  done: boolean;
  onPress: () => void;
  /** 이 구간이 길 안내 중이면 지금 단계 (민 2026-12-15 줄 안 미니 길 안내) */
  nav?: number | null;
  toName?: string;
  onNav?: () => void;
  onNavEnd?: () => void;
  /** 버스·지하철 구간이면 공공데이터 실시간 안내 (민 2026-12-16: 미니 내비 자리를 대중교통 안내로) */
  transit?: { title: string; sub: string; live: boolean } | null;
}) {
  const { t } = useI18n();
  if (!item.legIn) return null;
  const c = feasibilityColors[item.legIn.feasibility];
  const { leg } = item.legIn;
  if (nav != null && !done) return <NavBar leg={leg} k={nav} toName={toName ?? ''} onEnd={onNavEnd} />;
  if (transit && !done) return <TransitBar leg={leg} info={transit} onPress={onPress} onNav={onNav ?? onPress} />;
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
          // 길찾기 = 이 줄이 바로 길 안내 바로 바뀌어요. 이동 수단 칩은 그대로 수단 고르기 시트
          <Pressable style={styles.routeBtn} onPress={onNav ?? onPress} hitSlop={6} testID="leg-route">
            <Text style={styles.routeText}>{t('route')}</Text>
          </Pressable>
        ) : null}
      </Pressable>
    </View>
  );
}

type NavIcon = 's' | 'r' | 'l' | 'bus' | 'car' | 'pin';
/** 이동 수단별 안내 단계 (시연용 · 실제 앱은 GPS + 경로 API의 회전 지점으로) */
function navSteps(mode: string, to: string): [NavIcon, string, string, string, string, string][] {
  const arrive: [NavIcon, string, string, string, string, string] = [
    'pin',
    `${to}に到着`,
    `${to} 도착`,
    '',
    '到着しました',
    '도착했어요',
  ];
  if (mode === 'taxi')
    return [
      ['s', 'タクシー乗り場まで直進', '택시 타는 곳까지 직진', '40m', '徒歩1分', '도보 1분'],
      ['car', 'タクシーで移動中', '택시로 이동 중', '3.2km', '残り約9分', '약 9분 남음'],
      ['r', '右側で降ります', '오른쪽에 내려요', '200m', 'まもなく到着', '곧 도착'],
      arrive,
    ];
  if (mode === 'subway' || mode === 'train')
    return [
      ['s', '半月堂駅2番出口まで', '반월당역 2번 출구까지', '120m', '徒歩2分', '도보 2분'],
      ['bus', '地下鉄で2駅移動', '지하철 2정거장 이동', '', '残り約6分', '약 6분 남음'],
      ['l', '3番出口を出て左', '3번 출구로 나와 왼쪽', '90m', '徒歩1分', '도보 1분'],
      arrive,
    ];
  if (mode === 'bus')
    return [
      ['s', 'バス停まで直進', '정류장까지 직진', '150m', '徒歩2分・バス3分後', '도보 2분 · 버스 3분 후'],
      ['bus', 'バスで移動中', '버스로 이동 중', '', 'あと4停留所', '4정거장 남음'],
      ['r', '降りて右へ', '내려서 오른쪽', '60m', '徒歩1分', '도보 1분'],
      arrive,
    ];
  return [
    ['s', '直進', '직진', '120m', '残り7分', '7분 남음'],
    ['r', '右へ進む', '오른쪽으로 이동', '80m', '残り5分', '5분 남음'],
    ['l', '左の路地へ', '왼쪽 골목으로', '40m', '残り2分', '2분 남음'],
    arrive,
  ];
}
export const navStepCount = (mode: string) => navSteps(mode, '').length;

const G = '#1f9d55';
function NavArrow({ k }: { k: NavIcon }) {
  return (
    <Svg viewBox="0 0 32 32" width={30} height={30}>
      {k === 'r' ? (
        <>
          <Path d="M9 27V16a4 4 0 0 1 4-4h9" fill="none" stroke={G} strokeWidth={4} strokeLinecap="round" />
          <Path d="M19 6l7 6-7 6z" fill={G} />
        </>
      ) : k === 'l' ? (
        <>
          <Path d="M23 27V16a4 4 0 0 0-4-4h-9" fill="none" stroke={G} strokeWidth={4} strokeLinecap="round" />
          <Path d="M13 6l-7 6 7 6z" fill={G} />
        </>
      ) : k === 's' ? (
        <>
          <Path d="M16 28V9" fill="none" stroke={G} strokeWidth={4} strokeLinecap="round" />
          <Path d="M9 12l7-8 7 8z" fill={G} />
        </>
      ) : k === 'bus' ? (
        <>
          <Rect x={7} y={5} width={18} height={20} rx={4} fill={G} />
          <Rect x={10} y={8} width={12} height={7} rx={1.5} fill="#fff" />
          <Circle cx={11.5} cy={20} r={1.6} fill="#fff" />
          <Circle cx={20.5} cy={20} r={1.6} fill="#fff" />
          <Path d="M10 25v3M22 25v3" stroke={G} strokeWidth={3} strokeLinecap="round" />
        </>
      ) : k === 'car' ? (
        <>
          <Path d="M6 18l2.5-7a3 3 0 0 1 2.8-2h9.4a3 3 0 0 1 2.8 2L26 18v6H6z" fill={G} />
          <Rect x={9} y={12} width={14} height={5} rx={1.5} fill="#fff" />
          <Circle cx={10.5} cy={21} r={1.7} fill="#fff" />
          <Circle cx={21.5} cy={21} r={1.7} fill="#fff" />
        </>
      ) : (
        <>
          <Path d="M16 29s-9-9.4-9-16a9 9 0 0 1 18 0c0 6.6-9 16-9 16z" fill="#FC573F" />
          <Circle cx={16} cy={13} r={3.6} fill="#fff" />
        </>
      )}
    </Svg>
  );
}

/** 이동 줄이 그 자리에서 길 안내 바로 바뀌어요 (스프링). 마지막 단계는 연한 코랄 + 핀 */
function NavBar({ leg, k, toName, onEnd }: { leg: Leg; k: number; toName: string; onEnd?: () => void }) {
  const { t, tx } = useI18n();
  const steps = navSteps(leg.mode, toName);
  const st = steps[Math.min(k, steps.length - 1)];
  const arr = st[0] === 'pin';
  const sc = useRef(new Animated.Value(0.85)).current;
  useEffect(() => {
    sc.setValue(0.85);
    Animated.spring(sc, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }).start();
  }, [sc]);
  const title = tx(st[1], st[2]);
  return (
    <View style={styles.navWrap}>
      <LegLine tone="ok" tall />
      <Animated.View style={[styles.navb, arr && styles.navArr, { transform: [{ scale: sc }] }]} testID="nav-bar">
        <NavArrow k={st[0]} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.navT} numberOfLines={1}>
            {title}
            {st[3] ? ` · ${st[3]}` : ''}
          </Text>
          <Text style={[styles.navS, arr && { color: '#e5533d' }]} numberOfLines={1}>
            {tx(`${t(leg.mode)} 案内中・${st[4]}`, `${t(leg.mode)} 안내 중 · ${st[5]}`)}
          </Text>
        </View>
        <Pressable style={styles.navX} onPress={onEnd} hitSlop={6} testID="nav-end">
          <Text style={styles.navXT}>{tx('終了 ✕', '종료 ✕')}</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** 이동 줄 자리의 대중교통 안내 (초록 박스): "503번 버스 3분 후 · 바로 가요" / "약령시앞 정류장까지 걸어서 3분" */
function TransitBar({
  leg,
  info,
  onPress,
  onNav,
}: {
  leg: Leg;
  info: { title: string; sub: string; live: boolean };
  onPress: () => void;
  onNav: () => void;
}) {
  const { t, tx } = useI18n();
  return (
    <View style={styles.navWrap}>
      <LegLine tone="ok" tall />
      <Pressable style={styles.navb} onPress={onPress} testID="transit-bar">
        <Image source={moveArt(leg.mode, leg.art)} style={styles.trArt} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.navT} numberOfLines={1}>
            {info.title}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={[styles.trTag, !info.live && styles.trTagEst]}>
              {info.live ? <View style={styles.trDot} /> : null}
              <Text style={[styles.trTagT, !info.live && { color: '#6b7682' }]}>
                {info.live ? tx('リアルタイム', '실시간') : tx('時刻表の目安', '시간표 기준')}
              </Text>
            </View>
            <Text style={styles.navS} numberOfLines={1}>
              {info.sub}
            </Text>
          </View>
        </View>
        <Pressable style={styles.routeBtn} onPress={onNav} hitSlop={6} testID="transit-route">
          <Text style={styles.routeText}>{t('route')}</Text>
        </Pressable>
      </Pressable>
    </View>
  );
}

function LegLine({ tone, tall }: { tone: 'past' | 'ok' | 'tight' | 'impossible'; tall?: boolean }) {
  if (tone === 'ok' || tone === 'past') {
    return (
      <View
        style={[
          styles.legLine,
          tall && { top: 0, bottom: 0 },
          { backgroundColor: tone === 'past' ? '#c4cbd3' : '#2fb36a' },
        ]}
      />
    );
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
const LEG_H = 52; // 카드↔이동 줄 간격 2배 (민 2026-12-15, 42→52)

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
  /** 기존 계획에 추가·변경된 일정 */
  modified?: boolean;
  /** AI 추천으로 추가된 일정 */
  aiAdded?: boolean;
  /** 들르기로 끼워 넣은 카드 (들여쓰기 + 점선) */
  branch?: boolean;
  /** 장소 이름을 누르면 세부창 */
  onOpen: () => void;
  /** 카드 길게 누르기 (함께/나만 바꾸기) */
  onLong?: () => void;
  /** 카드 테두리 안 아래쪽에 붙는 내용 (여행자 후기) */
  footer?: ReactNode;
  /** 길게 눌렀을 때 카드가 갈라지며 사이에 펼쳐지는 일정 설정 패널 */
  panel?: ReactNode;
  /** 이름 뒤 태그 (친구가 넣은 일정 등) */
  nameTag?: ReactNode;
  /** 설명 줄 아래 추가 줄 (친구 한마디, 참가 인원 등) */
  below?: ReactNode;
  /** 그날 붐빔 예측 한 줄 (공공데이터 집중률, 없으면 안 보여요) */
  crowd?: ReactNode;
  /** 따로 또 같이: 나만의 자유시간 카드 (보라 점선) */
  mine?: boolean;
  /** ⋯ 메뉴로 건너뛴 장소: 도장 대신 회색 "건너뜀" */
  skipped?: boolean;
  /** 끌어서 옮기는 손잡이 (오른쪽 끝) */
  grip?: ReactNode;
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
  modified,
  aiAdded,
  branch,
  onOpen,
  onLong,
  footer,
  nameTag,
  below,
  crowd,
  panel,
  mine,
  skipped,
  grip,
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
  const enter = useRef(new Animated.Value(flash ? 0 : 1)).current;
  useEffect(() => {
    if (!flash) return;
    fl.setValue(0);
    Animated.timing(fl, { toValue: 1, duration: 1600, useNativeDriver: true }).start();
    enter.setValue(0);
    Animated.spring(enter, {
      toValue: 1,
      stiffness: 210,
      damping: 13,
      mass: 0.72,
      useNativeDriver: true,
    }).start();
  }, [flash, fl, enter]);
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
            opacity: enter.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] }),
            transform: [
              { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-3, 3] }) },
              { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) },
              {
                scale: Animated.multiply(
                  fl.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.96, 1.01, 1] }),
                  enter.interpolate({ inputRange: [0, 0.72, 1], outputRange: [0.86, 1.035, 1] }),
                ),
              },
            ],
          },
        ]}
      >
        {/* 카드 어디를 눌러도 상세 페이지 (민 2026-12-15, 전에는 제목만) */}
        <Pressable
          style={[styles.main, past && styles.mainPast]}
          onPress={onOpen}
          onLongPress={onLong}
          delayLongPress={550}
          testID="card-open"
        >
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
            <View style={styles.nameRow}>
              <Text style={[styles.name, styles.nameFlex, past && styles.namePast]} numberOfLines={past ? 1 : 2} suppressHighlighting>
                {pick(content.name)}
                {flash ? <Text style={styles.flashTag}> {tx(' いま追加 ', ' 방금 추가 ')} </Text> : null}
              </Text>
              {modified ? (
                <View style={styles.modifiedMark} accessibilityLabel={tx('変更した予定', '변경된 일정')}>
                  <Ionicons name="pencil" size={10} color="#8b6a22" />
                  {aiAdded ? <Ionicons name="sparkles" size={10} color="#8b6a22" /> : null}
                </View>
              ) : null}
            </View>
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

            {past ? null : crowd}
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
          {grip}
        </Pressable>
        {panel}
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
  icon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  cardFlash: { borderColor: colors.coral, backgroundColor: '#fff9f6' },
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
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nameFlex: { flexShrink: 1 },
  modifiedMark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 3,
    backgroundColor: '#f7f0df',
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
  // iPhone에서 줄이 위아래 박스 위로 올라가던 문제 (민 2026-12-15): 줄을 이 칸 안에서만 그리도록 높이 고정 + 잘라내기
  legRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 44, height: LEG_H, overflow: 'hidden' },
  // 높이 대신 top/bottom으로 줄 길이를 정해요 (길 안내 바로 줄이 길어져도 끊기지 않게, 민 2026-12-15)
  legLine: { position: 'absolute', left: LINE_X - 1.25, top: 3, bottom: 3, width: 2.5, borderRadius: 3 },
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
  navWrap: { paddingLeft: 44, paddingRight: 4, paddingVertical: 6, overflow: 'hidden' },
  navb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingLeft: 10,
    paddingRight: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#bfe6cc',
    backgroundColor: '#e9f7ee',
  },
  navArr: { backgroundColor: '#fff1ed', borderColor: '#f6c3b8' },
  trArt: { width: 30, height: 30, borderRadius: 8 },
  trTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: '#bfe6cc',
  },
  trTagEst: { borderColor: '#d5dae0' },
  trDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#e5533d' },
  trTagT: { fontSize: 10, fontWeight: '900', color: '#1f9d55' },
  navT: { fontSize: 14.5, fontWeight: '900', color: colors.navy },
  navS: { fontSize: 11.5, fontWeight: '800', color: '#1f9d55' },
  navX: {
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#d5dae0',
  },
  navXT: { fontSize: 12, fontWeight: '800', color: '#5b6876' },
  routeText: { fontSize: 12, fontWeight: '800', color: '#fff' },
});
