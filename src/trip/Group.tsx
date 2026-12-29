// 함께 쓰는 여행 UI: 공유 ④ A안 (얼굴 + 친구가 넣은 일정 태그 + 되돌리기 토스트)
// + 여행 형식 (다 같이 · 팀으로 · 따로 또 같이) 확정안 2026-12-15
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';

import { useI18n } from '../i18n';
import { colors } from '../ui/theme';
import { Face } from './Brand';
import { Avatar } from '../ui/Avatar';

export type TripType = 'all' | 'team' | 'sep';

/** 실제로 함께 여행하는 사람: 닉네임과 고른 이모지 캐릭터 (민 2026-12-17) */
export type Person = { id: string; name: string | null; emoji: string | null };

/** 데모 동행자. 0 = 나(ユイ), 1 = 친구(ミキ) */
export const FRIEND = { ja: 'ミキ', ko: '미키' };
export const GROUP_SIZE = 8;

/** 인원으로 먼저 추천: 2〜5명 다 같이, 6명 이상 팀으로 */
export const typeForSize = (n: number): TripType => (n >= 6 ? 'team' : 'all');

/** 타이틀바 얼굴 묶음. n명 중 앞의 몇 명만 보이고 나머지는 +N */
export function FaceStack({
  n,
  online,
  count,
  size = 28,
  people,
  compact,
}: {
  n: number;
  /** 좁은 화면(폭 < 380): 팀 알약 얼굴 1명 */
  compact?: boolean;
  /** 실제 동행자가 있으면 데모 얼굴 대신 그 사람들의 캐릭터 */
  people?: Person[];
  /** 지금 접속 중인 친구에 초록 점 */
  online?: number;
  /** 팀으로: 오른쪽에 코랄 인원 숫자 */
  count?: boolean;
  size?: number;
}) {
  // 팀 알약은 좁은 헤더 줄에 들어가야 해서 얼굴을 줄임 (좁은 화면 1명, 보통 2명)
  const maxFaces = count ? (compact ? 1 : 2) : 3;
  const shown = Math.min(n, n > maxFaces ? maxFaces : n);
  const rest = n - shown;
  return (
    <View style={[st.stack, count && st.stackCount]} accessibilityLabel={`${n}`}>
      {Array.from({ length: shown }, (_, i) => (
        <View key={i} style={[st.face, { marginLeft: i ? -9 : 0, borderRadius: size / 2 + 2 }]}>
          {people?.[i] ? (
            <Avatar emoji={people[i].emoji} name={people[i].name ?? '?'} size={size} />
          ) : (
            <Face i={i} size={size} />
          )}
          {online === i ? <View style={st.on} /> : null}
        </View>
      ))}
      {rest > 0 && !count ? (
        <View style={[st.more, { width: size, height: size, borderRadius: size / 2 }]}>
          <Text style={st.moreText}>+{rest}</Text>
        </View>
      ) : null}
      {count ? <Text style={st.countText}>{n}</Text> : null}
    </View>
  );
}

/** 친구가 넣은 일정: 이름 뒤 파란 칩 + 한마디 */
export function FriendTag() {
  const { pick } = useI18n();
  return (
    <View style={st.frTag}>
      <Face i={1} size={18} />
      <Text style={st.frTagText}>{pick(FRIEND)}</Text>
    </View>
  );
}
export function FriendQuote() {
  const { tx } = useI18n();
  return <Text style={st.frQuote}>{tx('“ここ絶対寄らなきゃ！”', '“여기 꼭 들러야 해!”')}</Text>;
}

/** 남색 토스트 "미키 님이 '○○'을 넣었어요 · 되돌리기" (6초) */
export function CoToast({ place, onUndo, onHide }: { place: string; onUndo: () => void; onHide: () => void }) {
  const { tx, pick } = useI18n();
  const v = useRef(new Animated.Value(0)).current;
  const hide = useRef(onHide);
  hide.current = onHide;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    const t = setTimeout(() => hide.current(), 6000);
    return () => clearTimeout(t);
  }, [v, place]);
  return (
    <Animated.View
      style={[
        st.toast,
        { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] },
      ]}
    >
      <Face i={1} size={30} />
      <Text style={st.toastText}>
        <Text style={{ fontWeight: '900' }}>{pick(FRIEND)}</Text>
        {tx(`さんが「${place}」を追加しました`, ` 님이 '${place}'을 넣었어요`)}
      </Text>
      <Pressable onPress={onUndo} hitSlop={8} testID="co-undo">
        <Text style={st.toastUndo}>{tx('元に戻す', '되돌리기')}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** 팀으로: 그룹 이름 + 팀 칸 (팀별로 지금 어디 있는지) */
