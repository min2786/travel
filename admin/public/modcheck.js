/* 모듈 점검 (민 2026-12-25): 고치면 바로 엔진으로 시험 여행을 다시 짜서 "지금 앱"과 "업데이트하면"을 나란히 보여줘요.
   모듈 탭은 그 모듈만 바꿨을 때, 엔진 탭은 고친 모듈을 모두 넣었을 때예요. 앱에는 업데이트를 눌러야 들어가요. */
const MC={city:'seoul',gen:0,ws:null,q:[],memo:new Map(),jobs:new Map(),n:0,res:{},iss:{},busy:false,err:'',undo:null,tm:0};
const MC_C=['seoul','busan','daegu','gyeongju'];
const MC_H=(name,lat,lng)=>({name,lat,lng,checkIn:900,checkOut:660});
const MC_T={seoul:['ICN',MC_H('명동 숙소',37.5636,126.9838)],busan:['PUS',MC_H('서면 숙소',35.1577,129.0592)],daegu:['TAE',MC_H('동성로 숙소',35.869,128.594)],gyeongju:['PUS',MC_H('경주 숙소',35.8397,129.2119)]};
/* 답 → 추천 꼬리표. 버튼을 누르면 "있으면 좋아요"에 넣어요 */
const MC_FIX={'like:kpop':['celeb'],'like:night':['night'],'like:nature':['nature'],'like:market':['market']};
const mcTrip=(c,{seed,...t})=>{const [ap,h]=MC_T[c];return{seed,days:[[c],[c],[c]],dates:['1.13','1.14','1.15'],fin:{airport:ap,at:665},fout:{airport:ap,at:1140},hotels:[h,h],areas:{},taste:{who:'friends',expect:'sight',likes:['food','sight'],pace:1,avoid:[],move:'transit',picks:[],region:null,...t}}};
/* 정보 모듈: 첫날 다음에 이웃 도시로 옮기는 여행 */
const MC_N={seoul:'busan',busan:'gyeongju',daegu:'busan',gyeongju:'busan'};
const mcMove=(c,to,t)=>{const a=mcTrip(c,t),b=mcTrip(to,t);return {...a,days:[[c],[to],[to]],hotels:[a.hotels[0],b.hotels[0]],fout:b.fout}};
const MC_16=['solo','friends','couple','family'].flatMap(who=>['sight','food','shop','local'].map(expect=>({who,expect})));
const MC_2=[{who:'couple',expect:'sight',likes:['food']},{who:'family',expect:'food',likes:['sight']}];

/* ── 비교할 두 상태: 지금 앱 · 이 모듈을 업데이트했을 때 ── */
function mcState(k){
  const now=x=>MD.s?.[x]?.now||null,live={...modPart(MP.mergeConfig({...(now('engine')||{}),...(now('person')||{})}),'person'),...modPart(MP.mergeConfig(now('engine')||{}),'engine')};
  const o={cfg:live,taste:now('taste'),local:now('local'),ads:now('ads'),transport:now('info')||MP.DEFAULT_TRANSPORT};
  if(k==='person'||k==='all')o.cfg={...o.cfg,...modPart(MPS.cfg,'person')};
  if(k==='engine_only'||k==='all')o.cfg={...o.cfg,...modPart(MPS.cfg,'engine')};
  if(k==='taste'||k==='all')o.taste=MD.w.taste;
  if(k==='local'||k==='all')o.local=MD.w.local;
  if(k==='ads'||k==='all')o.ads=MD.w.ads;
  if(k==='info'||k==='all')o.transport=MD.w.info||o.transport;
  // 시험 여행은 날짜가 정해져 있어서, 켜 둔 광고는 기간과 상관없이 넣어 봐요
  if(o.ads)o.ads={...o.ads,items:o.ads.items.map(x=>({...x,from:'2000-01-01',to:'2099-12-31'}))};
  o.cfg=modCopy(o.cfg);o.taste=o.taste&&modCopy(o.taste);o.local=o.local&&modCopy(o.local);o.transport=modCopy(o.transport);return o;
}
/* 이 여행의 결과에 쓰이는 값만 남겨요. 상관없는 답을 고치면 다시 안 짜도 돼요 */
function mcSlim(cfg,t){
  const {groups,designs,...c}=cfg,K=[`who:${t.who}`,`expect:${t.expect}`,...t.likes.map(l=>'like:'+l),`pace:${t.pace}`,...t.avoid.map(a=>'avoid:'+a),...t.picks],only=o=>Object.fromEntries(K.filter(k=>o?.[k]).map(k=>[k,o[k]]));
  return {...c,cond:only(c.cond),profiles:{regions:c.profiles?.regions||{},choices:only(c.profiles?.choices)}};
}

