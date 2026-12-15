import { StatusBar } from 'expo-status-bar';
import { Fragment } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CONTENT, PLANS, TRIP_DATES, TRIP_TITLE } from '../data/daegu';
import { dwellMinutes, fmt, mustLeaveBy, type StopKind } from '../engine';
import { useI18n, type StringKey } from '../i18n';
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

/** 여행 모드 첫 화면: 지금 머무는 곳 + 하루 타임라인. */
export function TripScreen() {
  const { t, pick, lang, setLang } = useI18n();
  const trip = useTripSim(PLANS);
  const { timeline, current, next } = trip;

  const mainLabel: StringKey = !trip.started ? 'start' : current ? doneLabel(current.stop.kind) : 'arrived';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar style="dark" />

      {/* 상단 바 */}
      <View style={styles.bar}>
        <Text style={styles.brand}>ミチクサ韓国</Text>
        <View style={styles.dayChip}>
          <Text style={styles.dayChipText}>
            {t('dayN', { n: trip.day })} · {TRIP_DATES[trip.dayIndex]}
          </Text>
        </View>
        <View style={{ flex: 1 }} />
        <View style={styles.langSwitch}>
          {(['ja', 'ko'] as const).map((l) => (
            <Pressable key={l} onPress={() => setLang(l)} style={[styles.langBtn, lang === l && styles.langOn]}>
              <Text style={[styles.langText, lang === l && styles.langTextOn]}>{l === 'ja' ? 'JA' : 'KO'}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* 상단 고정: 지금 머무는 곳 */}
      <NowPanel trip={trip} />

      <ScrollView contentContainerStyle={styles.list}>
        <Text style={styles.tripTitle}>{pick(TRIP_TITLE)}</Text>
        {timeline.stops.map((item) => (
          <Fragment key={item.stop.id}>
            <LegRow item={item} />
            <StopCard
              item={item}
              content={CONTENT[item.stop.id]}
              isNext={item === next && trip.started}
              onToggleSkip={() => trip.toggleSkip(item.stop.id)}
            />
          </Fragment>
        ))}
        <Text style={styles.sample}>{t('sample')}</Text>
      </ScrollView>

      {/* 하단 버튼 */}
      <SafeAreaView edges={['bottom']} style={styles.foot}>
        <View style={styles.footRow}>
          <Pressable onPress={trip.reset} style={styles.btn2}>
            <Text style={styles.btn2Text}>{t('reset')}</Text>
          </Pressable>
          <Pressable onPress={() => trip.fastForward(15)} style={styles.clock} disabled={!current}>
            <Text style={styles.clockLabel}>{t('demoClock')}</Text>
            <Text style={styles.clockTime}>
              {fmt(trip.now)} {current ? t('plus15') : ''}
            </Text>
          </Pressable>
          {trip.dayDone ? (
            trip.isLastDay ? (
              <View style={[styles.btn, styles.btnDone]}>
                <Text style={styles.btnText}>🎉</Text>
              </View>
            ) : (
              <Pressable onPress={trip.goNextDay} style={styles.btn}>
                <Text style={styles.btnText}>{t('nextDay', { n: trip.day + 1 })}</Text>
              </Pressable>
            )
          ) : (
            <Pressable onPress={trip.arrive} style={styles.btn}>
              <Text style={styles.btnText}>{t(mainLabel)}</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    </SafeAreaView>
  );
}

function NowPanel({ trip }: { trip: ReturnType<typeof useTripSim> }) {
  const { t, pick } = useI18n();
  const { current, next, timeline } = trip;

  if (trip.dayDone) {
    return (
      <View style={styles.now}>
        <Text style={styles.nowBig}>{trip.isLastDay ? t('tripDone') : t('dayDone')}</Text>
      </View>
    );
  }

  if (!current) {
    return (
      <View style={styles.now}>
        <Text style={styles.nowLabel}>{t('nextStop')}</Text>
        <Text style={styles.nowName}>
          {next ? `${fmt(next.arrive)}  ${pick(CONTENT[next.stop.id].name)}` : ''}
        </Text>
      </View>
    );
  }

  const stayed = dwellMinutes(trip.actuals[current.stop.id], trip.now);
  const leaveBy = mustLeaveBy(timeline);
  const nextDelta = next?.deltaVsPlan ?? 0;
  const deltaText =
    nextDelta < 0
      ? t('ahead', { n: -nextDelta })
      : nextDelta > 0
        ? t('behind', { n: nextDelta })
        : t('onTime');
  const over = stayed > current.stop.stayMin && current.stop.stayMin > 0;

  return (
    <View style={styles.now}>
      <View style={styles.nowTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.nowLabel}>{t('nowHere')}</Text>
          <Text style={styles.nowName} numberOfLines={1}>
            {pick(CONTENT[current.stop.id].name)}
          </Text>
        </View>
        <View style={styles.stayBox}>
          <Text style={styles.stayLabel}>{t('stayed')}</Text>
          <Text style={[styles.stayValue, over && { color: colors.coral }]}>{t('min', { n: stayed })}</Text>
          {current.stop.stayMin > 0 ? (
            <Text style={styles.stayPlan}>{t('stayPlan', { n: current.stop.stayMin })}</Text>
          ) : null}
        </View>
      </View>
      <Text style={[styles.hint, { color: nextDelta > 0 ? '#a12a1e' : '#17673a' }]}>{deltaText}</Text>
      {leaveBy !== undefined ? <Text style={styles.hintSub}>{t('leaveBy', { t: fmt(leaveBy) })}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#fff',
  },
  brand: { fontSize: 18, fontWeight: '900', color: colors.coral },
  dayChip: { backgroundColor: colors.bg, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  dayChipText: { fontSize: 12, fontWeight: '800', color: colors.navy },
  langSwitch: { flexDirection: 'row', backgroundColor: colors.bg, borderRadius: 12, padding: 2 },
  langBtn: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 },
  langOn: { backgroundColor: colors.navy },
  langText: { fontSize: 11, fontWeight: '800', color: colors.sub },
  langTextOn: { color: '#fff' },
  now: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingBottom: 12,
    paddingTop: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 4,
  },
  nowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nowLabel: { fontSize: 11, fontWeight: '800', color: colors.coral },
  nowName: { fontSize: 18, fontWeight: '900', color: colors.navy },
  nowBig: { fontSize: 17, fontWeight: '900', color: colors.teal, paddingVertical: 6 },
  stayBox: { alignItems: 'flex-end' },
  stayLabel: { fontSize: 10, fontWeight: '700', color: colors.sub },
  stayValue: { fontSize: 22, fontWeight: '900', color: colors.navy, fontVariant: ['tabular-nums'] },
  stayPlan: { fontSize: 10, color: colors.sub },
  hint: { fontSize: 13, fontWeight: '800' },
  hintSub: { fontSize: 12, color: colors.sub },
  list: { padding: 14, paddingBottom: 40 },
  tripTitle: { fontSize: 13, fontWeight: '800', color: colors.sub, marginBottom: 8 },
  sample: { fontSize: 11, color: colors.sub, marginTop: 18, lineHeight: 16 },
  foot: { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.line },
  footRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  btn2: { paddingHorizontal: 12, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.bg },
  btn2Text: { fontSize: 13, fontWeight: '800', color: colors.navy },
  clock: { alignItems: 'center', paddingHorizontal: 4 },
  clockLabel: { fontSize: 9, fontWeight: '700', color: colors.sub },
  clockTime: { fontSize: 13, fontWeight: '900', color: colors.navy, fontVariant: ['tabular-nums'] },
  btn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.coral,
    alignItems: 'center',
  },
  btnDone: { backgroundColor: colors.teal },
  btnText: { fontSize: 15, fontWeight: '900', color: '#fff' },
});
