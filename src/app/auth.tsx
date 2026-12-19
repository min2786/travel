/**
 * 로그인 후 돌아오는 주소 michikusa://auth?code=… (메일 링크 · OAuth).
 * 코드를 세션으로 바꾸고 첫 화면으로 돌아가요.
 * 비밀번호 찾기 메일의 링크는 …/auth?type=recovery&code=… 로 와요: 새 비밀번호를 정하는 칸을 보여 줘요 (민 2026-12-16).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { authErrKind, finishFromUrl, updatePassword } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { colors } from '../ui/theme';

export default function AuthReturn() {
  const url = Linking.useURL();
  const [done, setDone] = useState(false);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    if (!url) return;
    const isRecovery = Linking.parse(url).queryParams?.type === 'recovery';
    finishFromUrl(url)
      .then(async () => {
        if (!isRecovery || !supabase) return setDone(true);
        // 웹은 주소 속 코드를 Supabase 가 먼저 세션으로 바꿔요: 세션이 있으면 그걸로 새 비밀번호를 정해요
        const { data } = await supabase.auth.getSession();
        if (data.session) setRecovery(true);
        else setDone(true);
      })
      .catch(() => setDone(true));
  }, [url]);
  if (done) return <Redirect href="/" />;
  if (recovery) return <NewPassword onDone={() => setDone(true)} />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff7f2' }}>
      <ActivityIndicator color="#FC573F" />
    </View>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const { tx } = useI18n();
  const insets = useSafeAreaInsets();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(false);
  const ok = pw.length >= 6 && pw === pw2;
  const save = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setErr('');
    const r = await updatePassword(pw);
    setBusy(false);
    if (r.ok) {
      setSaved(true);
      setTimeout(onDone, 1200);
      return;
    }
    const k = authErrKind(r.error);
    setErr(
      k === 'same'
        ? tx('前と違うパスワードにしてください', '전과 다른 비밀번호로 해 주세요')
        : k === 'weak'
          ? tx('パスワードは6文字以上にしてください', '비밀번호는 6자 이상으로 해 주세요')
          : tx(
              'リンクの期限が切れたかもしれません・もう一度メールを受け取ってください',
              '링크 시간이 지났을 수 있어요 · 메일을 다시 받아 주세요',
            ),
    );
  };
  return (
    <View style={[s.wrap, { paddingTop: insets.top + 60 }]}>
      <Text style={s.head}>{tx('新しいパスワード', '새 비밀번호')}</Text>
      <Text style={s.sub}>
        {saved
          ? tx('パスワードを変えました・ログインしたまま始めます', '비밀번호를 바꿨어요 · 로그인된 채로 시작할게요')
          : tx('新しいパスワードを2回入れてください (6文字以上)', '새 비밀번호를 두 번 넣어 주세요 (6자 이상)')}
      </Text>
      {saved ? null : (
        <>
          <View>
            <TextInput
              value={pw}
              onChangeText={(t) => {
                setPw(t);
                setErr('');
              }}
              placeholder={tx('新しいパスワード', '새 비밀번호')}
              secureTextEntry={!show}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              style={[s.input, { paddingRight: 46 }]}
              testID="newpw-1"
            />
            <Pressable onPress={() => setShow((x) => !x)} hitSlop={8} style={s.eye}>
              <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color="#7b8794" />
            </Pressable>
          </View>
          <TextInput
            value={pw2}
            onChangeText={(t) => {
              setPw2(t);
              setErr('');
            }}
            placeholder={tx('もう一度', '한 번 더')}
            secureTextEntry={!show}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            onSubmitEditing={save}
            style={s.input}
            testID="newpw-2"
          />
          {pw2.length >= pw.length && pw2 && pw !== pw2 ? (
            <Text style={s.err}>{tx('2つのパスワードが違います', '두 비밀번호가 달라요')}</Text>
          ) : null}
          <Pressable
            style={[s.go, (!ok || busy) && { opacity: 0.4 }]}
            disabled={!ok || busy}
            onPress={save}
            testID="newpw-save"
          >
            <Text style={s.goText}>{busy ? tx('保存中…', '저장하는 중…') : tx('パスワードを変える', '비밀번호 바꾸기')}</Text>
          </Pressable>
          {err ? <Text style={s.err}>{err}</Text> : null}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fff7f2', paddingHorizontal: 24, gap: 10 },
  head: { fontSize: 22, fontWeight: '900', color: colors.navy },
  sub: { fontSize: 13.5, color: '#5b6876', lineHeight: 20, marginBottom: 6 },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#aab4c0',
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.navy,
  },
  eye: { position: 'absolute', right: 12, top: 0, bottom: 0, justifyContent: 'center' },
  go: { height: 46, borderRadius: 12, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  goText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  err: { fontSize: 12.5, fontWeight: '700', color: '#cc3a1f' },
});