/* ── 일꾼에게 나눠 주기 ── */
function mcWorkers(){
  if(MC.ws)return;const n=Math.min(6,Math.max(2,(navigator.hardwareConcurrency||4)-2));
  MC.ws=Array.from({length:n},()=>{const w=new Worker('/modworker.js');w.has=new Set();w.job=null;
    const end=(ok,v)=>{const j=w.job;w.job=null;if(j){ok?j.ok(v):(MC.memo.delete(j.key),j.no(new Error(v)))}mcPump()};
    w.onmessage=e=>end(!e.data.err,e.data.err||e.data.r);w.onerror=e=>{e.preventDefault?.();end(false,e.message||'계산하는 파일을 못 불러왔어요')};return w});
}
/* 모듈 메뉴를 나가면 남은 계산을 그만두고 일꾼도 돌려보내요. 끝난 계산은 기억해 둬서 돌아오면 이어서 해요 */
function mcStop(){
  clearTimeout(MC.tm);MC.gen++;MC.busy=false;
  for(const j of [...MC.q,...(MC.ws||[]).map(w=>w.job).filter(Boolean)])MC.memo.delete(j.key);
  MC.q=[];for(const w of MC.ws||[])w.terminate();MC.ws=null;
}
function mcPump(){
  for(const w of MC.ws||[]){if(w.job||!MC.q.length)continue;const j=w.job=MC.q.shift();
    const c=[...new Set(j.d.trip.days.flat())].filter(x=>!w.has.has(x));
    w.postMessage({id:++MC.n,...j.d,places:Object.fromEntries(c.map(x=>[x,MPS.by[x]||[]]))});c.forEach(x=>w.has.add(x))}
}
/* 이 여행의 도시에 있는 K-Pick 만 남겨요. 같은 목록이면 같은 번호를 써서 다시 안 짜요 */
function mcLoc(s,cs){
  const L=s.local;if(!L)return null;const k=cs.join();
  return (s.lc??={})[k]??=(()=>{const v={score:L.score,back:L.back,picks:Object.fromEntries(Object.entries(L.picks).filter(([id])=>cs.some(c=>mcById(c).has(id))))},t=modCanon(v),M=MC.lk??=new Map();if(!M.has(t))M.set(t,M.size+1);return {v,n:M.get(t)}})();
}
function mcOne(s,city,t){
  const {to,...ans}=t,trip=to?mcMove(city,to,ans):mcTrip(city,ans),cfg=mcSlim(s.cfg,trip.taste),ads=s.ads?.on&&s.ads.items.some(x=>!x.off)?s.ads:null,taste=s.taste?.strength&&s.taste.cities?.[city]?{...s.taste,cities:{[city]:s.taste.cities[city]}}:null;
  const loc=mcLoc(s,to?[city,to]:[city]),key=modCanon([city,to||'',trip.seed||'',trip.taste,cfg,taste,ads,s.transport,loc?.n||0]);
  if(!MC.memo.has(key)){if(MC.memo.size>3000)MC.memo.clear();const p=new Promise((ok,no)=>MC.q.push({key,ok,no,d:{trip,cfg,taste,ads,local:loc?.v||null,transport:s.transport}}));p.catch(()=>{});MC.memo.set(key,p)}
  return MC.memo.get(key);
}
const mcMany=(s,c,ts)=>{const p=Promise.all(ts.map(t=>mcOne(s,c,t)));mcPump();return p};

