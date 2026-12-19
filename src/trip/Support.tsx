/**
 * 설정 → 도움말 · 문의 (민 2026-12-16).
 * 로그인한 사람만 문의를 보내고, 자기 문의와 관리자 답변만 볼 수 있어요 (Supabase support_tickets 표, RLS).
 * 기존 inquiries 표(수정요청)와는 따로예요. 푸시 알림은 없고, 답이 오면 설정 줄에 "새 답변"이 보여요.
 */
import Constants from 'expo-constants';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';

import { useI18n, type Lang } from '../i18n';
import { currentUserId } from '../lib/auth';
import { isFaq, RCBoundary, useRC, type FaqItem, type Txt } from '../lib/remoteConfig';
import { supabase } from '../lib/supabase';
import { colors } from '../ui/theme';
import { Group, Head, Note, Page } from './Settings';

export interface Ticket {
  id: string;
  title: string;
  body: string;
  status: 'received' | 'checking' | 'answered';
  answer: string | null;
  answered_at: string | null;
  user_seen_at: string | null;
  created_at: string;
}

const TITLE_MAX = 100;
const BODY_MAX = 4000;

/** 관리자가 답을 달았는데 아직 안 열어 본 문의 */
export const isNewAnswer = (t: Ticket) =>
  !!t.answer && !!t.answered_at && (!t.user_seen_at || Date.parse(t.user_seen_at) < Date.parse(t.answered_at));

export async function loadTickets(): Promise<Ticket[] | null> {
  if (!supabase || !(await currentUserId())) return null;
  const { data, error } = await supabase
    .from('support_tickets')
    .select('id,title,body,status,answer,answered_at,user_seen_at,created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  return error ? null : ((data ?? []) as Ticket[]);
}

/** 설정 화면 줄에 붙는 "새 답변" 수 */
export function useNewAnswers(loggedIn: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    if (!loggedIn) {
      setN(0);
      return;
    }
    loadTickets().then((rows) => alive && setN(rows ? rows.filter(isNewAnswer).length : 0));
    return () => {
      alive = false;
    };
  }, [loggedIn]);
  return [n, setN] as const;
}

const appVersion = () => String(Constants.expoConfig?.version ?? '').slice(0, 20) || null;

function when(iso: string, lang: Lang) {
  const d = new Date(iso);
  const p = (x: number) => String(x).padStart(2, '0');
  const time = `${p(d.getHours())}:${p(d.getMinutes())}`;
  if (lang === 'ko') return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} ${time}`;
  if (lang === 'zh-Hans' || lang === 'zh-Hant') return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${time}`;
  if (lang === 'en')
    return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} ${time}`;
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${time}`;
}

function StatusPill({ t }: { t: Ticket }) {
  const { tx } = useI18n();
  const done = t.status === 'answered';
  const label =
    t.status === 'answered'
      ? tx('回答済み', '답변 완료', 'Answered')
      : t.status === 'checking'
        ? tx('確認中', '확인 중', 'Checking')
        : tx('受付済み', '접수됨', 'Received');
  return (
    <View style={[s.pill, done ? s.pillDone : null]}>
      <Text style={[s.pillText, done ? s.pillTextDone : null]}>{label}</Text>
    </View>
  );
}

