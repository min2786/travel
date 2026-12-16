/**
 * 설정 · AI 알림 설정 (캔버스 "세부 설정" 시안: LINE·PayPay 같은 일본 앱의 목록형).
 * 회색 바탕 + 화면 끝까지 이어지는 흰 줄, 작은 회색 소제목, 왼쪽 아이콘, 오른쪽 값과 ›, 맨 아래 로그아웃·버전.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Dimensions, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n, type Lang } from '../i18n';
import { TRIP_TYPES, type TripType } from './Group';
import { colors } from '../ui/theme';
import { providerColor, type Provider } from './Overlays';
import { TasteForm } from './Taste';
import { LANG_NAME, LangSheet } from './LangSheet';
import { LIKE_SHORT, useTaste } from './tasteStore';
import { SupportScreen, useNewAnswers } from './Support';

type IconName = ComponentProps<typeof Ionicons>['name'];
const IOS_GREEN = '#34c759';
const BG = '#f2f2f7';

export function Page({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const W = Dimensions.get('window').width;
  const x = useRef(new Animated.Value(W)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: 0, duration: 260, useNativeDriver: true }).start();
  }, [x]);
  const back = () => Animated.timing(x, { toValue: W, duration: 220, useNativeDriver: true }).start(onBack);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, st.page, { transform: [{ translateX: x }] }]}>
      <View style={[st.nav, { paddingTop: insets.top + 6 }]}>
        <Pressable onPress={back} hitSlop={10} style={st.navBack} accessibilityLabel="back" testID="st-back">
          <Ionicons name="chevron-back" size={26} color={colors.navy} />
        </Pressable>
        <Text style={st.navTitle}>{title}</Text>
        <View style={st.navBack} />
      </View>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {children}
      </ScrollView>
    </Animated.View>
  );
}

export const Head = ({ text }: { text: string }) => <Text style={st.head}>{text}</Text>;
export const Group = ({ children, top }: { children: ReactNode; top?: boolean }) => (
  <View style={[st.group, top && { marginTop: 24 }]}>{children}</View>
);
export const Note = ({ text }: { text: string }) => <Text style={st.note}>{text}</Text>;

function Row({
  icon,
  label,
  value,
  onPress,
  last,
  right,
}: {
  icon?: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
  last?: boolean;
  right?: ReactNode;
}) {
  return (
    <Pressable
      style={({ pressed }) => [st.row, pressed && onPress && { backgroundColor: '#ececf1' }]}
      onPress={onPress}
      disabled={!onPress}
    >
      {icon ? <Ionicons name={icon} size={20} color={colors.navy} style={{ width: 26 }} /> : null}
      <View style={[st.rowIn, !last && st.rowLine]}>
        <Text style={st.label}>{label}</Text>
        {value ? <Text style={st.value}>{value}</Text> : null}
        {right ?? (onPress ? <Ionicons name="chevron-forward" size={17} color="#c4c4c9" /> : null)}
      </View>
    </Pressable>
  );
}

export interface NotifPrefs {
  push: boolean;
  types: boolean[];
  sound: boolean;
  vibe: boolean;
  quiet: boolean;
}

export const defaultNotif = (): NotifPrefs => ({
  push: true,
  types: [true, true, true, true, true, true, true, true],
  sound: true,
  vibe: true,
  quiet: true,
});

export function SettingsScreen({
  user,
  lang,
  setLang,
  notif,
  setNotif,
  onLogin,
  onLogout,
  onClose,
  onNote,
  tripType,
  setTripType,
  loc,
  locEx,
  locArr,
  setLocEx,
  setLocArr,
  onLocOn,
  onLocOff,
}: {
  loc: boolean;
  locEx: boolean;
  locArr: boolean;
  setLocEx: (v: boolean) => void;
  setLocArr: (v: boolean) => void;
  onLocOn: () => void;
  onLocOff: () => void;
  tripType: TripType;
  setTripType: (t: TripType) => void;
  user: Provider | null;
  lang: Lang;
  setLang: (l: Lang) => void;
  notif: NotifPrefs;
  setNotif: (fn: (n: NotifPrefs) => NotifPrefs) => void;
  onLogin: () => void;
  onLogout: () => void;
  onClose: () => void;
  onNote: (ja: string, ko: string) => void;
}) {
  const { tx } = useI18n();
  const [sub, setSub] = useState<'notif' | 'lang' | 'tt' | 'loc' | 'taste' | 'help' | null>(null);
  const [newAns, setNewAns] = useNewAnswers(!!user);
  const [taste, setTaste] = useTaste();
  const likes = taste.likes.map((k) => tx(LIKE_SHORT[k][0], LIKE_SHORT[k][1]));
  const tasteVal = likes.length
    ? likes.slice(0, 2).join(tx('・', ' · ')) + (likes.length > 2 ? ` +${likes.length - 2}` : '')
    : tx('未設定', '미설정');
  const { pick } = useI18n();
  const ttName = (t: TripType) =>
    pick({ ja: TRIP_TYPES.find((x) => x.id === t)!.ja[0], ko: TRIP_TYPES.find((x) => x.id === t)!.ko[0] });
  const soon = () => onNote('この画面は準備中です', '이 화면은 다음 단계에서 만들어요');
  return (
    <>
      <Page title={tx('設定', '설정')} onBack={onClose}>
        <Group top>
          <Pressable style={st.profile} onPress={user ? soon : onLogin}>
            <View style={st.av}>
              <Text style={st.avText}>{user ? tx('ゆ', '유') : '?'}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={st.pName}>{user ? tx('ゆい', '유이') : tx('ゲスト', '게스트')}</Text>
              <Text style={st.pSub}>
                {user ? (
                  <>
                    <Text style={{ color: user === 'Kakao' ? '#3c1e1e' : providerColor[user], fontWeight: '800' }}>
                      {user === 'mail' ? tx('メール', '메일') : user}
                    </Text>
                    {tx('でログイン中', '(으)로 로그인 중')}
                  </>
                ) : (
                  tx('ログイン・新規登録', '로그인 · 가입')
                )}
              </Text>
            </View>
            <Text style={st.value}>{tx('プロフィール', '프로필')}</Text>
            <Ionicons name="chevron-forward" size={17} color="#c4c4c9" />
          </Pressable>
        </Group>

        <Head text={tx('旅の設定', '여행 설정')} />
        <Group>
          <Row icon="globe-outline" label={tx('言語', '언어')} value={LANG_NAME[lang]} onPress={() => setSub('lang')} />
          <Row
            icon="people-outline"
            label={tx('旅行の形式', '여행 형식')}
            value={ttName(tripType)}
            onPress={() => setSub('tt')}
          />
          <Row
            icon="heart-outline"
            label={tx('旅の好み', '여행 취향')}
            value={tasteVal}
            onPress={() => setSub('taste')}
          />
          <Row
            icon="walk-outline"
            label={tx('いつもの移動手段', '평소 이동 수단')}
            value={tx('徒歩＋タクシー', '도보 + 택시')}
            onPress={soon}
          />
          <Row icon="map-outline" label={tx('ナビアプリ', '길찾기 앱')} value="NAVER Map" onPress={soon} />
          <Row
            icon="cash-outline"
            label={tx('通貨の表示', '통화 표시')}
            value={tx('円(¥)', '엔(¥)')}
            onPress={soon}
            last
          />
        </Group>

        <Head text={tx('通知・位置情報', '알림 · 위치 정보')} />
        <Group>
          <Row
            icon="notifications-outline"
            label={tx('AIのお知らせ', 'AI 알림')}
            value={notif.push ? tx('オン', '켜짐') : tx('オフ', '꺼짐')}
            onPress={() => setSub('notif')}
          />
          <Row
            icon="location-outline"
            label={tx('位置情報', '위치 정보')}
            value={loc ? tx('共有中・付近のみ', '공유 중 · 근처만') : tx('旅行中のみ', '여행 중에만')}
            onPress={() => setSub('loc')}
            last
          />
        </Group>

        <Head text={tx('アカウント・サポート', '계정 · 지원')} />
        <Group>
          <Row
            icon="link-outline"
            label={tx('連携アカウント', '연결된 계정')}
            value={user ? (user === 'mail' ? tx('メール', '메일') : user) : tx('なし', '없음')}
            onPress={
              user
                ? () =>
                    onNote(
                      'Google・Apple・LINE・カカオのアカウントを連携できます',
                      'LINE · Apple · Google 계정을 연결할 수 있어요',
                    )
                : onLogin
            }
          />
          <Row
            icon="help-circle-outline"
            label={tx('ヘルプ・お問い合わせ', '도움말 · 문의')}
            onPress={() => setSub('help')}
            right={
              newAns > 0 ? (
                <>
                  <View style={st.badge} testID="help-new">
                    <Text style={st.badgeText}>{tx('新しい回答', '새 답변', 'New reply')}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color="#c4c4c9" />
                </>
              ) : undefined
            }
          />
          <Row icon="document-text-outline" label={tx('利用規約', '이용약관')} onPress={soon} />
          <Row
            icon="shield-checkmark-outline"
            label={tx('プライバシーポリシー', '개인정보 처리방침')}
            onPress={soon}
            last
          />
        </Group>

        {user ? (
          <Group top>
            <Pressable style={st.logout} onPress={onLogout}>
              <Text style={st.logoutText}>{tx('ログアウト', '로그아웃')}</Text>
            </Pressable>
          </Group>
        ) : null}
        <Text style={st.version}>{tx('バージョン', '버전')} 1.0.0</Text>
      </Page>

      {sub === 'taste' ? (
        <Page title={tx('旅の好み', '여행 취향')} onBack={() => setSub(null)}>
          <TasteForm t={taste} set={setTaste} />
        </Page>
      ) : null}

      {sub === 'help' ? (
        <SupportScreen loggedIn={!!user} onBack={() => setSub(null)} onLogin={onLogin} onSeen={setNewAns} />
      ) : null}

      {sub === 'lang' ? <LangSheet onClose={() => setSub(null)} onNote={onNote} /> : null}

      {sub === 'loc' ? (
        <Page title={tx('位置情報', '위치 정보')} onBack={() => setSub(null)}>
          {loc ? (
            <View style={st.locOn}>
              <View style={st.locDot} />
              <Text style={st.locOnText}>
                <Text style={{ fontWeight: '900' }}>{tx('いまミキと位置を共有中', '지금 미키와 위치 공유 중')}</Text>
                {'\n'}
                {tx('12/22(月) 23:59に自動でオフになります', '12.22(월) 23:59에 자동으로 꺼져요')}
              </Text>
            </View>
          ) : null}
          <Head text={tx('共有', '공유')} />
          <Group>
            <Row
              label={tx('旅行中にお互いの位置を見る', '여행 중 서로 위치 보기')}
              right={
                <Toggle
                  testID="loc-toggle"
                  on={loc}
                  fn={(v) => {
                    if (v) return onLocOn();
                    onLocOff();
                    onNote('位置共有をオフにしました', '위치 공유를 껐어요');
                  }}
                />
              }
            />
            <Row
              label={tx('見せる正確さ', '보여주는 정확도')}
              value={locEx ? tx('正確に', '정확히') : tx('付近だけ', '근처만')}
              onPress={() => {
                setLocEx(!locEx);
                onNote(
                  locEx ? '「付近」だけ見せます' : '正確な位置で見せます',
                  locEx ? "'근처'로만 보여줘요" : '정확한 위치로 보여줘요',
                );
              }}
            />
            <Row label={tx('見える人', '보이는 사람')} value={tx('ミキ', '미키')} right={<View />} />
            <Row
              label={tx('共有する期間', '공유 기간')}
              value={tx('旅行の日だけ', '여행 날짜만')}
              right={<View />}
              last
            />
          </Group>
          <Note
            text={tx(
              '一緒に行く人だけに、旅行の日だけ見えます。終わったら自動でオフになります。',
              '함께 가는 사람에게만, 여행 날짜에만 보여요. 끝나면 자동으로 꺼져요.',
            )}
          />
          <Head text={tx('この端末', '내 기기')} />
          <Group>
            <Row label={tx('到着の自動確認', '도착 자동 확인')} right={<Toggle on={locArr} fn={setLocArr} />} last />
          </Group>
          <Note text={tx('GPSで到着を確認してスタンプを押します。', 'GPS로 도착을 확인해 도장을 찍어요.')} />
          {loc ? (
            <Group top>
              <Pressable
                style={st.logout}
                onPress={() => {
                  onLocOff();
                  onNote(
                    '位置共有をすぐオフにしました・ミキにも見えません',
                    '위치 공유를 바로 껐어요 · 미키에게도 안 보여요',
                  );
                }}
              >
                <Text style={st.logoutText}>{tx('いますぐ位置共有をオフ', '지금 바로 위치 공유 끄기')}</Text>
              </Pressable>
            </Group>
          ) : null}
        </Page>
      ) : null}

      {sub === 'tt' ? (
        <Page title={tx('旅行の形式', '여행 형식')} onBack={() => setSub(null)}>
          <Head text={tx('どんなふうに回る旅？', '어떻게 다니는 여행이에요?')} />
          <Group>
            {TRIP_TYPES.map((x, i) => (
              <Pressable
                key={x.id}
                testID={`tt-${x.id}`}
                style={({ pressed }) => [st.row, pressed && { backgroundColor: '#ececf1' }]}
                onPress={() => {
                  setTripType(x.id);
                  onNote(
                    `旅行の形式: ${x.ja[0]}・メイン画面の構成が変わります`,
                    `여행 형식: ${x.ko[0]} · 메인 화면 구성이 바뀌어요`,
                  );
                }}
              >
                <View style={[st.rowIn, i < 2 && st.rowLine, { paddingVertical: 11 }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[st.label, { fontWeight: '800' }]}>{pick({ ja: x.ja[0], ko: x.ko[0] })}</Text>
                    <Text style={{ fontSize: 12, color: '#8a939c' }}>{pick({ ja: x.ja[1], ko: x.ko[1] })}</Text>
                  </View>
                  {tripType === x.id ? <Ionicons name="checkmark" size={20} color="#06c755" /> : null}
                </View>
              </Pressable>
            ))}
          </Group>
          <Note
            text={tx(
              '形式に合わせてメイン画面の構成が変わります。予定・スタンプ・口コミはそのままです。人数でまずおすすめします:2〜5人はみんな一緒、6人以上はチームで。変更できるのは幹事だけで、一人旅では使いません。',
              '형식에 맞춰 메인 화면 구성이 바뀌어요. 일정 · 도장 · 후기는 그대로예요. 인원으로 먼저 추천해요: 2〜5명은 다 같이, 6명 이상은 팀으로. 방장만 바꿀 수 있고, 혼자 여행일 때는 쓰지 않아요.',
            )}
          />
        </Page>
      ) : null}

      {sub === 'notif' ? (
        <NotifScreen notif={notif} setNotif={setNotif} onBack={() => setSub(null)} onNote={onNote} />
      ) : null}
    </>
  );
}

function Toggle({ on, fn, testID }: { on: boolean; fn: (v: boolean) => void; testID?: string }) {
  return <Switch testID={testID} value={on} onValueChange={fn} trackColor={{ true: IOS_GREEN, false: '#e9e9eb' }} />;
}

function NotifScreen({
  notif,
  setNotif,
  onBack,
  onNote,
}: {
  notif: NotifPrefs;
  setNotif: (fn: (n: NotifPrefs) => NotifPrefs) => void;
  onBack: () => void;
  onNote: (ja: string, ko: string) => void;
}) {
  const { tx } = useI18n();
  const sw = (on: boolean, fn: (v: boolean) => void, disabled?: boolean) => (
    <Switch value={on} onValueChange={fn} disabled={disabled} trackColor={{ true: IOS_GREEN, false: '#e9e9eb' }} />
  );
  const types = [
    tx('GPS到着チェック', 'GPS 도착 확인'),
    tx('すき間時間の寄り道', '빈 시간 들르기'),
    tx('遅れ・再計算', '늦어짐 · 다시 계산'),
    tx('食事のご提案', '식사 미리 준비'),
    tx('閉店・営業時間', '마감 · 영업시간'),
    tx('出国からの逆算', '출국에서 거꾸로 계산'),
    tx('友だち・シェア', '친구 · 공유'),
    tx('旅の完了・パスポート', '여행 완료 · 여권'),
  ];
  return (
    <Page title={tx('AIのお知らせ', 'AI 알림')} onBack={onBack}>
      <Group top>
        <Row
          label={tx('プッシュ通知', '푸시 알림')}
          last
          right={sw(notif.push, (v) => setNotif((n) => ({ ...n, push: v })))}
        />
      </Group>
      <Note text={tx('オフにすると、アプリ内のお知らせ一覧にだけ届きます。', '끄면 앱 안의 알림 목록으로만 와요.')} />

      <Head text={tx('通知する内容', '알릴 내용')} />
      <Group>
        {types.map((label, i) => (
          <Row
            key={label}
            label={label}
            last={i === types.length - 1}
            right={sw(
              notif.types[i] && notif.push,
              (v) => setNotif((n) => ({ ...n, types: n.types.map((x, k) => (k === i ? v : x)) })),
              !notif.push,
            )}
          />
        ))}
      </Group>

      <Head text={tx('通知の方法', '알림 방법')} />
      <Group>
        <Row label={tx('サウンド', '소리')} right={sw(notif.sound, (v) => setNotif((n) => ({ ...n, sound: v })))} />
        <Row
          label={tx('バイブレーション', '진동')}
          right={sw(notif.vibe, (v) => setNotif((n) => ({ ...n, vibe: v })))}
        />
        <Row
          label={tx('おやすみ時間', '조용한 시간')}
          value={notif.quiet ? '23:00〜8:00' : tx('オフ', '꺼짐')}
          onPress={() => {
            setNotif((n) => ({ ...n, quiet: !n.quiet }));
            onNote(
              notif.quiet ? 'おやすみ時間をオフにしました' : 'おやすみ時間をオンにしました',
              notif.quiet ? '조용한 시간을 껐어요' : '조용한 시간을 켰어요',
            );
          }}
          last
        />
      </Group>
      <Note
        text={tx(
          'おやすみ時間中は音を鳴らさず、朝にまとめてお知らせします。',
          '조용한 시간에는 소리 없이, 아침에 모아서 알려드려요.',
        )}
      />
    </Page>
  );
}

const st = StyleSheet.create({
  page: { backgroundColor: BG, zIndex: 92 },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 10,
    backgroundColor: '#f9f9fb',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#c6c6c8',
  },
  navBack: { width: 40, alignItems: 'flex-start' },
  navTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.navy },
  head: { fontSize: 12.5, color: '#8a8a8e', marginTop: 26, marginBottom: 7, marginHorizontal: 18 },
  group: {
    backgroundColor: '#fff',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#c6c6c8',
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, backgroundColor: '#fff' },
  rowIn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    paddingRight: 14,
    marginLeft: 4,
  },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#c6c6c8' },
  label: { flex: 1, fontSize: 16, color: colors.navy },
  value: { fontSize: 15, color: '#8a8a8e' },
  note: { fontSize: 12.5, color: '#8a8a8e', marginHorizontal: 18, marginTop: 7, lineHeight: 18 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  av: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#ffe3d8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avText: { fontSize: 20, fontWeight: '900', color: colors.coral },
  pName: { fontSize: 18, fontWeight: '800', color: colors.navy },
  pSub: { fontSize: 12.5, color: '#8a8a8e' },
  logout: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  logoutText: { fontSize: 16, color: '#ff3b30' },
  locOn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    margin: 12,
    marginBottom: 0,
    backgroundColor: '#eaf2fb',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  locDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2fd36b',
    boxShadow: '0 0 0 5px rgba(47,211,107,0.2)',
  },
  locOnText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: '#1d4f7a' },
  badge: { backgroundColor: colors.coral, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  version: { textAlign: 'center', fontSize: 12, color: '#8a8a8e', marginTop: 18 },
});