/* ── 재기 ── */
const mcById=c=>(MC.by??={})[c]??=new Map((MPS.by[c]||[]).map(p=>[p.id,p]));
const mcTaste=(c,e)=>{const p=MD.w.taste;return p?.cities?.[c]?p.cities[c].spots.map((s,i)=>[s,(p.cities[c].prob.all[e]||p.cities[c].prob.all.any)[i]]):[]};
/* 여행 16개: 누구와 4가지 × 기대하는 것 4가지 */
async function mcA(s,c){
  const R=await mcMany(s,c,MC_16),by=mcById(c),o={move:0,meal:0,early:0,rows:0,noh:0,cnt:{},fit:0,ads:{},eat:0,pick:0,picks:new Set()},PK=s.local?.picks||{};
  R.forEach((r,i)=>{o.move+=r.move;o.meal+=r.meal;o.early+=r.early;const nm=new Set();
    for(const id of new Set(r.ids)){const p=by.get(id);o.rows++;if(p&&!p.info?.hours)o.noh++;o.cnt[id]=(o.cnt[id]||0)+1;if(p)nm.add(p.name.ko);if(p&&PK[id])o.picks.add(id);
      if(p&&(p.kind==='eat'||p.kind==='cafe')){o.eat++;if(PK[id])o.pick++}}
    for(const id of new Set(r.ads))o.ads[id]=(o.ads[id]||0)+1;
    for(const [sp,v] of mcTaste(c,MC_16[i].expect))if(sp.give.some(g=>nm.has(g)))o.fit+=v});
  o.move/=48;o.fit/=16;o.always=Object.entries(o.cnt).filter(x=>x[1]>=12).sort((a,b)=>b[1]-a[1]).map(([id,n])=>[by.get(id)?.name.ko||id,n]);return o;
}
/* 답이 같은 여행자 6명: 두 사람씩 견줘 겹치는 곳의 비율 */
async function mcSame(s,c){
  const R=(await mcMany(s,c,Array.from({length:6},(_,i)=>({...MC_2[0],seed:'t'+i})))).map(r=>new Set(r.ids));let sum=0,n=0;
  for(let i=0;i<6;i++)for(let j=0;j<i;j++){sum+=[...R[i]].filter(x=>R[j].has(x)).length/Math.max(1,(R[i].size+R[j].size)/2);n++}
  return sum/n*100;
}
/* 정보: 한 도시 여행 8개와 도시를 옮기는 여행 8개 */
async function mcI(s,c){
  const T=MC_16.filter((_,i)=>i%2===0),[a,b]=await Promise.all([mcMany(s,c,T),mcMany(s,c,T.map(t=>({...t,to:MC_N[c]})))]),av=(l,f)=>l.reduce((x,r)=>x+f(r),0)/l.length;
  return {air:av(a,r=>r.air),hop:av(b,r=>r.hop),n:av([...a,...b],r=>r.ids.length/3),meal:[...a,...b].reduce((x,r)=>x+r.meal,0),late:[...a,...b].reduce((x,r)=>x+r.late,0)};
}
const mcE=async(s,c)=>{const [o,same]=await Promise.all([mcA(s,c),mcSame(s,c)]);return {...o,same}};
/* 질문마다 답을 하나씩 바꿔 보고, 같은 일정이 나오는 답끼리 묶어요 */
async function mcB(s,c){
  const G=(s.cfg.groups?.length?s.cfg.groups:MP_BUILTIN()).filter(g=>!g.hidden&&g.id!=='avoid');
  const put=(g,x,b)=>g.builtin&&g.id==='who'?{...b,who:x.id}:g.builtin&&g.id==='expect'?{...b,expect:x.id}:g.builtin&&g.id==='likes'?{...b,likes:[x.id]}:g.builtin&&g.id==='pace'?{...b,pace:+x.id}:{...b,picks:[x.id]};
  return Promise.all(G.map(async g=>{const ch=g.choices.filter(x=>!x.hidden),m=new Map();
    await Promise.all(ch.map(async x=>{const R=await mcMany(s,c,MC_2.map(b=>put(g,x,b))),k=R.map(r=>r.ids.join()).join('|');m.set(x.id,k)}));
    const set={};for(const x of ch)(set[m.get(x.id)]??=[]).push(x);
    return {g,n:ch.length,kinds:Object.keys(set).length,same:Object.values(set).filter(a=>a.length>1)}}));
}

