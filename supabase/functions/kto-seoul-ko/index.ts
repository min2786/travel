// 서울 장소의 한국어 상세 자동 수집. 10분마다 pg_cron 이 불러요 (부르는 쪽은 admin_secret 'kto_cron' 열쇠가 있어야 해요).
//   1) 앱에 있는 장소 중 영업시간이 빈 곳의 운영 정보 → 2) 남는 몫으로 아직 없는 곳의 소개 글. 하루 800건까지
// 하루 몫은 자정 뒤 두 시간쯤이면 다 써요. 그 뒤에는 자료를 읽지 않고 바로 끝내요.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const SVC = 'KorService2';
const CAP = 800;
const RUN_CALLS = 70;
const RUN_MS = 110_000;
const ORDER = ['food', 'sight', 'culture', 'shop'];
const HOURS_REGIONS = ['seoul', 'daegu', 'busan', 'gyeongju', 'gyeonggi', 'jeju']; // 운영 정보는 이 순서로
const HOURS_ORDER = ['sight', 'culture', 'food', 'shop']; // 운영 정보는 명소부터
// 한국인이 많이 간다는 근거가 있는데 영업시간이 빈 부산·대구·경주 식당 89곳(번호 88개). 이곳부터 물어요 (2026-12-25)
const FIRST = new Set([
  '2838889', '4002891', '132836', '134082', '134351', '2626043', '2775556', '2778507', '2785277', '2788399', '2836431', '2841524',
  '2845123', '2852602', '2853231', '2858936', '2867215', '2869439', '2869491', '2869875', '2870277', '2870354', '2870800', '2872474',
  '2875364', '2891868', '2904891', '2911229', '3543105', '3578832', '3588134', '850847', '2512488', '2752976', '2786742', '2841018',
  '2867598', '2868912', '3588185', '4071258', '4164733', '850880', '2736725', '2778496', '1757164', '2745688', '2751259', '2756560',
  '2766489', '2766763', '2766887', '2771797', '2778413', '2811326', '2831940', '2831991', '2832004', '2840362', '2841769', '2846307',
  '2850555', '2850597', '2866237', '2866254', '2866610', '2818725', '2841624', '2842760', '2846252', '2850037', '2850437', '2850636',
  '635695', '859530', '2773381', '2778485', '2840246', '2876501', '2876577', '2867517', '2845011', '851009', '133997', '2867734',
  '850093', '135101', '2838907', '2858292',
]);
// 일본인·대만인 핵심 구(추정): 성동 마포 용산 중 강남 종로 송파. 보조: 동대문
const CORE = ['200', '440', '170', '140', '680', '110', '710'];
const AUX = ['230'];
const IDLE = '오늘은 더 받을 것이 없어요';
const tier = (g: string) => (CORE.includes(g) ? 0 : AUX.includes(g) ? 1 : 2);

