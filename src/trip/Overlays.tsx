/**
 * 화면 전체를 덮는 창: GPS 도착 확인, 로그인, 여권 도장 페이지.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { SvgXml } from 'react-native-svg';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, useWindowDimensions, ImageBackground, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance, type ImageSourcePropType } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { StopContent } from '../data/daegu';
import type { Ask } from '../data/scenario';
import { fmt, type StopKind } from '../engine';
import { brandName, isRenamed, useI18n } from '../i18n';
import { RCBoundary, noticeLive, pickTxt, useRC, type Notice, type Txt } from '../lib/remoteConfig';
import { CORAL_DEPTH, depthStyle } from '../ui/depth';
import { StampArt, stampKindOf } from '../ui/StampArt';
import { LineBubble, LoginLogo } from './Brand';
import { colors } from '../ui/theme';
import { authErrKind, sendPasswordReset, signInWithPassword, signUpWithPassword } from '../lib/auth';
import { GpsBadge, Stamp } from './Feedback';

function useFadeIn(instant = false) {
  const v = useRef(new Animated.Value(instant ? 1 : 0)).current;
  useEffect(() => {
    if (instant) return;
    Animated.timing(v, { toValue: 1, duration: 240, useNativeDriver: true }).start();
  }, [v]);
  return v;
}

const SUNRISE =
  '<svg width="170" height="96" viewBox="0 0 170 96"><g stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".9"><path d="M85 8v12M47 22l8 9M123 22l-8 9M28 50h12M142 50h-12"/></g><circle cx="85" cy="70" r="30" fill="#fff6d8"/><path d="M0 70h170v26H0z" fill="#ff8a6a" opacity=".55"/><path d="M0 78c28-8 56 6 85 0s57-10 85 0v18H0z" fill="#f06a72"/></svg>';

/** GPS 도착 확인 창 (입국하셨나요? / 체크인하셨나요? …) */
export function AskDialog({
  a,
  color,
  date,
  day,
  pic,
  onAnswer,
}: {
  a: Ask;
  color: string;
  date: string;
  day?: number;
  /** v2 머리 그림 (시안 2026-12-15). 있으면 그라데이션·아이콘·도장 대신 이 그림만 */
  pic?: ImageSourcePropType;
  onAnswer: (k: 'y' | 'a' | 'n') => void;
}) {
  const { pick, tx } = useI18n();
  const v2 = pic != null;
  const v = useFadeIn();
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const btns: ['y' | 'a' | 'n', string, boolean][] = [
    ['y', pick(a.yes[0]), true],
    ...(a.alt ? ([['a', pick(a.alt[0]), false]] as ['a', string, boolean][]) : []),
    ['n', pick(a.no[0]), false],
  ];
  return (
    <Animated.View style={[StyleSheet.absoluteFill, o.dim, { opacity: v }]}>
      <Animated.View style={[o.ask, v2 && { borderRadius: 28 }, { transform: [{ scale }] }]}>
        {pic ? (
          <View style={o.askPicWrap}>
            <View style={o.askPic}>
              <Image source={pic} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            </View>
          </View>
        ) : a.morning ? (
          // 새 날 아침: 복숭아빛→분홍 해돋이 (시안 2026-12-15)
          <LinearGradient colors={['#ffd58f', '#ffab74', '#f6798a']} locations={[0, 0.55, 1]} style={o.askImg}>
            <View style={o.askSun}>
              <SvgXml xml={SUNRISE} width={170} height={96} />
            </View>
            {a.greet ? null : (
              <View style={o.askStamp}>
                <Stamp text={pick(a.yes[1])} date={date} color={color} size={74} rotate={-12} />
              </View>
            )}
          </LinearGradient>
        ) : (
          <LinearGradient
            colors={['#2f6f9f', colors.navy]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={o.askImg}
          >
            <Ionicons name={a.icon} size={42} color="#fff" />
            <View style={o.askStamp}>
              <Stamp text={pick(a.yes[1])} date={date} color={color} size={74} rotate={-12} />
            </View>
          </LinearGradient>
        )}
        <View style={[o.askBody, v2 && o.askBodyV2]}>
          {a.morning ? (
            <Text style={o.askMk}>
              {tx(
                `☀ 新しい一日が始まりました・${day ?? 1}日目 ${date}`,
                `☀ 새로운 날이 밝았어요 · ${day ?? 1}일차 ${date}`,
              )}
            </Text>
          ) : null}
          {a.greet ? null : <GpsBadge outline={v2} text={`${tx('GPS確認済み', 'GPS 확인됨')} · ${pick(a.where)}`} />}
          <Text style={[o.askQ, v2 && o.askQV2]}>{pick(a.q)}</Text>
          <Text style={[o.askD, v2 && o.askDV2]}>{pick(a.d)}</Text>
        </View>
        <View style={[o.askBtns, v2 && o.askBtnsV2]}>
          {btns.map(([k, label, pri]) => (
            <Pressable
              key={k}
              style={({ pressed }) => [
                o.askBtn,
                pri ? o.askBtnPri : o.askBtnSec,
                v2 && o.askBtnV2,
                v2 && !pri && o.askBtnSecV2,
                // v2: 주 버튼도 평평하게. 보조 버튼은 원래부터 평평 (민 2026-12-15)
                pri && !v2 ? depthStyle(CORAL_DEPTH)(pressed) : pressed && { opacity: 0.8 },
              ]}
              onPress={() => onAnswer(k)}
            >
              <Text style={[o.askBtnText, pri && { color: '#fff' }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

export type Provider = 'LINE' | 'Apple' | 'Google' | 'Kakao' | 'mail';
export const providerColor: Record<Provider, string> = {
  LINE: '#06c755',
  Apple: '#111111',
  Google: '#4285f4',
  Kakao: '#FEE500',
  mail: '#5b6876',
};

/** 로그인 순서 (민 2026-12-15): Google > Apple > LINE > 카카오 > 메일. Yahoo! JAPAN은 뺐어요 */
export function LoginOverlay({
  reason,
  onLogin,
  onSkip,
  instant,
}: {
  /** 첫 실행: 페이드 없이 바로 (페이드 중에 뒤의 메인 화면이 비쳐 보였어요) */
  instant?: boolean;
  reason?: string;
  /** done = 이미 로그인 끝남 (메일·비밀번호 로그인 · 가입) */
  onLogin: (p: Provider, email?: string, done?: boolean) => void;
  onSkip: () => void;
}) {
  const { tx, lang } = useI18n();
  // 관리자 "앱 관리 → 첫 화면 · 로그인"에서 게시한 값 (앱 연동 ①). 없으면 앱 기본 글자
  const rcIntro = pickTxt(useRC<Txt>('login.intro'), lang);
  const rcNotice = noticeLive(useRC<Notice>('login.notice'), lang);
  const rcHide = useRC<Record<string, boolean>>('login.hide') ?? {};
  // 다 숨기면 로그인할 수 없으니, 그땐 숨기기를 무시해요
  const allHidden = ['google', 'apple', 'kakao', 'mail'].every((k) => rcHide[k]);
  const shown = (p: Provider) => allHidden || !rcHide[p.toLowerCase()];
  // 메일로 계속하기 (민 2026-12-16): 메일 + 비밀번호 로그인, 아래에 회원가입 / 아이디·비번 찾기.
  // 회원가입은 메일 · 비밀번호 · 닉네임만 받아요.
  const [mailOpen, setMailOpen] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup' | 'find' | 'sent'>('login');
  /** 'sent' 화면에서 보일 안내 (재설정 메일 / 가입 확인 메일) */
  const [sentWhat, setSentWhat] = useState<'reset' | 'confirm'>('reset');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [nick, setNick] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const lgScroll = useRef<ScrollViewInstance>(null);
  // 메일 칸이 열리거나 화면(로그인·가입·찾기)이 바뀌면 아래로 (칸이 가려지지 않게)
  useEffect(() => {
    if (!mailOpen) return;
    const t = setTimeout(() => lgScroll.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [mailOpen, mode]);
  const okMail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const okPw = pw.length >= 6;
  const okNick = nick.trim().length >= 1 && nick.trim().length <= 20;
  const go = (m: typeof mode) => {
    setMode(m);
    setErr('');
    setPw('');
    setShowPw(false);
  };
  const errText = (e?: string) => {
    switch (authErrKind(e)) {
      case 'wrong':
        return tx('メールアドレスかパスワードが違います', '메일 주소나 비밀번호가 맞지 않아요');
      case 'unconfirmed':
        return tx(
          'メールの確認がまだです・届いたメールのリンクを開いてください',
          '아직 메일 인증 전이에요 · 받은 메일 속 링크를 눌러 주세요',
        );
      case 'exists':
        return tx(
          'このメールアドレスはもう登録されています・ログインしてください',
          '이미 가입된 메일이에요 · 로그인해 주세요',
        );
      case 'weak':
        return tx('パスワードは6文字以上にしてください', '비밀번호는 6자 이상으로 해 주세요');
      case 'rate':
        return tx('少し待ってからもう一度お試しください', '잠시 뒤에 다시 해 주세요');
      case 'offline':
        return tx(
          'ネットにつながっていません・つながってからもう一度お試しください',
          '인터넷에 연결되지 않았어요 · 연결된 뒤에 다시 해 주세요',
        );
      default:
        return tx('うまくいきませんでした・もう一度お試しください', '잘 안 됐어요 · 다시 해 주세요');
    }
  };
  const login = async () => {
    if (!okMail || !okPw || busy) return;
    setBusy(true);
    setErr('');
    const r = await signInWithPassword(email.trim(), pw);
    setBusy(false);
    if (!r.ok) return setErr(errText(r.error));
    onLogin('mail', email.trim(), !r.demo);
  };
  const signup = async () => {
    if (!okMail || !okPw || !okNick || busy) return;
    setBusy(true);
    setErr('');
    const r = await signUpWithPassword(email.trim(), pw, nick.trim());
    setBusy(false);
    if (!r.ok) {
      // 서버에서 메일 인증을 켜 두면 링크를 눌러야 가입이 끝나요
      if (authErrKind(r.error) === 'confirm') {
        setSentWhat('confirm');
        return go('sent');
      }
      if (authErrKind(r.error) === 'exists') {
        go('login');
        return setErr(errText(r.error));
      }
      return setErr(errText(r.error));
    }
    onLogin('mail', email.trim(), !r.demo);
  };
  const find = async () => {
    if (!okMail || busy) return;
    setBusy(true);
    setErr('');
    const r = await sendPasswordReset(email.trim());
    setBusy(false);
    if (r === 'demo')
      return setErr(
        tx('いまはパスワード再設定メールを送れません', '지금은 비밀번호 재설정 메일을 보낼 수 없어요'),
      );
    if (r !== 'sent') return setErr(errText(r));
    setSentWhat('reset');
    go('sent');
  };
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const heroH = Math.round(winH * 0.5);
  const imgH = Math.max(heroH, (winW * 1846) / 852);
  const v = useFadeIn(instant);
  const light = (p: Provider) => p === 'Google' || p === 'mail';
  const btn = (p: Provider, label: string) => (
    <Pressable
      key={p}
      // 로그인 버튼은 그림자·눌림 없이 평평하게 (민 2026-12-15)
      style={({ pressed }) => [
        o.lgBtn,
        light(p) ? (p === 'mail' ? o.lgBtnMail : o.lgBtnLight) : { backgroundColor: providerColor[p] },
        pressed && { opacity: 0.85 },
      ]}
      onPress={() => (p === 'mail' ? setMailOpen((x) => !x) : onLogin(p))}
      testID={`login-${p}`}
    >
      <View style={{ width: 26, alignItems: 'center' }}>
        <LoginLogo p={p} />
      </View>
      <Text style={[o.lgText, light(p) && { color: colors.navy }, p === 'Kakao' && { color: 'rgba(0,0,0,0.85)' }]}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <Animated.View style={[StyleSheet.absoluteFill, o.lg, { opacity: v }]}>
      <ScrollView ref={lgScroll} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        {/* 첫 화면: 미니어처 대구 그림 (민 2026-12-15). cover, 세로 26% 기준, 아래는 크림색으로 페이드 */}
        <View style={[o.lgHero, { height: heroH, paddingTop: insets.top + 30 }]}>
          <Image
            source={require('../../assets/miniature-daegu.jpg')}
            style={{ position: 'absolute', left: 0, width: winW, height: imgH, top: -(imgH - heroH) * 0.26 }}
            resizeMode="cover"
          />
          <LinearGradient
            colors={['rgba(255,247,242,0)', '#fff7f2']}
            style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 70 }}
          />
          <Image source={require('../../assets/splash-icon.png')} style={o.lgLogo} resizeMode="contain" />
          <Text style={[o.lgName, o.lgGlow]}>{brandName(lang)}</Text>
          <Text style={[o.lgTag, o.lgGlow]}>{tx('一緒に旅しよう', '함께 여행해요')}</Text>
          <Text style={[o.lgCopy, o.lgGlow]}>
            {tx(
              '道草しながら、韓国のリアルを。',
              '쉬엄쉬엄 들르며 만나는 진짜 한국',
              'Wander a little. See the real Korea.',
            )}
          </Text>
        </View>
        <View style={o.lgBody}>
          <View style={o.lgWhy}>
            <Ionicons name="information-circle-outline" size={18} color={colors.teal} />
            <Text style={o.lgWhyText}>
              {reason ??
                (rcIntro ||
                  // 한 줄로 줄임 (민 2026-12-16)
                  tx(
                    'ログインして、旅程の保存から共有までぜんぶ使ってみてください。',
                    '로그인하고 일정 저장부터 공유까지 모두 써 보세요.',
                  ))}
            </Text>
          </View>
          {rcNotice ? (
            <RCBoundary name="login-notice">
              <View style={o.lgNotice} testID="login-notice">
                <Ionicons name="megaphone-outline" size={16} color="#fff" />
                <Text style={o.lgNoticeText}>{rcNotice}</Text>
              </View>
            </RCBoundary>
          ) : null}
          {shown('Google') ? btn('Google', tx('Googleでログイン', 'Google로 로그인')) : null}
          {shown('Apple') ? btn('Apple', tx('Appleでサインイン', 'Apple로 로그인')) : null}
          {/* LINE 로그인은 잠시 숨김 (민 2026-12-16 · 채널 준비 전) */}
          {shown('Kakao') ? btn('Kakao', tx('カカオでログイン', '카카오로 계속하기')) : null}
          {shown('mail') ? btn('mail', tx('メールアドレスでログイン', '메일로 계속하기')) : null}
          {mailOpen ? (
            <View style={o.lgMail} testID="mail-box">
              {mode === 'sent' ? (
                <>
                  <Text style={o.lgMailHead}>{tx('メールを送りました', '메일을 보냈어요')}</Text>
                  <Text style={o.lgMailSub}>
                    {sentWhat === 'reset'
                      ? tx(
                          `${email.trim()} に届いたメールのリンクを開いて、新しいパスワードを決めてください。`,
                          `${email.trim()}로 온 메일 속 링크를 눌러 새 비밀번호를 정해 주세요.`,
                        )
                      : tx(
                          `${email.trim()} に届いたメールのリンクを開くと登録が終わります。そのあとログインしてください。`,
                          `${email.trim()}로 온 메일 속 링크를 누르면 가입이 끝나요. 그다음 로그인해 주세요.`,
                        )}
                  </Text>
                  <Pressable style={o.lgMailGo} onPress={() => go('login')} testID="mail-back">
                    <Text style={o.lgMailGoText}>{tx('ログイン画面へ', '로그인으로 돌아가기')}</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  {mode !== 'login' ? (
                    <Text style={o.lgMailHead}>
                      {mode === 'signup' ? tx('新規登録', '회원가입') : tx('ID・パスワードを探す', '아이디·비번 찾기')}
                    </Text>
                  ) : null}
                  {mode === 'find' ? (
                    <Text style={o.lgMailSub}>
                      {tx(
                        'IDは登録したメールアドレスです。パスワードを忘れたら、メールアドレスを入れて再設定メールを受け取ってください。',
                        '아이디는 가입할 때 쓴 메일 주소예요. 비밀번호를 잊었으면 메일 주소를 넣고 재설정 메일을 받아 주세요.',
                      )}
                    </Text>
                  ) : null}
                  <TextInput
                    value={email}
                    onChangeText={(t) => {
                      setEmail(t);
                      setErr('');
                    }}
                    placeholder={tx('メールアドレス', '메일 주소')}
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    onSubmitEditing={mode === 'find' ? find : undefined}
                    style={o.lgMailInput}
                    testID="mail-addr"
                  />
                  {mode !== 'find' ? (
                    <View>
                      <TextInput
                        value={pw}
                        onChangeText={(t) => {
                          setPw(t);
                          setErr('');
                        }}
                        placeholder={
                          mode === 'signup'
                            ? tx('パスワード (6文字以上)', '비밀번호 (6자 이상)')
                            : tx('パスワード', '비밀번호')
                        }
                        secureTextEntry={!showPw}
                        autoCapitalize="none"
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        textContentType={mode === 'signup' ? 'newPassword' : 'password'}
                        onSubmitEditing={mode === 'login' ? login : undefined}
                        style={[o.lgMailInput, { paddingRight: 46 }]}
                        testID="mail-pw"
                      />
                      <Pressable onPress={() => setShowPw((x) => !x)} hitSlop={8} style={o.lgEye}>
                        <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={20} color="#7b8794" />
                      </Pressable>
                    </View>
                  ) : null}
                  {mode === 'signup' ? (
                    <TextInput
                      value={nick}
                      onChangeText={(t) => {
                        setNick(t.slice(0, 20));
                        setErr('');
                      }}
                      placeholder={tx('ニックネーム', '닉네임')}
                      autoComplete="nickname"
                      textContentType="nickname"
                      maxLength={20}
                      onSubmitEditing={signup}
                      style={o.lgMailInput}
                      testID="mail-nick"
                    />
                  ) : null}
                  {(() => {
                    const ready =
                      mode === 'login' ? okMail && okPw : mode === 'signup' ? okMail && okPw && okNick : okMail;
                    const label =
                      mode === 'login'
                        ? busy
                          ? tx('ログイン中…', '로그인 중…')
                          : tx('ログイン', '로그인')
                        : mode === 'signup'
                          ? busy
                            ? tx('登録中…', '가입하는 중…')
                            : tx('登録する', '가입하기')
                          : busy
                            ? tx('送信中…', '보내는 중…')
                            : tx('再設定メールを送る', '재설정 메일 보내기');
                    return (
                      <Pressable
                        style={[o.lgMailGo, (!ready || busy) && { opacity: 0.4 }]}
                        disabled={!ready || busy}
                        onPress={mode === 'login' ? login : mode === 'signup' ? signup : find}
                        testID="mail-go"
                      >
                        <Text style={o.lgMailGoText}>{label}</Text>
                      </Pressable>
                    );
                  })()}
                  {err ? (
                    <Text style={o.lgMailErr} testID="mail-err">
                      {err}
                    </Text>
                  ) : null}
                  {/* 아래 메뉴: 로그인 화면은 회원가입 | 아이디·비번 찾기, 나머지는 로그인으로 */}
                  <View style={o.lgMailMenu}>
                    {mode === 'login' ? (
                      <>
                        <Pressable onPress={() => go('signup')} hitSlop={6} testID="mail-to-signup">
                          <Text style={o.lgMailLink}>{tx('新規登録', '회원가입')}</Text>
                        </Pressable>
                        <Text style={o.lgMailBar}>|</Text>
                        <Pressable onPress={() => go('find')} hitSlop={6} testID="mail-to-find">
                          <Text style={o.lgMailLink}>{tx('ID・パスワードを探す', '아이디·비번 찾기')}</Text>
                        </Pressable>
                      </>
                    ) : (
                      <Pressable onPress={() => go('login')} hitSlop={6} testID="mail-to-login">
                        <Text style={o.lgMailLink}>
                          {mode === 'signup'
                            ? tx('アカウントをお持ちの方はログイン', '이미 계정이 있어요 · 로그인')
                            : tx('ログインに戻る', '로그인으로 돌아가기')}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </>
              )}
            </View>
          ) : null}
          {/* 둘러보기: 손가락으로 편하게 (높이 48), 약관 글은 그 아래로 넉넉히 띄워요 (민 2026-12-16) */}
          <Pressable onPress={onSkip} style={o.lgSkipBtn} hitSlop={6} testID="login-skip">
            <Text style={o.lgSkip}>{tx('ログインせずに見てみる', '로그인 없이 둘러보기')}</Text>
          </Pressable>
          <Text style={o.lgTos}>
            {tx(
              '続けると利用規約とプライバシーポリシーに同意したことになります。\n位置情報は旅行中だけ使います。',
              '계속하면 이용약관과 개인정보 처리방침에 동의하게 돼요.\n위치 정보는 여행 중에만 써요.',
            )}
          </Text>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

export interface PassStamp {
  id: string;
  day: number;
  time: number;
  kind: StopKind;
  content: StopContent;
}

const CONF = ['#cc3a1f', '#0b6e69', '#f2b632', '#7a1f3d', '#2f6f9f', '#9fd19a'];

function Confetti() {
  const pieces = useRef(Array.from({ length: 46 }, () => new Animated.Value(0))).current;
  useEffect(() => {
    pieces.forEach((p, i) =>
      Animated.timing(p, {
        toValue: 1,
        duration: 1800 + (i % 5) * 350,
        delay: (i % 9) * 80,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start(),
    );
  }, [pieces]);
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 20, elevation: 20 }]} pointerEvents="none">
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            top: -20,
            left: `${(i * 37) % 100}%`,
            width: 8,
            height: 12,
            borderRadius: 2,
            backgroundColor: CONF[i % 6],
            opacity: p.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, 900] }) },
              { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${360 + i * 40}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

function PassportStamp({ s, i, hit }: { s: PassStamp; i: number; hit: boolean }) {
  const { pick, tx } = useI18n();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (hit)
      Animated.timing(v, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.back(1.6)),
        useNativeDriver: true,
      }).start();
  }, [hit, v]);
  const name = pick(s.content.name).replace(/^(ランチ・|夕食・|점심 · |저녁 · )/, '');
  const r = ((name.length * 37 + i * 53) % 30) - 15;
  return (
    <View style={o.ppCell}>
      <Animated.View
        style={{
          opacity: v,
          transform: [{ rotate: `${r}deg` }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [2.4, 1] }) }],
        }}
      >
        <StampArt
          kind={stampKindOf(
            s.id,
            s.kind,
            s.content.name.ja + s.content.name.ko + s.content.stamp.ja + s.content.stamp.ko,
          )}
          sub={`${tx(`${s.day + 1}日目`, `${s.day + 1}일차`)} · ${fmt(s.time)}`}
          text={pick(s.content.stamp)}
          date={name}
          size={90}
        />
      </Animated.View>
    </View>
  );
}

/** 여행 완료 → 여권에 모든 도장이 하나씩 쾅 */
export function Passport({
  stamps,
  dates,
  onClose,
  onShare,
  onNote,
}: {
  stamps: PassStamp[];
  dates: string[];
  onClose: () => void;
  onShare: () => void;
  onNote: (ja: string, ko: string) => void;
}) {
  const { tx, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [hit, setHit] = useState(0);
  const [sum, setSum] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;
  // 여권 열기 (시안 2026-12-15): 닫힌 표지(0.62배) → 왼쪽 경첩으로 책처럼 넘어감(90°를 넘으면 안쪽 면)
  // → 두 쪽 펼침(0.5배, 오른쪽으로 이동) → 비자 페이지로 확대, 표지는 사라짐. 0.35초 뒤 시작, 1.8초.
  const op = useRef(new Animated.Value(0)).current;
  const { width: winW } = useWindowDimensions();
  const bookW = Math.min(winW, 600) - 36;
  useEffect(() => {
    op.setValue(0);
    const t = setTimeout(
      () => Animated.timing(op, { toValue: 1, duration: 1800, easing: Easing.linear, useNativeDriver: true }).start(),
      350,
    );
    return () => clearTimeout(t);
  }, [op]);
  const ease = Easing.bezier(0.4, 0, 0.25, 1);
  const K = [0, 0.18, 0.58, 0.72, 1];
  const camScale = op.interpolate({ inputRange: K, outputRange: [0.62, 0.62, 0.5, 0.5, 1], easing: ease });
  const camX = op.interpolate({ inputRange: K, outputRange: [0, 0, bookW / 2, bookW / 2, 0], easing: ease });
  const coverRot = op.interpolate({
    inputRange: [0, 0.18, 0.58, 1],
    outputRange: ['0deg', '4deg', '180deg', '180deg'],
    easing: ease,
  });
  const coverOp = op.interpolate({ inputRange: [0, 0.72, 1], outputRange: [1, 1, 0] });
  const frontOp = op.interpolate({ inputRange: [0, 0.37, 0.371, 1], outputRange: [1, 1, 0, 0] });
  const backOp = op.interpolate({ inputRange: [0, 0.37, 0.371, 1], outputRange: [0, 0, 1, 1] });
  const darkOp = op.interpolate({ inputRange: [0, 0.18, 0.4, 1], outputRange: [0, 0, 1, 1] });
  const shadeOp = op.interpolate({ inputRange: [0, 0.18, 0.58, 1], outputRange: [1, 1, 0, 0] });
  const scroll = useRef<ScrollViewInstance>(null);
  const sumY = useRef(0);
  useEffect(() => {
    const ts: ReturnType<typeof setTimeout>[] = [];
    stamps.forEach((_, i) =>
      ts.push(
        setTimeout(
          () => {
            setHit(i + 1);
            shake.setValue(0);
            Animated.sequence([
              Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
              Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
              Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
            ]).start();
            if (i % 4 === 0 && i > 11) scroll.current?.scrollTo({ y: Math.floor(i / 4) * 78 - 160, animated: true });
          },
          2300 + i * 330,
        ),
      ),
    );
    ts.push(
      setTimeout(
        () => {
          setSum(true);
          setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, sumY.current - 80), animated: true }), 100);
        },
        2300 + stamps.length * 330 + 400,
      ),
    );
    return () => ts.forEach(clearTimeout);
  }, [stamps.length, shake]); // eslint-disable-line react-hooks/exhaustive-deps
  const cnt = (k: StopKind[]) => stamps.filter((x) => k.includes(x.kind)).length;
  const n = stamps.length;
  return (
    <View style={[StyleSheet.absoluteFill, o.pp]}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 40,
          paddingHorizontal: 18,
        }}
      >
        <View style={o.ppTop}>
          <Text style={o.ppHead}>PASSPORT · 旅券</Text>
          <Pressable onPress={onClose} style={o.ppX} hitSlop={8}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{tx('閉じる', '닫기')}</Text>
          </Pressable>
        </View>
        <Text style={o.ppSub}>
          {dates[0]} – {dates[1]} · {tx('大邱', '대구')}
        </Text>
        <Animated.View
          style={{
            width: '100%',
            alignSelf: 'stretch',
            zIndex: 2,
            transform: [{ scale: camScale }, { translateX: camX }],
          }}
        >
          <Animated.View
            style={{
              width: '100%',
              transform: [{ translateY: shake.interpolate({ inputRange: [-1, 1], outputRange: [-2, 2] }) }],
            }}
          >
            <ImageBackground
              source={isRenamed(lang) ? require('../../assets/visa-page-plain.jpg') : require('../../assets/visa-page.jpg')}
              style={o.ppBook}
              imageStyle={{ borderRadius: 10 }}
              resizeMode="stretch"
            >
              {isRenamed(lang) ? <Text style={o.ppVisaName}>VISAS · {brandName(lang)}</Text> : null}
              <View style={o.ppGrid}>
                {stamps.map((s, i) => (
                  <PassportStamp key={`${s.day}-${i}`} s={s} i={i} hit={hit > i} />
                ))}
              </View>
            </ImageBackground>
          </Animated.View>
          {/* 표지 아래 페이지에 드리운 그림자 */}
          <Animated.View pointerEvents="none" style={[o.ppShade, { opacity: shadeOp }]} />
          <Animated.View
            pointerEvents="none"
            style={[
              o.ppCover,
              {
                opacity: coverOp,
                transform: [{ perspective: 1400 }, { rotateY: coverRot }],
              },
            ]}
          >
            {/* 안쪽 면: 남색 테두리 + 크림색 종이 + 책등 그림자 */}
            <Animated.View style={[o.ppFace, o.ppInner, { opacity: backOp }]}>
              <View style={o.ppPaper} />
              <LinearGradient
                colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={o.ppSpine}
              />
            </Animated.View>
            <Animated.View style={[o.ppFace, { opacity: frontOp }]}>
              <Image
                source={isRenamed(lang) ? require('../../assets/passport-cover-plain.jpg') : require('../../assets/passport-cover.jpg')}
                resizeMode="stretch"
                style={o.ppCoverImg}
              />
              {isRenamed(lang) ? <Text style={o.ppCoverName}>{brandName(lang)}</Text> : null}
              <LinearGradient
                colors={['rgba(0,0,0,0.45)', 'rgba(255,255,255,0.08)', 'rgba(0,0,0,0.15)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={o.ppHinge}
              />
              <Animated.View style={[StyleSheet.absoluteFill, { opacity: darkOp }]}>
                <LinearGradient
                  colors={['rgba(255,255,255,0.12)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']}
                  locations={[0, 0.3, 1]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
            </Animated.View>
          </Animated.View>
        </Animated.View>
        {sum ? (
          <View style={o.ppSum} onLayout={(e) => (sumY.current = e.nativeEvent.layout.y)}>
            <Text style={o.ppTitle}>
              🏅 {tx('称号ゲット・大邱ミチクサマスター', '칭호 획득 · 대구 Local-Picks 마스터')}
            </Text>
            <Text style={o.ppH3}>{tx(`スタンプ${n}個をぜんぶ集めました！`, `도장 ${n}개를 모두 모았어요!`)}</Text>
            <Text style={o.ppP}>
              {tx(
                '1泊2日で寄った場所がぜんぶパスポートに残りました。\n口コミを書いた場所は友だちにも見えます。',
                '1박 2일 동안 들른 곳이 전부 여권에 남았어요.\n후기를 남긴 곳은 친구에게도 보여요.',
              )}
            </Text>
            <View style={o.ppStats}>
              {[
                [n, tx('スタンプ', '도장')],
                [cnt(['must']), tx('名所', '명소')],
                [cnt(['eat', 'cafe']), tx('グルメ', '맛집')],
                [cnt(['shop']), tx('買い物', '쇼핑')],
              ].map(([v, l]) => (
                <View key={String(l)} style={o.ppStat}>
                  <Text style={o.ppStatN}>{v}</Text>
                  <Text style={o.ppStatL}>{l}</Text>
                </View>
              ))}
            </View>
            <Pressable
              style={({ pressed }) => [o.ppBtn, { backgroundColor: '#06c755' }, depthStyle('#04913f')(pressed)]}
              onPress={onShare}
            >
              <View style={o.ppBtnRow}>
                <LineBubble size={22} />
                <Text style={o.ppBtnText}>{tx('LINEでパスポートを自慢', 'LINE으로 여권 자랑하기')}</Text>
              </View>
            </Pressable>
            <Pressable
              style={[o.ppBtn, { backgroundColor: colors.coral }]}
              onPress={() => onNote('次の旅の計画はまもなく使えるようになります', '다음 여행 계획은 곧 열려요')}
            >
              <Text style={o.ppBtnText}>{tx('次の旅を計画する・釜山', '다음 여행 계획하기 · 부산')}</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
      {sum ? <Confetti /> : null}
    </View>
  );
}

const o = StyleSheet.create({
  lgMail: { marginTop: -2, marginBottom: 10, gap: 8 },
  lgMailInput: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#aab4c0',
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.navy,
  },
  lgMailGo: {
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lgMailGoText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  lgMailHead: { fontSize: 16, fontWeight: '900', color: colors.navy },
  lgMailSub: { fontSize: 12.5, color: '#5b6876', lineHeight: 18 },
  lgMailMenu: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, paddingTop: 4 },
  lgMailBar: { fontSize: 12, color: '#c3cad2' },
  lgEye: { position: 'absolute', right: 12, top: 0, bottom: 0, justifyContent: 'center' },
  lgMailLink: { fontSize: 13, fontWeight: '800', color: colors.teal },
  lgMailErr: { fontSize: 12.5, fontWeight: '700', color: '#cc3a1f' },
  dim: { backgroundColor: 'rgba(15,22,30,0.55)', alignItems: 'center', justifyContent: 'center', padding: 22 },
  ask: { width: '100%', maxWidth: 360, backgroundColor: '#fff', borderRadius: 26, overflow: 'hidden' },
  askImg: { height: 130, alignItems: 'center', justifyContent: 'center' },
  askStamp: { position: 'absolute', right: 16, bottom: 10, opacity: 0.45 },
  askBody: { padding: 18, gap: 8 },
  askSun: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center' },
  askMk: { fontSize: 12, fontWeight: '900', color: '#d0461e', letterSpacing: 0.3 },
  askQ: { fontSize: 22, fontWeight: '900', color: colors.navy },
  askD: { fontSize: 13.5, color: colors.sub, lineHeight: 20 },
  askBtns: { paddingHorizontal: 18, paddingBottom: 22, gap: 14 },
  askBtn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', backgroundColor: colors.bg },
  askBtnPri: { backgroundColor: colors.coral },
  askBtnSec: { backgroundColor: '#fff', borderWidth: 2, borderColor: '#aab4c0' },
  askPicWrap: { paddingHorizontal: 10, paddingTop: 10 },
  askPic: { width: '100%', aspectRatio: 750 / 326, borderRadius: 20, overflow: 'hidden' },
  askBodyV2: { alignItems: 'center', paddingHorizontal: 22, paddingTop: 16, paddingBottom: 4, gap: 6 },
  askQV2: { fontSize: 20, textAlign: 'center', letterSpacing: -0.2 },
  askDV2: { fontSize: 13, textAlign: 'center' },
  askBtnsV2: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, gap: 10 },
  askBtnV2: { minHeight: 46, paddingVertical: 0, justifyContent: 'center' },
  askBtnSecV2: { borderWidth: 1.5, borderColor: '#cfd4da' },
  askBtnText: { fontSize: 15, fontWeight: '900', color: colors.navy },
  lg: { backgroundColor: '#fff7f2', zIndex: 90 },
  lgHero: {
    alignItems: 'center',
    paddingBottom: 30,
    paddingHorizontal: 20,
    overflow: 'hidden',
    backgroundColor: '#f6dbe6',
  },
  lgGlow: { color: '#102F5A', textShadowColor: 'rgba(255,244,238,0.9)', textShadowRadius: 10 },
  lgLogo: { width: 84, height: 84 },
  lgName: { color: '#fff', fontSize: 26, fontWeight: '900', marginTop: 8 },
  lgTag: { color: '#fff', fontSize: 15, fontWeight: '800', marginTop: 2 },
  lgCopy: { color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: 8 },
  lgStamp: { position: 'absolute', right: 18, bottom: 14, opacity: 0.55 },
  lgBody: { padding: 20, gap: 10 },
  lgWhy: { flexDirection: 'row', gap: 8, backgroundColor: 'rgba(255,255,255,0.8)', borderRadius: 14, padding: 12 },
  lgWhyText: { flex: 1, fontSize: 13, color: colors.navy, lineHeight: 19 },
  lgNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#102F5A',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  lgNoticeText: { flex: 1, color: '#fff', fontSize: 13.5, lineHeight: 19, fontWeight: '600' },
  lgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
  },
  lgBtnMail: { backgroundColor: '#f4f5f7' },
  lgBtnLight: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#d5dae0' },
  lgMark: { color: '#fff', fontWeight: '900', fontSize: 13 },
  lgText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  lgSkip: { fontSize: 13, fontWeight: '800', color: colors.sub, textDecorationLine: 'underline' },
  lgSkipBtn: { alignSelf: 'center', minHeight: 48, paddingHorizontal: 24, justifyContent: 'center', marginTop: 14 },
  lgTos: { fontSize: 11, color: colors.sub, textAlign: 'center', lineHeight: 16, marginTop: 22 },
  pp: { backgroundColor: '#1b2430', zIndex: 95 },
  ppTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ppHead: { color: '#f2d38a', fontSize: 18, fontWeight: '900', letterSpacing: 2 },
  ppX: { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  ppSub: { color: 'rgba(255,255,255,0.7)', fontSize: 12.5, marginTop: 4, marginBottom: 12 },
  ppBook: {
    width: '100%',
    aspectRatio: 2 / 3,
    overflow: 'hidden',
    paddingTop: '16%',
    paddingHorizontal: '9%',
    paddingBottom: '8%',
    borderRadius: 10,
  },
  ppVisa: {
    position: 'absolute',
    top: '6.8%',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
    color: '#6b5a3f',
  },
  ppCover: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    transformOrigin: 'left center',
  },
  ppFace: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 12, overflow: 'hidden' },
  ppCoverName: { position: 'absolute', left: 0, right: 0, top: '46.6%', textAlign: 'center', color: '#edc163', fontSize: 34, lineHeight: 36, fontWeight: '900' },
  ppVisaName: { position: 'absolute', left: 0, right: 0, top: '2.5%', textAlign: 'center', color: '#fdf1e4', fontSize: 11, lineHeight: 14, fontWeight: '700' },
  ppCoverImg: { width: '100%', height: '100%' },
  ppHinge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 14 },
  ppInner: { backgroundColor: '#2c4677', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  ppPaper: { position: 'absolute', left: 9, top: 9, right: 9, bottom: 9, borderRadius: 6, backgroundColor: '#efe4cc' },
  ppSpine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 22 },
  ppShade: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  ppBtnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ppGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  ppCell: { width: '33.33%', height: 88, alignItems: 'center', justifyContent: 'center' },
  ppStamp: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  ppDay: { fontSize: 8, fontWeight: '800' },
  ppText: { fontSize: 15, fontWeight: '900' },
  ppName: { fontSize: 8.5, fontWeight: '700', maxWidth: 76 },
  ppSum: { backgroundColor: '#fff', borderRadius: 20, padding: 18, marginTop: 16, gap: 8 },
  ppTitle: {
    alignSelf: 'flex-start',
    backgroundColor: '#fbecb6',
    color: '#7a5400',
    fontWeight: '900',
    fontSize: 12,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  ppH3: { fontSize: 20, fontWeight: '900', color: colors.navy },
  ppP: { fontSize: 13, color: colors.sub, lineHeight: 19 },
  ppStats: { flexDirection: 'row', gap: 6, marginVertical: 6 },
  ppStat: { flex: 1, backgroundColor: colors.bg, borderRadius: 12, alignItems: 'center', paddingVertical: 10 },
  ppStatN: { fontSize: 22, fontWeight: '900', color: colors.coral },
  ppStatL: { fontSize: 11, color: colors.sub, fontWeight: '700' },
  ppBtn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#e3e6ea' },
  ppBtnText: { color: '#fff', fontSize: 14.5, fontWeight: '900' },
});