/** 관리자 사이트에서 아직 게시한 질문이 없을 때 보이는 기본 질문 (앱 관리 → 도움말 · 문의와 같아요) */
export const DEFAULT_FAQ: FaqItem[] = [
  {
    id: 'login',
    q: { ja: 'ログインすると何ができますか？', ko: '로그인하면 뭐가 좋아요?', en: 'What do I get by logging in?' },
    a: {
      ja: '旅程が保存され、スマホを替えても同じアカウントで続きから見られます。旅程の共有もログイン後に使えます。',
      ko: '일정이 저장되고, 휴대폰을 바꿔도 같은 계정으로 이어서 볼 수 있어요. 일정 공유도 로그인 후에 쓸 수 있어요.',
      en: 'Your plans are saved, and you can pick up where you left off on a new phone with the same account. Sharing a plan also needs you to log in.',
    },
  },
  {
    id: 'reply',
    q: {
      ja: 'お問い合わせの返事はどこで見られますか？',
      ko: '문의 답변은 어디서 보나요?',
      en: 'Where can I read your reply?',
    },
    a: {
      ja: 'この画面の「自分のお問い合わせ」で見られます。返事が届くと、設定の「ヘルプ・お問い合わせ」に「新しい回答」と表示されます。',
      ko: '이 화면의 "내 문의 내역"에서 볼 수 있어요. 답변이 오면 설정의 "도움말 · 문의" 줄에 "새 답변"이 표시돼요.',
      en: 'Under "My messages" on this screen. When we reply, "New reply" shows next to Help · contact in Settings.',
    },
  },
];
const loc = (t: Txt) => ({ ja: t.ja, ko: t.ko || t.ja, en: t.en || undefined });

/** 자주 묻는 질문: 누르면 답이 펼쳐져요. 관리자 게시본(help.faq)이 있으면 그걸 써요 */
export function Faq() {
  const { tx, pick } = useI18n();
  const rc = useRC<unknown>('help.faq');
  const list = (isFaq(rc) ? rc : DEFAULT_FAQ).filter((f) => !f.hide && f.q.ja.trim() && f.a.ja.trim());
  const [open, setOpen] = useState<string | null>(null);
  if (!list.length) return null;
  return (
    <>
      <Head text={tx('よくある質問', '자주 묻는 질문', 'FAQ')} />
      <Group>
        {list.map((f, i) => {
          const on = open === f.id;
          return (
            <View key={f.id} style={s.item}>
              <Pressable
                onPress={() => setOpen(on ? null : f.id)}
                style={[s.itemIn, !on && i < list.length - 1 && s.line]}
                accessibilityRole="button"
                accessibilityState={{ expanded: on }}
                testID={`faq-${i}`}
              >
                <Text style={[s.faqQ, on && { color: colors.coral }]}>{pick(loc(f.q))}</Text>
                <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={17} color="#a0a0a6" />
              </Pressable>
              {on ? (
                <Text style={[s.faqA, i < list.length - 1 && s.line]} testID={`faq-a-${i}`}>
                  {pick(loc(f.a))}
                </Text>
              ) : null}
            </View>
          );
        })}
      </Group>
    </>
  );
}