function plain(s: unknown): string | null {
  if (s == null) return null;
  const t = String(s).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return t || null;
}
const TYPE_ID: Record<string, string> = { sight: '12', culture: '14', food: '39', shop: '38' };
const INTRO_KEYS = /time|rest|fee|menu|parking|infocenter|age|reservation|chk|scale|spend/i;
function pickIntro(it: any) {
  const o: Record<string, string> = {};
  for (const [k, v] of Object.entries(it ?? {})) {
    if (k === 'contentid' || k === 'contenttypeid' || !INTRO_KEYS.test(k)) continue;
    const p = plain(v);
    if (p) o[k] = p;
  }
  return o; // 값이 없어도 {} 로 남겨서 같은 곳을 다시 묻지 않아요
}
async function all(q: (from: number) => any) {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q(from);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('POST only', { status: 405 });
  const { data: sec } = await db.from('admin_secret').select('k,v').in('k', ['kto_cron', 'kto_key']);
  const S = Object.fromEntries((sec ?? []).map((r: any) => [r.k, r.v]));
  if (!S.kto_cron || req.headers.get('x-kto-token') !== S.kto_cron) return new Response('forbidden', { status: 403 });
  let KEY = String(S.kto_key ?? '').trim();
  if (!KEY) return Response.json({ ok: false, reason: 'no_key' });
  if (/%[0-9A-Fa-f]{2}/.test(KEY)) KEY = decodeURIComponent(KEY);
  // 오늘 몫을 다 썼거나 받을 것이 없으면 여기서 끝내요. 전에는 이 확인이 없어서 하루 144번 모두 목록·상세·장소를 통째로 읽었어요 (전송량 한도 초과, 2026-12-25)
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const { data: used } = await db.from('kto_usage').select('calls').eq('day', day).eq('service', SVC).maybeSingle();
  if ((used?.calls ?? 0) >= CAP) return Response.json({ ok: true, calls: 0, stop: '오늘 한도를 다 썼어요' });
  const { data: idle } = await db.from('kto_log').select('id').eq('city', 'seoul').eq('msg', IDLE).gte('at', `${day}T00:00:00+09:00`).limit(1);
  if (idle?.length) return Response.json({ ok: true, calls: 0, stop: IDLE });
  const { data: locked } = await db.rpc('kto_try_lock', { p_sec: 150 });
  if (!locked) return Response.json({ ok: false, reason: 'busy' });
  const started = Date.now();
  let calls = 0, saved = 0, hours = 0, stop = '';
  // 관광공사에 한 번 물어요. 멈춰야 하면 stop 을 채우고 null
  const ask = async (op: string, extra: Record<string, string>) => {
    if (calls >= RUN_CALLS || Date.now() - started > RUN_MS) { stop = '이번 차례 몫을 다 썼어요'; return null; }
    const { data: ok } = await db.rpc('kto_use', { p_service: SVC, p_cap: CAP });
    if (!ok) { stop = '오늘 한도를 다 썼어요'; return null; }
    calls++;
    const q = new URLSearchParams({ serviceKey: KEY, MobileOS: 'ETC', MobileApp: 'michikusa', _type: 'json', ...extra });
    let j: any;
    try {
      const r = await fetch(`https://apis.data.go.kr/B551011/${SVC}/${op}?` + q, { signal: AbortSignal.timeout(20000) });
      j = JSON.parse(await r.text());
    } catch (_e) { stop = '응답 오류로 멈췄어요'; return null; }
    const code = j?.response?.header?.resultCode;
    if (code !== '0000') { stop = `오류 ${code ?? '응답 형식'}`; return null; }
    const raw = j?.response?.body?.items?.item;
    return (Array.isArray(raw) ? raw[0] : raw) ?? {};
  };
  try {
    const list = await all((f) => db.from('kto_list').select('content_id,type,gu:item->>lDongSignguCd,modified:item->>modifiedtime,tel:item->>tel').eq('city', 'seoul').eq('lang', 'ko').order('content_id').range(f, f + 999));
    const dg = await all((f) => db.from('kto_list').select('content_id,type').in('city', HOURS_REGIONS.slice(1)).eq('lang', 'ko').order('content_id').range(f, f + 999));
    // 1) 앱에 있는 장소 중 영업시간이 빈 곳의 운영 정보
    const typeOf = new Map([...dg, ...list].map((r: any) => [r.content_id, r.type]));
    const got = await all((f) => db.from('kto_detail').select('content_id,intro:data->intro,nocommon:data->nocommon').eq('lang', 'ko').order('content_id').range(f, f + 999));
    const introOf = new Map(got.map((r: any) => [r.content_id, r.intro]));
    const noCommon = new Set(got.filter((r: any) => r.nocommon).map((r: any) => r.content_id)); // 운영 정보만 먼저 받은 곳
    const spots = await all((f) => db.from('places').select('id,region,kid:detail->src->kto->>ko,hours:detail->info->hours,chk:detail->src->hours->check,hidden:detail->hidden,plan:detail->plan,minor:detail->minor').in('region', HOURS_REGIONS).not('detail->src->kto->>ko', 'is', null).order('id').range(f, f + 999));
    const regionOf = new Map(spots.map((p: any) => [p.kid, HOURS_REGIONS.indexOf(p.region)]));
    // 추천 일정에 나오는 곳부터 (2026-12-26). plan=false 나 minor=true 면 추천에 안 나와요. 경기·제주는 추천에 나오는 곳만 여기서 받고 나머지는 kto-collect 가 받아요
    const inPlan = new Set(spots.filter((p: any) => p.plan !== false && p.minor !== true).map((p: any) => p.kid));
    // 다른 곳에서 찾은 시간이라 관광공사 원본과 대조할 경주 식당·명소는 시간이 있어도 물어요. 맨 먼저 (2026-12-27)
    const check = new Set(spots.filter((p: any) => p.region === 'gyeongju' && p.hours && p.chk).map((p: any) => p.kid));
    const need = [...new Set(spots.filter((p: any) => (inPlan.has(p.kid) || !['gyeonggi', 'jeju'].includes(p.region)) && (!p.hours || check.has(p.kid)) && p.hidden !== true && introOf.get(p.kid) == null && TYPE_ID[typeOf.get(p.kid) ?? '']).map((p: any) => p.kid as string))]
      .sort((x, y) => (Number(check.has(y)) - Number(check.has(x))) || (Number(inPlan.has(y)) - Number(inPlan.has(x))) || (Number(FIRST.has(y)) - Number(FIRST.has(x))) || (regionOf.get(x)! - regionOf.get(y)!) || HOURS_ORDER.indexOf(typeOf.get(x)!) - HOURS_ORDER.indexOf(typeOf.get(y)!));
    for (const id of need) {
      const c = await ask('detailIntro2', { contentId: id, contentTypeId: TYPE_ID[typeOf.get(id)!] });
      if (!c) break;
      const { data: row, error: e1 } = await db.from('kto_detail').select('data').eq('lang', 'ko').eq('content_id', id).maybeSingle();
      if (e1) { stop = '읽기 실패: ' + e1.message; break; }
      const { error } = row
        ? await db.from('kto_detail').update({ data: { ...row.data, intro: pickIntro(c) } }).eq('lang', 'ko').eq('content_id', id)
        : await db.from('kto_detail').insert({ lang: 'ko', content_id: id, modified: '', data: { overview: null, homepage: null, tel: null, intro: pickIntro(c), nocommon: true }, fetched_at: new Date().toISOString() });
      if (error) { stop = '저장 실패: ' + error.message; break; }
      hours++;
    }
    if (hours) await db.from('kto_log').insert({ city: 'seoul', msg: `운영 정보 ${hours}건 받음 (남은 ${need.length - hours})`, calls });
    // 2) 남는 몫으로 아직 상세가 없는 곳의 소개 글
    const todo = stop ? [] : list.filter((r: any) => !introOf.has(r.content_id) || noCommon.has(r.content_id)).sort((a: any, b: any) => (tier(a.gu ?? '') - tier(b.gu ?? '')) || (ORDER.indexOf(a.type) - ORDER.indexOf(b.type)));
    for (const it of todo) {
      const c = await ask('detailCommon2', { contentId: it.content_id });
      if (!c) break;
      const data = { overview: plain(c.overview), homepage: plain(c.homepage), tel: plain(c.tel ?? it.tel), intro: introOf.get(it.content_id) ?? null };
      const { error } = await db.from('kto_detail').upsert({ lang: 'ko', content_id: it.content_id, modified: String(it.modified ?? ''), data, fetched_at: new Date().toISOString() });
      if (error) { stop = '저장 실패: ' + error.message; break; }
      saved++;
    }
    if (saved) await db.from('kto_log').insert({ city: 'seoul', msg: `한국어 상세 ${saved}건 받음 (남은 ${todo.length - saved})`, calls });
    if (!stop && !calls && !need.length && !todo.length) await db.from('kto_log').insert({ city: 'seoul', msg: IDLE, calls: 0 });
  } catch (e) {
    stop = (e as Error).message;
  } finally {
    await db.rpc('kto_unlock');
  }
  return Response.json({ ok: true, calls, hours, saved, stop: stop || null });
});