/* ── 부족한 점 ── */
const mcL=(a,n=4)=>a.slice(0,n).join(', ')+(a.length>n?` 외 ${a.length-n}`:'');
function mcPersonIss(B){
  const m=new Map();for(const c of MC_C)for(const q of B[c]||[])for(const a of q.same){const k=q.g.id+':'+a.map(x=>x.id).join();(m.get(k)||m.set(k,{q,a,cs:[]}).get(k)).cs.push(c)}
  return [...m.values()].sort((x,y)=>y.cs.length-x.cs.length||y.a.length-x.a.length).map(({q,a,cs})=>{
    const keys=a.map(x=>mpChKey(q.g,x)),fix=keys.filter(k=>MC_FIX[k]&&!MC_FIX[k].every(t=>MPS.cfg.cond?.[k]?.like?.includes(t))),had=keys.some(k=>MC_FIX[k])&&!fix.length;
    return {t:`${a.map(x=>x.label.ko||x.id).join(', ')} 중 무엇을 골라도 일정이 같아요`,c:cs,d:fix.length?`추천: ${fix.map(k=>`${a[keys.indexOf(k)].label.ko}에 "${MC_FIX[k].map(t=>tgTags().find(x=>x.id===t)?.ko||t).join(', ')}" 꼬리표가 달린 곳을 먼저 넣기`).join(' · ')}`:had?'조건은 넣었지만 이 도시에는 꼬리표가 달린 장소가 모자라요. 장소에 꼬리표를 더 붙여야 해요.':`${q.g.title.ko} 질문에서 답마다 있으면 좋은 것을 다르게 골라 주세요.`,fix}});
}
function mcTasteIss(){
  const p=MD.w.taste;if(!p)return [{t:'취향 자료가 아직 없어요',c:[]}];const no=MC_C.filter(c=>!p.cities[c]),o=[];
  if(!p.strength)o.push({t:'취향 세기가 0이라 점수가 안 들어가요',c:[],d:TASTE_ST?'아래에서 세기를 올려 주세요.':'세기가 0이 아닌 버전으로 되돌려 주세요.'});
  if(no.length)o.push({t:'취향 자료가 없어서 점수가 안 들어가는 도시가 있어요',c:no,d:'그 도시를 여행한 사람들의 자료를 모아야 해요.'});
  for(const [c,x] of Object.entries(p.cities)){const e=x.spots.filter(s=>!s.give.length);if(e.length)o.push({t:'여행자가 많이 가지만 앱에 없는 곳이 있어요',c:[c],d:mcL(e.map(s=>s.name))+'. 장소를 넣어야 점수를 줄 수 있어요.'})}
  return o;
}
function mcAdsIss(A){
  const p=MD.w.ads,o=[];if(!p?.items.length)return o;
  if(!p.on)return [{t:'광고가 꺼져 있어요',c:[],d:'켜면 일정에 얼마나 들어가는지 재 볼 수 있어요.'}];
  for(const x of p.items){if(x.off)continue;const c=MC_C.find(c=>mcById(c).has(x.place));if(!c)o.push({t:`${x.name||x.place}: 일정에 쓰는 장소에 없어요`,c:[]});else if(A[c]&&!A[c].ads[x.place])o.push({t:`${x.name||x.place}: 시험 여행 16개에 한 번도 안 들어가요`,c:[c],d:'세기를 올리거나 다른 장소를 골라 보세요.'})}
  return o;
}
function mcEngineIss(A){
  const o=[],D=MC_C.filter(c=>A[c]),pc=c=>Math.round(A[c].noh/A[c].rows*100);
  const al=D.filter(c=>A[c].always.length);if(al.length)o.push({t:'조건이 달라도 늘 나오는 곳이 있어요',c:al,d:al.map(c=>`${CITY[c]}: ${A[c].always[0][0]} 16개 중 ${A[c].always[0][1]}개`).join(' · ')+'. 꼭 봐야 할 명소라면 괜찮아요.'});
  const nh=D.filter(c=>pc(c)>=10);if(nh.length)o.push({t:'영업시간을 모르는 곳이 일정에 들어가요',c:nh,d:nh.map(c=>`${CITY[c]} ${pc(c)}%`).join(' · ')+'. 자주 나오는 곳부터 영업시간을 채워 주세요.'});
  const ea=D.filter(c=>A[c].early);if(ea.length)o.push({t:'문 열기 전에 도착하는 일정이 있어요',c:ea,d:ea.map(c=>`${CITY[c]} ${A[c].early}번`).join(' · ')});
  const me=D.filter(c=>A[c].meal);if(me.length)o.push({t:'식사를 못 넣은 날이 있어요',c:me,d:me.map(c=>`${CITY[c]} ${A[c].meal}번`).join(' · ')});
  const kd=(c,k)=>MPS.by[c]?.filter(p=>p.kind===k).length||0,sh=MC_C.filter(c=>kd(c,'shop')<20);if(sh.length)o.push({t:'쇼핑할 곳이 적은 도시가 있어요',c:sh,d:sh.map(c=>`${CITY[c]} ${kd(c,'shop')}곳`).join(' · ')});
  const lf=c=>(MPS.by[c]||[]).filter(p=>p.kind==='eat'&&!MP.cannotEat(p,['sea','raw','offal','meat'],MPS.cfg)).length,lw=MC_C.filter(c=>lf(c)<60);if(lw.length)o.push({t:'못 먹는 것이 많은 여행자가 갈 식당이 적어요',c:lw,d:lw.map(c=>`${CITY[c]} ${lf(c)}곳`).join(' · ')+'. 해산물, 날것, 내장, 고기를 모두 고른 경우예요. 두부, 나물, 국수, 빵 같은 식당을 더 넣어 주세요.'});
  const cf=new Set((MPS.by.seoul||[]).filter(p=>p.kind==='cafe'&&p.geo).map(p=>MP.districtAt('seoul',p.geo[1],p.geo[0]))),z=(MP.DISTRICTS.seoul||[]).filter(d=>!cf.has(d.id));if(z.length)o.push({t:'카페가 한 곳도 없는 구가 있어요',c:['seoul'],d:mcL(z.map(d=>d.name.ko),6)});
  return o;
}

