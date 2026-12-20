/**
 * 설정 · AI 알림 설정 (캔버스 "세부 설정" 시안: LINE·PayPay 같은 일본 앱의 목록형).
 * 회색 바탕 + 화면 끝까지 이어지는 흰 줄, 작은 회색 소제목, 왼쪽 아이콘, 오른쪽 값과 ›, 맨 아래 로그아웃·버전.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Dimensions, Linking, PanResponder, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { haptic } from '../ui/feedback';
import { Tap as Pressable } from '../ui/Tap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { pickText, useI18n, type Lang, type Localized } from '../i18n';
import { TRIP_TYPES, type TripType } from './Group';
import { colors } from '../ui/theme';
import { providerColor, type Provider } from './Overlays';
import { TasteForm } from './Taste';
import { LANG_NAME, LangSheet } from './LangSheet';
import { LIKE_SHORT, useTaste, type Move } from './tasteStore';
import { SupportScreen, useNewAnswers } from './Support';
import { CURRENCIES, currencyFor, usePrefs, type NavApp, type Prefs } from './prefsStore';
import { CURRENCY_NAME, formatApprox, useRates } from '../lib/fx';
import { EFFECTIVE, PRIVACY, TERMS, legalFor, type LegalBlock } from '../data/legal';
import { deleteAccount } from '../lib/account';
import { linkProvider, listLinked, unlinkProvider, type AuthProvider, type LinkedIdentity } from '../lib/auth';
import { Avatar } from '../ui/Avatar';
import { AVATAR_GROUPS } from '../data/avatars';
import { NAME_MAX, cleanName } from '../lib/sync';

type IconName = ComponentProps<typeof Ionicons>['name'];
const IOS_GREEN = '#34c759';
const BG = '#f5f6f8';

export function Page({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const W = Dimensions.get('window').width;
  const x = useRef(new Animated.Value(W)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: 0, duration: 260, useNativeDriver: true }).start();
  }, [x]);
  const back = () => Animated.timing(x, { toValue: W, duration: 220, useNativeDriver: true }).start(onBack);
  // 왼쪽 가장자리에서 오른쪽으로 쓸면 이전 화면으로 (앱 처음 화면으로 튀지 않게 이 화면에서 직접 처리)
  const backRef = useRef(back);
  backRef.current = back;
  const edge = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderRelease: (_e, g) => {
        if (g.dx > 40 && Math.abs(g.dy) < 60) backRef.current();
      },
    }),
  ).current;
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
      <View style={{ position: 'absolute', left: 0, top: 90, bottom: 0, width: 22 }} {...edge.panHandlers} />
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
      {icon ? (
        <View style={st.rowIcon}>
          <Ionicons name={icon} size={17} color={colors.navy} />
        </View>
      ) : null}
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
  me,
  lang,
  setLang,
  notif,
  setNotif,
  onLogin,
  onLogout,
  onClose,
  onNote,
  initialSub,
  tripType,
  setTripType,
  loc,
  locEx,
  locArr,
  setLocEx,
  setLocArr,
  onLocOn,
  onLocOff,
  onDeleted,
  trip,
  onTrip,
  onProfile,
}: {
  /** 지금 여행 (서버에 있는 여행만). owner = 내가 만든 여행, member = 초대받은 여행 */
  trip?: { name: string; role: 'owner' | 'member' } | null;
  /** 이 여행 삭제 / 여행에서 나가기 */
  onTrip?: () => void;
  /** 계정 탈퇴가 끝났을 때 (로그아웃처럼 처음 화면으로) */
  onDeleted: () => void;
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
  /** 로그인한 사람의 이름 · 메일 (서버 프로필) */
  me?: { name: string | null; email: string | null; emoji?: string | null } | null;
  /** 프로필에서 닉네임 · 이모지 캐릭터를 바꿨을 때 (민 2026-12-17) */
  onProfile?: (p: { name?: string; emoji?: string | null }) => void;
  lang: Lang;
  setLang: (l: Lang) => void;
  notif: NotifPrefs;
  setNotif: (fn: (n: NotifPrefs) => NotifPrefs) => void;
  onLogin: () => void;
  onLogout: () => void;
  onClose: () => void;
  onNote: (ja: string, ko: string) => void;
  /** 미리보기 주소 바로가기용: 처음부터 이 칸을 열어요 (src/lib/demoLink.ts) */
  initialSub?: 'sources' | 'terms' | 'privacy' | 'lang' | 'cur' | 'notif';
}) {
  const { tx } = useI18n();
  const [sub, setSub] = useState<
    | 'notif'
    | 'lang'
    | 'tt'
    | 'loc'
    | 'taste'
    | 'help'
    | 'move'
    | 'nav'
    | 'cur'
    | 'terms'
    | 'privacy'
    | 'sources'
    | 'delete'
    | 'profile'
    | 'linked'
    | null
  >(initialSub ?? null);
  const [prefs, setPrefs] = usePrefs();
  const [newAns, setNewAns] = useNewAnswers(!!user);
  const [taste, setTaste] = useTaste();
  const likes = taste.likes.map((k) => tx(LIKE_SHORT[k][0], LIKE_SHORT[k][1]));
  const tasteVal = likes.length
    ? likes.slice(0, 2).join(tx('・', ' · ')) + (likes.length > 2 ? ` +${likes.length - 2}` : '')
    : tx('未設定', '미설정');
  const { pick } = useI18n();
  const ttName = (t: TripType) =>
    pick({ ja: TRIP_TYPES.find((x) => x.id === t)!.ja[0], ko: TRIP_TYPES.find((x) => x.id === t)!.ko[0] });
  return (
    <>
      <Page title={tx('設定', '설정')} onBack={onClose}>
        <Group top>
          <Pressable style={st.profile} onPress={user ? () => setSub('profile') : onLogin} testID="st-profile">
            {user ? (
              <Avatar emoji={me?.emoji} name={me?.name ?? tx('旅人', '여행자')} size={52} />
            ) : (
              <View style={st.av}>
                <Text style={st.avText}>?</Text>
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={st.pName} numberOfLines={1} ellipsizeMode="tail">
                {user ? (me?.name ?? tx('旅人', '여행자')) : tx('ゲスト', '게스트')}
              </Text>
              <Text style={st.pSub} numberOfLines={1} ellipsizeMode="tail">
                {user ? (
                  <>
                    <Text style={{ color: user === 'Kakao' ? '#3c1e1e' : providerColor[user], fontWeight: '800' }}>
                      {user === 'mail' ? tx('メール', '메일') : user}
                    </Text>
                    {tx('でログイン中', '(으)로 로그인 중')}
                    {me?.email ? ` · ${me.email}` : ''}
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
            value={pick(MOVE_OPTS.find((o) => o.id === (taste.move ?? 'transit'))!.name)}
            onPress={() => setSub('move')}
          />
          <Row
            icon="map-outline"
            label={tx('ナビアプリ', '길찾기 앱')}
            value={pick(NAV_OPTS.find((o) => o.id === prefs.nav)!.name)}
            onPress={() => setSub('nav')}
          />
          <Row
            icon="cash-outline"
            label={tx('通貨の表示', '통화 표시')}
            value={curLabel(prefs, lang, pick)}
            onPress={() => setSub('cur')}
          />
          <Row
            icon="restaurant-outline"
            label={tx('グルメ図鑑を表示', '맛 도감 보기')}
            right={
              <Toggle testID="st-food" on={prefs.showFood} fn={(v) => setPrefs({ ...prefs, showFood: v })} />
            }
          />
          <Row
            icon="map-outline"
            label={tx('スワイプで地図を表示', '밀어서 지도 보기')}
            right={
              <Toggle testID="st-swipemap" on={prefs.swipeMap} fn={(v) => setPrefs({ ...prefs, swipeMap: v })} />
            }
          />
          <Row
            icon="finger-print-outline"
            label={tx('タップの振動フィードバック', '터치 햅틱 반응', 'Haptic feedback')}
            right={
              <Toggle testID="st-haptics" on={prefs.haptics} fn={(v) => setPrefs({ ...prefs, haptics: v })} />
            }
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
            onPress={user ? () => setSub('linked') : onLogin}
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
          <Row icon="information-circle-outline" label={tx('情報の出典', '정보 출처')} onPress={() => setSub('sources')} />
          <Row icon="document-text-outline" label={tx('利用規約', '이용약관')} onPress={() => setSub('terms')} />
          <Row
            icon="shield-checkmark-outline"
            label={tx('プライバシーポリシー', '개인정보 처리방침')}
            onPress={() => setSub('privacy')}
            last
          />
        </Group>

        {user && trip && onTrip ? (
          <>
            <Head text={tx('この旅', '이 여행')} />
            <Group>
              <Pressable style={st.logout} onPress={onTrip} testID="st-trip-del">
                <Text style={st.logoutText}>
                  {trip.role === 'owner' ? tx('この旅を削除', '이 여행 삭제') : tx('旅から抜ける', '여행에서 나가기')}
                </Text>
              </Pressable>
            </Group>
          </>
        ) : null}
        {user ? (
          <Group top>
            <Pressable style={st.logout} onPress={onLogout}>
              <Text style={st.logoutText}>{tx('ログアウト', '로그아웃')}</Text>
            </Pressable>
          </Group>
        ) : null}
        {user ? (
          <Pressable style={st.deleteLink} onPress={() => setSub('delete')} testID="st-delete">
            <Text style={st.deleteLinkText}>{tx('アカウントを削除', '계정 탈퇴')}</Text>
          </Pressable>
        ) : null}
        <Text style={st.version}>{tx('バージョン', '버전')} 1.0.0</Text>
      </Page>

      {sub === 'profile' ? (
        <ProfilePage
          name={me?.name ?? null}
          email={me?.email ?? null}
          emoji={me?.emoji ?? null}
          onSave={(p) => {
            onProfile?.(p);
            if (p.name !== undefined) onNote('ニックネームを変更しました', '닉네임을 바꿨어요');
          }}
          onBack={() => setSub(null)}
        />
      ) : null}

      {sub === 'taste' ? (
        <Page title={tx('旅の好み', '여행 취향')} onBack={() => setSub(null)}>
          <TasteForm t={taste} set={setTaste} />
        </Page>
      ) : null}

      {sub === 'help' ? (
        <SupportScreen loggedIn={!!user} onBack={() => setSub(null)} onLogin={onLogin} onSeen={setNewAns} />
      ) : null}

      {/* 설정 화면(zIndex 92) 위로 올려야 언어 시트가 보여요. 전에는 화면 뒤에 열려서 눌러도 반응이 없어 보였어요 (민 2026-12-17) */}
      {sub === 'lang' ? (
        <View style={[StyleSheet.absoluteFill, { zIndex: 95 }]}>
          <LangSheet onClose={() => setSub(null)} onNote={onNote} />
        </View>
      ) : null}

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

      {sub === 'move' ? (
        <ChoicePage
          title={tx('いつもの移動手段', '평소 이동 수단')}
          head={tx('旅の好みの「移動はどれがいい？」と同じ設定です', "여행 취향의 '이동할 때 뭐가 좋아요?'와 같은 설정이에요")}
          opts={MOVE_OPTS}
          value={taste.move ?? 'transit'}
          onPick={(id) => setTaste({ ...taste, move: id as Move })}
          note={tx(
            '旅程はこの方法を先に探して作ります。区間ごとに時間と料金を比べる画面でも上に並べ、いつでも区間ごとに変えられます。',
            '일정을 짤 때 이 방법을 먼저 찾아요. 구간마다 시간과 요금을 비교하는 창에서도 위에 놓고, 구간마다 언제든 바꿀 수 있어요.',
          )}
          onBack={() => setSub(null)}
        />
      ) : null}

      {sub === 'nav' ? (
        <ChoicePage
          title={tx('ナビアプリ', '길찾기 앱')}
          head={tx('「道案内」で開く地図アプリ', "'길찾기'로 열 지도 앱")}
          opts={NAV_OPTS}
          value={prefs.nav}
          onPick={(id) => setPrefs({ ...prefs, nav: id as NavApp })}
          note={tx(
            '出発地・目的地・移動手段を入れた状態で開きます。アプリがなければWebで開きます。',
            '출발지·도착지·이동 방법을 넣은 채로 열려요. 앱이 없으면 웹으로 열려요.',
          )}
          onBack={() => setSub(null)}
        />
      ) : null}

      {sub === 'cur' ? <CurrencyPage prefs={prefs} setPrefs={setPrefs} onBack={() => setSub(null)} /> : null}

      {sub === 'sources' ? <SourcesPage onBack={() => setSub(null)} /> : null}
      {sub === 'terms' ? (
        <LegalPage title={tx('利用規約', '이용약관')} blocks={legalFor(TERMS, lang)} onBack={() => setSub(null)} />
      ) : null}
      {sub === 'privacy' ? (
        <LegalPage
          title={tx('プライバシーポリシー', '개인정보 처리방침')}
          blocks={legalFor(PRIVACY, lang)}
          onBack={() => setSub(null)}
        />
      ) : null}

      {sub === 'linked' ? <LinkedPage current={user} onBack={() => setSub(null)} onNote={onNote} /> : null}
      {sub === 'delete' ? <DeletePage onBack={() => setSub(null)} onDeleted={onDeleted} onNote={onNote} /> : null}
    </>
  );
}

type Opt = {
  id: string;
  name: { ja: string; ko: string; en?: string };
  desc?: { ja: string; ko: string; en?: string };
};

/** 평소 이동 수단 = 여행 취향의 '이동할 때 뭐가 좋아요?'와 같은 값 (민 2026-12-17: 하나로 합침) */
const MOVE_OPTS: Opt[] = [
  {
    id: 'transit',
    name: { ja: 'バス・地下鉄', ko: '버스·지하철', en: 'Bus and subway' },
    desc: { ja: '安くて便利', ko: '싸고 편해요', en: 'Cheap and easy' },
  },
  {
    id: 'taxi',
    name: { ja: 'タクシー', ko: '택시', en: 'Taxi' },
    desc: { ja: '楽に移動', ko: '편하게 이동', en: 'Get around easily' },
  },
  {
    id: 'walk',
    name: { ja: '歩き', ko: '걸어서', en: 'Walking' },
    desc: { ja: '近ければ歩く', ko: '가까우면 걸어요', en: 'Walk when it is close' },
  },
];

const NAV_OPTS: Opt[] = [
  {
    id: 'naver',
    name: { ja: 'NAVER Map', ko: 'NAVER Map', en: 'NAVER Map' },
    desc: {
      ja: '日本語対応・おすすめ',
      ko: '일본어 지원 · 추천',
      en: 'Japanese and English · recommended',
    },
  },
  {
    id: 'kakao',
    name: { ja: 'カカオマップ', ko: '카카오맵', en: 'KakaoMap' },
    desc: { ja: 'バス到着情報', ko: '버스 도착 정보', en: 'Bus arrival times' },
  },
  {
    id: 'google',
    name: { ja: 'Googleマップ', ko: 'Google 지도', en: 'Google Maps' },
    desc: {
      ja: '公共交通中心',
      ko: '대중교통 위주',
      en: 'Mostly public transport',
    },
  },
  {
    id: 'ask',
    name: { ja: '毎回えらぶ', ko: '매번 고르기', en: 'Ask every time' },
    desc: {
      ja: '移動手段の画面で地図アプリを選びます',
      ko: '이동 방법 창에서 지도 앱을 골라요',
      en: 'Pick a map app on the travel options screen',
    },
  },
];

function curLabel(p: Prefs, lang: Lang, pick: (t: Localized) => string) {
  const c = currencyFor(p, lang);
  const won = pick({ ja: 'ウォン', ko: '원', en: 'Won', 'zh-Hans': '韩元', 'zh-Hant': '韓元' });
  return c ? `${won} + ${c}` : won;
}

function ChoiceRows({ opts, value, onPick }: { opts: Opt[]; value: string; onPick: (id: string) => void }) {
  const { pick } = useI18n();
  return (
    <Group>
      {opts.map((o, i) => (
        <Pressable
          key={o.id}
          testID={`opt-${o.id}`}
          style={({ pressed }) => [st.row, pressed && { backgroundColor: '#ececf1' }]}
          onPress={() => onPick(o.id)}
        >
          <View style={[st.rowIn, i < opts.length - 1 && st.rowLine, { paddingVertical: 11 }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[st.label, { fontWeight: '800' }]}>{pick(o.name)}</Text>
              {o.desc ? <Text style={{ fontSize: 12, color: '#8a939c' }}>{pick(o.desc)}</Text> : null}
            </View>
            {value === o.id ? <Ionicons name="checkmark" size={20} color="#06c755" /> : null}
          </View>
        </Pressable>
      ))}
    </Group>
  );
}

function ChoicePage({
  title,
  head,
  opts,
  value,
  onPick,
  note,
  onBack,
}: {
  title: string;
  head: string;
  opts: Opt[];
  value: string;
  onPick: (id: string) => void;
  note: string;
  onBack: () => void;
}) {
  return (
    <Page title={title} onBack={onBack}>
      <Head text={head} />
      <ChoiceRows opts={opts} value={value} onPick={onPick} />
      <Note text={note} />
    </Page>
  );
}

/** 통화 표시: 원 옆에 붙는 어림 통화 (민 2026-12-17). 처음 값은 앱 언어를 따라가요 */
function CurrencyPage({ prefs, setPrefs, onBack }: { prefs: Prefs; setPrefs: (p: Prefs) => void; onBack: () => void }) {
  const { tx, pick, lang } = useI18n();
  const fx = useRates();
  const c = currencyFor(prefs, lang);
  const sample = 15000;
  const example =
    (lang === 'en'
      ? `₩${sample.toLocaleString('en-US')}`
      : lang === 'ja'
        ? '15,000ウォン'
        : lang === 'zh-Hans'
          ? '15,000韩元'
          : lang === 'zh-Hant'
            ? '15,000韓元'
            : '15,000원') +
    (c && fx?.rates[c] ? formatApprox(sample * fx.rates[c]!, c, lang) : '');
  const opts: Opt[] = [
    {
      id: 'auto',
      name: {
        ja: 'アプリの言語に合わせる',
        ko: '앱 언어에 맞추기',
        en: 'Match the app language',
      },
      desc: {
        ja: '日本語なら円、英語なら米ドル、韓国語ならウォンだけ',
        ko: '일본어면 엔, 영어면 미국 달러, 한국어면 원만',
        en: 'Yen in Japanese, US dollars in English, won only in Korean',
      },
    },
    ...CURRENCIES.map((k) => ({ id: k, name: CURRENCY_NAME[k] })),
    { id: 'none', name: { ja: 'ウォン (KRW)', ko: '원 (KRW)', en: 'Korean won (KRW)' } },
  ];
  const value = prefs.currency ?? 'auto';
  return (
    <Page title={tx('通貨の表示', '통화 표시')} onBack={onBack}>
      <Head text={tx('ウォンの横に出すおおよその金額', '원 옆에 붙일 어림 금액')} />
      <ChoiceRows
        opts={opts}
        value={value}
        onPick={(id) =>
          setPrefs({
            ...prefs,
            currency: id === 'auto' ? null : (id as Prefs['currency']),
          })
        }
      />
      <Note text={`${tx('表示の例', '보이는 모양')}: ${example}`} />
      <Note
        text={
          fx?.updated
            ? tx(
                `為替レートは1日1回自動で更新します(最終: ${fx.updated.slice(0, 10)})。目安なので、実際の支払額とは違うことがあります。`,
                `환율은 하루 한 번 자동으로 받아요(마지막: ${fx.updated.slice(0, 10)}). 어림값이라 실제 결제 금액과 다를 수 있어요.`,
              )
            : tx(
                'ログインすると為替レートを受け取り、ウォンの横におおよその金額が出ます。それまではウォンだけ表示します。',
                '로그인하면 환율을 받아 원 옆에 어림 금액이 붙어요. 그 전에는 원만 보여요.',
              )
        }
      />
      {/* 출처 표시 (ExchangeRate-API 무료 주소 약관, 민 2026-12-17) */}
      <Pressable onPress={() => Linking.openURL('https://www.exchangerate-api.com').catch(() => {})} hitSlop={6}>
        <Text style={st.credit}>Rates By Exchange Rate API</Text>
      </Pressable>
    </Page>
  );
}

/** 정보 출처 (민 2026-12-19): 앱에 나오는 공공데이터 출처를 한곳에 */
function SourcesPage({ onBack }: { onBack: () => void }) {
  const { tx } = useI18n();
  const items: [string, string][] = [
    [tx('お祭り・イベント', '축제·행사', 'Festivals & events'), tx('公共データ（文化祭り標準データ）', '공공데이터(전국문화축제표준데이터)', 'Korea public data (cultural festival standard data)')],
    [tx('観光地の写真・情報', '관광지 사진·정보', 'Sight photos & info'), tx('韓国観光公社（TourAPI）・公共データ', '한국관광공사(TourAPI)·공공데이터', 'Korea Tourism Organization (TourAPI) · public data')],
    [tx('街の人気（商圏・駅の利用）', '동네 인기(상권·역 이용)', 'Area popularity (shops & stations)'), tx('ソウル特別市公共データ（商圏分析・地下鉄乗降）', '서울특별시 공공데이터(상권분석·지하철 승하차)', 'Seoul Metropolitan Government public data (commercial areas & subway ridership)')],
    [tx('混雑予想', '붐빔 예측', 'Crowd forecast'), tx('韓国観光公社（観光地集中率予測）', '한국관광공사(관광지 집중률 예측)', 'Korea Tourism Organization (visitor concentration forecast)')],
    [tx('バス・地下鉄', '버스·지하철', 'Bus & subway'), tx('公共データ（国土交通部・各自治体）', '공공데이터(국토교통부·지자체)', 'Korea public data (MOLIT & local governments)')],
    [tx('天気・PM2.5(微小粒子)', '날씨·미세먼지', 'Weather & air quality'), tx('気象庁（韓国気象庁）・韓国環境公団（エアコリア）公共データ', '기상청·한국환경공단(에어코리아) 공공데이터', 'Korea Meteorological Administration · Korea Environment Corporation (AirKorea) public data')],
    [tx('為替レート', '환율', 'Exchange rates'), 'Exchange Rate API'],
  ];
  return (
    <Page title={tx('情報の出典', '정보 출처')} onBack={onBack}>
      <View style={{ gap: 10 }}>
        {items.map(([k, v]) => (
          <View key={k} style={st.sourceRow}>
            <Text style={st.sourceK}>{k}</Text>
            <Text style={st.sourceV}>{v}</Text>
          </View>
        ))}
      </View>
    </Page>
  );
}

/** 이용약관 · 개인정보 처리방침 (민 2026-12-17 정한 초안, src/data/legal.ts) */
function LegalPage({ title, blocks, onBack }: { title: string; blocks: LegalBlock[]; onBack: () => void }) {
  const { tx, lang } = useI18n();
  return (
    <Page title={title} onBack={onBack}>
      <View style={st.legal}>
        {EFFECTIVE ? <Text style={st.legalMeta}>{`${tx('施行日', '시행일')}: ${pickText(EFFECTIVE, lang)}`}</Text> : null}
        {blocks.map((b, i) =>
          'h' in b ? (
            <Text key={i} style={st.legalH}>
              {b.h}
            </Text>
          ) : 'p' in b ? (
            <Text key={i} style={st.legalP}>
              {b.p}
            </Text>
          ) : 'li' in b ? (
            <View key={i} style={st.legalLi}>
              <Text style={st.legalBullet}>{b.n ? `${b.n}.` : '・'}</Text>
              <Text style={[st.legalP, { flex: 1, marginTop: 0 }]}>{b.li}</Text>
            </View>
          ) : (
            <View key={i} style={st.legalTable}>
              {b.table.slice(1).map((row, r) => (
                <View key={r} style={[st.legalRow, r > 0 && st.rowLine]}>
                  <Text style={[st.legalP, { fontWeight: '800', marginTop: 0 }]}>{row[0]}</Text>
                  {row.slice(1).map((cell, c) => (
                    <Text key={c} style={st.legalCell}>
                      <Text style={{ color: '#8a8a8e' }}>{`${b.table[0][c + 1]}: `}</Text>
                      {cell}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          ),
        )}
      </View>
    </Page>
  );
}

/**
 * 계정 탈퇴 (민 2026-12-17). 무엇이 지워지는지 보여 주고, 한 번 더 확인받은 뒤 지워요.
 * 애플 심사 규칙: 앱 안에서 탈퇴를 끝까지 할 수 있어야 해요 (src/lib/account.ts).
 */
function DeletePage({
  onBack,
  onDeleted,
  onNote,
}: {
  onBack: () => void;
  onDeleted: () => void;
  onNote: (ja: string, ko: string) => void;
}) {
  const { tx } = useI18n();
  const [step, setStep] = useState<'info' | 'confirm' | 'busy'>('info');
  const gone = [
    tx('アカウントとプロフィール', '계정과 프로필'),
    tx('自分で作った旅行と予定', '내가 만든 여행과 일정'),
    tx('スタンプ・口コミ・口コミの写真', '도장 · 후기 · 후기 사진'),
    tx('位置共有・通知の設定', '위치 공유 · 알림 설정'),
    tx('Apple・カカオなどのログイン連携', 'Apple · 카카오 등 로그인 연결'),
  ];
  const stays = [
    tx(
      '一緒に使う旅行は、ほかのメンバーに残ります(あなたが作った旅行は、最初に参加したメンバーに引き継ぎます)。',
      '함께 쓰는 여행은 다른 멤버에게 남아요 (내가 만든 여행은 가장 먼저 들어온 멤버에게 넘겨요).',
    ),
    tx(
      '共有の予定にあなたが追加した内容は、名前を消して残ります。',
      '함께 쓰는 일정에 내가 넣은 내용은 이름 없이 남아요.',
    ),
    tx('お問い合わせの記録は、回答後3年間保管します。', '문의 기록은 답변 후 3년 동안 보관해요.'),
  ];
  const run = async () => {
    setStep('busy');
    const r = await deleteAccount();
    if (r.ok) {
      onNote('アカウントを削除しました。ご利用ありがとうございました', '계정을 지웠어요. 그동안 고마웠어요');
      onDeleted();
      return;
    }
    setStep('confirm');
    if ('cancelled' in r && r.cancelled) return;
    onNote('削除できませんでした。時間をおいてもう一度お試しください', '지우지 못했어요. 잠시 뒤 다시 해 주세요');
  };
  return (
    <Page title={tx('アカウントを削除', '계정 탈퇴')} onBack={onBack}>
      <Head text={tx('削除されるもの', '지워지는 것')} />
      <Group>
        {gone.map((g, i) => (
          <Row key={g} icon="trash-outline" label={g} last={i === gone.length - 1} />
        ))}
      </Group>
      <Head text={tx('残るもの', '남는 것')} />
      <View style={st.legal}>
        {stays.map((x) => (
          <View key={x} style={st.legalLi}>
            <Text style={st.legalBullet}>・</Text>
            <Text style={[st.legalP, { flex: 1, marginTop: 0 }]}>{x}</Text>
          </View>
        ))}
      </View>
      <Note
        text={tx(
          '削除すると元に戻せません。Appleでログインしている場合は、確認のためにもう一度Appleのサインインが出ます。',
          '지우면 되돌릴 수 없어요. Apple로 로그인했다면 확인을 위해 Apple 로그인 창이 한 번 더 떠요.',
        )}
      />
      <Group top>
        {step === 'info' ? (
          <Pressable style={st.logout} onPress={() => setStep('confirm')} testID="del-start">
            <Text style={st.logoutText}>{tx('アカウントを削除する', '계정 탈퇴하기')}</Text>
          </Pressable>
        ) : step === 'busy' ? (
          <View style={st.logout}>
            <ActivityIndicator color="#ff3b30" />
          </View>
        ) : (
          <>
            <Text style={st.confirmText}>
              {tx('本当に削除しますか？元に戻せません。', '정말 탈퇴할까요? 되돌릴 수 없어요.')}
            </Text>
            <Pressable style={[st.logout, st.rowLine]} onPress={run} testID="del-confirm">
              <Text style={[st.logoutText, { fontWeight: '800' }]}>{tx('削除する', '탈퇴하기')}</Text>
            </Pressable>
            <Pressable style={st.logout} onPress={() => setStep('info')}>
              <Text style={[st.logoutText, { color: colors.navy }]}>{tx('やめる', '그만두기')}</Text>
            </Pressable>
          </>
        )}
      </Group>
    </Page>
  );
}

const LINK_ORDER: AuthProvider[] = ['Google', 'Apple', 'LINE', 'Kakao', 'mail'];

/** 연결된 계정 (민 2026-12-19): 로그인 방법을 더 붙이거나 떼요. 마지막 하나는 못 떼요 */
function LinkedPage({
  current,
  onBack,
  onNote,
}: {
  current: Provider | null;
  onBack: () => void;
  onNote: (ja: string, ko: string) => void;
}) {
  const { tx } = useI18n();
  const [list, setList] = useState<LinkedIdentity[] | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<AuthProvider | null>(null);
  const reload = () => listLinked().then(setList).catch(() => setList(null));
  useEffect(() => {
    reload();
  }, []);
  const name = (p: AuthProvider) => (p === 'mail' ? tx('メール', '메일') : p);
  // 서버에 연결 정보가 없으면(체험판) 지금 로그인한 방법만 보여 줘요
  const linked: LinkedIdentity[] = list ?? (current ? [{ provider: current as AuthProvider }] : []);
  const has = (p: AuthProvider) => linked.some((l) => l.provider === p);
  const only = linked.length <= 1;
  const add = async (p: Exclude<AuthProvider, 'mail'>) => {
    setBusy(p);
    const r = await linkProvider(p);
    setBusy(null);
    if (r.ok) {
      if (r.redirecting) return;
      await reload();
      onNote(`${p}を連携しました`, `${p} 계정을 연결했어요`);
    } else if (r.error === 'cancelled') return;
    else if (r.error === 'taken')
      onNote(
        'このアカウントはすでに別のユーザーで使われています',
        '이 계정은 이미 다른 사용자가 쓰고 있어요',
      );
    else if (r.error === 'unavailable')
      onNote('いまはこのアカウントを連携できません', '지금은 이 계정을 연결할 수 없어요');
    else onNote('連携できませんでした・もう一度お試しください', '연결하지 못했어요 · 다시 시도해 주세요');
  };
  const remove = async (p: AuthProvider) => {
    setAsk(null);
    setBusy(p);
    const r = await unlinkProvider(p);
    setBusy(null);
    if (r === 'ok') {
      await reload();
      onNote(`${p === 'mail' ? 'メール' : p}の連携を解除しました`, `${p === 'mail' ? '메일' : p} 연결을 해제했어요`);
    } else if (r === 'last')
      onNote(
        '最後のログイン方法は解除できません',
        '마지막 로그인 방법은 해제할 수 없어요',
      );
    else onNote('解除できませんでした・もう一度お試しください', '해제하지 못했어요 · 다시 시도해 주세요');
  };
  return (
    <Page title={tx('連携アカウント', '연결된 계정')} onBack={onBack}>
      {list === undefined ? (
        <View style={{ padding: 30 }}>
          <ActivityIndicator color={colors.navy} />
        </View>
      ) : (
        <>
          <Head text={tx('連携中', '연결됨')} />
          <Group>
            {linked.length === 0 ? (
              <Row label={tx('なし', '없음')} last />
            ) : (
              LINK_ORDER.filter(has).map((p, i, a) => (
                <View key={p}>
                  <Row
                    label={name(p)}
                    value={linked.find((l) => l.provider === p)?.email ?? undefined}
                    last={i === a.length - 1 && ask !== p}
                    right={
                      busy === p ? (
                        <ActivityIndicator color={colors.navy} />
                      ) : only ? (
                        <Text style={st.value}>{tx('ログイン中', '로그인 방법')}</Text>
                      ) : (
                        <Pressable onPress={() => setAsk(ask === p ? null : p)} testID={`lk-un-${p}`} hitSlop={8}>
                          <Text style={{ color: '#ff3b30', fontSize: 15, fontWeight: '600' }}>
                            {tx('解除', '해제')}
                          </Text>
                        </Pressable>
                      )
                    }
                  />
                  {ask === p ? (
                    <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}>
                      <Text style={st.confirmText}>
                        {tx(
                          `${name(p)}の連携を解除しますか？ほかの方法でログインできます。`,
                          `${name(p)} 연결을 해제할까요? 다른 방법으로 로그인할 수 있어요.`,
                        )}
                      </Text>
                      <Pressable style={st.logout} onPress={() => remove(p)} testID={`lk-un-ok-${p}`}>
                        <Text style={[st.logoutText, { fontWeight: '800' }]}>{tx('解除する', '해제하기')}</Text>
                      </Pressable>
                      <Pressable style={st.logout} onPress={() => setAsk(null)}>
                        <Text style={[st.logoutText, { color: colors.navy }]}>{tx('やめる', '그만두기')}</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ))
            )}
          </Group>
          {only && linked.length ? (
            <Note
              text={tx(
                'ログイン方法が1つだけのときは解除できません。先にほかのアカウントを連携してください。',
                '로그인 방법이 하나뿐일 때는 해제할 수 없어요. 먼저 다른 계정을 연결해 주세요.',
              )}
            />
          ) : null}
          {(['Google', 'Apple', 'LINE', 'Kakao'] as const).some((p) => !has(p)) ? (
            <>
              <Head text={tx('連携できるアカウント', '연결할 수 있는 계정')} />
              <Group>
                {(['Google', 'Apple', 'LINE', 'Kakao'] as const)
                  .filter((p) => !has(p))
                  .map((p, i, a) => (
                    <Row
                      key={p}
                      label={p}
                      last={i === a.length - 1}
                      onPress={busy ? undefined : () => add(p)}
                      right={
                        busy === p ? (
                          <ActivityIndicator color={colors.navy} />
                        ) : (
                          <Text style={{ color: colors.navy, fontSize: 15, fontWeight: '700' }}>
                            {tx('連携する', '연결하기')}
                          </Text>
                        )
                      }
                    />
                  ))}
              </Group>
              <Note
                text={tx(
                  '連携すると、どのアカウントでログインしても同じ旅行・スタンプが使えます。',
                  '연결하면 어느 계정으로 로그인해도 같은 여행 · 도장을 쓸 수 있어요.',
                )}
              />
            </>
          ) : null}
        </>
      )}
    </Page>
  );
}

function Toggle({ on, fn, testID }: { on: boolean; fn: (v: boolean) => void; testID?: string }) {
  return <Switch testID={testID} value={on} onValueChange={(v) => {
        haptic.select();
        fn(v);
      }} trackColor={{ true: IOS_GREEN, false: '#e9e9eb' }} />;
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
    <Switch value={on} onValueChange={(v) => {
        haptic.select();
        fn(v);
      }} disabled={disabled} trackColor={{ true: IOS_GREEN, false: '#e9e9eb' }} />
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

/**
 * 프로필 (민 2026-12-17): 위에 큰 캐릭터, 이름을 누르면 닉네임 고치기, 아래 이모지 캐릭터 고르기.
 * 이름은 한 줄로만, 길면 끝을 …으로 줄여요.
 */
function ProfilePage({
  name,
  email,
  emoji,
  onSave,
  onBack,
}: {
  name: string | null;
  email: string | null;
  emoji: string | null;
  onSave: (p: { name?: string; emoji?: string | null }) => void;
  onBack: () => void;
}) {
  const { tx } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name ?? '');
  const shown = name ?? tx('旅人', '여행자');
  const save = () => {
    const n = cleanName(draft);
    setEditing(false);
    if (n && n !== name) onSave({ name: n });
    else setDraft(name ?? '');
  };
  const groupName = (id: 'animal' | 'face' | 'trip') =>
    id === 'animal' ? tx('どうぶつ', '동물') : id === 'face' ? tx('表情', '표정') : tx('旅のアイテム', '여행 느낌');
  return (
    <Page title={tx('プロフィール', '프로필')} onBack={onBack}>
      <View style={st.pfTop}>
        <Avatar emoji={emoji} name={shown} size={88} />
        {editing ? (
          <View style={st.pfEdit}>
            <TextInput
              testID="pf-name-input"
              value={draft}
              onChangeText={(v) => setDraft(Array.from(v).slice(0, NAME_MAX).join(''))}
              autoFocus
              maxLength={NAME_MAX * 2}
              returnKeyType="done"
              onSubmitEditing={save}
              placeholder={tx('ニックネーム', '닉네임')}
              placeholderTextColor="#b0b0b5"
              style={st.pfInput}
              numberOfLines={1}
            />
            <Pressable onPress={save} style={st.pfSave} testID="pf-name-save">
              <Text style={st.pfSaveText}>{tx('保存', '저장')}</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => {
              setDraft(name ?? '');
              setEditing(true);
            }}
            style={st.pfNameRow}
            testID="pf-name"
            accessibilityLabel={tx('ニックネームを変更', '닉네임 바꾸기')}
          >
            <Text style={st.pfName} numberOfLines={1} ellipsizeMode="tail">
              {shown}
            </Text>
            <Ionicons name="pencil" size={15} color="#8a8a8e" />
          </Pressable>
        )}
        {email ? (
          <Text style={st.pSub} numberOfLines={1} ellipsizeMode="tail">
            {email}
          </Text>
        ) : null}
        <Text style={st.pfHint}>
          {editing
            ? tx(`${NAME_MAX}文字まで・一緒に旅する人にこの名前で表示されます`, `${NAME_MAX}글자까지 · 함께 여행하는 사람에게 이 이름으로 보여요`)
            : tx('名前をタップするとニックネームを変えられます', '이름을 누르면 닉네임을 바꿀 수 있어요')}
        </Text>
      </View>

      <Head text={tx('キャラクター', '캐릭터')} />
      <View style={st.pfBox}>
        {AVATAR_GROUPS.map((g) => (
          <View key={g.id} style={{ gap: 8 }}>
            <Text style={st.pfGroup}>{groupName(g.id)}</Text>
            <View style={st.pfGrid}>
              {g.chars.map((c) => {
                const on = c.e === emoji;
                return (
                  <Pressable
                    key={c.e}
                    onPress={() => onSave({ emoji: c.e })}
                    style={[st.pfCell, on && st.pfCellOn]}
                    testID={`pf-emoji-${c.e}`}
                    accessibilityState={{ selected: on }}
                  >
                    <Avatar emoji={c.e} size={46} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        <Pressable
          onPress={() => onSave({ emoji: null })}
          style={[st.pfNone, !emoji && st.pfCellOn]}
          testID="pf-emoji-none"
          accessibilityState={{ selected: !emoji }}
        >
          <Avatar name={shown} size={30} />
          <Text style={st.pfNoneText}>{tx('キャラクターなし（名前の最初の文字）', '캐릭터 없음 (이름 첫 글자)')}</Text>
        </Pressable>
      </View>
      <Note
        text={tx(
          '選んだキャラクターは、メニュー・一緒に旅する人のリストにも表示されます。',
          '고른 캐릭터는 메뉴와 함께 여행하는 사람 목록에도 보여요.',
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
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#edf0f3',
  },
  navBack: { width: 40, height: 36, alignItems: 'flex-start', justifyContent: 'center' },
  navTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '900', color: colors.navy },
  head: { fontSize: 11.5, fontWeight: '900', letterSpacing: 0.45, color: '#7e8995', marginTop: 22, marginBottom: 8, marginHorizontal: 20 },
  group: {
    backgroundColor: '#fff',
    marginHorizontal: 14,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e9edf1',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, paddingRight: 2, backgroundColor: '#fff' },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0f4f8',
  },
  rowIn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 56,
    paddingRight: 14,
    marginLeft: 0,
  },
  rowLine: { borderBottomWidth: 1, borderBottomColor: '#f0f2f4' },
  label: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.navy },
  value: { fontSize: 13, color: '#7d8995' },
  note: { fontSize: 12, color: '#77838f', marginHorizontal: 20, marginTop: 8, lineHeight: 18 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
  av: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#ffe3d8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avText: { fontSize: 20, fontWeight: '900', color: colors.coral },
  pfTop: { alignItems: 'center', gap: 8, paddingTop: 26, paddingHorizontal: 24 },
  pfNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%', paddingHorizontal: 8, paddingVertical: 4 },
  pfName: { fontSize: 22, fontWeight: '800', color: colors.navy, flexShrink: 1 },
  pfEdit: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch' },
  pfInput: {
    flex: 1,
    minWidth: 0,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: colors.coral,
    paddingHorizontal: 12,
    fontSize: 17,
    color: colors.navy,
  },
  pfSave: { height: 44, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.coral, justifyContent: 'center' },
  pfSaveText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  pfHint: { fontSize: 12.5, color: '#8a8a8e', textAlign: 'center' },
  pfBox: { backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 14, gap: 14 },
  pfGroup: { fontSize: 13, fontWeight: '700', color: '#6d6d72' },
  pfGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pfCell: { padding: 3, borderRadius: 29, borderWidth: 2, borderColor: 'transparent' },
  pfCellOn: { borderColor: colors.coral },
  pfNone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 6,
    paddingRight: 12,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#ececef',
    alignSelf: 'flex-start',
  },
  pfNoneText: { fontSize: 14, color: colors.navy },
  pName: { fontSize: 17, fontWeight: '900', color: colors.navy },
  pSub: { fontSize: 12, color: '#7d8995' },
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
  deleteLink: { alignSelf: 'center', marginTop: 16, padding: 6 },
  sourceRow: { backgroundColor: '#fff', borderRadius: 12, padding: 14, gap: 3 },
  sourceK: { fontSize: 14, fontWeight: '800', color: '#1f2d3d' },
  sourceV: { fontSize: 13, color: '#5b6876', lineHeight: 19 },
  credit: { fontSize: 11.5, color: '#8a8a8e', textDecorationLine: 'underline', marginHorizontal: 18, marginTop: 10 },
  deleteLinkText: {
    fontSize: 13,
    color: '#8a8a8e',
    textDecorationLine: 'underline',
  },
  confirmText: {
    textAlign: 'center',
    fontSize: 14,
    color: colors.navy,
    paddingTop: 14,
    paddingBottom: 4,
  },
  legal: { paddingHorizontal: 18, paddingTop: 8 },
  legalMeta: { fontSize: 12.5, color: '#8a8a8e', marginTop: 8 },
  legalH: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.navy,
    marginTop: 20,
  },
  legalP: { fontSize: 13.5, lineHeight: 20, color: '#3a3a3c', marginTop: 8 },
  legalLi: { flexDirection: 'row', gap: 6, marginTop: 8 },
  legalBullet: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#3a3a3c',
    minWidth: 14,
  },
  legalTable: {
    marginTop: 10,
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#c6c6c8',
  },
  legalRow: { paddingHorizontal: 12, paddingVertical: 10, gap: 3 },
  legalCell: { fontSize: 13, lineHeight: 19, color: '#3a3a3c' },
});
