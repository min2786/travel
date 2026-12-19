/**
 * 여행 취향 고르기 카드 4장 (첫 실행 5단계 + 설정 → 여행 취향에서 같이 써요).
 * 시뮬레이터 OB 5단계: 좋아하는 것(여러 개) · 여행 속도 · 음식(매운 맛 · 못 먹는 것) · 예산 느낌.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Tap as Pressable } from '../ui/Tap';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useI18n } from '../i18n';
import { ART } from '../ui/art';
import { useServerChoices } from '../lib/engineConfig';
import { ServerGroupCard, serverText, visibleGroups } from './ServerGroups';
import type { ServerChoices } from '../lib/engineConfig';
import type { Lang } from '../i18n/lookup';
import type { Avoid, Expect, Like, Move, Taste, Who } from './tasteStore';

const NAVY = '#102F5A';
const CORAL = '#FC573F';

/* eslint-disable @typescript-eslint/no-require-imports */
const STK = {
  tower83: require('../../assets/map/tower83.png'),
  apsan: require('../../assets/map/apsan.png'),
  seomun: require('../../assets/map/seomun.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

const Mic = () => (
  <Svg viewBox="0 0 24 24" width={26} height={26}>
    <Rect x={8} y={2.5} width={8} height={12} rx={4} fill="#c58cf0" />
    <Path
      d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"
      fill="none"
      stroke="#7b4bc4"
      strokeWidth={2}
      strokeLinecap="round"
    />
    <Path d="M19.5 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill={CORAL} />
  </Svg>
);

const Pepper = ({ w = 12, h = 14 }: { w?: number; h?: number }) => (
  <Svg viewBox="0 0 24 24" width={w} height={h}>
    <Path d="M14 5c1.5-1.5 3-1.5 4-1" stroke="#2fa35a" strokeWidth={2.4} fill="none" strokeLinecap="round" />
    <Path
      d="M13.5 6.5c3 0 5 2 4.5 5-.7 4.5-6 8.5-11 9.5-2 .4-2.5-1-1-2 4-2.7 4.5-6 5-9 .3-2 1-3.5 2.5-3.5z"
      fill="#e5533d"
    />
  </Svg>
);

const Heart = () => (
  <Svg viewBox="0 0 24 24" width={20} height={20}>
    <Path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" fill={CORAL} />
  </Svg>
);
const Clock = () => (
  <Svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke={CORAL} strokeWidth={2} strokeLinecap="round">
    <Circle cx={12} cy={12} r={8.5} />
    <Path d="M12 7.5V12l3 2" />
  </Svg>
);
const Wallet = () => (
  <Svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke={CORAL} strokeWidth={2} strokeLinecap="round">
    <Rect x={3} y={6} width={18} height={12} rx={3} />
    <Circle cx={12} cy={12} r={2.5} />
  </Svg>
);

const LIKES: [Like, string, string, React.ReactNode][] = [
  ['food', 'グルメ・食べ歩き', '맛집·먹방', <Image key="i" source={ART.bbq} style={{ width: 30, height: 30 }} />],
  ['cafe', 'カフェ', '카페', <Image key="i" source={ART.coffee} style={{ width: 30, height: 30 }} />],
  [
    'shop',
    'ショッピング・オリヤン',
    '쇼핑·올리브영',
    <Image key="i" source={ART.beauty} style={{ width: 30, height: 30 }} />,
  ],
  ['sight', '名所・歴史', '볼거리·역사', <Image key="i" source={ART.church} style={{ width: 30, height: 30 }} />],
  ['kpop', 'K-POP・ドラマ', 'K-POP·드라마', <Mic key="i" />],
  [
    'night',
    '夜景',
    '야경',
    <Image key="i" source={STK.tower83} style={{ width: 30, height: 30 }} resizeMode="contain" />,
  ],
  [
    'nature',
    '自然・散歩',
    '자연·산책',
    <Image key="i" source={STK.apsan} style={{ width: 30, height: 30 }} resizeMode="contain" />,
  ],
  [
    'market',
    '市場・屋台グルメ',
    '시장·길거리 음식',
    <Image key="i" source={ART.streetfood} style={{ width: 30, height: 30 }} />,
  ],
];
const PACE: [string, string, string, string][] = [
  ['のんびり', '1日3〜4か所', '느긋하게', '하루 3~4곳'],
  ['ふつう', '1日5〜6か所', '보통', '하루 5~6곳'],
  ['ぎっしり', '1日7か所以上', '알차게', '하루 7곳 이상'],
];
const WHO: [Who, string, string, React.ComponentProps<typeof MaterialCommunityIcons>['name'], string, string][] = [
  ['solo', 'ひとり', '혼자', 'account', '#FC573F', '#fdeee9'],
  ['friends', '友だち', '친구', 'account-multiple', '#3b82d6', '#e6f0fc'],
  ['couple', '恋人', '연인', 'heart', '#e5484d', '#fde8ea'],
  ['family', '家族', '가족', 'human-male-female-child', '#2fa35a', '#e3f5e9'],
];
const EXPECT: [Expect, string, string, number][] = [
  ['sight', '観光名所', '관광 명소', ART.church],
  ['food', '食べもの', '먹거리', ART.bbq],
  ['shop', 'ショッピング', '쇼핑', ART.beauty],
  ['local', 'ローカルの雰囲気', '현지 분위기', STK.seomun],
];
const People = () => (
  <Svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke={CORAL} strokeWidth={2} strokeLinecap="round">
    <Circle cx={9} cy={8} r={3.2} />
    <Path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
    <Circle cx={16.5} cy={9} r={2.6} />
    <Path d="M16 14.2c2.4 0 4 1.6 4.5 4.3" />
  </Svg>
);
const Star = () => (
  <Svg viewBox="0 0 24 24" width={20} height={20}>
    <Path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill={CORAL} />
  </Svg>
);

const AVOID: [Avoid, string, string][] = [
  ['sea', '海鮮', '해산물'],
  ['raw', '刺身・生もの', '회·날것'],
  ['offal', 'ホルモン・内臓', '곱창·내장'],
  ['meat', '肉', '고기'],
  ['none', '特になし', '특별히 없음'],
];
/** 이동할 때 (민 2026-12-17): 기본은 버스·지하철 */
const MOVE: [Move, string, string, string, string, React.ComponentProps<typeof Ionicons>['name']][] = [
  ['transit', 'バス・地下鉄', '安くて便利', '버스·지하철', '싸고 편해요', 'bus-outline'],
  ['taxi', 'タクシー', '楽に移動', '택시', '편하게 이동', 'car-outline'],
  ['walk', '歩き', '近ければ歩く', '걸어서', '가까우면 걸어요', 'walk-outline'],
];

// 원화 표시는 빼요 (민 2026-12-17)
const BUDGET: [string, string][] = [
  ['節約派', '아끼면서'],
  ['ふつう', '보통'],
  ['使うときは使う', '여기선 써요'],
];

function Card({
  icon,
  title,
  small,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  small?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={s.fc}>
      <View style={s.fh}>
        <View style={s.ic}>{icon}</View>
        <Text style={s.fhT}>
          {title}
          {small ? <Text style={s.fhSmall}>{`  ${small}`}</Text> : null}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** 카드 4장 + 안내 한 줄. 배열로 돌려줘서 온보딩에서는 한 장씩 떨어지는 효과를 줄 수 있어요. */
export function tasteCards(
  t: Taste,
  set: (t: Taste) => void,
  tx: (ja: string, ko: string) => string,
  ja: boolean,
  sc?: ServerChoices | null,
  lang?: Lang,
) {
  const up = (p: Partial<Taste>) => set({ ...t, ...p });
  // 관리자에서 고친 원래 질문(숨기기·이름·순서·선택지 추가)을 따라가요. 서버 설정이 없으면 아래는 모두 기본 그대로예요.
  const L = lang ?? (ja ? 'ja' : 'ko');
  const og = (id: string) => sc?.groups.find((g) => g.builtin && g.id === id);
  const hide = (id: string, cid: string) => !!og(id)?.choices.find((c) => c.id === cid)?.hidden;
  /** 이름: 서버에 이 언어로 적혀 있으면 그걸, 아니면 앱 기본 문구 (영어·중국어는 비워 두면 기본 번역) */
  const lab = (id: string, cid: string, j: string, ko: string) => {
    const m = og(id)?.choices.find((c) => c.id === cid)?.label;
    const v = m?.[L] || (L === 'zh-Hant' ? m?.['zh-Hans'] : '') || (L === 'ja' || L === 'ko' ? m?.ja || m?.ko : '');
    return v && (L === 'ja' || L === 'ko' ? (m?.[L] ?? '') !== '' : true) ? v : tx(j, ko);
  };
  const ttl = (id: string, j: string, ko: string) => {
    const m = og(id)?.title;
    const v = m?.[L] || (L === 'zh-Hant' ? m?.['zh-Hans'] : '');
    return v || tx(j, ko);
  };
  /** 앱에 없던 선택지(관리자에서 추가): taste.picks[묶음 id] 에 저장 */
  const extras = (id: string, known: string[], one: boolean, clear: Partial<Taste>) => {
    const g = og(id);
    const list = (g?.choices ?? []).filter((c) => !c.hidden && !known.includes(c.id));
    if (!g || !list.length) return null;
    const picked = t.picks?.[id] ?? [];
    const toggle = (cid: string) => {
      const next = one ? (picked[0] === cid ? [] : [cid]) : picked.includes(cid) ? picked.filter((x) => x !== cid) : [...picked, cid];
      set({ ...t, ...(one && next.length ? clear : {}), picks: { ...(t.picks ?? {}), [id]: next } });
    };
    return (
      <View style={[s.grid, { marginTop: 7 }]}>
        {list.map((c) => {
          const on = picked.includes(c.id);
          return (
            <Pressable key={c.id} style={[s.lk, on && s.on]} onPress={() => toggle(c.id)} testID={`xtra-${id}-${c.id}`}>
              {c.icon ? <Text style={{ fontSize: 22 }}>{c.icon}</Text> : null}
              <Text style={s.lkT} numberOfLines={2}>
                {serverText(c.label, L)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  };
  /** 한 묶음을 고르면 같은 묶음의 앱 기본 선택은 풀어요 */
  const dropPick = (id: string) => (t.picks?.[id]?.length ? { picks: { ...(t.picks ?? {}), [id]: [] } } : {});
  const toggleLike = (k: Like) => up({ likes: t.likes.includes(k) ? t.likes.filter((x) => x !== k) : [...t.likes, k] });
  const toggleAvoid = (k: Avoid) => {
    if (k === 'none') return up({ avoid: t.avoid.includes('none') ? [] : ['none'] });
    const rest = t.avoid.filter((x) => x !== 'none');
    up({ avoid: rest.includes(k) ? rest.filter((x) => x !== k) : [...rest, k] });
  };
  const cards = [
    <Card key="who" icon={<People />} title={ttl('who', '誰と行きますか？', '누구와 함께 가세요?')}>
      <View style={s.seg}>
        {WHO.filter(([k]) => !hide('who', k)).map(([k, j, ko, ic, fg, bg]) => (
          <Pressable
            key={k}
            style={[s.segB, s.who, t.who === k && s.on]}
            onPress={() => up({ who: k, ...dropPick('who') })}
            testID={`who-${k}`}
          >
            <View style={[s.whoIc, { backgroundColor: bg }]}>
              <MaterialCommunityIcons name={ic} size={20} color={fg} />
            </View>
            <Text style={s.segT}>{lab('who', k, j, ko)}</Text>
          </Pressable>
        ))}
      </View>
      {extras('who', WHO.map((w) => w[0]), true, { who: null })}
    </Card>,
    <Card
      key="ex"
      icon={<Star />}
      title={ttl('expect', '旅でいちばん楽しみなこと', '여행에서 가장 기대되는 것')}
      small={tx('1つだけ', '하나만')}
    >
      <View style={s.grid}>
        {EXPECT.filter(([k]) => !hide('expect', k)).map(([k, j, ko, img]) => (
          <Pressable
            key={k}
            style={[s.lk, t.expect === k && s.on]}
            onPress={() => up({ expect: k, ...dropPick('expect') })}
            testID={`ex-${k}`}
          >
            <View style={s.li}>
              <Image source={img} style={{ width: 30, height: 30 }} resizeMode="contain" />
            </View>
            <Text style={s.lkT} numberOfLines={2}>
              {lab('expect', k, j, ko)}
            </Text>
          </Pressable>
        ))}
      </View>
      {extras('expect', EXPECT.map((e) => e[0]), true, { expect: null })}
    </Card>,
    <Card
      key="lk"
      icon={<Heart />}
      title={ttl('likes', '好きなこと', '좋아하는 것')}
      small={tx('いくつ選んでもOK', '여러 개 골라도 돼요')}
    >
      <View style={s.grid}>
        {LIKES.filter(([k]) => !hide('likes', k)).map(([k, j, ko, icon]) => {
          const on = t.likes.includes(k);
          return (
            <Pressable key={k} style={[s.lk, on && s.on]} onPress={() => toggleLike(k)} testID={`lk-${k}`}>
              <View style={s.li}>{icon}</View>
              <Text style={s.lkT} numberOfLines={2}>
                {lab('likes', k, j, ko)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {extras('likes', LIKES.map((l) => l[0]), false, {})}
    </Card>,
    <Card key="pc" icon={<Clock />} title={ttl('pace', '旅のスタイル', '여행 스타일')}>
      <View style={s.seg}>
        {PACE.map(([j, js, ko, ks], i) => (hide('pace', String(i)) ? null : (
          <Pressable key={i} style={[s.segB, t.pace === i && s.on]} onPress={() => up({ pace: i, ...dropPick('pace') })}>
            <Text style={s.segT}>{lab('pace', String(i), j, ko)}</Text>
            <Text style={[s.segS, t.pace === i && { color: '#e5533d' }]}>{tx(js, ks)}</Text>
          </Pressable>
        )))}
      </View>
      {extras('pace', ['0', '1', '2'], true, { pace: -1 })}
    </Card>,
    <Card key="mv" icon={<View style={s.mvIc}><Ionicons name="bus" size={18} color={CORAL} /></View>} title={tx('移動はどれがいい？', '이동할 때 뭐가 좋아요?')}>
      <View style={s.seg}>
        {MOVE.map(([k, j, js, ko, ks, ic]) => {
          const on = (t.move ?? 'transit') === k;
          return (
            <Pressable key={k} style={[s.segB, on && s.on]} onPress={() => up({ move: k })} testID={`mv-${k}`}>
              <Ionicons name={ic} size={20} color={on ? CORAL : NAVY} />
              <Text style={s.segT}>{tx(j, ko)}</Text>
              <Text style={[s.segS, on && { color: '#e5533d' }]}>{tx(js, ks)}</Text>
            </Pressable>
          );
        })}
      </View>
    </Card>,
    <Card
      key="fd"
      icon={<Pepper w={20} h={20} />}
      title={ttl('avoid', '苦手な食べもの', '못 먹는 음식')}
      small={tx('あれば選んでください', '있으면 골라 주세요')}
    >
      {/* 사각형 버튼 2칸 격자, '특별히 없음'은 한 줄 전체 (민 2026-12-16: 터치하기 편하게) */}
      <View style={s.grid}>
        {AVOID.filter(([k]) => !hide('avoid', k)).map(([k, j, ko]) => {
          const on = t.avoid.includes(k);
          return (
            <Pressable
              key={k}
              style={[s.ngB, k === 'none' && { flexBasis: '100%' }, on && s.on]}
              onPress={() => toggleAvoid(k)}
              testID={`ng-${k}`}
            >
              {on ? (
                <Ionicons name={k === 'none' ? 'checkmark-circle' : 'close-circle'} size={18} color={CORAL} />
              ) : null}
              <Text style={[s.ngT, on && { color: NAVY }]} numberOfLines={1}>
                {lab('avoid', k, j, ko)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {extras('avoid', AVOID.map((a) => a[0]), false, {})}
    </Card>,
    <Card key="bd" icon={<Wallet />} title={tx('予算', '예산')}>
      <View style={s.seg}>
        {BUDGET.map(([j, ko], i) => (
          <Pressable key={i} style={[s.segB, t.budget === i && s.on]} onPress={() => up({ budget: i })}>
            <Text style={s.segT}>{tx(j, ko)}</Text>
          </Pressable>
        ))}
      </View>
    </Card>,
    <View key="nt" style={s.note}>
      <Ionicons name="information-circle-outline" size={20} color="#7a8794" />
      <Text style={s.noteT}>
        {tx('設定でいつでも変えられます。', '설정에서 언제든 바꿀 수 있어요.')}
      </Text>
    </View>,
  ];
  if (!sc) return cards;
  // 숨긴 질문은 빼고, 관리자에서 정한 순서대로 (앱 기본 순서가 자리 기준이에요: 이동·예산·안내 줄은 제자리)
  const KEY: Record<string, string> = { who: 'who', expect: 'ex', likes: 'lk', pace: 'pc', avoid: 'fd' };
  const ordered = sc.groups.filter((g) => g.builtin && KEY[g.id]).map((g) => KEY[g.id]);
  const slots = cards.map((c, i) => (ordered.includes(String(c.key)) ? i : -1)).filter((i) => i >= 0);
  const byKey = new Map(cards.map((c) => [String(c.key), c]));
  const out = [...cards];
  ordered.forEach((k, n) => {
    if (slots[n] !== undefined) out[slots[n]] = byKey.get(k)!;
  });
  const hiddenKeys = sc.groups.filter((g) => g.builtin && g.hidden && KEY[g.id]).map((g) => KEY[g.id]);
  return out.filter((c) => !hiddenKeys.includes(String(c.key)));
}

/** 설정 화면용: 카드 4장을 그대로 세로로 */
export function TasteForm({ t, set }: { t: Taste; set: (t: Taste) => void }) {
  const { tx, lang } = useI18n();
  const sc = useServerChoices();
  return (
    <View style={{ gap: 12, padding: 16 }}>
      {tasteCards(t, set, tx, lang === 'ja', sc, lang)}
      {sc ? visibleGroups(sc, lang).map((g) => <ServerGroupCard key={g.id} g={g} sc={sc} t={t} set={set} lang={lang} />) : null}
    </View>
  );
}

const s = StyleSheet.create({
  mvIc: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  fc: {
    backgroundColor: '#fff',
    borderRadius: 22,
    boxShadow: '0 2px 12px rgba(16,47,90,0.07)',
    paddingBottom: 14,
    gap: 10,
  },
  fh: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 46, marginTop: 4 },
  ic: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fdeee9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fhT: { flex: 1, fontSize: 16, fontWeight: '900', color: NAVY },
  fhSmall: { fontSize: 11.5, fontWeight: '700', color: '#5b6876' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingHorizontal: 12 },
  lk: {
    flexGrow: 1,
    flexBasis: '45%',
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1.5,
    borderColor: '#eef0f3',
    borderRadius: 14,
    paddingHorizontal: 8,
    backgroundColor: '#fff',
  },
  on: { borderColor: CORAL, backgroundColor: '#fff4f1', boxShadow: `inset 0 0 0 1px ${CORAL}` },
  li: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 8, overflow: 'hidden' },
  lkT: { flex: 1, fontSize: 13, fontWeight: '800', color: NAVY, letterSpacing: -0.3 },
  seg: { flexDirection: 'row', gap: 7, paddingHorizontal: 12 },
  segB: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#eef0f3',
    borderRadius: 14,
    backgroundColor: '#fff',
  },
  who: { paddingVertical: 9, gap: 5 },
  whoIc: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  segT: { fontSize: 13.5, fontWeight: '900', color: NAVY },
  segS: { fontSize: 12, fontWeight: '700', color: '#7a8794' },
  ngB: {
    flexGrow: 1,
    flexBasis: '45%',
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: '#eef0f3',
    borderRadius: 14,
    paddingHorizontal: 10,
    backgroundColor: '#fff',
  },
  ngT: { fontSize: 14, fontWeight: '800', color: '#5b6876' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 6, marginTop: 4 },
  noteT: { flex: 1, fontSize: 11.5, color: '#5b6876', letterSpacing: -0.2 },
});