/* ── 다시 재기: 보고 있는 도시 먼저, 그다음 나머지 ── */
function mcSoon(ms=250){clearTimeout(MC.tm);MC.busy=true;mcDraw();MC.tm=setTimeout(()=>mcRun().catch(e=>{MC.busy=false;MC.err=e.message;mcDraw()}),ms)}
async function mcRun(){
  const g=++MC.gen;MC.err='';if(!modOf(tab))return;
  await mpBoot();await modLoad();if(g!==MC.gen)return;
  mcWorkers();for(const j of MC.q)MC.memo.delete(j.key);MC.q=[];
  const k=modOf(tab),live=mcState(''),c=MC.city,K=k==='engine'?'all':k,cur=mcState(K),ok=()=>g===MC.gen;if(!k)return;
  const f=k==='person'?mcB:k==='engine'?mcE:k==='info'?mcI:mcA,both=await Promise.all([f(cur,c),f(live,c)]);if(!ok())return;
  MC.res[k]={c,cur:both[0],now:both[1]};MC.busy=false;mcDraw();
  const all=async(s,f,cs=MC_C)=>Object.fromEntries(await Promise.all(cs.map(async x=>[x,await f(s,x)])));
  const jobs={taste:async()=>mcTasteIss(),local:async()=>mcLocalIss(),info:async()=>mcInfoIss(),person:async()=>mcPersonIss(await all(mcState('person'),mcB)),
    ads:async()=>mcAdsIss(MD.w.ads?.on?await all(mcState('ads'),mcA,MC_C.filter(c=>MD.w.ads.items.some(x=>!x.off&&mcById(c).has(x.place)))):{}),
    engine:async()=>{const A=await all(mcState('all'),mcA);if(ok())MC.A=A;return mcEngineIss(A)}};
  for(const m of [k,...Object.keys(jobs).filter(x=>x!==k)]){const r=await jobs[m]();if(!ok())return;MC.iss[m]=r;mcDraw();modDraw()}
}

