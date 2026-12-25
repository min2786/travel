/* 정보 모듈 (민 2026-12-25): 교통 · 가게 · 상점처럼 점수가 아니라 사실인 자료를 한곳에서 보고, 저절로 또는 눌러서 새로 받아요.
   교통정보는 버전으로 관리해요 (지금 앱에 든 것 ↔ 새로 받은 것). 장소는 데이터 탭에서 고치면 바로 앱에 들어가서 버전이 없어요.
   이 파일은 로그인 없이도 주소로 열려요. 회사 안에서만 보는 숫자를 적지 않아요. */
const INFO={s:null,k:null,err:'',busy:false,msg:null,all:false};
const INF_R={same:['approved','그대로예요'],applied:['approved','바로 넣었어요'],new:['pending','확인을 기다려요'],fail:['rejected','못 받았어요']};
const infNow=()=>MD.s?.info?.now||MP.DEFAULT_TRANSPORT;
const infKey=r=>`${r.code||r.from}>${r.to}:${r.by}`;
const INF_A={ICN:'인천공항',GMP:'김포공항',PUS:'김해공항',TAE:'대구공항'};
const infName=r=>`${r.code?INF_A[r.code]:MP.STOPS[r.from]?.name||r.from} → ${MP.STOPS[r.to]?.name||r.to}`;
/* 서버의 isAuto 와 같은 규칙: 시간표가 있는 길만 저절로 받아요 */
const infAuto=r=>!r.code||r.code==='PUS'&&r.by==='bus';
const infDay=s=>s?`${+s.slice(5,7)}월 ${+s.slice(8,10)}일`:'-';
const infAge=s=>Math.floor((Date.now()+9*36e5-Date.parse(s))/864e5);
/* 다음에 저절로 받을 때: 매주 월요일 새벽, 매달은 네 번에 한 번 */
function infNext(){
  const e=INFO.s?.settings.every;if(!e||e==='off')return '꺼짐';
  const good=INFO.s.checks.find(c=>c.result!=='fail'),from=Math.max(Date.now(),good?Date.parse(good.at)+(e==='week'?6:27)*864e5:0),d=new Date(from+9*36e5);
  d.setUTCHours(4,20,0,0);while(d.getUTCDay()!==1||d.getTime()-9*36e5<from)d.setUTCDate(d.getUTCDate()+1);
  return `${d.getUTCMonth()+1}월 ${d.getUTCDate()}일`;
}
function infTraffic(){
  const p=MD.w.info,now=infNow(),S=MD.s?.info,set=INFO.s?.settings||{every:'week',apply:'small'},ck=INFO.s?.checks||[],last=ck[0],old=infAge(now.asOf);
  const m=new Map([...now.hops,...now.air].map(r=>[infKey(r),r]));
  const diff=[...p.hops,...p.air].filter(r=>m.get(infKey(r))?.total!==r.total),wait=S?.latest>(S?.live||0);
  const row=(r,a)=>{const o=m.get(infKey(r)),d=r.total-(o?.total??r.total);
    return `<tr class="${d?'inf-ch':''}"><td data-label="길"><b>${esc(infName(r))}</b> ${infAuto(r)?'':'<span class="chip">직접 고침</span>'}</td><td data-label="타는 시간" class="num">${r.ride}분</td><td data-label="하루 편수" class="num">${r.runs?`${r.runs}번`:'-'}</td><td data-label="지금 앱" class="num">${o?.total??'-'}분</td><td data-label="새 값"><span class="inf-n"><input type="number" min="5" max="600" data-inf="${a}" value="${r.total}" aria-label="${esc(infName(r))} 걸리는 시간">분</span></td><td data-label="차이" class="num">${d?`<b class="${d>0?'inf-up':'inf-dn'}">${d>0?'+':'−'}${Math.abs(d)}분</b>`:'같아요'}</td></tr>`};
  const G=[['기차','train','hops'],['시외버스','bus','hops'],['공항에서 가는 길','','air']];
  const tb=G.map(([t,by,k])=>{const l=p[k].map((r,i)=>[r,i]).filter(([r])=>!by||r.by===by),n=l.filter(([r])=>m.get(infKey(r))?.total!==r.total).length;
    return `<tbody><tr class="inf-g"><th colspan="6" scope="rowgroup">${t} ${l.length}곳${n?`, 바뀐 곳 ${n}`:''}</th></tr>${l.map(([r,i])=>row(r,`${k}|${i}`)).join('')}</tbody>`}).join('');
  const opt=(o,v)=>o.map(([k,l])=>`<option value="${k}" ${k===v?'selected':''}>${l}</option>`).join('');
  return `<div class="band"><div class="kpi"><div class="n">${infDay(now.asOf)}</div><div class="l">앱에 든 시간표 ${S?.live?`v${S.live}`:'(엔진 기본값)'}</div><div class="d">${old>35?`<span style="color:var(--bad)">${old}일 지났어요</span>`:old<=0?'오늘 시간표예요':`${old}일 전 시간표예요`}</div></div>
    <div class="kpi"><div class="n">${wait||diff.length?infDay(p.asOf):'없음'}</div><div class="l">기다리는 새 시간표 ${wait?`v${S.latest}`:''}</div><div class="d">${diff.length?`<b>${diff.length}곳</b>이 달라요`:'지금 앱과 같아요'}</div></div>
    <div class="kpi"><div class="n">${last?infDay(new Date(Date.parse(last.at)+9*36e5).toISOString()):'-'}</div><div class="l">마지막으로 확인한 날</div><div class="d">${last?`<span class="chip ${INF_R[last.result][0]}">${INF_R[last.result][1]}</span>`:'아직 받아 본 적이 없어요'}</div></div>
    <div class="kpi"><div class="n">${infNext()}</div><div class="l">다음 자동 확인</div><div class="d">${set.every==='off'?'지금 받아오기는 쓸 수 있어요':set.every==='week'?'매주 월요일 새벽에 받아요':'한 달에 한 번, 월요일 새벽에 받아요'}</div></div></div>
  <div class="pan"><h2>교통정보</h2><p class="sub">역이나 터미널에 도착해서 기다리고, 타고, 내릴 때까지 걸리는 시간이에요. 역까지 가는 시간은 숙소 위치를 보고 엔진이 더해요.</p>
   <div class="row inf-set"><button class="btn p" data-infb="sync" ${INFO.busy||!INFO.s?'disabled':''}>${INFO.busy?'시간표를 받는 중':'지금 받아오기'}</button>
    <label class="fld"><span>자동으로 받기</span><select data-infs="every" ${INFO.s?'':'disabled'}>${opt([['week','매주'],['month','한 달에 한 번'],['off','끄기']],set.every)}</select></label>
    <label class="fld"><span>시간이 바뀌었을 때</span><select data-infs="apply" ${INFO.s?'':'disabled'}>${opt([['small','조금 바뀌면 바로 앱에 넣기'],['ask','늘 내가 보고 넣기']],set.apply)}</select></label></div>
   <p class="hint">${set.apply==='small'?'모든 길이 20분 안으로 바뀌었을 때만 바로 넣어요. 더 크게 바뀌었거나 못 받은 길이 있으면 새 버전으로 두고 기다려요.':'새 버전만 만들어 두고, 업데이트를 누를 때까지 앱은 그대로예요.'}</p>
   ${INFO.msg?`<div class="msg ${INFO.msg.e?'err':'ok'}" role="status">${esc(INFO.msg.t)}</div>`:'<div class="msg" role="status"></div>'}
   ${last?.result==='fail'||last?.fails.length?`<div class="inf-f"><b>못 받은 길 ${last.fails.length}곳</b><ul>${[...new Set(last.fails.map(f=>f.why))].map(w=>`<li>${esc(w)}: ${esc(last.fails.filter(f=>f.why===w).map(f=>f.name).slice(0,4).join(', '))}${last.fails.filter(f=>f.why===w).length>4?' 외':''}</li>`).join('')}</ul></div>`:''}
   <div class="tw"><table class="inf-t"><thead><tr><th>길</th><th>타는 시간</th><th>하루 편수</th><th>지금 앱</th><th>새 값</th><th>차이</th></tr></thead>${tb}</table></div>
   ${ck.length?`<details class="md-h" ${INFO.log?'open':''} data-infl><summary>받은 기록 ${ck.length}번</summary><div class="tw"><table><thead><tr><th>때</th><th>누가</th><th>결과</th><th>바뀐 것</th></tr></thead><tbody>${ck.map(c=>`<tr><td data-label="때">${fmtD(c.at)}</td><td data-label="누가">${modWho(c.by)}</td><td data-label="결과"><span class="chip ${INF_R[c.result][0]}">${INF_R[c.result][1]}</span>${c.version?` v${c.version}`:''}</td><td data-label="바뀐 것">${c.diff.length?c.diff.slice(0,3).map(x=>`${esc(x.name)} ${x.before}분 → ${x.after}분`).join('<br>')+(c.diff.length>3?`<br>외 ${c.diff.length-3}곳`:''):c.fails.length?esc(c.fails[0].why):'-'}</td></tr>`).join('')}</tbody></table></div></details>`:''}</div>`;
}
/* 도시 안에서 택시로 다니는 시간: 기본 + 거리 × 1km당 × 그 시각에 막히는 정도 (엔진의 movesOf 와 같은 식) */
const INF_D=['평일','금요일','토요일','일요일'];
function infCity(){
  const p=MD.w.info,L=p.local;if(!L)return '';const now=infNow().local||{},KM=5,min=(m,b)=>Math.round(m.taxi[0]+KM*m.taxi[1]*b);
  return `<div class="pan"><h2>도시 안에서 택시로 다니는 시간</h2><p class="sub">잡아서 타고 내릴 때까지예요. 거리에 요일과 시간대마다 막히는 정도를 곱해요. 오른쪽 두 칸은 직선으로 ${KM}km 갈 때예요.</p>
   <div class="tw"><table class="inf-t"><thead><tr><th>도시</th><th>기본</th><th>1km마다</th><th>가장 빠를 때</th><th>가장 막힐 때</th></tr></thead><tbody>${[...new Set([...MC_C.filter(c=>L[c]),...Object.keys(L)])].map(c=>{
     const m=L[c],all=(m.busy||[]).flatMap((r,k)=>r.map((b,i)=>({b,k,h:9+i}))),lo=all.length&&all.reduce((a,x)=>x.b<a.b?x:a),hi=all.length&&all.reduce((a,x)=>x.b>a.b?x:a),ch=now[c]?.taxi.some((v,i)=>v!==m.taxi[i]);
     const f=(i,s,l)=>`<td data-label="${l}"><span class="inf-n"><input type="number" step="${s}" data-inft="${c}|${i}" value="${m.taxi[i]}" aria-label="${CITY[c]} 택시 ${l}">분</span></td>`,g=x=>`<span>${min(m,x?x.b:1)}분<small>${x?`${INF_D[x.k]} ${x.h}시`:'하루 내내 같게 봐요'}</small></span>`;
     return `<tr class="${ch?'inf-ch':''}"><td data-label="도시"><b>${CITY[c]||c}</b></td>${f(0,1,'기본')}${f(1,.05,'1km마다')}<td data-label="가장 빠를 때" class="num">${g(lo)}</td><td data-label="가장 막힐 때" class="num">${g(hi)}</td></tr>`}).join('')}</tbody></table></div>
   <p class="hint">공개된 도로 속도로 맞춘 어림이에요. 실제 택시 기록과 견준 값은 아니에요.${L.busan?.busy?.[3].every(x=>x===1)?' 부산 일요일은 자료가 없어서 하루 내내 같게 봐요.':''}</p></div>`;
}
/* 지하철과 버스. 예는 엔진이 실제로 쓰는 계산을 그대로 불러요 (평일 낮) */
const INF_EX={seoul:['명동','강남역',[126.985,37.561],[127.0276,37.4979]],busan:['해운대역','부산역',[129.1586,35.1637],[129.0415,35.1151]],daegu:['동대구역','동성로',[128.6286,35.8794],[128.594,35.869]],gyeongju:['황리단길','불국사',[129.2095,35.8375],[129.3320,35.7901]]};
function infTransit(){
  const p=MD.w.info,L=p.local;if(!L||!Object.values(L).some(m=>m.bus))return '';const now=infNow().local||{},R=MP.railInfo(),cfg=MP.mergeConfig(MP.DEFAULT_CONFIG,{}),HOW={subway:'지하철',bus:'버스',walk:'걷기'};
  return `<div class="pan"><h2>도시 안에서 지하철과 버스로 다니는 시간</h2><p class="sub">가까운 역까지 걷고, 기다리고, 타고, 갈아타는 시간을 모두 더해요. 버스가 5분 넘게 빠르면 버스로, 가까우면 걷기로 봐요. 역 사이 시간표는 ${infDay(R.date)}에 받은 자료로 계산했어요.</p>
   <div class="tw"><table class="inf-t"><thead><tr><th>도시</th><th>지하철</th><th>버스 기본</th><th>버스 1km마다</th><th>예 (평일 낮)</th></tr></thead><tbody>${MC_C.filter(c=>L[c]?.bus).map(c=>{
     const m=L[c],ch=now[c]?.bus?.some((v,i)=>v!==m.bus[i]),x=INF_EX[c],g=x&&MP.legBetween(cfg,x[2],x[3],'transit',MP.movesOf(p,c,0),660);
     const f=(i,s,l)=>`<td data-label="${l}"><span class="inf-n"><input type="number" step="${s}" data-infu="${c}|${i}" value="${m.bus[i]}" aria-label="${CITY[c]} ${l}">분</span></td>`;
     return `<tr class="${ch?'inf-ch':''}"><td data-label="도시"><b>${CITY[c]}</b></td><td data-label="지하철">${R.stations[c]?`역 ${R.stations[c]}곳`:'없어요'}</td>${f(0,.5,'버스 기본')}${f(1,.05,'버스 1km마다')}<td data-label="예 (평일 낮)">${g?`<span>${g.minutes}분<small>${x[0]}에서 ${x[1]}, ${HOW[g.mode]}</small></span>`:'-'}</td></tr>`}).join('')}</tbody></table></div>
   <p class="hint">열차 시각표와 버스 운행 시간으로 계산한 어림이에요. 실제로 걸린 시간과 견준 값은 아니에요. 경주 버스와 산 위의 명소는 덜 정확해요. 대구와 부산김해경전철의 역 위치는 © OpenStreetMap 기여자 자료예요.</p></div>`;
}
const INF_K=[['must','볼거리'],['eat','식당'],['cafe','카페'],['shop','상점']];
function infPlaces(){
  const K=INFO.k,at=INFO.at||{},pct=(a,b)=>b?Math.round(a/b*100):0;
  const cell=(c,k,l)=>{const a=(MPS.by[c]||[]).filter(p=>p.kind===k),h=a.filter(p=>!p.info?.hours).length;return `<td data-label="${l}" class="num"><b>${a.length.toLocaleString()}</b><small class="${pct(h,a.length)>=20?'inf-up':''}">${h?`시간 모름 ${pct(h,a.length)}%`:'시간 다 알아요'}</small></td>`};
  const src=(K?.sources||[]).filter(s=>Object.values(s.cities||{}).some(x=>x.inserted)).sort((a,b)=>String(b.updated_at).localeCompare(a.updated_at)),show=INFO.all?src:src.slice(0,8);
  const sum=s=>Object.values(s.cities).reduce((n,x)=>n+(x.inserted||0),0);
  return `<div class="pan"><div class="adbar"><h2 style="margin:0">상점과 가게</h2><span class="sp"></span><button class="btn g s" data-g="data">장소 고치러 가기</button></div><p class="sub">엔진이 일정에 쓰는 장소예요. 장소는 고치면 5분 안에 앱에 들어가서 버전이 따로 없어요. 누가 무엇을 고쳤는지는 데이터 탭의 수정 기록에 남아요.</p>
   <div class="tw"><table class="inf-t"><thead><tr><th>도시</th>${INF_K.map(x=>`<th>${x[1]}</th>`).join('')}<th>앱에 보이는 곳</th><th>마지막으로 바뀐 때</th></tr></thead><tbody>${MC_C.map(c=>`<tr><td data-label="도시"><b>${CITY[c]}</b></td>${INF_K.map(([k,l])=>cell(c,k,l)).join('')}<td data-label="앱에 보이는 곳" class="num">${K?.app_total?.[c]?.toLocaleString()??'-'}</td><td data-label="마지막으로 바뀐 때">${at[c]?fmtD(at[c]):'-'}</td></tr>`).join('')}</tbody></table></div>
   ${src.length?`<h3 class="md-t">장소를 가져온 곳 ${src.length}가지</h3><div class="tw"><table class="inf-t"><thead><tr><th>자료</th><th>앱에 든 곳</th><th>마지막으로 받은 날</th></tr></thead><tbody>${show.map(s=>`<tr><td data-label="자료"><b>${esc(s.name)}</b><small>${esc((s.note||'').slice(0,60))}</small></td><td data-label="앱에 든 곳" class="num">${sum(s).toLocaleString()}</td><td data-label="마지막으로 받은 날">${infDay(new Date(Date.parse(s.updated_at)+9*36e5).toISOString())}</td></tr>`).join('')}</tbody></table></div>${src.length>8?`<button class="btn g s" data-infb="all">${INFO.all?'줄여 보기':`모두 보기 (${src.length})`}</button>`:''}`:`<p class="hint">${INFO.kErr?'가져온 곳 목록을 못 불러왔어요.':'가져온 곳 목록을 불러오는 중이에요.'}</p>`}</div>`;
}
/* 넣은 자료와 더 넣을 자료 (2026-12-25 조사). s: on 넣음 · go 바로 넣을 수 있음 · ask 공공데이터포털 활용신청이 먼저 */
const INF_U='https://www.data.go.kr/data/';
const INFO_SRC=[
 ['교통',[
  ['on','도시 사이 열차·시외버스 시간표','도시를 옮기는 날의 도착 시각을 맞춰요',INF_U+'15098552/openapi.do'],
  ['on','공개된 도로 속도','택시 시간을 요일과 시간대마다 다르게 봐요',''],
  ['on','지하철 열차 시각표와 역 자료','거리 어림 대신 역 사이 시간을 써요',INF_U+'15098251/fileData.do'],
  ['go','경주 시내버스 노선별 간격','노선마다 35분에서 100분까지 다른 기다림을 넣어요',INF_U+'15179692/fileData.do'],
  ['ask','부산 지하철 역간 시간·시각표','지금 쓰는 시간표가 바뀌면 저절로 새로 받아요',INF_U+'15158989/openapi.do'],
  ['ask','대구 지하철 시각표','첫차, 막차, 낮 간격을 새 시간표로 맞춰요',INF_U+'15133855/openapi.do'],
  ['ask','서울 지하철 알림','역이 무정차이거나 늦어지면 옆 역이나 다른 노선으로 바꿔요',INF_U+'15144070/openapi.do']]],
 ['공항',[
  ['ask','인천공항 입국장 붐빔','도착하는 날 심사 대기를 시간대에 맞춰 늘리거나 줄여요',INF_U+'15095061/openapi.do'],
  ['ask','인천공항 출국장 붐빔','돌아가는 날 공항에 갈 시각을 붐비는 만큼 앞당겨요',INF_U+'15148225/openapi.do'],
  ['ask','김포·김해·대구공항 걸리는 시간','공항마다 다른 여유 시간을 써요',INF_U+'15158950/openapi.do'],
  ['ask','인천공항 버스','숙소 앞까지 바로 가는 버스와 막차를 알려 줘요',INF_U+'15095045/openapi.do']]],
 ['날짜와 날씨',[
  ['on','공휴일과 대체공휴일','쉬는 날이 공휴일과 겹치는 곳을 맞게 판단해요','https://astro.kasi.re.kr/kor/life/post/calendarData'],
  ['on','해 지는 시각','야경과 전망대에 갈 시각을 도시마다 맞춰요',''],
  ['ask','11일치 날씨 예보','지금은 3일치만 봐요. 비 오는 날에 실내를 먼저 넣어요',INF_U+'15059468/openapi.do'],
  ['ask','태풍·호우·폭염 특보','위험한 날에는 산, 바다, 케이블카를 빼요',INF_U+'15000415/openapi.do'],
  ['go','벚꽃과 단풍이 피는 날','꽃과 단풍 명소를 좋은 날에 넣어요',INF_U+'15150373/fileData.do']]],
 ['상점과 가게',[
  ['on','궁과 박물관의 쉬는 날','쉬는 날에는 일정에 넣지 않아요','https://royal.khs.go.kr/ROYAL/contents/R702000000.do'],
  ['go','서울 식당 인허가','문 닫은 가게를 찾아요','https://data.seoul.go.kr/dataList/OA-16094/S/1/datasetView.do'],
  ['ask','전국 식당 인허가','부산, 대구, 경주에서도 문 닫은 가게를 찾아요',INF_U+'15154916/openapi.do'],
  ['ask','경주 음식점과 카페','경주에서 시간을 모르는 식당을 채워요',INF_U+'15114465/openapi.do'],
  ['ask','관광공사 상세 정보','시간과 쉬는 날을 모르는 볼거리를 채워요',INF_U+'15101578/openapi.do'],
  ['ask','역 물품보관함 빈칸','첫날과 마지막 날 짐 맡길 역을 정해요',INF_U+'15142469/openapi.do']]]];
