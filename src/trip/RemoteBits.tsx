/**
 * 관리자 "앱 관리 → 앱 전체"에서 게시한 배너 · 점검 안내 · 새 버전 안내를 앱에 보여요 (민 2026-12-16, 앱 연동 ①).
 * 모두 RCBoundary 안에 있어서, 여기서 오류가 나면 이 조각만 사라지고 이전 게시본으로 돌아가요.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '../i18n';
import {
  RCBoundary,
  appVersion,
  cmpVer,
  inPeriod,
  noticeLive,
  pickTxt,
  useRC,
  useRemoteConfig,
  type Notice,
  type Version,
} from '../lib/remoteConfig';
import { colors } from '../ui/theme';

/** 앱 위쪽 배너. 닫으면 같은 글은 다시 안 보여요 (글이 바뀌면 다시 보여요). */
function Banner() {
  const { lang } = useI18n();
  const n = useRC<Notice>('global.banner');
  const text = noticeLive(n, lang);
  // undefined = 아직 못 읽음 (읽기 전엔 안 보여요: 닫은 배너가 잠깐 비치지 않게)
  const [closed, setClosed] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    AsyncStorage.getItem('rc:bannerClosed').then(setClosed, () => setClosed(null));
  }, []);
  if (!text || closed === undefined || closed === text) return null;
  return (
    <View style={s.banner} testID="rc-banner">
      <Ionicons name="megaphone-outline" size={16} color="#fff" />
      <Text style={s.bannerText}>{text}</Text>
      <Pressable
        hitSlop={10}
        onPress={() => {
          setClosed(text);
          AsyncStorage.setItem('rc:bannerClosed', text);
        }}
        accessibilityLabel="close"
        testID="rc-banner-close"
      >
        <Ionicons name="close" size={18} color="#fff" />
      </Pressable>
    </View>
  );
}
export const TopBanner = () => (
  <RCBoundary name="banner">
    <Banner />
  </RCBoundary>
);

function Gates() {
  const { tx, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const { recheck } = useRemoteConfig();
  const maint = useRC<Notice>('global.maint');
  const ver = useRC<Version>('global.version');
  const [later, setLater] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    AsyncStorage.getItem('rc:verLater').then(setLater, () => setLater(null));
  }, []);
  const [checking, setChecking] = useState(false);

  // 점검: 켜져 있으면 앱을 쓸 수 없어요 (기간이 지나면 저절로 풀려요)
  if (inPeriod(maint)) {
    const msg = pickTxt(maint, lang);
    return (
      <View style={[StyleSheet.absoluteFill, s.gate, { paddingTop: insets.top + 60 }]} testID="rc-maint">
        <Ionicons name="construct-outline" size={46} color={colors.navy} />
        <Text style={s.gTitle}>{tx('メンテナンス中です', '점검 중이에요', 'Under maintenance')}</Text>
        <Text style={s.gBody}>
          {msg ||
            tx(
              'よりよくするための作業をしています。しばらくしてからもう一度開いてください。',
              '더 좋아지도록 작업하고 있어요. 잠시 뒤에 다시 열어 주세요.',
              "We're making things better. Please open the app again a little later.",
            )}
        </Text>
        <Pressable
          style={s.gBtn}
          disabled={checking}
          onPress={async () => {
            setChecking(true);
            await recheck();
            setChecking(false);
          }}
          testID="rc-maint-retry"
        >
          <Text style={s.gBtnText}>
            {checking ? tx('確認中…', '확인 중…', 'Checking…') : tx('もう一度確認', '다시 확인', 'Check again')}
          </Text>
        </Pressable>
      </View>
    );
  }

  // 새 버전: 웹은 늘 최신이라 앱(iOS · 안드로이드)에서만
  if (!ver || Platform.OS === 'web') return null;
  const mine = appVersion();
  const must = !!ver.min && cmpVer(mine, ver.min) < 0;
  const nudge = !must && !!ver.latest && cmpVer(mine, ver.latest) < 0 && later !== undefined && later !== ver.latest;
  if (!must && !nudge) return null;
  const msg =
    pickTxt(ver.msg, lang) ||
    tx(
      'もっと便利になった新しいバージョンをどうぞ。',
      '더 편해진 새 버전을 받아 주세요.',
      'A new, more convenient version is ready.',
    );
  return (
    <View style={[StyleSheet.absoluteFill, must ? s.gate : s.dim, { paddingTop: insets.top + 60 }]} testID="rc-ver">
      <View style={must ? s.gIn : s.card}>
        <Ionicons name="arrow-up-circle-outline" size={46} color={colors.coral} />
        <Text style={s.gTitle}>
          {tx('新しいバージョンがあります', '새 버전이 있어요', 'A new version is available')}
        </Text>
        <Text style={s.gBody}>{msg}</Text>
        <Text style={s.gSmall}>
          {tx('いまのバージョン', '지금 버전', 'Your version')} {mine} → {ver.latest || ver.min}
        </Text>
        <Text style={s.gBody}>
          {must
            ? tx(
                'このバージョンはもう使えません。ストアでアップデートしてください。',
                '이 버전은 더 이상 쓸 수 없어요. 스토어에서 업데이트해 주세요.',
                "This version can't be used anymore. Please update in the store.",
              )
            : tx('ストアでアップデートできます。', '스토어에서 업데이트할 수 있어요.', 'You can update in the store.')}
        </Text>
        {must ? null : (
          <Pressable
            style={s.gBtn}
            onPress={() => {
              setLater(ver.latest);
              AsyncStorage.setItem('rc:verLater', ver.latest);
            }}
            testID="rc-ver-later"
          >
            <Text style={s.gBtnText}>{tx('あとで', '나중에', 'Later')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
export const AppGates = () => (
  <RCBoundary name="gates">
    <Gates />
  </RCBoundary>
);

const s = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#102F5A',
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  bannerText: { flex: 1, color: '#fff', fontSize: 13.5, lineHeight: 19, fontWeight: '600' },
  gate: { backgroundColor: '#fff7f2', alignItems: 'center', paddingHorizontal: 30, gap: 12, zIndex: 1000 },
  dim: { backgroundColor: 'rgba(16,47,90,0.45)', alignItems: 'center', paddingHorizontal: 22, zIndex: 1000 },
  gIn: { alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  card: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 24,
  },
  gTitle: { fontSize: 20, fontWeight: '800', color: colors.navy, textAlign: 'center' },
  gBody: { fontSize: 15, lineHeight: 22, color: '#4a5562', textAlign: 'center' },
  gSmall: { fontSize: 12.5, color: '#8a8a8e' },
  gBtn: {
    marginTop: 8,
    minHeight: 48,
    alignSelf: 'stretch',
    borderRadius: 14,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
