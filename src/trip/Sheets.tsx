/**
 * 시트들: 내 주변 · 직접 찾기 · 이동 방법 고르기 · 친구에게 공유(+PDF, 받은 친구 화면).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, Linking, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { haptic } from '../ui/feedback';
import { Tap as Pressable } from '../ui/Tap';

import { CONTENT, TRIP_DATES, TRIP_TITLE } from '../data/daegu';
import { GEO, NEAR, NEAR_KIND, mapLinks, modeOptions, type NearCat, type NearPlace, type Tone } from '../data/scenario';
import { fmt, type Leg } from '../engine';
import { openNaverRoute, type RoutePoint } from '../lib/route';
import { transitKind, useTransit, walkMin, type TransitInfo } from '../lib/transit';
import { usePrefs } from './prefsStore';
import { useI18n, type Localized } from '../i18n';
import { Evidence } from '../ui/StopCard';
import { moveArt } from '../ui/move';
import { colors, kindColors, kindIcons } from '../ui/theme';
import { CORAL_DEPTH, NAVY_DEPTH, depthStyle } from '../ui/depth';
import QRCode from 'react-native-qrcode-svg';
import { BrandTile, LineLogo, QrMark } from './Brand';
import { shareOther } from '../lib/share';
import { byTaste, byTasteArea, useTaste } from './tasteStore';
import { useMoney } from '../lib/fx';
import { Chips, Sheet, SheetHead, sheetStyles } from './Sheet';

export const toneColors: Record<Tone, { bg: string; fg: string }> = {
  g: { bg: '#e3f4ea', fg: '#17673a' },
  y: { bg: '#fdf1d6', fg: '#7a5400' },
  r: { bg: '#fbe4e1', fg: '#a12a1e' },
};

export function useCats(): [NearCat | 'all', string][] {
  const { tx } = useI18n();
  return [
    ['all', tx('すべて', '전체')],
    ['eat', tx('食べる', '먹기')],
    ['cafe', tx('カフェ', '카페')],
    ['see', tx('見どころ', '볼거리')],
    ['shop', tx('買い物', '쇼핑')],
  ];
}

/** 장소 별점: 장소 자료에 있으면 그걸, 없으면 일정 카드 글(CONTENT)의 별점 */
const ratingOf = (p: NearPlace) => p.rating ?? CONTENT[p.id]?.rating?.score;

export function NearRow({
  p,
  onAdd,
  addLabel,
  showDist = true,
  extra,
  onOpen,
}: {
  p: NearPlace;
  onAdd: () => void;
  addLabel: string;
  showDist?: boolean;
  extra?: React.ReactNode;
  onOpen?: () => void;
}) {
  const { pick } = useI18n();
  const k = NEAR_KIND[p.cat];
  const tc = toneColors[p.tone];
  return (
    <View style={s.row}>
      <View style={[s.ic, { backgroundColor: kindColors[k] }]}>
        <Ionicons name={kindIcons[k]} size={17} color="#fff" />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={s.rowName} onPress={onOpen} suppressHighlighting>
          {pick(p.name)}
        </Text>
        <Text style={s.rowSub}>
          {showDist ? `${pick(p.dist)} · ` : ''}
          {ratingOf(p) ? `★ ${ratingOf(p)!.toFixed(1)} · ` : ''}
          <Text style={{ color: tc.fg, fontWeight: '800' }}>{pick(p.hours)}</Text>
        </Text>
        {p.curators && !extra ? <Evidence ev={{ curators: p.curators, editorPick: false, media: ['blog'] }} /> : null}
        {extra}
      </View>
      <Pressable style={({ pressed }) => [sheetStyles.addBtn, depthStyle(CORAL_DEPTH, 4, 1)(pressed)]} onPress={onAdd}>
        <Text style={sheetStyles.addText}>{addLabel}</Text>
      </Pressable>
    </View>
  );
}

