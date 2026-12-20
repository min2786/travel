/**
 * 그날 날씨·미세먼지 한 줄 카드 + 출처 한 줄 (민 2026-12-20, 공공데이터 기상청·에어코리아).
 * 예보가 없으면 아무것도 그리지 않아요. 미세먼지 수치는 측정값 그대로(등급은 환경부 기준표).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { pm10Grade, pm25Grade, type WAir, type WDay } from '../lib/weather';
import { colors } from '../ui/theme';

const GRADE_COLOR = ['#2e9e6b', '#c28a00', '#d9622b', '#c0392b'];

export function WeatherCard({ data }: { data: { day: WDay; air?: WAir } | null }) {
  const { tx } = useI18n();
  if (!data) return null;
  const { day, air } = data;
  const grade = [
    tx('良い', '좋음', 'Good'),
    tx('普通', '보통', 'Fair'),
    tx('悪い', '나쁨', 'Poor'),
    tx('非常に悪い', '매우 나쁨', 'Very poor'),
  ];
  const label =
    day.pty === 3
      ? tx('雪', '눈', 'Snow')
      : day.pty === 2
        ? tx('みぞれ', '진눈깨비', 'Sleet')
        : day.pty === 4
          ? tx('にわか雨', '소나기', 'Showers')
          : day.pty === 1
            ? tx('雨', '비', 'Rain')
            : day.sky === 1
              ? tx('晴れ', '맑음', 'Sunny')
              : day.sky === 3
                ? tx('雲多め', '구름 많음', 'Mostly cloudy')
                : day.sky === 4
                  ? tx('くもり', '흐림', 'Cloudy')
                  : '';
  const icon: React.ComponentProps<typeof Ionicons>['name'] = day.pty
    ? day.pty === 3
      ? 'snow-outline'
      : 'rainy-outline'
    : day.sky === 1
      ? 'sunny-outline'
      : day.sky === 3
        ? 'partly-sunny-outline'
        : 'cloud-outline';
  const g10 = air?.pm10 !== undefined ? pm10Grade(air.pm10) : undefined;
  const g25 = air?.pm25 !== undefined ? pm25Grade(air.pm25) : undefined;
  return (
    <View style={s.card} testID="weather-card">
      <Ionicons name={icon} size={22} color={colors.coral} />
      <View style={s.mid}>
        <Text style={s.main}>
          {label ? `${label}  ` : ''}
          {day.tmin !== undefined ? `${day.tmin}°` : ''}
          {day.tmin !== undefined && day.tmax !== undefined ? ' / ' : ''}
          {day.tmax !== undefined ? `${day.tmax}°` : ''}
        </Text>
        <Text style={s.sub}>
          {day.pop !== undefined ? `${tx('降水確率', '강수확률', 'Rain chance')} ${day.pop}%` : ''}
        </Text>
      </View>
      {air && (g10 !== undefined || g25 !== undefined) ? (
        <View style={s.air}>
          {g10 !== undefined ? (
            <Text style={[s.airT, { color: GRADE_COLOR[g10] }]}>
              {tx('PM10', 'PM10', 'PM10')} {air.pm10} {grade[g10]}
            </Text>
          ) : null}
          {g25 !== undefined ? (
            <Text style={[s.airT, { color: GRADE_COLOR[g25] }]}>
              {tx('PM2.5', 'PM2.5', 'PM2.5')} {air.pm25} {grade[g25]}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function WeatherSource({ show }: { show: boolean }) {
  const { tx } = useI18n();
  if (!show) return null;
  return (
    <Text style={s.source}>
      {tx('出典：韓国気象庁・韓国環境公団（公共データ）', '출처: 기상청·한국환경공단(공공데이터)', 'Source: KMA & Korea Environment Corp. (public data)')}
    </Text>
  );
}

const s = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  mid: { flex: 1, gap: 1 },
  main: { fontSize: 15, fontWeight: '800', color: colors.navy },
  sub: { fontSize: 12.5, color: colors.sub },
  air: { alignItems: 'flex-end', gap: 1 },
  airT: { fontSize: 12.5, fontWeight: '700' },
  source: { fontSize: 12, color: colors.sub, textAlign: 'center', marginTop: 6, marginBottom: 6 },
});