export function TeamStrip({ here, other }: { here: string; other: string }) {
  const { tx } = useI18n();
  const team = (label: string, place: string, bg: string, fg: string, from: number) => (
    <View style={[st.team, { backgroundColor: bg }]}>
      <Text style={[st.teamName, { color: fg }]} numberOfLines={1}>
        {label} · {place}
      </Text>
      <View style={{ flexDirection: 'row' }}>
        {[0, 1, 2, 3].map((k) => (
          <View key={k} style={[st.face, { marginLeft: k ? -6 : 0 }]}>
            <Face i={from + k} size={22} />
          </View>
        ))}
      </View>
    </View>
  );
  return (
    <View style={st.teamWrap}>
      <Text style={st.group}>
        {tx('写真サークル 大邱合宿', '사진 동아리 대구 MT')} · {tx(`${GROUP_SIZE}人`, `${GROUP_SIZE}명`)}
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {team(tx('A班', 'A팀'), here, '#e3f3f0', colors.teal, 0)}
        {team(tx('B班', 'B팀'), other, '#e8f0fb', '#2f6f9f', 2)}
      </View>
    </View>
  );
}

/** 참가 인원 줄: 얼굴 + "n/8명 참가" */
export function Crew({ n, note }: { n: number; note?: string }) {
  const { tx } = useI18n();
  return (
    <View style={{ marginTop: 6, gap: 4 }}>
      {note ? <Text style={st.crewNote}>{note}</Text> : null}
      <View style={st.crew}>
        <FaceStack n={Math.min(n, 4)} size={20} />
        {n > 4 ? (
          <View style={[st.more, { width: 20, height: 20, borderRadius: 10, marginLeft: -6 }]}>
            <Text style={[st.moreText, { fontSize: 9 }]}>{n - 3}</Text>
          </View>
        ) : null}
        <Text style={st.crewText}>{tx(`${n}/${GROUP_SIZE}人 参加`, `${n}/${GROUP_SIZE}명 참가`)}</Text>
      </View>
    </View>
  );
}

/** 따로 또 같이: 나만 보이는 자유시간 배지 */
export function MineBadge() {
  const { tx } = useI18n();
  return (
    <View style={st.mine}>
      <Ionicons name="lock-closed-outline" size={11} color="#6b4fbf" />
      <Text style={st.mineText}>{tx('自分だけ', '나만')}</Text>
    </View>
  );
}

/** 따로 또 같이: 단체 버스 집합 칩 */
export function BusChip({ time }: { time: string }) {
  const { tx } = useI18n();
  return (
    <View style={st.bus}>
      <Text style={st.busText}>🚌 {tx(`団体バス ${time} 出発`, `단체 버스 ${time} 출발`)}</Text>
    </View>
  );
}

/** 설정 → 여행 형식 항목 */
export const TRIP_TYPES: { id: TripType; ja: [string, string]; ko: [string, string] }[] = [
  {
    id: 'all',
    ja: ['みんな一緒', '家族・恋人・友だち・全員同じ予定'],
    ko: ['다 같이', '가족 · 연인 · 친구 · 모두 같은 일정'],
  },
  {
    id: 'team',
    ja: ['チームで', 'サークル・学校・会社・班に分かれて合流'],
    ko: ['팀으로', '동아리 · 학교 · 회사 · 팀 나눠 다니다 합류'],
  },
  {
    id: 'sep',
    ja: ['別々でも一緒', 'パッケージ・団体予定+自由時間'],
    ko: ['따로 또 같이', '패키지 · 단체 일정 + 내 자유시간'],
  },
];

