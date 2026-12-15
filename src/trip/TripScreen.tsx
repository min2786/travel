import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Fragment, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CONTENT, PLANS, TRIP_DATES } from '../data/daegu';
import { computeTimeline, dwellMinutes, fmt, mustLeaveBy, type StopKind } from '../engine';
import { useI18n, type StringKey } from '../i18n';
import { DETAILS } from '../data/daeguDetails';
import { PlaceSheet } from '../ui/PlaceSheet';
import { LegRow, StopCard } from '../ui/StopCard';
import { colors } from '../ui/theme';
import { useTripSim } from './useTripSim';

/** 지금 있는 곳을 마칠 때 버튼 문구. 이동·숙소는 다음 장소 "도착"으로. */
function doneLabel(kind: StopKind): StringKey {
  switch (kind) {
    case 'must':
      return 'doneSight';
    case 'cafe':
      return 'doneRest';
    case 'shop':
      return 'doneShop';
    case 'eat':
      return 'doneEnjoy';
    case 'end':
      return 'doneDepart';
    default:
      return 'arrived';
  }
}

type Menu = 'days' | 'yorimichi' | 'account' | null;

/** 여행 모드 첫 화면: 지금 머무는 곳 + 하루 타임라인. */
export function TripScreen() {
  const { t } = useI18n();
  const trip = useTripSim(PLANS);
  const [menu, setMenu] = useState<Menu>(null);
  const [viewDay, setViewDay] = useState<number | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const openStop = openId ? PLANS.flatMap((p) => p.stops).find((s) => s.id === openId) : undefined;
  const { current, next } = trip;

  // 날짜 캡슐에서 다른 날을 고르면 그날 일정을 미리 볼 수 있어요 (여행 진행은 그대로).
  const shownDay = viewDay ?? trip.dayIndex;
  const isLive = shownDay === trip.dayIndex;
  const timeline = useMemo(
    () => (isLive ? trip.timeline : computeTimeline(PLANS[shownDay], trip.allActuals[shownDay])),
    [isLive, trip.timeline, shownDay, trip.allActuals],
  );

  const stampCount = trip.allActuals.reduce(
    (n, a) => n + Object.values(a).filter((x) => x.leftAt !== undefined).length,
    0,
  );
  const mainLabel: StringKey = !trip.started ? 'start' : current ? doneLabel(current.stop.kind) : 'arrived';
  const toggle = (m: Menu) => setMenu((cur) => (cur === m ? null : m));

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.headerWrap}>
        <Header
          dayLabel={`${t('dayN', { n: shownDay + 1 })} · ${TRIP_DATES[shownDay]}`}
          menu={menu}
          onToggle={toggle}
        />
        {menu === 'days' ? (
          <View style={styles.dayStrip}>
            {PLANS.map((p, i) => (
              <Pressable
                key={p.day}
                style={[styles.dayChip, i === shownDay && styles.dayChipOn]}
                onPress={() => {
                  setViewDay(i === trip.dayIndex ? null : i);
                  setMenu(null);
                }}
              >
                <Text style={[styles.dayChipText, i === shownDay && styles.dayChipTextOn]}>
                  {t('dayN', { n: p.day })} · {TRIP_DATES[i]}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </SafeAreaView>

      {menu && menu !== 'days' ? <DropMenu menu={menu} onClose={() => setMenu(null)} /> : null}

      {isLive ? <NowPanel trip={trip} /> : null}

      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.listHead}>
          <Text style={styles.listTitle}>
            {t('dayN', { n: shownDay + 1 })} · {TRIP_DATES[shownDay]}
          </Text>
          <View style={styles.stampPill}>
            <Ionicons name="star-outline" size={13} color={colors.coral} />
            <Text style={styles.stampPillText}>{t('stamps', { n: stampCount })}</Text>
          </View>
        </View>

        {timeline.stops.map((item) => (
          <Fragment key={item.stop.id}>
            <LegRow item={item} content={CONTENT[item.stop.id]} />
            <StopCard
              item={item}
              content={CONTENT[item.stop.id]}
              date={TRIP_DATES[shownDay]}
              isNext={isLive && item === next && trip.started}
              onToggleSkip={() => trip.toggleSkip(item.stop.id)}
              onOpen={() => setOpenId(item.stop.id)}
            />
          </Fragment>
        ))}
        <Text style={styles.sample}>{t('sample')}</Text>
      </ScrollView>

      {openStop ? (
        <PlaceSheet
          visible
          kind={openStop.kind}
          content={CONTENT[openStop.id]}
          detail={DETAILS[openStop.id]}
          onClose={() => setOpenId(null)}
        />
      ) : null}

      <SafeAreaView edges={['bottom']} style={styles.foot}>
        <View style={styles.footRow}>
          <Pressable onPress={trip.reset} style={styles.btn2}>
            <Text style={styles.btn2Text} numberOfLines={1}>
              {t('reset')}
            </Text>
          </Pressable>
          <Pressable onPress={() => trip.fastForward(15)} style={styles.clock} disabled={!current}>
            <Text style={styles.clockLabel} numberOfLines={1}>
              {t('demoClock')}
            </Text>
            <Text style={styles.clockTime} numberOfLines={1}>
              {fmt(trip.now)}
              {current ? ` ${t('plus15')}` : ''}
            </Text>
          </Pressable>
          {trip.dayDone ? (
            trip.isLastDay ? (
              <View style={[styles.btn, styles.btnDone]}>
                <Text style={styles.btnText}>🎉</Text>
              </View>
            ) : (
              <Pressable
                onPress={() => {
                  trip.goNextDay();
                  setViewDay(null);
                }}
                style={styles.btn}
              >
                <Text style={styles.btnText} numberOfLines={1}>
                  {t('nextDay', { n: trip.day + 1 })}
                </Text>
              </Pressable>
            )
          ) : (
            <Pressable
              onPress={() => {
                trip.arrive();
                setViewDay(null);
              }}
              style={styles.btn}
            >
              <Text style={styles.btnText} numberOfLines={1}>
                {t(mainLabel)}
              </Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

function Header({
  dayLabel,
  menu,
  onToggle,
}: {
  dayLabel: string;
  menu: Menu;
  onToggle: (m: Menu) => void;
}) {
  const { t } = useI18n();
  return (
    <View style={styles.bar}>
      <Image
        source={require('../../assets/brand/wordmark.png')}
        style={styles.brand}
        resizeMode="contain"
        accessibilityLabel="ミチクサ韓国"
      />
      <Pressable style={styles.dateCap} onPress={() => onToggle('days')}>
        <Text style={styles.dateCapText} numberOfLines={1}>
          {dayLabel}
        </Text>
        <Ionicons name={menu === 'days' ? 'chevron-up' : 'chevron-down'} size={14} color={colors.navy} />
      </Pressable>
      <View style={{ flex: 1 }} />
      <Pressable style={styles.iconBtn} onPress={() => onToggle('yorimichi')} accessibilityLabel={t('yorimichi')}>
        <Ionicons name="git-branch-outline" size={22} color={colors.coral} />
      </Pressable>
      <Pressable style={styles.accBtn} onPress={() => onToggle('account')} accessibilityLabel={t('account')}>
        <Ionicons name="person-outline" size={18} color={colors.navy} />
      </Pressable>
    </View>
  );
}

function DropMenu({ menu, onClose }: { menu: Exclude<Menu, null | 'days'>; onClose: () => void }) {
  const { t, lang, setLang } = useI18n();
  return (
    <>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <SafeAreaView edges={['top']} style={styles.menuWrap} pointerEvents="box-none">
        <View style={styles.menu}>
          {menu === 'account' ? (
            <>
              <Pressable onPress={onClose} style={styles.menuItem}>
                <Text style={styles.menuItemText}>{t('shareTrip')}</Text>
                <Text style={styles.menuItemSub}>LINE · PDF · {t('comingSoon')}</Text>
              </Pressable>
              <Text style={styles.menuHead}>{t('language')}</Text>
              <View style={styles.langRow}>
                {(['ja', 'ko'] as const).map((l) => (
                  <Pressable
                    key={l}
                    style={[styles.langBtn, lang === l && styles.langOn]}
                    onPress={() => {
                      setLang(l);
                      onClose();
                    }}
                  >
                    <Text style={[styles.langText, lang === l && styles.langTextOn]}>
                      {l === 'ja' ? '日本語' : '한국어'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <>
              <Text style={styles.menuHead}>{t('yorimichi')}</Text>
              <Text style={styles.menuBody}>{t('comingSoon')}</Text>
            </>
          )}
        </View>
      </SafeAreaView>
    </>
  );
}

function NowPanel({ trip }: { trip: ReturnType<typeof useTripSim> }) {
  const { t, pick } = useI18n();
  const { current, next, timeline } = trip;
  const dur = (m: number) =>
    m < 60 ? t('min', { n: m }) : m % 60 ? t('hourMin', { h: Math.floor(m / 60), m: m % 60 }) : t('hourOnly', { h: m / 60 });

  if (trip.dayDone) {
    return (
      <View style={styles.now}>
        <Text style={styles.nowStay} numberOfLines={2}>
          {trip.isLastDay ? t('tripDone') : t('dayDone')}
        </Text>
      </View>
    );
  }

  if (!current) {
    return (
      <View style={styles.now}>
        <View style={styles.nowR1}>
          <Ionicons name="navigate-outline" size={14} color="#fff" />
          <Text style={styles.nowR1Text}>{t('nextStop')}</Text>
        </View>
        <Text style={styles.nowStay} numberOfLines={1} adjustsFontSizeToFit>
          {next ? `${fmt(next.arrive)} ${pick(CONTENT[next.stop.id].name)}` : ''}
        </Text>
      </View>
    );
  }

  const stayed = dwellMinutes(trip.actuals[current.stop.id], trip.now);
  const avg = current.stop.stayMin;
  const late = avg > 0 && stayed > avg;
  const pct = avg > 0 ? Math.min(100, Math.round((stayed / avg) * 100)) : 100;
  const leaveBy = mustLeaveBy(timeline);
  const nextDelta = next?.deltaVsPlan ?? 0;
  // 머문 시간이 길어지면 큰 글자가 한 줄을 다 쓰므로, 초과 시간은 아래 안내 줄로 내려요.
  const right = late
    ? ''
    : nextDelta < 0
      ? t('ahead', { n: -nextDelta })
      : nextDelta > 0
        ? t('behind', { n: nextDelta })
        : t('onTime');
  const hint = late
    ? `${t('overBy', { d: dur(stayed - avg) })} · ${t('lateHint')}`
    : leaveBy !== undefined
      ? t('leaveBy', { t: fmt(leaveBy) })
      : '';

  return (
    <View style={[styles.now, late && styles.nowLate]}>
      <View style={styles.nowR1}>
        <Ionicons name="locate-outline" size={14} color="#fff" />
        <Text style={styles.nowR1Text} numberOfLines={1}>
          {t('nowAt', { name: pick(CONTENT[current.stop.id].name) })}
        </Text>
      </View>
      <View style={styles.nowR2}>
        <Text style={styles.nowStay} numberOfLines={1} adjustsFontSizeToFit>
          {t('stayedBig', { d: dur(stayed) })}
        </Text>
        {right ? (
          <Text style={styles.nowRight} numberOfLines={2}>
            {right}
          </Text>
        ) : null}
      </View>
      {avg > 0 ? (
        <View style={styles.track}>
          <View style={[styles.trackFill, { width: `${pct}%` }]} />
        </View>
      ) : null}
      {hint ? <Text style={styles.nowHint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  headerWrap: { backgroundColor: '#fff', zIndex: 2 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 14, paddingVertical: 8 },
  brand: { width: 116, height: 22, marginRight: 6, flexShrink: 0 },
  dateCap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.bg,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexShrink: 0,
  },
  dateCapText: { fontSize: 12.5, fontWeight: '800', color: colors.navy },
  iconBtn: { width: 34, height: 36, alignItems: 'center', justifyContent: 'center' },
  accBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#9aa3ad',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  dayStrip: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  dayChip: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.bg },
  dayChipOn: { backgroundColor: colors.navy },
  dayChipText: { fontSize: 12, fontWeight: '800', color: colors.navy },
  dayChipTextOn: { color: '#fff' },
  menuWrap: { position: 'absolute', top: 44, right: 12, left: 12, zIndex: 10, alignItems: 'flex-end' },
  menu: {
    width: 220,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  menuItem: { gap: 2, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  menuItemText: { fontSize: 14, fontWeight: '800', color: colors.navy },
  menuItemSub: { fontSize: 11, color: colors.sub },
  menuHead: { fontSize: 12, fontWeight: '800', color: colors.sub },
  menuBody: { fontSize: 13, color: colors.navy },
  langRow: { flexDirection: 'row', gap: 6 },
  langBtn: { flex: 1, alignItems: 'center', borderRadius: 10, paddingVertical: 8, backgroundColor: colors.bg },
  langOn: { backgroundColor: colors.navy },
  langText: { fontSize: 13, fontWeight: '800', color: colors.navy },
  langTextOn: { color: '#fff' },
  // 시안 .now 와 같은 값 (padding 16/18/18, gap 9, 33px)
  now: { backgroundColor: colors.teal, paddingTop: 16, paddingHorizontal: 18, paddingBottom: 18, gap: 9 },
  nowLate: { backgroundColor: '#8a5f00' },
  nowR1: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nowR1Text: { fontSize: 13.5, fontWeight: '700', color: '#fff', flexShrink: 1 },
  nowR2: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  nowStay: { fontSize: 33, lineHeight: 36, fontWeight: '900', color: '#fff', flexShrink: 1 },
  nowRight: { marginLeft: 'auto', fontSize: 13, fontWeight: '700', color: '#fff', textAlign: 'right', maxWidth: 130, marginBottom: 3 },
  track: { height: 7, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  trackFill: { height: '100%', backgroundColor: '#fff', borderRadius: 3 },
  nowHint: { fontSize: 12, color: 'rgba(255,255,255,0.95)' },
  list: { padding: 14, paddingBottom: 40 },
  listHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 2,
  },
  listTitle: { fontSize: 15, fontWeight: '800', color: colors.sub },
  stampPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fde7e2',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stampPillText: { fontSize: 12, fontWeight: '800', color: colors.coral },
  sample: { fontSize: 11, color: colors.sub, marginTop: 18, lineHeight: 16 },
  foot: { backgroundColor: 'transparent' },
  footRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  btn2: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 26,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d5dae0',
  },
  btn2Text: { fontSize: 13, fontWeight: '800', color: colors.navy },
  clock: { alignItems: 'center', minWidth: 84 },
  clockLabel: { fontSize: 9, fontWeight: '700', color: colors.sub },
  clockTime: { fontSize: 13, fontWeight: '900', color: colors.navy, fontVariant: ['tabular-nums'] },
  btn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 28,
    backgroundColor: colors.coral,
    alignItems: 'center',
    shadowColor: colors.coral,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  btnDone: { backgroundColor: colors.teal },
  btnText: { fontSize: 16, fontWeight: '900', color: '#fff' },
});
