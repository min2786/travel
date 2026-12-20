/**
 * 동네 인기 한 줄 + 출처 (서울 공공데이터 등급, 민 2026-12-20 ③). 등급이 없으면 아무것도 안 그려요.
 * 낮은 등급은 아예 저장하지 않아서(서버 detail.pop) 좋은 소식만 나와요.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import type { PlaceDetail } from '../data/daeguDetails';
import { useI18n } from '../i18n';
import { colors } from './theme';

export function PopLine({ pop }: { pop?: PlaceDetail['pop'] }) {
  const { tx } = useI18n();
  if (!pop?.f && !pop?.s) return null;
  return (
    <View style={s.box} testID="pop-line">
      {pop.f ? (
        <View style={s.row}>
          <Ionicons name="restaurant-outline" size={15} color={colors.teal} />
          <Text style={s.text}>
            {tx(
              `この周辺はソウルの約1,470商圏の中で、外食の売上が上位${pop.f}%`,
              `이 동네는 서울 약 1,470개 상권 중 외식 매출 상위 ${pop.f}%`,
              `Top ${pop.f}% of about 1,470 Seoul districts for dining sales`,
            )}
          </Text>
        </View>
      ) : null}
      {pop.s ? (
        <View style={s.row}>
          <Ionicons name="subway-outline" size={15} color={colors.teal} />
          <Text style={s.text}>
            {tx(
              `最寄り駅はソウルの地下鉄乗降客数が${pop.s}位以内`,
              `가까운 역은 서울 지하철 승하차 ${pop.s}위 이내`,
              `The nearest station is in Seoul's top ${pop.s} for subway ridership`,
            )}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** 화면 맨 아래 출처 한 줄 (12pt). 서울시 약관상 필수 표시 */
export function PopSource({ pop }: { pop?: PlaceDetail['pop'] }) {
  const { tx } = useI18n();
  if (!pop?.f && !pop?.s) return null;
  return (
    <Text style={s.source}>
      {tx('出典：ソウル特別市公共データ・韓国観光公社', '출처: 서울특별시 공공데이터·한국관광공사', 'Source: Seoul Metropolitan Government public data · Korea Tourism Organization')}
    </Text>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: colors.tealSoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, gap: 6, marginTop: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  text: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.navy },
  source: { fontSize: 12, color: colors.sub, textAlign: 'center', marginTop: 14 },
});