export function SupportScreen({
  loggedIn,
  onBack,
  onLogin,
  onSeen,
}: {
  loggedIn: boolean;
  onBack: () => void;
  onLogin: () => void;
  /** 새 답변 수가 바뀌면 설정 줄에 알려요 */
  onSeen: (n: number) => void;
}) {
  const { tx, lang } = useI18n();
  const [rows, setRows] = useState<Ticket[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<'list' | 'new' | 'sent' | Ticket>('list');

  const reload = useCallback(async () => {
    if (!loggedIn) return;
    setFailed(false);
    const r = await loadTickets();
    if (!r) {
      setFailed(true);
      setRows([]);
      return;
    }
    setRows(r);
    onSeen(r.filter(isNewAnswer).length);
  }, [loggedIn, onSeen]);

  useEffect(() => {
    reload();
  }, [reload]);

  const open = async (t: Ticket) => {
    setView(t);
    if (!isNewAnswer(t) || !supabase) return;
    const now = new Date().toISOString();
    const { error } = await supabase.from('support_tickets').update({ user_seen_at: now }).eq('id', t.id);
    if (error) return;
    setRows((rs) => {
      const next = (rs ?? []).map((x) => (x.id === t.id ? { ...x, user_seen_at: now } : x));
      onSeen(next.filter(isNewAnswer).length);
      return next;
    });
  };

  return (
    <>
      <Page title={tx('ヘルプ・お問い合わせ', '도움말 · 문의', 'Help · contact')} onBack={onBack}>
        <RCBoundary name="help">
          <Faq />
        </RCBoundary>
        {!loggedIn ? (
          <>
            <View style={s.guest}>
              <Ionicons name="chatbubble-ellipses-outline" size={34} color={colors.navy} />
              <Text style={s.guestText}>
                {tx(
                  'ログインするとお問い合わせを送れます。返事もここで確認できます。',
                  '로그인하면 문의를 보낼 수 있어요. 답변도 여기서 볼 수 있어요.',
                  'Log in to send us a message. You can read our reply here too.',
                )}
              </Text>
              <Pressable style={s.primary} onPress={onLogin} testID="sup-login">
                <Text style={s.primaryText}>{tx('ログイン・新規登録', '로그인 · 가입', 'Log in · sign up')}</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Group top>
              <Pressable
                style={({ pressed }) => [s.newRow, pressed && { backgroundColor: '#ececf1' }]}
                onPress={() => setView('new')}
                testID="sup-new"
              >
                <Ionicons name="create-outline" size={20} color={colors.coral} style={{ width: 26 }} />
                <Text style={s.newText}>{tx('お問い合わせする', '문의하기', 'Send a message')}</Text>
                <Ionicons name="chevron-forward" size={17} color="#c4c4c9" />
              </Pressable>
            </Group>
            <Note
              text={tx(
                'アプリの使い方・不具合・ご意見など、なんでも送ってください。',
                '앱 사용법, 오류, 의견 무엇이든 보내 주세요.',
                'How-to questions, bugs, ideas: send us anything.',
              )}
            />

            <Head text={tx('自分のお問い合わせ', '내 문의 내역', 'My messages')} />
            {rows === null ? (
              <ActivityIndicator style={{ marginTop: 18 }} color={colors.navy} />
            ) : failed ? (
              <Pressable onPress={reload}>
                <Note
                  text={tx(
                    '読み込めませんでした・タップしてもう一度',
                    '불러오지 못했어요 · 눌러서 다시 시도',
                    "Couldn't load · tap to try again",
                  )}
                />
              </Pressable>
            ) : rows.length === 0 ? (
              <Note text={tx('まだお問い合わせはありません。', '아직 보낸 문의가 없어요.', 'No messages yet.')} />
            ) : (
              <Group>
                {rows.map((t, i) => (
                  <Pressable
                    key={t.id}
                    testID={`sup-row-${i}`}
                    style={({ pressed }) => [s.item, pressed && { backgroundColor: '#ececf1' }]}
                    onPress={() => open(t)}
                  >
                    <View style={[s.itemIn, i < rows.length - 1 && s.line]}>
                      <View style={{ flex: 1, gap: 3 }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          {isNewAnswer(t) ? <View style={s.dot} /> : null}
                          <Text style={s.itemTitle} numberOfLines={1}>
                            {t.title}
                          </Text>
                        </View>
                        <Text style={s.itemSub}>
                          {when(t.created_at, lang)}
                          {isNewAnswer(t) ? (
                            <Text style={s.newMark}>{'  ' + tx('新しい回答', '새 답변', 'New reply')}</Text>
                          ) : null}
                        </Text>
                      </View>
                      <StatusPill t={t} />
                      <Ionicons name="chevron-forward" size={17} color="#c4c4c9" />
                    </View>
                  </Pressable>
                ))}
              </Group>
            )}
          </>
        )}
      </Page>

      {view === 'new' ? (
        <Compose
          onBack={() => setView('list')}
          onSent={() => {
            setView('sent');
            reload();
          }}
        />
      ) : null}

      {view === 'sent' ? (
        <Page title={tx('お問い合わせ', '문의하기', 'Send a message')} onBack={() => setView('list')}>
          <View style={s.sent} testID="sup-sent">
            <View style={s.sentIcon}>
              <Ionicons name="checkmark" size={34} color="#fff" />
            </View>
            <Text style={s.sentTitle}>
              {tx('お問い合わせが届きました', '문의사항이 잘 도착했습니다', 'Your message has arrived')}
            </Text>
            <Text style={s.sentSub}>
              {tx(
                '返事はこの画面の「自分のお問い合わせ」で確認できます。',
                '답변은 이 화면의 "내 문의 내역"에서 볼 수 있어요.',
                'You can read our reply under "My messages" on this screen.',
              )}
            </Text>
            <Pressable style={s.primary} onPress={() => setView('list')} testID="sup-sent-ok">
              <Text style={s.primaryText}>
                {tx('自分のお問い合わせを見る', '내 문의 내역 보기', 'See my messages')}
              </Text>
            </Pressable>
          </View>
        </Page>
      ) : null}

      {typeof view === 'object' ? <Detail t={view} onBack={() => setView('list')} /> : null}
    </>
  );
}

function Compose({ onBack, onSent }: { onBack: () => void; onSent: () => void }) {
  const { tx, lang } = useI18n();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ok = title.trim().length > 0 && body.trim().length > 0 && !busy;

  const send = async () => {
    if (!ok) return;
    setErr('');
    if (!supabase || !(await currentUserId())) {
      setErr(
        tx(
          'ログインが切れています。もう一度ログインしてください',
          '로그인이 풀렸어요. 다시 로그인해 주세요',
          'You were logged out. Please log in again',
        ),
      );
      return;
    }
    setBusy(true);
    const { error } = await supabase.from('support_tickets').insert({
      title: title.trim().slice(0, TITLE_MAX),
      body: body.trim().slice(0, BODY_MAX),
      lang,
      platform: Platform.OS.slice(0, 20),
      app_version: appVersion(),
    });
    setBusy(false);
    if (!error) return onSent();
    setErr(
      /too many tickets/.test(error.message)
        ? tx(
            '今日はこれ以上送れません。明日またお送りください',
            '오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요',
            "You can't send more today. Please try again tomorrow",
          )
        : tx(
            '送れませんでした・少ししてからもう一度お試しください',
            '보내지 못했어요 · 잠시 후 다시 시도해 주세요',
            "Couldn't send · please try again in a moment",
          ),
    );
  };

  return (
    <Page title={tx('お問い合わせ', '문의하기', 'Send a message')} onBack={onBack}>
      <Head text={tx('タイトル', '제목', 'Title')} />
      <View style={s.box}>
        <TextInput
          testID="sup-title"
          value={title}
          onChangeText={setTitle}
          maxLength={TITLE_MAX}
          placeholder={tx('例: 予定が保存されません', '예: 일정이 저장되지 않아요', "e.g. My plan won't save")}
          placeholderTextColor="#b0b0b5"
          style={s.input}
          returnKeyType="next"
        />
      </View>
      <Head text={tx('内容', '내용', 'Message')} />
      <View style={s.box}>
        <TextInput
          testID="sup-body"
          value={body}
          onChangeText={setBody}
          maxLength={BODY_MAX}
          multiline
          placeholder={tx(
            'どの画面で、何をしたら、どうなったかを書いてもらえると助かります',
            '어느 화면에서, 무엇을 했더니, 어떻게 됐는지 적어 주시면 큰 도움이 돼요',
            'Tell us which screen, what you did, and what happened',
          )}
          placeholderTextColor="#b0b0b5"
          style={[s.input, s.area]}
          textAlignVertical="top"
        />
        <Text style={s.count}>
          {body.length}/{BODY_MAX}
        </Text>
      </View>
      {err ? <Text style={s.err}>{err}</Text> : null}
      <Pressable style={[s.primary, s.send, !ok && { opacity: 0.4 }]} onPress={send} disabled={!ok} testID="sup-send">
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{tx('送信', '보내기', 'Send')}</Text>}
      </Pressable>
      <Note
        text={tx(
          '返事はこのアプリの「自分のお問い合わせ」に届きます。',
          '답변은 앱의 "내 문의 내역"으로 와요.',
          'Our reply will show under "My messages" in the app.',
        )}
      />
    </Page>
  );
}

function Detail({ t, onBack }: { t: Ticket; onBack: () => void }) {
  const { tx, lang } = useI18n();
  return (
    <Page title={tx('お問い合わせ内容', '문의 내용', 'Your message')} onBack={onBack}>
      <View style={s.card} testID="sup-detail">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={s.dTitle}>{t.title}</Text>
          <StatusPill t={t} />
        </View>
        <Text style={s.itemSub}>{when(t.created_at, lang)}</Text>
        <Text style={s.dBody} selectable>
          {t.body}
        </Text>
      </View>
      {t.answer ? (
        <View style={[s.card, s.answer]} testID="sup-answer">
          <Text style={s.aHead}>
            {tx('ミチクサ韓国からの回答', '미치쿠사 한국의 답변', 'Reply from Michikusa Korea')}
          </Text>
          {t.answered_at ? <Text style={s.itemSub}>{when(t.answered_at, lang)}</Text> : null}
          <Text style={s.dBody} selectable>
            {t.answer}
          </Text>
        </View>
      ) : (
        <Note
          text={tx(
            'まだ回答はありません。確認して、ここでお返事します。',
            '아직 답변이 없어요. 확인하고 여기로 답해 드릴게요.',
            "No reply yet. We'll look into it and answer here.",
          )}
        />
      )}
    </Page>
  );
}

const s = StyleSheet.create({
  guest: {
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 28,
    paddingTop: 48,
  },
  guestText: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.navy,
    textAlign: 'center',
  },
  primary: {
    minHeight: 50,
    alignSelf: 'stretch',
    borderRadius: 14,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  newRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingLeft: 16,
    paddingRight: 14,
  },
  newText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: colors.navy,
    marginLeft: 4,
  },
  item: { paddingLeft: 16, backgroundColor: '#fff' },
  itemIn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingRight: 14,
  },
  line: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#c6c6c8',
  },
  itemTitle: {
    flexShrink: 1,
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.navy,
  },
  itemSub: { fontSize: 12.5, color: '#8a8a8e' },
  faqQ: { flex: 1, fontSize: 15.5, fontWeight: '700', color: colors.navy, lineHeight: 21 },
  faqA: { fontSize: 14.5, lineHeight: 21, color: '#4a4a50', paddingRight: 16, paddingBottom: 14 },
  newMark: { color: colors.coral, fontWeight: '800' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.coral },
  pill: {
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: '#eef0f3',
  },
  pillDone: { backgroundColor: '#e3f6ea' },
  pillText: { fontSize: 12, fontWeight: '700', color: '#5d6670' },
  pillTextDone: { color: '#14803c' },
  box: {
    backgroundColor: '#fff',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#c6c6c8',
    paddingHorizontal: 16,
  },
  input: {
    fontSize: 16,
    color: colors.navy,
    paddingVertical: 13,
    minHeight: 48,
  },
  area: { minHeight: 180 },
  count: {
    alignSelf: 'flex-end',
    fontSize: 11.5,
    color: '#b0b0b5',
    paddingBottom: 8,
  },
  err: {
    color: '#ff3b30',
    fontSize: 13.5,
    marginHorizontal: 18,
    marginTop: 12,
  },
  send: { marginHorizontal: 16, marginTop: 22, alignSelf: 'auto' },
  sent: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 28,
    paddingTop: 56,
  },
  sentIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#34c759',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  sentTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.navy,
    textAlign: 'center',
  },
  sentSub: {
    fontSize: 14,
    lineHeight: 21,
    color: '#6b737c',
    textAlign: 'center',
    marginBottom: 10,
  },
  card: {
    backgroundColor: '#fff',
    margin: 12,
    marginBottom: 0,
    borderRadius: 14,
    padding: 16,
    gap: 6,
  },
  answer: {
    backgroundColor: '#f1f7ff',
    borderWidth: 1,
    borderColor: '#d6e6fb',
  },
  aHead: { fontSize: 14, fontWeight: '800', color: '#1d4f7a' },
  dTitle: { flex: 1, fontSize: 17, fontWeight: '800', color: colors.navy },
  dBody: { fontSize: 15, lineHeight: 22, color: colors.navy, marginTop: 4 },
});
