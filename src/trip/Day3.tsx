/**
 * 3일차: 비어 있는 날을 + 칸으로 채우기. 입국·출국 시간을 넣으면 블록마다 가능 여부(좋아요/빠듯/어려움)를 보여줘요.
 * "스케쥴 확정"을 누르면 확정 화면, "수정하기"로 다시 편집.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, StyleSheet, Text, TextInput, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';

import {
  D3_ARRIVALS,
  D3_DEPARTURES,
  NEAR,
  NEAR_KIND,
  aiPicks,
  GEO,
  d3Base,
  d3Leave,
  verdict,
  type NearCat,
  type NearPlace,
  type Verdict,
} from '../data/scenario';
import { fmt, hm } from '../engine';
import { useI18n } from '../i18n';
import { byTasteArea, useTaste } from './tasteStore';
import { artOf } from '../ui/art';
import { colors, kindColors, kindIcons } from '../ui/theme';
import { CORAL_DEPTH, depthStyle } from '../ui/depth';
import { Chips, Sheet, SheetHead, sheetStyles } from './Sheet';
import { NearRow, toneColors, useCats } from './Sheets';
import type { D3State } from './useTrip';

/** 3일차 후보 (서버에서 받은 주변 추천이 바뀌면 그때 목록으로) */
const all = () => [...NEAR.apsan, ...NEAR.town];

export function VerdictPill({ v, small }: { v: Verdict; small?: boolean }) {
  const { pick } = useI18n();
  const tc = toneColors[v.tone];
  return (
    <View style={{ gap: 3, alignSelf: 'flex-start' }}>
      <View style={[d.vd, { backgroundColor: tc.bg }]}>
        <View style={[d.vdDot, { backgroundColor: tc.fg }]} />
        <Text style={[d.vdText, { color: tc.fg }]}>{pick(v.label)}</Text>
      </View>
      {small ? null : <Text style={d.vdWhy}>{pick(v.why)}</Text>}
    </View>
  );
}

function Plus({ big, onPress }: { big?: boolean; onPress: () => void }) {
  return (
    <Pressable style={[d.plus, big && d.plusBig]} onPress={onPress} accessibilityLabel="add">
      <View style={[d.plusCircle, big && { width: 44, height: 44, borderRadius: 22 }]}>
        <Text style={[d.plusText, big && { fontSize: 26 }]}>+</Text>
      </View>
    </Pressable>
  );
}