const st = StyleSheet.create({
  stack: { flexDirection: 'row', alignItems: 'center', marginRight: 2, flexShrink: 0 },
  stackCount: {
    backgroundColor: '#fff1ec',
    borderRadius: 999,
    paddingLeft: 3,
    paddingRight: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#ffd2c4',
  },
  face: { borderWidth: 2, borderColor: '#fff', borderRadius: 16, position: 'relative' },
  on: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2fd36b',
    borderWidth: 2,
    borderColor: '#fff',
  },
  more: {
    marginLeft: -9,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  moreText: { color: '#fff', fontSize: 10.5, fontWeight: '900' },
  countText: { marginLeft: 6, fontSize: 12.5, fontWeight: '900', color: colors.coral },
  frTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: '#eaf2fb',
    borderRadius: 999,
    paddingLeft: 2,
    paddingRight: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  frTagText: { fontSize: 11, fontWeight: '800', color: '#2f6f9f' },
  frQuote: { fontSize: 12, color: '#2f6f9f', marginTop: 3 },
  toast: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 110,
    backgroundColor: colors.navy,
    borderRadius: 16,
    paddingVertical: 11,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  toastText: { flex: 1, color: '#fff', fontSize: 13, lineHeight: 18 },
  toastUndo: { color: '#ffb4a3', fontSize: 13, fontWeight: '900' },
  teamWrap: { backgroundColor: '#fff', paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  group: { fontSize: 13, fontWeight: '900', color: colors.navy },
  team: { flex: 1, borderRadius: 10, padding: 9, gap: 6 },
  teamName: { fontSize: 11.5, fontWeight: '900' },
  crew: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  crewNote: { fontSize: 12, color: colors.sub },
  crewText: { fontSize: 11.5, fontWeight: '900', color: colors.teal },
  mine: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 3,
    backgroundColor: '#ece4ff',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  mineText: { fontSize: 11, fontWeight: '800', color: '#6b4fbf' },
  bus: {
    alignSelf: 'flex-start',
    backgroundColor: colors.navy,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginTop: 6,
  },
  busText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  frloc: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#eaf2fb',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#d6e4f3',
  },
  frlocFace: { borderRadius: 15, borderWidth: 2, borderColor: '#2f6f9f' },
  frlocT: { fontSize: 12, fontWeight: '900', color: '#1d4f7a' },
  frlocS: { fontSize: 11, color: '#1d4f7a', opacity: 0.8 },
  frlocBtn: { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  frlocBtnText: { color: '#2f6f9f', fontSize: 11.5, fontWeight: '900' },
  lpw: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 120,
  },
  lpa: { width: 270, backgroundColor: 'rgba(242,242,247,0.97)', borderRadius: 14, overflow: 'hidden' },
  lpaT: { fontSize: 14, fontWeight: '700', textAlign: 'center', lineHeight: 19, color: '#000' },
  lpaP: { fontSize: 11.5, color: '#333', textAlign: 'center', marginTop: 6, marginBottom: 8, lineHeight: 16 },
  lpaMap: { height: 72, borderRadius: 10, backgroundColor: '#dfe7d6', alignItems: 'center', justifyContent: 'center' },
  lpaDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#0a84ff',
    boxShadow: '0 0 0 10px rgba(10,132,255,0.2)',
  },
  lpaBtn: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#d1d1d6', paddingVertical: 11 },
  lpaBtnText: { fontSize: 15, color: '#0a84ff', textAlign: 'center' },
  asfr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#2f6f9f',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  asfrT: { flex: 1, color: '#fff', fontSize: 12.5, fontWeight: '800' },
  asfrBtn: { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  asfrBtnText: { color: '#2f6f9f', fontSize: 12, fontWeight: '900' },
  pvh: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#eceef1',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginTop: 8,
  },
  pvhTime: { fontSize: 14, fontWeight: '900', color: '#7a8590', fontVariant: ['tabular-nums'] },
  pvhText: { fontSize: 13, fontWeight: '800', color: '#6b7580' },
});

// ===== 위치 공유 (★ 확정 2026-12-15: 켜는 순간 → 메인 한 줄 → 지도 핀 → 설정) =====

/** 메인 상단 친구 위치 한 줄 */
export function FriendLocLine({ where, exact, onMap }: { where: string; exact: boolean; onMap: () => void }) {
  const { tx, pick } = useI18n();
  return (
    <View style={st.frloc}>
      <View style={st.frlocFace}>
        <Face i={1} size={26} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.frlocT} numberOfLines={1}>
          {pick(FRIEND)} · {where}
          {exact ? '' : tx(' 付近', ' 근처')}
        </Text>
        <Text style={st.frlocS}>{tx('ここから徒歩12分・2分前', '여기서 도보 12분 · 2분 전')}</Text>
      </View>
      <Pressable onPress={onMap} style={st.frlocBtn} testID="fr-map">
        <Text style={st.frlocBtnText}>{tx('地図', '지도')}</Text>
      </Pressable>
    </View>
  );
}