/** 내 주변 둘러보기: 지금 영업 중인 곳만 */
export function NearSheet({
  area,
  hereName,
  onAdd,
  onClose,
  onOpen,
}: {
  area: keyof typeof NEAR;
  hereName: string;
  onAdd: (p: NearPlace) => void;
  onClose: () => void;
  onOpen: (p: NearPlace) => void;
}) {
  const { tx } = useI18n();
  const cats = useCats();
  const [f, setF] = useState<NearCat | 'all'>('all');
  // 정렬 (민 2026-12-17): 가까운순 · 별점순. 같으면 여행 취향에서 좋아한다고 고른 종류가 먼저
  const [by, setBy] = useState<'near' | 'star'>('near');
  const [taste] = useTaste();
  // 가까운순: 고른 지역구 안 + 취향 맞는 곳이 먼저, 같은 묶음 안에서 가까운 순. 별점순은 고른 정렬 그대로
  const sorted = (xs: NearPlace[]) =>
    [...xs].sort((a, b) => (by === 'near' ? a.leg.minutes - b.leg.minutes : (ratingOf(b) ?? 0) - (ratingOf(a) ?? 0)));
  const base = NEAR[area].filter((x) => f === 'all' || x.cat === f);
  const list =
    by === 'near'
      ? byTasteArea(sorted(base), (x) => x.cat, taste, (x) => GEO[x.id], false)
      : sorted(byTaste(base, (x) => x.cat, taste));
  return (
    <Sheet
      onClose={onClose}
      head={
        <SheetHead
          icon="locate-outline"
          title={tx(`いま ${hereName} の周辺`, `지금 ${hereName} 주변`)}
          sub={tx(
            '近くから見てみましょう。いま営業中の所だけ表示します。',
            '가까운 곳부터 둘러보세요. 지금 영업 중인 곳만 보여요.',
          )}
          onClose={onClose}
        >
          <Chips items={cats} value={f} onChange={setF} />
          <View style={s.sortRow}>
            {(
              [
                ['near', tx('近い順', '가까운순')],
                ['star', tx('評価順', '별점순')],
              ] as const
            ).map(([k, label]) => (
              <Pressable key={k} testID={`near-sort-${k}`} onPress={() => setBy(k)} hitSlop={6} style={s.sortBtn}>
                {by === k ? <Ionicons name="checkmark" size={13} color={colors.coral} /> : null}
                <Text style={[s.sortT, by === k && s.sortTOn]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </SheetHead>
      }
    >
      {list.map((p) => (
        <NearRow
          key={p.id}
          p={p}
          onAdd={() => onAdd(p)}
          addLabel={tx('予定に入れる', '일정에 넣기')}
          onOpen={() => onOpen(p)}
        />
      ))}
    </Sheet>
  );
}

/** 장소 직접 찾기 */
export function SearchSheet({ onAdd, onClose }: { onAdd: (p: NearPlace) => void; onClose: () => void }) {
  const { tx } = useI18n();
  const [q, setQ] = useState('');
  const all = [...NEAR.air, ...NEAR.apsan, ...NEAR.town];
  const [taste] = useTaste();
  const list = byTasteArea(
    all.filter((x) => !q || x.name.ja.includes(q) || x.name.ko.includes(q)),
    (x) => x.cat,
    taste,
    (x) => GEO[x.id],
  );
  return (
    <Sheet
      onClose={onClose}
      head={
        <SheetHead icon="sparkles-outline" title={tx('場所を直接さがす', '장소 직접 찾기')} onClose={onClose}>
          <TextInput
            style={sheetStyles.input}
            value={q}
            onChangeText={setQ}
            placeholder={tx('例:パン、夜景、カフェ', '예: 빵, 야경, 카페')}
            placeholderTextColor="#9aa3ad"
          />
        </SheetHead>
      }
    >
      {list.length ? (
        list.map((p) => (
          <NearRow key={p.id} p={p} onAdd={() => onAdd(p)} addLabel={tx('予定に入れる', '일정에 넣기')} />
        ))
      ) : (
        <Text style={[sheetStyles.sub, { paddingVertical: 12 }]}>
          {tx('見つかりませんでした。周辺を見てみませんか？', `검색 결과가 없어요. 내 주변을 둘러보는 건 어때요?`)}
        </Text>
      )}
    </Sheet>
  );
}

/** 이동 방법 고르기 + 지도 앱으로 길찾기 */
/** 이동 방법 시트 안 실시간 버스·지하철 (공공데이터). 버스·지하철을 골랐을 때만 */
function LiveTransit({ kind, from, to }: { kind: 'bus' | 'subway' | null; from: RoutePoint; to: RoutePoint }) {
  const { tx } = useI18n();
  const x = useTransit(kind, from, to);
  if (!kind) return null;
  return (
    <View style={s.live} testID="live-transit">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={kind === 'bus' ? 'bus' : 'subway'} size={15} color="#1f9d55" />
        <Text style={s.liveH}>{tx('バス・地下鉄 いまの情報', '버스·지하철 지금 정보')}</Text>
      </View>
      {!x ? <Text style={s.liveS}>{tx('情報を読み込み中…', '정보를 불러오는 중…')}</Text> : <LiveBody x={x} />}
    </View>
  );
}

function LiveBody({ x }: { x: TransitInfo }) {
  const { tx } = useI18n();
  if (x.kind === 'bus') {
    if (!x.stop) return <Text style={s.liveS}>{tx('今は運行中のバスがありません', '지금은 오는 버스가 없어요')}</Text>;
    return (
      <>
        <Text style={s.liveS}>
          {tx('乗り場', '타는 곳')}: {tx(`${x.stop.name}停留所`, `${x.stop.name} 정류장`)} ·{' '}
          {tx(`徒歩${walkMin(x.stop.dist_m)}分`, `걸어서 ${walkMin(x.stop.dist_m)}분`)}
          {x.to_stop
            ? `\n${tx('降り場', '내리는 곳')}: ${tx(`${x.to_stop.name}停留所`, `${x.to_stop.name} 정류장`)}`
            : ''}
        </Text>
        {x.buses.length ? (
          x.buses.slice(0, 4).map((b) => (
            <View key={b.route_id} style={s.liveRow}>
              <Text style={[s.liveNo, b.direct && s.liveNoD]}>{b.no}</Text>
              <Text style={s.liveT}>
                {b.arr_min <= 1 ? tx('まもなく到着', '곧 도착') : tx(`${b.arr_min}分後`, `${b.arr_min}분 후`)}
                {b.direct && b.ride_stops ? ` · ${tx(`${b.ride_stops}停留所目`, `${b.ride_stops}정거장`)}` : ''}
              </Text>
            </View>
          ))
        ) : (
          <Text style={s.liveS}>{tx('今は運行中のバスがありません', '지금은 오는 버스가 없어요')}</Text>
        )}
        <Text style={s.liveF}>
          {tx('公共データ(国土交通部TAGO)のリアルタイム情報です。', '공공데이터(국토교통부 TAGO) 실시간 정보예요.')}
        </Text>
      </>
    );
  }
  if (!x.station) return <Text style={s.liveS}>{tx('近くに駅がありません', '가까운 역이 없어요')}</Text>;
  return (
    <>
      <Text style={s.liveS}>
        {tx(`${x.station.name}駅`, `${x.station.name}역`)} ·{' '}
        {tx(`徒歩${walkMin(x.station.dist_m)}分`, `걸어서 ${walkMin(x.station.dist_m)}분`)}
      </Text>
      {x.realtime ? (
        x.trains.slice(0, 4).map((t, i) => (
          <View key={i} style={s.liveRow}>
            <Text style={s.liveNo}>{tx(`${t.dest}行き`, `${t.dest}행`)}</Text>
            <Text style={s.liveT}>
              {t.min <= 1 ? tx('まもなく到着', '곧 도착') : tx(`${t.min}分後`, `${t.min}분 후`)}
            </Text>
          </View>
        ))
      ) : x.headway ? (
        <Text style={s.liveT}>
          {x.headway.running
            ? tx(
                `近くの駅から約${x.headway.every_min}分おきに出ます(時刻表の目安)。`,
                `가까운 역에서 약 ${x.headway.every_min}분마다 출발해요 (시간표 기준).`,
              )
            : tx(`運行時間外・始発 ${x.headway.first}ごろ`, `운행 시간 아님 · 첫차 ${x.headway.first}쯤`)}
        </Text>
      ) : null}
    </>
  );
}

/** 설정 → 길찾기 앱에서 고른 앱 (mapLinks 의 name) */
const NAV_NAME: Record<string, string> = { naver: 'NAVER', kakao: 'KakaoMap', google: 'Google' };

export function LegSheet({
  fromName,
  toName,
  from,
  to,
  leg,
  chosen,
  toAirport,
  onPick,
  onClose,
}: {
  fromName: string;
  toName: string;
  from: RoutePoint;
  to: RoutePoint;
  leg: Leg;
  chosen: number;
  toAirport: boolean;
  onPick: (i: number, leg: Leg, name: Localized) => void;
  onClose: () => void;
}) {
  const { tx, pick } = useI18n();
  const [taste] = useTaste();
  // 이동 취향으로 바꾼 이동이면 원래 이동(base)으로 목록을 만들어요. 첫 줄 = 지금 이동 (기본 버스·지하철 먼저)
  const opts = modeOptions(leg.base ?? leg, toAirport, taste.move ?? 'transit');
  // 평소 이동 수단 = 취향의 이동 (민 2026-12-17 하나로 합침): modeOptions가 고른 쪽을 이미 먼저 놓아요. 길찾기 앱은 설정에서
  const [prefs] = usePrefs();
  const money = useMoney();
  const shown = opts.map((o, i) => ({ o, i }));
  const [sel, setSel] = useState(chosen);
  const mode = opts[sel]?.leg.mode ?? leg.mode;
  const verdict = (t: Tone) =>
    t === 'g' ? tx('よい', '좋아요') : t === 'y' ? tx('ギリギリ', '빠듯해요') : tx('難しい', '어려워요');
  return (
    <Sheet
      onClose={onClose}
      head={
        <SheetHead
          icon="navigate-outline"
          title={tx('移動手段をえらぶ', '이동 방법 고르기')}
          sub={tx(
            `${fromName} → ${toName} ・変えるとこの後の時間を再計算します`,
            `${fromName} → ${toName} · 바꾸면 뒤 일정 시간이 다시 계산돼요`,
          )}
          onClose={onClose}
        />
      }
    >
      {shown.map(({ o: m, i }) => {
        const tc = toneColors[m.tone];
        return (
          <Pressable
            key={i}
            style={[s.mode, sel === i && s.modeOn]}
            onPress={() => {
              setSel(i);
              onPick(i, m.leg, m.name);
            }}
          >
            <Image source={moveArt(m.leg.mode, m.art)} style={s.modeIc} />
            <View style={{ flex: 1 }}>
              <Text style={s.modeName}>{pick(m.name)}</Text>
              <Text style={s.modeDesc}>{money(pick(m.desc))}</Text>
            </View>
            <View style={[s.tag, { backgroundColor: tc.bg }]}>
              <Text style={[s.tagText, { color: tc.fg }]}>{verdict(m.tone)}</Text>
            </View>
          </Pressable>
        );
      })}
      <LiveTransit kind={transitKind(mode)} from={from} to={to} />
      <Text style={sheetStyles.section}>{tx('地図アプリで道案内', '지도 앱으로 길찾기')}</Text>
      <Text style={[sheetStyles.sub, { marginTop: 3 }]}>
        {tx(
          '出発地・目的地・移動手段を入れた状態で開きます。アプリがなければWebで開きます。',
          '출발지·도착지·이동 방법을 넣은 채로 열려요. 앱이 없으면 웹으로 열려요.',
        )}
      </Text>
      <View style={s.navs}>
        {mapLinks(from, to, mode)
          .filter((x) => !x.taxiOnly || mode === 'taxi')
          .map((x, k) => ({ x, k: x.name === NAV_NAME[prefs.nav] ? -1 : k }))
          .sort((a, b) => a.k - b.k)
          .map(({ x }) => x)
          .map((x) => (
            <Pressable
              key={x.name}
              style={s.nav}
              onPress={() => (x.naver ? openNaverRoute(from, to, mode) : Linking.openURL(x.url).catch(() => {}))}
            >
              <View style={[s.navMark, { backgroundColor: x.color }]}>
                <Text style={[s.navMarkText, { color: x.fg ?? '#fff' }]}>{x.mark}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.navName}>{x.name}</Text>
                <Text style={s.navDesc}>{pick(x.desc)}</Text>
              </View>
            </Pressable>
          ))}
      </View>
      <Text style={[sheetStyles.sub, { fontSize: 10.5, marginTop: 8 }]}>
        {tx(
          '※ Googleマップは韓国では徒歩・車の案内が制限され、公共交通中心の表示になります。所要時間・料金は目安です。',
          '※ 구글 지도는 한국에서 도보·자동차 길안내가 제한돼 대중교통 위주로 보여요. 소요 시간·요금은 대략적인 값이에요.',
        )}
      </Text>
    </Sheet>
  );
}

export interface ShareRow {
  day: number;
  time: number;
  name: Localized;
  note: Localized;
}

const APPS: { mark: string; color: string; fg?: string; ja: string; ko: string }[] = [
  { mark: 'LINE', color: '#06c755', ja: 'LINE', ko: 'LINE' },
  { mark: 'SMS', color: '#34c759', ja: 'メッセージ', ko: '메시지' },
  { mark: '@', color: '#2f7cf6', ja: 'メール', ko: '메일' },
  { mark: 'TALK', color: '#fee500', fg: '#3c1e1e', ja: 'カカオトーク', ko: '카카오톡' },
  { mark: '⧉', color: '#5b6876', ja: 'リンクをコピー', ko: '링크 복사' },
];

/** 친구에게 일정 공유하기 → PDF 미리보기 / 받은 친구 화면 */
export function ShareSheet({
  rows,
  view: initialView = 'share',
  coEdit,
  setCoEdit,
  onSend,
  onJoin,
  onQr,
  onClose,
}: {
  rows: ShareRow[];
  view?: 'share' | 'pdf' | 'recv';
  coEdit: boolean;
  setCoEdit: (on: boolean) => void;
  onSend: (ch: Localized | null, pdf: boolean) => void;
  onJoin: () => void;
  onQr?: () => void;
  onClose: () => void;
}) {
  const { tx, pick } = useI18n();
  const [view, setView] = useState(initialView);
  const [pdf, setPdf] = useState(true);
  const title = pick(TRIP_TITLE);
  const pdfName = tx('大邱_1泊2日_旅程表.pdf', '대구_1박2일_일정표.pdf');
  const d1 = rows.filter((r) => r.day === 0);
  const d2 = rows.filter((r) => r.day === 1);
  // 공유 ② A안 확정 (2026-12-15): 큰 이미지 카드 + PDF. 받는 쪽 카드 아래에 일정 보기 | 함께 편집하기 (실제 앱 = LINE Flex Message)
  const card = (recv?: boolean) => (
    <View style={s.card}>
      <View style={[s.cardHero, recv && { height: 96 }]}>
        <Text style={s.cardBrand}>{tx('ミチクサ韓国・1泊2日', 'Local-Picks · 1박 2일')}</Text>
        <Text style={s.cardTitle}>
          {title} · {TRIP_DATES[0]}–{TRIP_DATES[1].split('.')[1]}
        </Text>
      </View>
      <View style={s.cardBody}>
        <Text style={s.cardLine} numberOfLines={1}>
          <Text style={s.cardDay}>{tx('1日目', '1일차')}</Text>{' '}
          {d1
            .slice(0, 4)
            .map((r) => pick(r.name))
            .join(' → ')}
        </Text>
        <Text style={s.cardLine} numberOfLines={1}>
          <Text style={s.cardDay}>{tx('2日目', '2일차')}</Text>{' '}
          {d2
            .slice(0, 4)
            .map((r) => pick(r.name))
            .join(' → ')}
        </Text>
        <Text style={s.cardMeta}>
          {tx(`${rows.length}か所・地元の人152人がおすすめ`, `장소 ${rows.length}곳 · 현지인 추천 152명`)}
          {recv ? '' : tx('・カードを押すとWebで開きます', ' · 카드를 누르면 웹으로 열려요')}
        </Text>
      </View>
      {recv ? (
        <View style={s.cardBtns}>
          <Text style={[s.cardBtn, { color: '#06c755' }]}>{tx('旅程を見る', '일정 보기')}</Text>
          <View style={s.cardBtnSep} />
          <Text style={[s.cardBtn, { color: colors.coralDark }]}>{tx('一緒に編集する', '함께 편집하기')}</Text>
        </View>
      ) : null}
    </View>
  );
  const pdfRow = (press?: () => void) => (
    <Pressable style={s.pdfRow} onPress={press} disabled={!press}>
      <View style={s.pdfIcon}>
        <Text style={s.pdfIconText}>PDF</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.optTitle}>{pdfName}</Text>
        <Text style={s.optSub}>
          {tx('A4 2ページ', 'A4 2쪽')}
          {press ? tx('・押してプレビュー', ' · 눌러서 미리보기') : ''}
        </Text>
      </View>
    </Pressable>
  );

  if (view === 'pdf') {
    const table = (list: ShareRow[]) =>
      list.map((r, i) => (
        <View key={i} style={s.tr}>
          <Text style={s.td1}>{fmt(r.time)}</Text>
          <Text style={s.td2}>
            {pick(r.name)} <Text style={{ color: colors.sub }}>· {pick(r.note)}</Text>
          </Text>
        </View>
      ));
    return (
      <Sheet
        onClose={onClose}
        head={
          <SheetHead
            icon="document-text-outline"
            title={tx('PDFプレビュー', 'PDF 미리보기')}
            sub={`${pdfName} · ${tx('A4 2ページ', 'A4 2쪽')}`}
            closeLabel={tx('戻る', '뒤로')}
            onClose={() => setView('share')}
          />
        }
      >
        <View style={s.a4}>
          <Text style={s.a4Title}>
            {title} · {TRIP_DATES[0]}~{TRIP_DATES[1].split('.')[1]}
          </Text>
          <Text style={s.a4Sub}>
            {tx(
              'ミチクサ韓国・営業時間と移動時間は作成時点のものです',
              'Local-Picks · 영업시간과 이동 시간은 만든 시점 기준이에요',
            )}
          </Text>
          <Text style={s.a4Day}>
            {tx('1日目', '1일차')} {TRIP_DATES[0]}
          </Text>
          {table(d1)}
          <Text style={s.a4Day}>
            {tx('2日目', '2일차')} {TRIP_DATES[1]}
          </Text>
          {table(d2)}
          <Text style={s.a4Foot}>
            {tx(
              '地図・予約・リアルタイム案内はアプリで続きが見られます・QR',
              '지도·예약·실시간 안내는 앱에서 이어서 볼 수 있어요 · QR',
            )}
          </Text>
        </View>
      </Sheet>
    );
  }

  if (view === 'recv') {
    return (
      <Sheet
        onClose={onClose}
        head={
          <SheetHead
            icon="chatbubble-ellipses-outline"
            title={tx('受け取った友だちの画面', '받은 친구 화면 미리보기')}
            sub={tx(
              '友だちはLINEでカードとPDFを受け取ります。見るのはすぐ、使うならアプリで。',
              '친구는 LINE에서 카드와 PDF를 받아요. 보기는 바로, 쓰려면 앱으로.',
            )}
            onClose={onClose}
          />
        }
      >
        <View style={s.lchat}>
          <Text style={s.lchatTag}>LINE</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={s.lav}>
              <Text style={{ color: '#fff', fontWeight: '900' }}>{tx('ミ', '민')}</Text>
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={s.lbub}>
                <Text style={{ fontSize: 13.5, color: colors.navy }}>
                  {tx('今回の大邱の旅程だよ！見てみて', '이번 대구 일정이야! 한번 봐줘')}
                </Text>
              </View>
              {card(true)}
              {pdf ? pdfRow() : null}
            </View>
          </View>
        </View>
        {/* 민 2026-12-15: URL 줄·잠금 칩·스토어 문구를 빼고 버튼만 */}
        <Pressable style={({ pressed }) => [s.getApp, depthStyle(CORAL_DEPTH)(pressed)]} onPress={onJoin}>
          <Text style={s.getAppText}>
            {tx('アプリで開いてこの旅程を自分のものに', '앱에서 열고 이 일정 내 것으로 가져오기')}
          </Text>
        </Pressable>
      </Sheet>
    );
  }

  // 공유 ① B안 확정 (2026-12-15): 보기만/함께 편집 세그먼트 + LINE 초대 버튼 + QR + PDF + 다른 방법
  return (
    <Sheet
      onClose={onClose}
      head={
        <SheetHead
          icon="people-outline"
          title={tx('だれと一緒に行く？', '누구랑 같이 갈까요?')}
          sub={tx(
            `${title}・${TRIP_DATES[0]}–${TRIP_DATES[1].split('.')[1]}・受け取る人はアプリがなくてもカードとPDFで見られます。`,
            `${title} · ${TRIP_DATES[0]}–${TRIP_DATES[1].split('.')[1]} · 받는 사람은 앱이 없어도 카드와 PDF로 볼 수 있어요.`,
          )}
          onClose={onClose}
        />
      }
    >
      <Text style={s.secLabel}>{tx('受け取る人ができること', '받는 사람이 할 수 있는 것')}</Text>
      <View style={s.seg}>
        {[false, true].map((co) => (
          <Pressable
            key={String(co)}
            style={[s.segBtn, coEdit === co && s.segOn]}
            onPress={() => setCoEdit(co)}
            testID={co ? 'seg-co' : 'seg-view'}
          >
            <Text style={[s.segText, coEdit === co && s.segTextOn]}>
              {co ? tx('一緒に編集', '함께 편집') : tx('見るだけ', '보기만')}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        style={({ pressed }) => [s.lineBtn, depthStyle('#04913f')(pressed)]}
        onPress={() => onSend({ ja: 'LINE', ko: 'LINE' }, pdf)}
        testID="share-line"
      >
        <View style={s.lineLogo}>
          <LineLogo size={32} />
        </View>
        <Text style={s.lineText}>{tx('LINEで招待を送る', 'LINE으로 초대 보내기')}</Text>
      </Pressable>
      <Pressable style={s.qr} onPress={onQr} testID="share-qr">
        <QrMark />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.qrT}>{tx('近くにいるならQRで', '옆에 있으면 QR로')}</Text>
          <Text style={s.qrS}>{tx('友だちのカメラで読み取るとすぐ参加', '친구 카메라로 찍으면 바로 합류')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.sub} />
      </Pressable>
      <View style={s.opt}>
        <View style={{ flex: 1 }}>
          <Text style={s.optTitle}>{tx('旅程表PDFも一緒に送る', '일정표 PDF 같이 보내기')}</Text>
          <Text style={s.optSub}>{tx('日別の時間表・地図・営業時間', '날짜별 시간표·지도·영업시간')}</Text>
        </View>
        <Switch value={pdf} onValueChange={(v) => {
          haptic.select();
          setPdf(v);
        }} trackColor={{ true: colors.teal, false: '#d5dae0' }} />
      </View>
      {pdf ? pdfRow(() => setView('pdf')) : null}
      <Text style={[s.secLabel, { marginTop: 12 }]}>{tx('ほかの方法で送る', '다른 방법으로 보내기')}</Text>
      <View style={s.apps}>
        {APPS.map((a, i) =>
          i === 0 ? null : (
            <Pressable key={a.mark} style={s.app} onPress={() => onSend(i === 4 ? null : { ja: a.ja, ko: a.ko }, pdf)}>
              <BrandTile i={i} />
              <Text style={s.appName} numberOfLines={1}>
                {pick({ ja: a.ja, ko: a.ko })}
              </Text>
            </Pressable>
          ),
        )}
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  sortRow: { flexDirection: 'row', gap: 14, paddingTop: 8 },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 2 },
  sortT: { fontSize: 12.5, fontWeight: '700', color: colors.sub },
  sortTOn: { color: colors.navy, fontWeight: '900' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  ic: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowName: { fontSize: 14.5, fontWeight: '900', color: colors.navy },
  rowSub: { fontSize: 12, color: colors.sub },
  mode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: 14,
    padding: 12,
    marginTop: 8,
  },
  modeOn: { borderColor: colors.navy, backgroundColor: '#f2f5f8' },
  live: {
    marginTop: 10,
    padding: 12,
    gap: 5,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#bfe6cc',
    backgroundColor: '#f1faf4',
  },
  liveH: { fontSize: 13, fontWeight: '900', color: colors.navy },
  liveS: { fontSize: 12, color: colors.sub, lineHeight: 17 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveNo: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#1f6fd1',
    backgroundColor: '#e8f0fb',
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  liveNoD: { color: '#fff', backgroundColor: '#2fb36a' },
  liveT: { fontSize: 12.5, fontWeight: '800', color: colors.navy },
  liveF: { fontSize: 10.5, color: '#8a939d', marginTop: 2 },
  modeIc: { width: 34, height: 34, borderRadius: 9 },
  modeName: { fontSize: 14, fontWeight: '900', color: colors.navy },
  modeDesc: { fontSize: 12, color: colors.sub, marginTop: 2 },
  tag: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  tagText: { fontSize: 11.5, fontWeight: '900' },
  navs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  nav: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 10,
  },
  navMark: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  navMarkText: { fontSize: 13, fontWeight: '900' },
  navName: { fontSize: 13, fontWeight: '900', color: colors.navy },
  navDesc: { fontSize: 10.5, color: colors.sub },
  card: { borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff' },
  cardHero: { height: 86, backgroundColor: colors.coral, padding: 12, justifyContent: 'flex-end' },
  cardBrand: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '800' },
  cardTitle: { color: '#fff', fontSize: 16, fontWeight: '900' },
  cardBody: { padding: 12, gap: 4 },
  cardLine: { fontSize: 12.5, color: colors.navy },
  cardMeta: { fontSize: 11, color: colors.sub, marginTop: 2 },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.bg,
  },
  optTitle: { fontSize: 13.5, fontWeight: '900', color: colors.navy },
  optSub: { fontSize: 11.5, color: colors.sub, marginTop: 2 },
  pdfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#fff',
  },
  pdfIcon: {
    width: 36,
    height: 44,
    borderRadius: 6,
    backgroundColor: '#d9342b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfIconText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  apps: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  app: { alignItems: 'center', gap: 5, width: '23%' },
  appIc: { width: 50, height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  appMark: { fontSize: 12, fontWeight: '900' },
  appName: { fontSize: 10.5, color: colors.navy, fontWeight: '700' },
  a4: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 6, padding: 16, gap: 4 },
  a4Title: { fontSize: 16, fontWeight: '900', color: colors.navy },
  a4Sub: { fontSize: 10.5, color: colors.sub },
  a4Day: { fontSize: 12, fontWeight: '900', color: colors.coral, marginTop: 10 },
  tr: { flexDirection: 'row', gap: 8, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: '#eef0f2' },
  td1: { width: 44, fontSize: 11.5, fontWeight: '800', color: colors.navy, fontVariant: ['tabular-nums'] },
  td2: { flex: 1, fontSize: 11.5, color: colors.navy },
  a4Foot: { marginTop: 10, padding: 8, backgroundColor: colors.bg, borderRadius: 6, fontSize: 11, color: colors.navy },
  lchat: { backgroundColor: '#8cabd9', borderRadius: 16, padding: 12, gap: 8 },
  lchatTag: { alignSelf: 'center', fontSize: 10.5, fontWeight: '800', color: '#fff' },
  lav: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lbub: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  joinTitle: { fontSize: 16, fontWeight: '900', color: colors.navy },
  joinGroup: {
    backgroundColor: '#fff',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  joinRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  joinRowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#d8dce1' },
  joinT: { fontSize: 14.5, fontWeight: '700', color: colors.navy },
  joinD: { fontSize: 12, color: '#8a939c' },
  pvo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 2,
    borderColor: '#e3e6ea',
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  pvoOn: { borderColor: colors.navy, backgroundColor: '#f6f8fb' },
  pvoT: { fontSize: 15, fontWeight: '900', color: colors.navy },
  pvoD: { fontSize: 12, color: colors.sub, marginTop: 2, lineHeight: 17 },
  pvpre: { backgroundColor: '#f2f4f6', borderRadius: 14, padding: 12, marginTop: 4, marginBottom: 12 },
  pvpreT: { fontSize: 12, fontWeight: '900', color: colors.navy, marginBottom: 6 },
  secLabel: { fontSize: 12, fontWeight: '800', color: colors.sub, marginTop: 2, marginBottom: 6 },
  seg: { flexDirection: 'row', backgroundColor: '#f2f4f6', borderRadius: 12, padding: 3, marginBottom: 12 },
  segBtn: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 10 },
  segOn: {
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  segText: { fontSize: 13.5, fontWeight: '800', color: colors.sub },
  segTextOn: { color: colors.navy, fontWeight: '900' },
  lineBtn: {
    height: 54,
    borderRadius: 14,
    backgroundColor: '#06c755',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  lineLogo: { position: 'absolute', left: 14 },
  lineText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  qr: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#f2f4f6',
    marginBottom: 10,
  },
  qrT: { fontSize: 13.5, fontWeight: '900', color: colors.navy },
  qrS: { fontSize: 11.5, color: colors.sub },
  cardDay: { fontWeight: '900', color: colors.coralDark },
  cardBtns: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.line },
  cardBtn: { flex: 1, textAlign: 'center', paddingVertical: 10, fontSize: 12.5, fontWeight: '900' },
  cardBtnSep: { width: 1, backgroundColor: colors.line },
  getApp: {
    marginTop: 14,
    backgroundColor: colors.coral,
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
  },
  getAppText: { color: '#fff', fontSize: 14, fontWeight: '900' },
});

// 공유 ③ B안 확정 (2026-12-15): 초대받은 친구가 가입한 뒤 "공유 목록 활성화" 토글 시트. 위치 보기는 기본 꺼짐.
export interface JoinPrefs {
  list: boolean;
  edit: boolean;
  loc: boolean;
}
export function JoinSheet({ onStart, onLater }: { onStart: (p: JoinPrefs) => void; onLater: () => void }) {
  const { tx, pick } = useI18n();
  const [p, setP] = useState<JoinPrefs>({ list: true, edit: true, loc: false });
  const rows: [keyof JoinPrefs, string, string][] = [
    [
      'list',
      tx('自分の旅リストに追加', '내 여행 목록에 추가'),
      tx('オフラインでも見られます', '오프라인에서도 볼 수 있어요'),
    ],
    ['edit', tx('一緒に編集の通知', '함께 편집 알림'), tx('友だちが変えたらお知らせ', '친구가 바꾸면 알려줘요')],
    [
      'loc',
      tx('旅行中にお互いの位置を見る', '여행 중 서로 위치 보기'),
      tx('旅行の日だけ・いつでもオフにできます', '여행 날짜에만 · 언제든 끌 수 있어요'),
    ],
  ];
  return (
    <Sheet
      onClose={onLater}
      head={
        <View style={{ gap: 8, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 10 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#d5dae0' }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={[s.lav, { width: 38, height: 38, borderRadius: 19 }]}>
              <Text style={{ color: '#fff', fontWeight: '900' }}>{tx('ユ', '유')}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.joinTitle}>{tx('友だちの旅程が届きました', '친구의 일정이 도착했어요')}</Text>
              <Text style={[sheetStyles.sub, { marginTop: 2 }]}>
                {pick(TRIP_TITLE)} · {TRIP_DATES[0]}–{TRIP_DATES[1].split('.')[1]}
              </Text>
            </View>
          </View>
          <Text style={sheetStyles.sub}>
            {tx(
              '共有リストを有効にしますか？オンにしたいものだけ選んでください。',
              '공유 목록을 활성화할까요? 켜고 싶은 것만 골라 주세요.',
            )}
          </Text>
        </View>
      }
    >
      <View style={s.joinGroup}>
        {rows.map(([k, t, d], i) => (
          <View key={k} style={[s.joinRow, i > 0 && s.joinRowLine]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.joinT}>{t}</Text>
              <Text style={s.joinD}>{d}</Text>
            </View>
            <Switch
              testID={`join-${k}`}
              value={p[k]}
              onValueChange={(v) => {
                haptic.select();
                setP((o) => ({ ...o, [k]: v }));
              }}
              trackColor={{ true: '#34c759', false: '#e9e9eb' }}
            />
          </View>
        ))}
      </View>
      <Pressable
        style={({ pressed }) => [s.getApp, depthStyle(CORAL_DEPTH)(pressed)]}
        onPress={() => onStart(p)}
        testID="join-start"
      >
        <Text style={s.getAppText}>{tx('共有をはじめる', '공유 시작하기')}</Text>
      </Pressable>
      <Pressable onPress={onLater} style={{ alignSelf: 'center', padding: 10, marginTop: 12 }}>
        <Text style={{ fontSize: 13, fontWeight: '800', color: colors.sub }}>{tx('あとで', '나중에 할게요')}</Text>
      </Pressable>
    </Sheet>
  );
}

// 위치 공유 켜기 전 안내 시트 (★ 확정 2026-12-15)
export function LocPermSheet({ onGo, onClose }: { onGo: () => void; onClose: () => void }) {
  const { tx } = useI18n();
  const lines = [
    tx(
      `旅行の日(${TRIP_DATES[0]}–${TRIP_DATES[1].split('.')[1]})だけ共有、終わったら自動でオフ`,
      `여행 날짜(${TRIP_DATES[0]}–${TRIP_DATES[1].split('.')[1]})에만 공유, 끝나면 자동으로 꺼져요`,
    ),
    tx('一緒に行くミキだけに見えます', '함께 가는 미키에게만 보여요'),
    tx(
      '基本は「付近」だけ表示(正確な位置は自分で選んだときだけ)',
      "기본은 '근처'로만 보여요 (정확한 위치는 내가 고를 때만)",
    ),
    tx('いつ更新されたかも必ず一緒に表示', '언제 업데이트됐는지 항상 같이 보여요'),
  ];
  return (
    <Sheet
      onClose={onClose}
      head={
        <SheetHead
          icon="locate-outline"
          title={tx('旅行中だけお互いの位置を見る', '여행 중에만 서로 위치를 봐요')}
          onClose={onClose}
        />
      }
    >
      <View style={{ gap: 7, marginTop: 4, marginBottom: 14 }}>
        {lines.map((l) => (
          <Text key={l} style={{ fontSize: 13, lineHeight: 19, color: '#33404d' }}>
            ✓ {l}
          </Text>
        ))}
      </View>
      <Pressable
        style={({ pressed }) => [s.getApp, { marginTop: 0 }, depthStyle(CORAL_DEPTH)(pressed)]}
        onPress={onGo}
        testID="loc-go"
      >
        <Text style={s.getAppText}>{tx('つづける', '계속')}</Text>
      </Pressable>
      <Text style={[sheetStyles.sub, { marginTop: 10 }]}>
        {tx(
          '次の画面でiPhoneが位置情報の許可を聞きます。「Appの使用中は許可」を押してください。',
          "다음 화면에서 iPhone이 위치 권한을 물어봐요. '앱을 사용하는 동안 허용'을 눌러 주세요.",
        )}
      </Text>
    </Sheet>
  );
}

// 나만 일정 (★ 확정 2026-12-15): 카드를 길게 누르면 함께 / 나만
export function PrivacySheet({
  name,
  time,
  min,
  mine,
  shared,
  setMine,
  onFriendView,
  onClose,
}: {
  name: string;
  time: string;
  min: number;
  mine: boolean;
  shared: boolean;
  setMine: (v: boolean) => void;
  onFriendView: () => void;
  onClose: () => void;
}) {
  const { tx } = useI18n();
  const opt = (v: boolean, em: string, t: string, d: string) => (
    <Pressable
      key={String(v)}
      style={[s.pvo, mine === v && s.pvoOn]}
      onPress={() => setMine(v)}
      testID={`pv-${v ? 'me' : 'all'}`}
    >
      <Text style={{ fontSize: 22, width: 30, textAlign: 'center' }}>{em}</Text>
      <View style={{ flex: 1 }}>
        <Text style={s.pvoT}>{t}</Text>
        <Text style={s.pvoD}>{d}</Text>
      </View>
    </Pressable>
  );
  return (
    <Sheet
      onClose={onClose}
      head={
        <SheetHead
          icon="person-outline"
          title={tx('この予定はだれに見える？', '이 일정은 누구에게 보일까요?')}
          sub={`${name}${shared ? '' : tx('・友だちと共有した旅で違いが見えます', ' · 친구와 공유한 여행에서 차이가 보여요')}`}
          onClose={onClose}
        />
      }
    >
      {opt(
        false,
        '👥',
        tx('一緒', '함께'),
        tx('ミキも見て一緒に直せます(基本)', '미키도 보고 같이 고칠 수 있어요 (기본)'),
      )}
      {opt(
        true,
        '🔒',
        tx('自分だけ', '나만'),
        tx('ミキの画面には出ません(完全に非表示)', '미키 화면에는 아예 안 보여요'),
      )}
      <View style={s.pvpre}>
        <Text style={s.pvpreT}>{tx('ミキの画面では', '미키 화면에서는')}</Text>
        {mine ? (
          <Text style={{ fontSize: 12, color: colors.sub }}>{tx('表示されません', '안 보여요')}</Text>
        ) : (
          <Text style={{ fontSize: 12, color: colors.sub }}>
            {time} {name} · {tx('そのまま見えます', '그대로 보여요')}
          </Text>
        )}
      </View>
      <Pressable
        style={({ pressed }) => [s.getApp, { marginTop: 0 }, depthStyle(CORAL_DEPTH)(pressed)]}
        onPress={onFriendView}
        testID="pv-friend"
      >
        <Text style={s.getAppText}>{tx('ミキの画面で見る', '미키 화면으로 보기')}</Text>
      </Pressable>
      <Text style={[sheetStyles.sub, { marginTop: 10 }]}>
        {tx('予定カードを長押しすればいつでも変えられます。', '일정 카드를 길게 누르면 언제든 바꿀 수 있어요.')}
      </Text>
    </Sheet>
  );
}

/**
 * 같이 가기 초대 (민 2026-12-19): 옆에 있는 친구에게 진짜 QR 로 바로 합류 + AirDrop(공유 시트).
 * 서버·위치 저장 없음. 최종은 Swift 앱의 근처 기기 연결로 바꿀 예정, 지금은 QR·공유 시트로 대신해요.
 */
export function QrInviteSheet({
  link,
  coEdit,
  loading,
  onClose,
}: {
  link: string | null;
  coEdit: boolean;
  loading: boolean;
  onClose: () => void;
}) {
  const { tx, pick } = useI18n();
  const tt = pick(TRIP_TITLE);
  const msg = coEdit
    ? tx(`${tt}の旅程を一緒に作ろう！ミチクサ韓国で参加→ ${link}`, `${tt} 일정 같이 짜요! Local-Picks에서 참가 → ${link}`)
    : tx(`${tt}の旅程を一緒に見よう！ミチクサ韓国で開く→ ${link}`, `${tt} 일정 같이 봐요! Local-Picks에서 열기 → ${link}`);
  return (
    <Sheet
      onClose={onClose}
      head={
        <SheetHead
          icon="qr-code-outline"
          title={tx('一緒に行く・QRで招待', '같이 가기 · QR로 초대')}
          sub={tx(
            '近くの友だちがカメラで読み取ると、すぐ参加できます。',
            '근처 친구가 카메라로 찍으면 바로 합류해요.',
          )}
          onClose={onClose}
        />
      }
    >
      <View style={{ alignItems: 'center', paddingVertical: 14, gap: 10 }}>
        <View style={{ backgroundColor: '#fff', padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: colors.line }}>
          {link ? (
            <QRCode value={link} size={200} color="#1f2d3d" backgroundColor="#fff" />
          ) : (
            <View style={{ width: 200, height: 200, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={s.qrS}>
                {loading ? tx('QRを作っています…', 'QR을 만들고 있어요…') : tx('QRを作れませんでした', 'QR을 만들지 못했어요')}
              </Text>
            </View>
          )}
        </View>
        <Text style={s.qrS}>
          {coEdit ? tx('参加すると一緒に編集できます', '합류하면 함께 편집할 수 있어요') : tx('参加すると旅程を見られます', '합류하면 일정을 볼 수 있어요')}
        </Text>
      </View>
      <Pressable
        style={({ pressed }) => [s.lineBtn, { backgroundColor: colors.navy }, depthStyle(NAVY_DEPTH)(pressed)]}
        onPress={() => link && shareOther(msg)}
        testID="qr-airdrop"
      >
        <Ionicons name="share-outline" size={22} color="#fff" />
        <Text style={s.lineText}>{tx('AirDropなどで近くの人に送る', 'AirDrop 등으로 근처 사람에게 보내기')}</Text>
      </Pressable>
      <Text style={[s.qrS, { textAlign: 'center', marginTop: 8 }]}>
        {tx('招待はこの端末から直接送られ、位置情報は保存されません。', '초대는 이 기기에서 바로 전달되고, 위치 정보는 저장되지 않아요.')}
      </Text>
    </Sheet>
  );
}