function FixedCard({
  icon,
  time,
  name,
  sub,
  onDel,
  id,
}: {
  id: string;
  icon: 'airplane-outline' | 'car-outline';
  time: string;
  name: string;
  sub: string;
  onDel?: () => void;
}) {
  const art = artOf(id);
  return (
    <View style={d.card}>
      {art ? (
        <View style={d.ic}>
          <Image source={art} style={{ width: '100%', height: '100%' }} />
        </View>
      ) : (
        <View style={[d.ic, { backgroundColor: icon === 'car-outline' ? colors.navy : '#2f6f9f' }]}>
          <Ionicons name={icon} size={18} color="#fff" />
        </View>
      )}
      <Text style={d.tm}>{time}</Text>
      <View style={{ flex: 1 }}>
        <Text style={d.name}>{name}</Text>
        <Text style={d.sub}>{sub}</Text>
      </View>
      {onDel ? (
        <Pressable style={d.del} onPress={onDel} hitSlop={6}>
          <Text style={d.delText}>×</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Day3List({
  d3,
  setD3,
  date,
  onPick,
  onNote,
}: {
  d3: D3State;
  setD3: (fn: (x: D3State) => D3State) => void;
  date: string;
  onPick: (pos: number) => void;
  onNote: (ja: string, ko: string) => void;
}) {
  const { tx } = useI18n();
  const base = d3Base(d3.arrival);
  const leave = d3Leave(d3.departure);
  const rows = d3.items.map((x, k) => ({
    ...x,
    time: base + k * 90,
    v: verdict(k, x.place, d3.arrival, d3.departure),
  }));
  const cnt = { g: 0, y: 0, r: 0 };
  rows.forEach((r) => cnt[r.v.tone]++);
  const empty = !rows.length && !d3.arrival && !d3.departure;
  const locked = d3.locked;

  const head = (
    <View style={d.head}>
      <Text style={d.headTitle}>
        {tx('3日目', '3일차')} · {date}
      </Text>
      {locked ? (
        <>
          <View style={[d.cnt, { backgroundColor: '#e3f4ea' }]}>
            <Text style={[d.cntText, { color: '#17673a' }]}>{tx('確定', '확정됨')}</Text>
          </View>
          <Pressable
            style={d.edit}
            onPress={() => {
              setD3((x) => ({ ...x, locked: false, editingAgain: true }));
              onNote('編集モードです・+で入れて×で外します', '수정 모드예요 · + 로 넣고 × 로 빼세요');
            }}
          >
            <Ionicons name="pencil" size={12} color={colors.navy} />
            <Text style={d.editText}>{tx('修正する', '수정하기')}</Text>
          </Pressable>
        </>
      ) : (
        <View style={d.cnt}>
          <Text style={d.cntText}>
            {d3.editingAgain
              ? tx('修正中', '수정 중')
              : empty
                ? tx('まだ予定なし', '아직 일정 없음')
                : tx('編集中', '편집 중')}
          </Text>
        </View>
      )}
    </View>
  );

  const inCard = d3.arrival ? (
    <FixedCard
      id="in3"
      icon="airplane-outline"
      time={d3.arrival}
      name={tx('大邱空港 入国', '대구공항 입국')}
      sub={tx('到着便・入国審査 約40分 → タクシーで宿へ', '도착 항공편 · 입국 심사 약 40분 → 택시로 숙소')}
      onDel={locked ? undefined : () => setD3((x) => ({ ...x, arrival: undefined }))}
    />
  ) : null;
  const outCards =
    d3.departure && leave !== undefined ? (
      <>
        <View style={d.fxh}>
          <Ionicons name="lock-closed" size={12} color={colors.sub} />
          <Text style={d.fxhText}>
            {tx('出国時間から逆算して自動でつながります', '출국 시간에서 거꾸로 자동 연결돼요')}
          </Text>
        </View>
        <FixedCard
          id="bus3"
          icon="car-outline"
          time={fmt(leave)}
          name={tx('空港へタクシー', '공항으로 택시')}
          sub={tx('出国時間から逆算・固定', '출국 시간에서 거꾸로 계산 · 고정')}
        />
        <FixedCard
          id="fly3"
          icon="airplane-outline"
          time={d3.departure}
          name={tx('大邱空港 出国', '대구공항 출국')}
          sub={tx(
            `${fmt(hm(d3.departure) - 120)}までに空港へ(出発2時間前)`,
            `2시간 전 ${fmt(hm(d3.departure) - 120)} 공항 도착 · 마감`,
          )}
          onDel={locked ? undefined : () => setD3((x) => ({ ...x, departure: undefined }))}
        />
      </>
    ) : null;

  if (locked) {
    const bad = rows.some((r) => r.v.tone === 'r');
    return (
      <View>
        {head}
        <View style={[d.alert, bad && { backgroundColor: '#fbe4e1' }]}>
          <Text style={[d.alertText, bad && { color: '#a12a1e' }]}>
            {bad
              ? tx(
                  '出国に間に合わないかもしれない予定があります。赤いブロックを確認してください。',
                  '출국에 못 맞출 수 있는 일정이 있어요. 빨간 블록을 확인해 주세요.',
                )
              : tx(
                  'AIが営業時間と出国時間を確認しました。無理のない予定です。',
                  'AI가 영업시간과 출국 시간을 확인했어요. 무리 없는 일정이에요.',
                )}
          </Text>
        </View>
        {inCard}
        {rows.map((r, k) => (
          <View key={r.key}>
            <PlaceCard r={r} />
            {k < rows.length - 1 ? (
              <Text style={d.leg}>
                {
                  [
                    tx('🚶 徒歩 約10分', '🚶 도보 약 10분'),
                    tx('🚕 タクシー 約15分', '🚕 택시 약 15분'),
                    tx('🚶 徒歩 約6分', '🚶 도보 약 6분'),
                  ][k % 3]
                }
              </Text>
            ) : null}
          </View>
        ))}
        {outCards}
      </View>
    );
  }

  return (
    <View>
      {head}
      {rows.length ? (
        <View style={d.vsum}>
          {cnt.g ? (
            <VerdictPill
              small
              v={{ tone: 'g', label: { ja: `よい ${cnt.g}`, ko: `좋아요 ${cnt.g}` }, why: { ja: '', ko: '' } }}
            />
          ) : null}
          {cnt.y ? (
            <VerdictPill
              small
              v={{ tone: 'y', label: { ja: `ギリギリ ${cnt.y}`, ko: `빠듯해요 ${cnt.y}` }, why: { ja: '', ko: '' } }}
            />
          ) : null}
          {cnt.r ? (
            <VerdictPill
              small
              v={{ tone: 'r', label: { ja: `難しい ${cnt.r}`, ko: `어려움 ${cnt.r}` }, why: { ja: '', ko: '' } }}
            />
          ) : null}
          <Text style={d.vsumNote}>
            {d3.departure
              ? tx(`出国 ${d3.departure} 基準`, `출국 ${d3.departure} 기준`)
              : tx('出国の予定なし', '출국 일정 없음')}
          </Text>
        </View>
      ) : null}
      {inCard}
      {empty ? (
        <>
          <Plus big onPress={() => onPick(0)} />
          <Text style={d.emptyNote}>
            {tx(
              '空いている日です。+ を押して最初の予定を入れてみましょう。\n入国・出国も + から入れられます。',
              '비어 있는 날이에요. + 를 눌러 첫 일정을 넣어 보세요.\n입국·출국도 + 에서 넣을 수 있어요.',
            )}
          </Text>
        </>
      ) : (
        <>
          <Plus onPress={() => onPick(0)} />
          {rows.map((r, k) => (
            <View key={r.key}>
              <PlaceCard r={r} onDel={() => setD3((x) => ({ ...x, items: x.items.filter((y) => y.key !== r.key) }))} />
              <Plus onPress={() => onPick(k + 1)} />
            </View>
          ))}
        </>
      )}
      {outCards ??
        (rows.length || d3.arrival ? (
          <Pressable style={d.hint} onPress={() => onPick(rows.length)}>
            <Text style={d.hintText}>
              {tx(
                '出国の予定を入れると、ブロックごとに行けるか教えます',
                '출국 일정을 넣으면 블록마다 가능 여부를 알려드려요',
              )}
            </Text>
          </Pressable>
        ) : null)}
    </View>
  );
}

function PlaceCard({ r, onDel }: { r: { place: NearPlace; time: number; v: Verdict }; onDel?: () => void }) {
  const { pick } = useI18n();
  const k = NEAR_KIND[r.place.cat];
  return (
    <View style={d.card}>
      <View style={[d.ic, { backgroundColor: kindColors[k] }]}>
        <Ionicons name={kindIcons[k]} size={18} color="#fff" />
      </View>
      <Text style={d.tm}>{fmt(r.time)}</Text>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={d.name}>{pick(r.place.name)}</Text>
        <Text style={d.sub}>{pick(r.place.hours)}</Text>
        <VerdictPill v={r.v} />
      </View>
      {onDel ? (
        <Pressable style={d.del} onPress={onDel} hitSlop={6}>
          <Text style={d.delText}>×</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** + 칸을 누르면 열리는 시트: 입국/출국 시간 + AI 추천 + 전체 장소 */
export function Day3Picker({
  pos,
  d3,
  setD3,
  onClose,
  onNote,
}: {
  pos: number;
  d3: D3State;
  setD3: (fn: (x: D3State) => D3State) => void;
  onClose: () => void;
  onNote: (ja: string, ko: string) => void;
}) {
  const { tx, pick } = useI18n();
  const cats = useCats();
  const [f, setF] = useState<NearCat | 'all'>('all');
  const [q, setQ] = useState('');
  const [taste] = useTaste();
  // 여행 취향 (첫 실행 5단계 · 설정): 좋아하는 종류가 AI 추천과 목록 위쪽에
  const list = byTasteArea(
    all().filter((x) => (f === 'all' || x.cat === f) && (!q || x.name.ja.includes(q) || x.name.ko.includes(q))),
    (x) => x.cat,
    taste,
    (x) => GEO[x.id],
  );
  const ai =
    !q && f === 'all'
      ? byTasteArea(
          aiPicks(
            pos,
            d3.items.map((x) => x.place),
            all(),
          ),
          (o) => o.place.cat,
          taste,
          (o) => GEO[o.place.id],
        )
      : [];
  const where =
    pos === 0
      ? tx('いちばん前に', '맨 앞에')
      : pos >= d3.items.length
        ? tx('いちばん後ろに', '맨 뒤에')
        : tx(`${pos}番目の後に`, `${pos}번째 뒤에`);
  const add = (p: NearPlace) => {
    setD3((x) => {
      const items = [...x.items];
      items.splice(pos, 0, { key: `d3-${Date.now()}`, place: p });
      return { ...x, items };
    });
    onClose();
    onNote(`3日目に「${p.name.ja}」を追加しました`, `3일차에 '${p.name.ko}' 넣었어요`);
  };
  const time = (kind: 'arrival' | 'departure', t: string) => {
    const on = d3[kind] === t;
    setD3((x) => ({ ...x, [kind]: on ? undefined : t }));
    onClose();
    if (kind === 'arrival')
      on
        ? onNote('入国の予定を外しました', '입국 일정을 뺐어요')
        : onNote(
            `入国(${t})を追加しました・最初の予定の時間を合わせました`,
            `입국 ${t}을 넣었어요 · 첫 일정 시간이 맞춰져요`,
          );
    else
      on
        ? onNote('出国の予定を外しました', '출국 일정을 뺐어요')
        : onNote(`出国 ${t}・空港へ出る時間まで逆算しました`, `출국 ${t} · 공항 갈 시간까지 거꾸로 계산했어요`);
  };
  return (
    <Sheet
      onClose={onClose}
      maxHeight={0.88}
      head={
        <SheetHead
          icon="sparkles-outline"
          title={tx(`3日目 ${where}予定を入れる`, `3일차 ${where} 일정 넣기`)}
          onClose={onClose}
        >
          <View style={d.fxPick}>
            {(
              [
                ['arrival', 'airplane-outline', tx('入国', '입국'), tx('到着便', '도착 항공편'), D3_ARRIVALS],
                ['departure', 'time-outline', tx('出国', '출국'), tx('出発便', '출발 항공편'), D3_DEPARTURES],
              ] as const
            ).map(([k, icon, label, sub, times]) => (
              <View key={k} style={d.fxp}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name={icon} size={14} color={colors.navy} />
                  <Text style={d.fxpLabel}>{label}</Text>
                  <Text style={d.fxpSub}>{sub}</Text>
                </View>
                <View style={d.tchips}>
                  {times.map((t) => (
                    <Pressable key={t} style={[d.tc, d3[k] === t && d.tcOn]} onPress={() => time(k, t)}>
                      <Text style={[d.tcText, d3[k] === t && { color: '#fff' }]}>{t}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </View>
          <TextInput
            style={sheetStyles.input}
            value={q}
            onChangeText={setQ}
            placeholder={tx('場所の名前でさがす', '장소 이름으로 찾기')}
            placeholderTextColor="#9aa3ad"
          />
          <Chips items={cats} value={f} onChange={setF} />
        </SheetHead>
      }
    >
      {ai.length ? (
        <View style={d.aip}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Image source={require('../../assets/ai-icon.png')} style={{ width: 18, height: 18 }} />
            <Text style={d.aipH}>{tx('AIおすすめ・この位置にぴったりの所', 'AI 추천 · 이 자리에 딱 맞는 곳')}</Text>
          </View>
          {ai.map((o) => {
            const k = NEAR_KIND[o.place.cat];
            return (
              <View key={o.place.id} style={d.aic}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={[d.ic, { width: 30, height: 30, backgroundColor: kindColors[k] }]}>
                    <Ionicons name={kindIcons[k]} size={15} color="#fff" />
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={d.name}>{pick(o.place.name)}</Text>
                    <VerdictPill small v={verdict(pos, o.place, d3.arrival, d3.departure)} />
                  </View>
                  <Pressable
                    style={({ pressed }) => [sheetStyles.addBtn, depthStyle(CORAL_DEPTH, 4, 1)(pressed)]}
                    onPress={() => add(o.place)}
                  >
                    <Text style={sheetStyles.addText}>{tx('追加', '넣기')}</Text>
                  </Pressable>
                </View>
                <Text style={d.why}>
                  <Text style={d.whyL}>{tx('おすすめ理由 ', '추천 이유 ')}</Text>
                  {pick(o.why)}
                </Text>
              </View>
            );
          })}
          <Text style={[sheetStyles.section, { marginTop: 6 }]}>{tx('すべての場所', '전체 장소')}</Text>
        </View>
      ) : null}
      {list.map((p) => (
        <NearRow
          key={p.id}
          p={p}
          showDist={false}
          onAdd={() => add(p)}
          addLabel={tx('追加', '넣기')}
          extra={<VerdictPill v={verdict(pos, p, d3.arrival, d3.departure)} />}
        />
      ))}
      {!list.length ? (
        <Text style={[sheetStyles.sub, { paddingVertical: 12 }]}>
          {tx('見つかりませんでした。', '검색 결과가 없어요.')}
        </Text>
      ) : null}
    </Sheet>
  );
}

const d = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, marginTop: 2 },
  headTitle: { fontSize: 15, fontWeight: '800', color: colors.sub },
  cnt: { backgroundColor: '#fdf1d6', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  cntText: { fontSize: 12, fontWeight: '800', color: '#7a5400' },
  edit: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderColor: colors.navy,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  editText: { fontSize: 12, fontWeight: '900', color: colors.navy },
  alert: { backgroundColor: '#e3f4ea', borderRadius: 14, padding: 12, marginBottom: 10 },
  alertText: { fontSize: 13, fontWeight: '700', color: '#17673a', lineHeight: 19 },
  vsum: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  vsumNote: { fontSize: 11.5, color: colors.sub, marginLeft: 'auto' },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    marginVertical: 4,
  },
  ic: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tm: { width: 50, fontSize: 15, fontWeight: '800', color: colors.navy, paddingTop: 8, fontVariant: ['tabular-nums'] },
  name: { fontSize: 15, fontWeight: '900', color: colors.navy },
  sub: { fontSize: 12, color: colors.sub },
  del: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  delText: { fontSize: 18, fontWeight: '700', color: colors.sub, marginTop: -2 },
  plus: { alignItems: 'center', paddingVertical: 4 },
  plusBig: {
    paddingVertical: 24,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#c9ced4',
    borderRadius: 18,
    marginVertical: 6,
  },
  plusCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: colors.coral,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  plusText: { fontSize: 18, fontWeight: '900', color: colors.coral, marginTop: -2 },
  emptyNote: { textAlign: 'center', fontSize: 13, color: colors.sub, lineHeight: 20, marginTop: 6 },
  hint: { borderWidth: 2, borderStyle: 'dashed', borderColor: '#c9ced4', borderRadius: 14, padding: 12, marginTop: 6 },
  hintText: { fontSize: 12.5, color: colors.sub, textAlign: 'center', fontWeight: '700' },
  fxh: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, marginBottom: 2 },
  fxhText: { fontSize: 11.5, color: colors.sub, fontWeight: '700' },
  leg: { fontSize: 12, fontWeight: '800', color: '#17673a', paddingLeft: 60, paddingVertical: 6 },
  vd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  vdDot: { width: 7, height: 7, borderRadius: 4 },
  vdText: { fontSize: 11.5, fontWeight: '900' },
  vdWhy: { fontSize: 11.5, color: colors.sub, lineHeight: 16 },
  fxPick: { flexDirection: 'row', gap: 8, marginTop: 10 },
  fxp: { flex: 1, backgroundColor: colors.bg, borderRadius: 14, padding: 10, gap: 6 },
  fxpLabel: { fontSize: 13, fontWeight: '900', color: colors.navy },
  fxpSub: { fontSize: 10.5, color: colors.sub },
  tchips: { flexDirection: 'row', gap: 4 },
  tc: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#d5dae0',
    backgroundColor: '#fff',
    paddingVertical: 5,
    alignItems: 'center',
  },
  tcOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  tcText: { fontSize: 11.5, fontWeight: '800', color: colors.navy },
  aip: { backgroundColor: '#fff6f3', borderRadius: 16, padding: 12, gap: 10, marginTop: 4, marginBottom: 6 },
  aipH: { fontSize: 12.5, fontWeight: '900', color: colors.coral },
  aic: { backgroundColor: '#fff', borderRadius: 14, padding: 10, gap: 6 },
  why: { fontSize: 12, color: colors.navy, lineHeight: 18 },
  whyL: { fontWeight: '900', color: colors.coral },
});