/** iOS 위치 권한 창 흉내 (실제 앱에서는 expo-location 이 진짜 창을 띄움) */
export function IosLocAlert({ onPick }: { onPick: (l: 0 | 1 | 2) => void }) {
  const { tx } = useI18n();
  return (
    <View style={st.lpw}>
      <View style={st.lpa}>
        <View style={{ padding: 16, paddingBottom: 12 }}>
          <Text style={st.lpaT}>
            {tx(
              '“ミチクサ韓国”に位置情報の使用を許可しますか？',
              "'Local-Picks'이(가) 사용자의 위치를 사용하도록 허용하겠습니까?",
            )}
          </Text>
          <Text style={st.lpaP}>
            {tx(
              '旅行中の到着確認と、一緒に行く友だちに位置を見せるために使います。',
              '여행 중 도착 확인과 함께 가는 친구에게 위치를 보여주는 데 사용해요.',
            )}
          </Text>
          <View style={st.lpaMap}>
            <View style={st.lpaDot} />
          </View>
        </View>
        {(
          [
            [1, tx('1度だけ許可', '한 번 허용')],
            [2, tx('Appの使用中は許可', '앱을 사용하는 동안 허용')],
            [0, tx('許可しない', '허용 안 함')],
          ] as const
        ).map(([k, l]) => (
          <Pressable key={k} style={st.lpaBtn} onPress={() => onPick(k)} testID={`lp-${k}`}>
            <Text style={st.lpaBtnText}>{l}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** 친구 화면으로 보는 중 바 */
export function AsFriendBar({ onExit }: { onExit: () => void }) {
  const { tx, pick } = useI18n();
  return (
    <View style={st.asfr}>
      <Text style={st.asfrT}>
        👀{' '}
        {tx(
          `${pick(FRIEND)}の画面で表示中・見るだけです・🔒自分だけの予定は見えません`,
          `${pick(FRIEND)} 화면으로 보는 중 · 보기만 가능해요 · 🔒 나만 일정은 안 보여요`,
        )}
      </Text>
      <Pressable onPress={onExit} style={st.asfrBtn} testID="asfr-exit">
        <Text style={st.asfrBtnText}>{tx('自分の画面', '내 화면')}</Text>
      </Pressable>
    </View>
  );
}

/** 친구 화면으로 보는 중 앱 전체 테두리 안쪽에 번지는 파란 빛 (배너 색 #2f6f9f). 아주 천천히 밝아졌다 어두워짐.
 *  터치는 통과, 모션 줄이기면 정지된 옅은 테두리 */
export function FriendGlow() {
  const o = useRef(new Animated.Value(0.5)).current;
  const reduce = useRef(false);
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((r) => {
      if (!alive) return;
      reduce.current = r;
      if (r) {
        o.setValue(0.75);
        return;
      }
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(o, { toValue: 1, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(o, { toValue: 0.45, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      );
      loop.start();
    });
    return () => {
      alive = false;
      loop?.stop();
    };
  }, [o]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { opacity: o, boxShadow: 'inset 0 0 34px 5px rgba(30,100,200,0.95), inset 0 0 12px 2px rgba(30,100,200,1)', zIndex: 999 }]}
      testID="friend-glow"
    />
  );
}

/** 친구에게 보이는 "개인 시간" 회색 카드 */
export function PrivateBlock({ time, min }: { time: string; min: number }) {
  const { tx } = useI18n();
  return (
    <View style={st.pvh}>
      <Text style={st.pvhTime}>{time}</Text>
      <View style={{ opacity: 0.7 }}>
        <Face i={0} size={22} />
      </View>
      <Text style={st.pvhText}>{tx(`ユイの自由時間・${min}分`, `유이 개인 시간 · ${min}분`)}</Text>
    </View>
  );
}

/** 🔒 나만 태그 */
export function PvTag() {
  const { tx } = useI18n();
  return (
    <View style={[st.mine, { backgroundColor: '#efe9fc' }]}>
      <Text style={[st.mineText, { color: '#6d4fc4', fontWeight: '900' }]}>🔒 {tx('自分だけ', '나만')}</Text>
    </View>
  );
}