const INF_S={on:['approved','넣었어요'],go:['pending','바로 넣을 수 있어요'],ask:['','신청이 먼저예요']};
function infCatalog(){
  const all=INFO_SRC.flatMap(g=>g[1]),n=k=>all.filter(x=>x[0]===k).length;
  return `<div class="pan"><h2>자료 목록</h2><p class="sub">넣은 자료 ${n('on')}가지, 바로 넣을 수 있는 자료 ${n('go')}가지, 공공데이터포털에서 활용신청을 먼저 해야 하는 자료 ${n('ask')}가지예요.</p>
   <div class="tw"><table class="inf-t"><thead><tr><th>자료</th><th>일정이 어떻게 달라지나</th><th>상태</th></tr></thead>${INFO_SRC.map(([t,l])=>`<tbody><tr class="inf-g"><th colspan="3" scope="rowgroup">${t}</th></tr>${l.map(([s,name,why,u])=>`<tr><td data-label="자료">${u?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(name)}</a>`:`<b>${esc(name)}</b>`}</td><td data-label="달라지는 것">${esc(why)}</td><td data-label="상태"><span class="chip ${INF_S[s][0]}">${INF_S[s][1]}</span></td></tr>`).join('')}</tbody>`).join('')}</table></div></div>`;
}
const infHtml=()=>MD.w.info?infTraffic()+infTransit()+infCity()+infPlaces()+infCatalog():`<div class="pan"><p class="sub" style="margin:0">교통정보를 못 불러왔어요${MD.err?': '+esc(MD.err):''}</p></div>`;
function infDraw(){
  const e=$('mdinfo');if(!e||tab!=='infomod')return;const a=document.activeElement?.dataset,q=a?.inf?`[data-inf="${a.inf}"]`:a?.inft?`[data-inft="${a.inft}"]`:a?.infu?`[data-infu="${a.infu}"]`:a?.infs?`[data-infs="${a.infs}"]`:a?.infb?`[data-infb="${a.infb}"]`:'';
  e.innerHTML=infHtml();if(q)e.querySelector(q)?.focus({preventScroll:true});
}
async function infoModTab(){
  await mpBoot();if(tab!=='infomod')return;await modLoad();if(tab!=='infomod')return;
  put('infomod','교통, 상점, 가게처럼 사실인 자료를 모아 두고 새로 고쳐요',modTop('info').replace('<section id="mciss"',`<div id="mdinfo">${infHtml()}</div>$&`));
  // 숫자가 많은 자료는 화면을 먼저 보여 주고 뒤에서 채워요
  api('kto_status').then(k=>{INFO.k=k;INFO.kErr=false}).catch(()=>{INFO.kErr=true}).finally(infDraw);
  Promise.all(MC_C.map(c=>fetchAgain(`${SB}/rest/v1/places?select=updated_at&region=eq.${c}&order=updated_at.desc&limit=1`,{headers:{apikey:SBKEY}},true).then(r=>r.json()).then(r=>[c,r[0]?.updated_at]))).then(x=>{INFO.at=Object.fromEntries(x);infDraw()}).catch(()=>{});
  const m=$('main');
  m.onchange=async e=>{const d=e.target.dataset||{};
    if(d.inf){const [k,i]=d.inf.split('|'),r=MD.w.info[k][+i];r.total=Math.max(r.ride,5,Math.min(600,Math.round(+e.target.value||r.total)));modSave('info');infDraw()}
    if(d.inft){const [c,i]=d.inft.split('|'),m=MD.w.info.local[c],v=+e.target.value;if(v)m.taxi[i]=+i?Math.max(.5,Math.min(12,Math.round(v*100)/100)):Math.max(1,Math.min(40,Math.round(v)));modSave('info');infDraw()}
    if(d.infu){const [c,i]=d.infu.split('|'),m=MD.w.info.local[c],v=+e.target.value;if(v)m.bus[i]=+i?Math.max(.5,Math.min(15,Math.round(v*100)/100)):Math.max(1,Math.min(60,Math.round(v*10)/10));modSave('info');infDraw()}
    if(d.infs){const s={...INFO.s.settings,[d.infs]:e.target.value};
      try{await apiRaw('info_set',s,APIM);INFO.s.settings=s;INFO.msg={t:'자동 업데이트 설정을 저장했어요'}}catch(x){INFO.msg={t:x.message,e:1}}infDraw()}};
  m.onclick=async e=>{const b=e.target.closest('[data-infb]')?.dataset.infb;
    if(e.target.closest('[data-infl]>summary'))INFO.log=!INFO.log;
    if(b==='all'){INFO.all=!INFO.all;infDraw()}
    if(b==='sync'&&!INFO.busy){INFO.busy=true;INFO.msg=null;infDraw();
      try{const {check:c}=await apiRaw('info_sync',{},APIM);clearTimeout(MD.tm.info);MD.tm.info=0;await modLoad(true);
        INFO.msg=c.result==='same'?{t:'새 시간표를 확인했어요. 지금 앱과 같아요'}:c.result==='new'?{t:`새 시간표로 v${c.version}를 만들었어요. 아래 차이를 보고 위에서 업데이트를 눌러 주세요`}:c.result==='applied'?{t:`v${c.version}를 앱에 넣었어요`}:{t:'시간표를 못 받았어요. 앱에 든 시간표는 그대로예요',e:1}}
      catch(x){INFO.msg={t:x.message,e:1}}
      INFO.busy=false;modDraw();infDraw();mcSoon(0)}};
}
/* 부족한 점 */
function mcInfoIss(){
  const n=infNow(),S=MD.s?.info,o=[],old=infAge(n.asOf),last=INFO.s?.checks[0],hand=n.air.filter(r=>!infAuto(r));
  if(S?.latest>(S?.live||0))o.push({t:`새 시간표 v${S.latest}가 확인을 기다려요`,c:[],d:'정보 모듈에서 차이를 보고 업데이트를 눌러 주세요.'});
  if(old>35)o.push({t:`앱에 든 시간표가 ${old}일 지났어요`,c:[],d:'지금 받아오기를 눌러 주세요.'});
  if(last?.result==='fail')o.push({t:'마지막 확인에서 시간표를 못 받았어요',c:[],d:(last.fails[0]?.why||'')+'. 앱은 전 시간표를 그대로 써요.'});
  if(INFO.s?.settings.every==='off')o.push({t:'자동 업데이트가 꺼져 있어요',c:[],d:'시간표가 바뀌어도 모르고 지나갈 수 있어요.'});
  for(const [k,l] of INF_K){const p=c=>{const a=(MPS.by[c]||[]).filter(x=>x.kind===k);return a.length?Math.round(a.filter(x=>!x.info?.hours).length/a.length*100):0},cs=MC_C.filter(c=>p(c)>=20);
    if(cs.length)o.push({t:`영업시간을 모르는 ${l}이 많아요`.replace(/(카페|볼거리)이/,'$1가'),c:cs,d:cs.map(c=>`${CITY[c]} ${p(c)}%`).join(' · ')})}
  if(hand.length)o.push({t:`저절로 못 받는 길이 ${hand.length}곳 있어요`,c:[],d:'공항철도, 경전철, 공항버스는 시간표를 주는 곳을 아직 못 붙였어요. 바뀌면 표에서 직접 고쳐 주세요.'});
  return o;
}
