/**
 * 타임라인 안에 끼는 것들: 상황 안내(알림), AI 제안 박스, 여행자 후기.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, StyleSheet, Text, TextInput, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';

import type { StopContent } from '../data/daegu';
import type { Review } from '../data/daeguDetails';
import type { StopContext } from '../data/scenario';
import { useI18n } from '../i18n';
import { addReview, deleteReviewPhotos, removeReview, uploadReviewPhotos } from '../lib/sync';
import { Evidence } from '../ui/StopCard';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { PhotoViewer } from '../ui/PhotoViewer';
import { colors } from '../ui/theme';
import { toneColors } from './Sheets';

export function AlertBox({ ctx }: { ctx: StopContext }) {
  const { pick } = useI18n();
  if (!ctx.alert) return null;
  const tc = toneColors[ctx.alert.tone];
  return (
    <View style={[i.alert, { backgroundColor: tc.bg }]}>
      <View style={[i.alertDot, { backgroundColor: tc.fg }]} />
      <Text style={[i.alertText, { color: tc.fg }]}>{pick(ctx.alert.text)}</Text>
    </View>
  );
}

export function AiBox({
  ctx,
  selected,
  onChoose,
}: {
  ctx: StopContext;
  selected: string | null | undefined;
  onChoose: (v: string) => void;
}) {
  const { pick, tx } = useI18n();
  if (!ctx.ai) return null;
  const groups = ctx.ai.groups;
  return (
    <View style={i.ai}>
      <View style={i.aiHead}>
        <View style={i.spark}>
          {/* AI 마크: 민의 3D "Air°" 로고 (2026-12-15) */}
          <Image source={require('../../assets/ai-icon.png')} style={{ width: 27, height: 27 }} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={i.aiLabel}>
            {tx('AIが先に準備しました', 'AI가 미리 준비했어요')}
            {groups.length ? tx('・押すと予定に反映', ' · 누르면 일정에 반영') : ''}
          </Text>
          <Text style={i.aiMsg}>{pick(ctx.ai.msg)}</Text>
        </View>
      </View>
      {groups.map((g, gi) => (
        <View key={gi} style={{ gap: 7 }}>
          {g.label ? <Text style={i.group}>{pick(g.label)}</Text> : null}
          {g.options.map((o, oi) => {
            const v = `${gi}-${oi}`;
            const on = selected === v;
            return (
              <Pressable key={v} style={[i.opt, on && i.optOn]} onPress={() => onChoose(v)}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[i.optName, on && { color: colors.navy }]}>{pick(o.name)}</Text>
                  <Text style={[i.optSub, on && { color: colors.sub }]}>{pick(o.sub)}</Text>
                  {o.evidence ? (
                    <View style={on ? undefined : i.evDark}>
                      <Evidence ev={o.evidence} />
                    </View>
                  ) : null}
                </View>
                <View style={[i.tag, o.tone === 'y' && { backgroundColor: '#f2b632' }]}>
                  <Text style={i.tagText}>{pick(o.tag)}</Text>
                </View>
                <View style={[i.chk, on && i.chkOn]}>
                  {on ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const CITIES: [string, string][] = [
  ['東京', '도쿄'],
  ['大阪', '오사카'],
  ['福岡', '후쿠오카'],
  ['名古屋', '나고야'],
  ['横浜', '요코하마'],
  ['札幌', '삿포로'],
];

const Stars = ({ n, size = 12 }: { n: number; size?: number }) => (
  <View style={{ flexDirection: 'row' }}>
    {[1, 2, 3, 4, 5].map((k) => (
      <Ionicons key={k} name="star" size={size} color={k <= Math.round(n) ? '#f2a20c' : '#d5dae0'} />
    ))}
  </View>
);

const MAX_PHOTOS = 4;

export interface ReviewState {
  open: Record<string, boolean>;
  mine: Record<string, { text: string; stars: number; photos?: string[] }>;
}

/** 여행자 후기 (지금 여기 + 도장 찍은 곳 아래) */
export function Reviews({
  id,
  content,
  reviews,
  done,
  here,
  state,
  setState,
  onNote,
}: {
  id: string;
  content: StopContent;
  reviews: Review[];
  done: boolean;
  /** 지금 그 장소에 머무는 중 (머무는 동안에도 후기 가능, 민 2026-12-15) */
  here?: boolean;
  state: ReviewState;
  setState: (fn: (s: ReviewState) => ReviewState) => void;
  onNote: (ja: string, ko: string) => void;
}) {
  const { lang, tx, pick: pickL } = useI18n();
  const canWrite = done || !!here;
  if (!reviews.length && !canWrite) return null;
  const mine = state.mine[id];
  const open = state.open[id] ?? !done;
  const r = content.rating;
  const count = (r ? r.count : reviews.length) + (mine ? 1 : 0);
  const other = lang === 'ko' ? 'ja' : 'ko';
  return (
    <View style={i.cm}>
      <View style={i.cmh}>
        {r ? (
          <>
            <Stars n={r.score} size={13} />
            <Text style={i.avg}>{r.score.toFixed(1)}</Text>
            <Text style={i.cmhText}> · </Text>
          </>
        ) : null}
        <Text style={i.cmhText}>{tx(`旅行者の口コミ ${count}`, `여행자 후기 ${count}`)}</Text>
        <Pressable
          style={i.tog}
          hitSlop={6}
          onPress={() => setState((s) => ({ ...s, open: { ...s.open, [id]: !open } }))}
        >
          <Text style={i.togText}>
            {open
              ? tx('たたむ', '접기')
              : canWrite && !mine
                ? tx('口コミを書く・ひらく', '후기 쓰기 · 펼치기')
                : tx('ひらく', '펼치기')}
          </Text>
        </Pressable>
      </View>
      {open ? (
        <>
          {reviews.map((c, ci) => {
            const city = CITIES[(c.name.length + ci) % CITIES.length];
            return (
              <View key={ci} style={i.c1}>
                <View style={[i.fa, { backgroundColor: c.color }]}>
                  <Text style={i.faText}>{c.name[0]}</Text>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={i.who}>
                    {c.name} <Text style={i.verified}>{tx('訪問済み', '방문 인증')}</Text>{' '}
                    <Text style={i.city}>{lang === 'ko' ? city[1] : tx(city[0], city[1])}</Text>
                  </Text>
                  <Stars n={c.stars} size={11} />
                  <Text style={i.tx}>{pickL(c.text)}</Text>
                  <Text style={i.txOther}>{c.text[other]}</Text>
                </View>
              </View>
            );
          })}
          <MyReview id={id} canWrite={canWrite} state={state} setState={setState} onNote={onNote} />
        </>
      ) : null}
    </View>
  );
}

/**
 * 내 후기: 쓰기 · 고치기 · 지우기 (일정 카드 아래와 장소 상세 페이지에서 같이 써요, 민 2026-12-15)
 * canWrite = 도장을 찍었거나 지금 그 장소에 머무는 중
 */
const MAX_SIDE = 1080;
async function shrink(a: ImagePicker.ImagePickerAsset): Promise<string> {
  try {
    const long = Math.max(a.width || 0, a.height || 0);
    const resize =
      long > MAX_SIDE ? [{ resize: a.width >= a.height ? { width: MAX_SIDE } : { height: MAX_SIDE } }] : [];
    const out = await manipulateAsync(a.uri, resize, { compress: 0.75, format: SaveFormat.JPEG });
    return out.uri;
  } catch {
    return a.uri;
  }
}

export function MyReview({
  id,
  canWrite,
  state,
  setState,
  onNote,
}: {
  id: string;
  canWrite: boolean;
  state: ReviewState;
  setState: (fn: (s: ReviewState) => ReviewState) => void;
  onNote: (ja: string, ko: string) => void;
}) {
  const { lang, tx } = useI18n();
  const mine = state.mine[id];
  const [editing, setEditing] = useState(false);
  const [pick, setPick] = useState(0);
  const [text, setText] = useState('');
  // 후기 사진 (최대 4장). 로그인했으면 보낼 때 서버 저장소(review-photos)에 올려요
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  // 사진 눌러 크게 보기
  const [view, setView] = useState<{ list: string[]; at: number } | null>(null);
  const viewer = <PhotoViewer photos={view?.list ?? []} start={view ? view.at : null} onClose={() => setView(null)} />;
  const labels = [
    '',
    tx('いまいち', '별로예요'),
    tx('少し残念', '아쉬워요'),
    tx('まあまあ', '괜찮아요'),
    tx('よかった', '좋아요'),
    tx('最高！', '최고예요'),
  ];
  const addPhotos = async () => {
    if (photos.length >= MAX_PHOTOS) return onNote('写真は4枚までです', '사진은 4장까지예요');
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - photos.length,
      quality: 0.7,
    });
    if (res.canceled) return;
    // 올리기 전에 줄이기 (민 2026-12-16 · 무료 저장소 1GB 아끼기): 긴 변 1080px, JPEG 75%
    const small = await Promise.all(res.assets.map((a) => shrink(a)));
    setPhotos((p) => [...p, ...small].slice(0, MAX_PHOTOS));
  };
  const startEdit = () => {
    if (!mine) return;
    setPick(mine.stars);
    setText(mine.text);
    setPhotos(mine.photos ?? []);
    setEditing(true);
  };
  const [askDel, setAskDel] = useState(false);
  const remove = () => {
    setAskDel(false);
    setState((s) => {
      const m = { ...s.mine };
      delete m[id];
      return { ...s, mine: m };
    });
    removeReview(id);
    if (mine?.photos?.length) deleteReviewPhotos(mine.photos);
    setEditing(false);
    setPick(0);
    setText('');
    setPhotos([]);
    onNote('口コミを削除しました', '후기를 지웠어요');
  };
  const submit = async () => {
    if (busy) return;
    if (!pick) return onNote('先に星をつけてください', '별점을 먼저 눌러 주세요');
    if (!text.trim() && !photos.length)
      return onNote('ひとこと書くか写真を追加してください', '한 줄 쓰거나 사진을 추가해 주세요');
    const body = text.trim();
    const was = editing;
    const before = mine?.photos ?? [];
    setState((s) => ({ ...s, mine: { ...s.mine, [id]: { text: body, stars: pick, photos } } }));
    setBusy(true);
    // 로그인 + 서버 연결: 사진 먼저 올리고 그 주소로 후기 저장. 아니면 이 기기에만 (null)
    const up = await uploadReviewPhotos(id, photos);
    if (up === null) {
      setBusy(false);
      if (was) {
        setEditing(false);
        return onNote('口コミを直しました', '후기를 고쳤어요');
      }
      return onNote(
        '口コミありがとう！ログインすると保存されます・いまはこの端末だけに表示されます',
        '후기 고마워요! 로그인하면 저장돼요 · 지금은 이 기기에서만 보여요',
      );
    }
    const ok = await addReview({ place_id: id, stars: pick, body, lang, photos: up });
    setState((s) => ({ ...s, mine: { ...s.mine, [id]: { text: body, stars: pick, photos: up } } }));
    const gone = before.filter((u) => !up.includes(u));
    if (gone.length) deleteReviewPhotos(gone);
    setBusy(false);
    setEditing(false);
    if (!ok) return onNote('保存できませんでした・もう一度お試しください', '저장하지 못했어요 · 다시 시도해 주세요');
    if (up.length < photos.length)
      return onNote(
        `写真${photos.length - up.length}枚をアップできませんでした`,
        `사진 ${photos.length - up.length}장을 올리지 못했어요`,
      );
    if (was) return onNote('口コミを直しました', '후기를 고쳤어요');
    onNote(
      up.length ? `口コミを保存しました・写真${up.length}枚` : '口コミを保存しました',
      up.length ? `후기를 저장했어요 · 사진 ${up.length}장` : '후기를 저장했어요',
    );
  };

  if (mine && !editing)
    return (
      <View style={i.c1} testID="my-review">
        {viewer}
        <ConfirmDialog
          open={askDel}
          title={tx('この口コミを削除しますか？', '이 후기를 지울까요?', 'Delete this review?')}
          body={tx('写真も一緒に消え、元に戻せません。', '사진도 함께 지워지고 되돌릴 수 없어요.', 'Its photos are removed too. This can’t be undone.')}
          onYes={remove}
          onNo={() => setAskDel(false)}
          testID="review-del-ask"
        />
        <View style={[i.fa, { backgroundColor: colors.coral }]}>
          <Text style={i.faText}>{tx('私', '나')}</Text>
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={i.mineHead}>
            <Text style={[i.who, { flex: 1 }]}>
              {tx('わたし', '나')} <Text style={i.verified}>{tx('訪問済み', '방문 인증')}</Text>
            </Text>
            <Pressable onPress={startEdit} hitSlop={6} testID="review-edit">
              <Text style={i.mineAct}>{tx('編集', '수정')}</Text>
            </Pressable>
            <Pressable onPress={() => setAskDel(true)} hitSlop={6} testID="review-delete">
              <Text style={[i.mineAct, { color: colors.coralDark }]}>{tx('削除', '삭제')}</Text>
            </Pressable>
          </View>
          <Stars n={mine.stars} size={11} />
          {mine.text ? <Text style={i.tx}>{mine.text}</Text> : null}
          {mine.photos?.length ? (
            <View style={i.phRow}>
              {mine.photos.map((u, k) => (
                <Pressable key={u} onPress={() => setView({ list: mine.photos!, at: k })} testID="my-photo">
                  <Image source={{ uri: u }} style={i.ph} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    );
  if (!canWrite)
    return (
      <Text style={i.mineHint}>
        {tx(
          'この場所に着いたら（またはスタンプを押したら）口コミを書けます',
          '이곳에 도착하면 (또는 도장을 찍으면) 후기를 남길 수 있어요',
        )}
      </Text>
    );
  return (
    <>
      {viewer}
      <View style={i.pick}>
        <Text style={i.pickLabel}>{tx('評価', '별점')}</Text>
        {[1, 2, 3, 4, 5].map((k) => (
          <Pressable key={k} onPress={() => setPick(k)} hitSlop={4}>
            <Ionicons name="star" size={24} color={pick >= k ? '#f2a20c' : '#d5dae0'} />
          </Pressable>
        ))}
        <Text style={i.pickHint}>{pick ? labels[pick] : tx('押して点数をつける', '눌러서 점수 주기')}</Text>
      </View>
      {photos.length ? (
        <View style={i.phRow} testID="review-photos">
          {photos.map((u, k) => (
            <View key={u}>
              <Pressable onPress={() => setView({ list: photos, at: k })}>
                <Image source={{ uri: u }} style={i.ph} />
              </Pressable>
              <Pressable
                style={i.phX}
                hitSlop={6}
                onPress={() => setPhotos((p) => p.filter((x) => x !== u))}
                accessibilityLabel={tx('写真を外す', '사진 빼기')}
              >
                <Ionicons name="close" size={12} color="#fff" />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <View style={i.cin}>
        <Pressable
          style={i.cam}
          onPress={addPhotos}
          accessibilityLabel={tx('写真を追加', '사진 추가')}
          testID="review-photo"
        >
          <Ionicons name="camera-outline" size={20} color={colors.navy} />
          {photos.length ? <Text style={i.camN}>{photos.length}</Text> : null}
        </Pressable>
        <TextInput
          style={i.input}
          value={text}
          onChangeText={setText}
          maxLength={500}
          returnKeyType="send"
          onSubmitEditing={submit}
          placeholder={tx('この場所に、ひとこと口コミ', '이곳에 한 줄 후기 남기기')}
          placeholderTextColor="#9aa3ad"
          testID="review-text"
        />
        <Pressable style={[i.send, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy} testID="review-send">
          <Text style={i.sendText}>
            {busy ? tx('送信中…', '올리는 중…') : editing ? tx('保存', '저장') : tx('投稿', '남기기')}
          </Text>
        </Pressable>
      </View>
      {editing ? (
        <Pressable onPress={() => setEditing(false)} hitSlop={6} style={{ alignSelf: 'flex-end' }}>
          <Text style={i.mineAct}>{tx('キャンセル', '취소')}</Text>
        </Pressable>
      ) : null}
    </>
  );
}

const i = StyleSheet.create({
  alert: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderRadius: 14, padding: 12, marginTop: 8 },
  alertDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  alertText: { flex: 1, fontSize: 13, fontWeight: '700', lineHeight: 19 },
  ai: { backgroundColor: colors.navy, borderRadius: 18, padding: 14, marginTop: 8, gap: 10 },
  aiHead: { flexDirection: 'row', gap: 10 },
  spark: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFF4E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiLabel: { color: '#f2b632', fontSize: 11.5, fontWeight: '900' },
  aiMsg: { color: '#fff', fontSize: 14, lineHeight: 20, marginTop: 3, fontWeight: '700' },
  group: { color: 'rgba(255,255,255,0.7)', fontSize: 11.5, fontWeight: '900', marginTop: 2 },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    padding: 11,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  optOn: { backgroundColor: '#fff', borderColor: '#fff' },
  optName: { color: '#fff', fontSize: 14, fontWeight: '900' },
  optSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12 },
  evDark: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingBottom: 4,
    alignSelf: 'flex-start',
  },
  tag: { backgroundColor: '#3fae73', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  chk: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chkOn: { backgroundColor: colors.coral, borderColor: colors.coral },
  cm: {
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 12,
    paddingHorizontal: 14,
    paddingBottom: 12,
    gap: 10,
  },
  cmh: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 2 },
  avg: { fontSize: 13, fontWeight: '900', color: colors.navy, marginLeft: 4 },
  cmhText: { fontSize: 12.5, fontWeight: '700', color: colors.sub },
  tog: { marginLeft: 'auto' },
  togText: { fontSize: 12, fontWeight: '900', color: colors.teal },
  c1: { flexDirection: 'row', gap: 9 },
  fa: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  faText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  who: { fontSize: 12.5, fontWeight: '900', color: colors.navy },
  verified: { fontSize: 10.5, color: colors.teal, fontWeight: '900' },
  city: { fontSize: 11, color: colors.sub, fontWeight: '400' },
  tx: { fontSize: 13, color: colors.navy, lineHeight: 19 },
  txOther: { fontSize: 11.5, color: colors.sub, lineHeight: 16 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 2, flexWrap: 'wrap' },
  pickLabel: { fontSize: 12.5, fontWeight: '900', color: colors.navy, marginRight: 6 },
  pickHint: { fontSize: 11.5, color: colors.sub, marginLeft: 6 },
  cin: { flexDirection: 'row', gap: 6, alignItems: 'stretch' },
  cam: {
    width: 44,
    borderRadius: 12,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: '#d5dae0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  camN: { fontSize: 10, fontWeight: '800', color: colors.coral, marginTop: -2 },
  phRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  ph: { width: 64, height: 64, borderRadius: 10, backgroundColor: '#e8ebef' },
  phX: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(16,47,90,.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#d5dae0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 0,
    fontSize: 13,
    color: colors.navy,
    height: 44,
    textAlignVertical: 'center',
  },
  send: { backgroundColor: colors.coral, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
  sendText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  mineHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mineAct: { fontSize: 12, fontWeight: '800', color: colors.sub },
  mineHint: { fontSize: 12, color: colors.sub, backgroundColor: colors.bg, borderRadius: 10, padding: 10 },
});