/* ── 그리기 ── */
const mcNum=(v,d=0)=>v.toLocaleString('ko',{minimumFractionDigits:d,maximumFractionDigits:d});
/* [이름, 단위, 업데이트하면, 지금 앱, 좋은 방향(1 많을수록 · -1 적을수록), 소수 자리] */
function mcTiles(k,r){
  const a=r.cur,b=r.now;
  if(k==='person')return a.map(q=>{const o=b.find(x=>x.g.id===q.g.id);return [q.g.title.ko||q.g.id,` / ${q.n}가지`,q.kinds,o?.kinds??null,1]});
  if(k==='taste')return [['여행자가 많이 가는 곳','곳',a.fit,b.fit,1,1],['늘 나오는 곳','곳',a.always.length,b.always.length,-1],['하루 이동','분',a.move,b.move,-1]];
  if(k==='local')return [['K-Pick에서 먹는 비율','%',a.pick/Math.max(1,a.eat)*100,b.pick/Math.max(1,b.eat)*100,1,0,['늘어나요','줄어들어요']],['일정에 나온 K-Pick','곳',a.picks.size,b.picks.size,1,0,['늘어나요','줄어들어요']],['늘 나오는 곳','곳',a.always.length,b.always.length,-1],['하루 이동','분',a.move,b.move,-1],['식사를 못 넣음','번',a.meal,b.meal,-1]];
  if(k==='ads'){const n=x=>Object.values(x.ads).reduce((s,v)=>s+v,0);return [['광고가 들어간 횟수','번',n(a),n(b),1,0,['늘어나요','줄어들어요']],['하루 이동','분',a.move,b.move,-1],['식사를 못 넣음','번',a.meal,b.meal,-1]]}
  if(k==='info')return [['공항 오가는 시간','분',a.air,b.air,-1,0,['짧아져요','길어져요']],[`${CITY[MC.city]}에서 ${CITY[MC_N[MC.city]]} 가는 시간`,'분',a.hop,b.hop,-1,0,['짧아져요','길어져요']],['하루에 들르는 곳','곳',a.n,b.n,1,1,['늘어나요','줄어들어요']],['식사를 못 넣음','번',a.meal,b.meal,-1],['비행기 시간에 늦음','번',a.late,b.late,-1]];
  return [['여행자가 많이 가는 곳','곳',a.fit,b.fit,1,1],['답이 같을 때 겹침','%',a.same,b.same,-1],['늘 나오는 곳','곳',a.always.length,b.always.length,-1],['하루 이동','분',a.move,b.move,-1],['문 열기 전 도착','번',a.early,b.early,-1],['영업시간 모름','%',a.noh/a.rows*100,b.noh/b.rows*100,-1]];
}
const MC_S={person:'질문마다 답을 바꿨을 때 서로 다른 일정이 몇 가지 나오는지예요.',taste:'이 모듈만 업데이트했을 때 시험 여행 16개의 예상 결과예요.',local:'이 모듈만 업데이트했을 때 시험 여행 16개의 예상 결과예요.',ads:'이 모듈만 업데이트했을 때 시험 여행 16개의 예상 결과예요.',info:'이 모듈만 업데이트했을 때 시험 여행 16개의 예상 결과예요. 반은 한 도시만, 반은 이웃 도시로 옮기는 여행이에요.',engine:'고친 모듈을 모두 업데이트했을 때 시험 여행 16개의 예상 결과예요. 겹침은 답이 같은 여행자 6명으로 재고, 앱이 여행 번호를 보낼 때의 숫자예요. 번호를 안 보내는 지금 앱은 답이 같으면 일정도 같아요.'};
function mcDraw(){
  const bar=$('mcbar');if(!bar)return;$('modtop')?.classList.toggle('run',MC.busy);const k=bar.dataset.k,r=MC.res[k],has=r&&r.c===MC.city,foc=document.activeElement?.dataset?.mcc;
  bar.innerHTML=`<div class="mc-h"><h2>${k==='engine'?'고친 모듈을 모두 합치면':`${MODS[k].n}을 업데이트하면`}</h2><div class="mc-seg" role="group" aria-label="도시">${MC_C.map(c=>`<button data-mcc="${c}" aria-pressed="${c===MC.city}">${CITY[c]}</button>`).join('')}</div><span class="mc-w" role="status">${MC.err?'다시 재지 못했어요: '+esc(MC.err):MC.busy?'다시 재는 중':'다 쟀어요'}</span></div>
   ${has?`<div class="mc-t ${MC.busy?'old':''}">${mcTiles(k,r).map(([n,u,v,o,dir,d,w=['좋아져요','나빠져요']])=>{const A=mcNum(v,d),B=o==null?null:mcNum(o,d),s=B!==null&&A!==B,good=(v-o)*dir>0;return `<div class="${s?good?'up':'dn':''}"><span>${esc(n)}</span><p><b class="num">${A}</b>${u}</p><small>${B===null?'새 질문':s?`지금 앱 ${B}, ${w[good?0:1]}`:'지금 앱과 같아요'}</small></div>`}).join('')}</div>`:`<div class="mc-t"><p class="mc-e">${MC.err?'':'엔진으로 시험 여행을 짜고 있어요'}</p></div>`}`;
  if(foc)bar.querySelector(`[data-mcc="${foc}"]`)?.focus({preventScroll:true});
  const L=$('mciss');if(!L)return;const I=MC.iss[k],row=(x,i)=>`<li><div><b>${esc(x.t)}</b>${x.c.length?`<span class="mc-ct">${x.c.map(c=>CITY[c]).join(', ')}</span>`:''}${x.d?`<p>${esc(x.d)}</p>`:''}</div>${x.fix?.length?`<button class="btn p s" data-mcf="${i}">추천대로 고치기</button>`:''}</li>`;
  const oth=k==='engine'?MOD_IN.map(m=>[m,MC.iss[m]]):[];
  L.innerHTML=`<h2>${k==='engine'?'최종으로 남는 부족한 점':'부족한 점'}${I?` ${I.length}가지`:''}</h2><p class="sub">${MC_S[k]}${k==='person'?' 시험 여행자 2명으로 재요.':''}</p>
   ${MC.undo&&k==='person'?'<div class="mc-u" role="status">추천대로 고쳤어요. 위 숫자가 바뀌었는지 보고, 마음에 들면 새 버전으로 저장해 주세요. <button class="btn g s" data-mcu>되돌리기</button></div>':''}
   ${I?I.length?`<ul class="mc-l">${I.map(row).join('')}</ul>`:'<p class="mc-e">지금은 부족한 점이 없어요.</p>':'<p class="mc-e">네 도시를 살펴보고 있어요</p>'}
   ${oth.length?`<h3 class="md-t">모듈에서 고칠 것</h3><ul class="mc-l">${oth.map(([m,x])=>`<li><div><b>${MODS[m].n}${x?` ${x.length}가지`:''}</b><p>${!x?'살펴보고 있어요':x.length?esc(mcL(x.map(y=>y.t),2)):'부족한 점이 없어요.'}</p></div>${x?.length?`<button class="btn g s" data-g="${MODS[m].tab}">고치러 가기</button>`:''}</li>`).join('')}</ul>${mcCities()}`:''}`;
}
function mcCities(){
  if(!MC.A)return '';const n=(c,k)=>(MPS.by[c]||[]).filter(p=>p.kind===k).length;
  return `<h3 class="md-t">도시별 준비 상태</h3><div class="tw"><table><thead><tr><th>도시</th><th>볼거리</th><th>식당</th><th>카페</th><th>쇼핑</th><th>영업시간 모름</th><th>취향 자료</th></tr></thead><tbody>${MC_C.map(c=>`<tr><td data-label="도시"><b>${CITY[c]}</b></td>${[['must','볼거리'],['eat','식당'],['cafe','카페'],['shop','쇼핑']].map(([k,l])=>`<td data-label="${l}" class="num">${n(c,k)}</td>`).join('')}<td data-label="영업시간 모름" class="num">${Math.round(MC.A[c].noh/MC.A[c].rows*100)}%</td><td data-label="취향 자료">${MD.w.taste?.cities?.[c]?MD.w.taste.cities[c].spots.length+'곳':'없음'}</td></tr>`).join('')}</tbody></table></div>`;
}
const mcTop=k=>{setTimeout(()=>mcSoon(0),0);return `<section id="mcbar" class="mc-bar" data-k="${k}" aria-label="예상 결과"></section><div id="modver">${modPanel(k)}</div><section id="mciss" class="pan"></section>`};
/* 모듈 카드에 붙는 숫자 */
const mcBadge=k=>MC.iss[k]?.length?`<span class="mc-b">부족 ${MC.iss[k].length}</span>`:'';
document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-mcc],[data-mcf],[data-mcu]');if(!b)return;e.stopPropagation();const d=b.dataset;
  if(d.mcc){MC.city=d.mcc;mcSoon(0);return}
  if('mcu' in d){MPS.cfg.cond=MC.undo;MC.undo=null}
  else{const x=MC.iss.person[+d.mcf];MC.undo=modCopy(MPS.cfg.cond||{});const C=MPS.cfg.cond=modCopy(MPS.cfg.cond||{});for(const k of x.fix){const o=(C[k]??={});o.like=[...new Set([...(o.like||[]),...MC_FIX[k]])]}}
  mpSave();if(tab==='person')tgDraw();mcSoon(0);
},true);
