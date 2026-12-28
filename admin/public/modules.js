/* 마스터플랜 모듈 (민 2026-12-25): 개인화 · 취향 · K-Pick · 광고 · 정보 · 엔진을 따로 고치고, 따로 버전을 저장하고, 따로 엔진에 업데이트해요.
   서버는 admin-modules 함수예요. 이 파일은 로그인 없이도 주소로 열려요. 회사 안에서만 보는 숫자를 적지 않아요. */
const MODS={
  person:{tab:'person',n:'개인화 모듈',d:'이 사람은 무엇을 더 좋아하나',i:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'},
  taste:{tab:'strategy',n:'취향 모듈',d:'이런 여행자는 보통 무엇을 좋아하나',i:'<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'},
  local:{tab:'localmod',n:'K-Pick 모듈',d:'한국인이 많이 가는 맛집과 가볼 곳',i:'<path d="M4 10l1.4-5h13.2L20 10a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0A2.7 2.7 0 0 1 4 10zM5.5 13v6.5h13V13M10 19.5v-4h4v4"/>'},
  ads:{tab:'admod',n:'광고 모듈',d:'광고 장소를 일정에 자연스럽게',i:'<path d="M4 10v4h3l7 4V6l-7 4zM17.5 9.5a4 4 0 0 1 0 5"/>'},
  info:{tab:'infomod',n:'정보 모듈',d:'교통, 상점, 가게의 사실 자료',i:'<path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4M8.5 12h7M8.5 16h7"/>'},
  engine:{tab:'masterplan',n:'마스터플랜엔진',d:'점수를 모아 여행 전체를 짜요',i:'<path d="M5 6h9a4 4 0 0 1 0 8H9a3 3 0 0 0 0 6h10"/><circle cx="5" cy="6" r="1.6"/><circle cx="19" cy="20" r="1.6"/>'},
};
const MOD_PERSON=['groups','designs','cond','tags','profiles'];
const ADS0={on:false,perDay:1,perTrip:2,items:[]};
const MD={s:null,err:'',w:{},tm:{},busy:'',msg:null,note:{}};
const modOf=t=>Object.keys(MODS).find(k=>MODS[k].tab===t);
const modCopy=x=>JSON.parse(JSON.stringify(x));
/* 서버는 칸 순서를 바꿔 저장해요. 순서와 상관없이 같은지 봐요 */
const modCanon=x=>Array.isArray(x)?`[${x.map(modCanon).join()}]`:x&&typeof x==='object'?`{${Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+modCanon(x[k])).join()}}`:JSON.stringify(x)??'null';
/* 개인화와 엔진은 화면에서 한 설정(MPS.cfg)으로 시험하고, 저장할 때 나눠요 */
const modPart=(cfg,k)=>Object.fromEntries(Object.entries(cfg).filter(([x])=>MOD_PERSON.includes(x)===(k==='person')));
async function modLoad(fresh){
  if(MD.s&&!fresh)return;
  try{const j=await apiRaw('mod_get',{},APIM,!!fresh);modTake(j)}catch(e){if(e.status===401)throw e;MD.s=null;MD.err=e.message}
}
function modTake(j){
  MD.s=j.modules;MD.err='';if(j.info)INFO.s=j.info;
  for(const k of ['taste','ads'])if(!MD.tm[k])MD.w[k]=MD.s[k].draft?.payload?modCopy(MD.s[k].draft.payload):k==='ads'?modCopy(ADS0):null;
  // 세기 칸이 없는 동안에는, 고치던 내용에 옛 세기가 남아 있어도 앱에 들어간 버전의 세기로 시험하고 저장해요
  if(!TASTE_ST&&MD.w.taste&&MD.s.taste.now)MD.w.taste.strength=MD.s.taste.now.strength;
  // K-Pick 은 고치던 내용이 없으면 앱에 들어간 목록에서 시작해요
  if(!MD.tm.local){const p=MD.s.local?.draft?.payload||MD.s.local?.now;MD.w.local=p?modCopy(p):null}
  // 저장한 교통정보가 없으면 엔진에 들어 있는 값에서 시작해요
  if(!MD.tm.info&&window.MP){const p=MD.s.info?.draft?.payload||MD.s.info?.now||MP.DEFAULT_TRANSPORT;MD.w.info=modCopy(p)}
}
const modWork=k=>['taste','local','ads','info'].includes(k)?MD.w[k]:window.MP&&MPS.ready?modPart(MPS.cfg,k):null;
/* 고친 값을 조금 뒤에 서버 임시본으로 저장해요. 엔진에는 아직 안 들어가요 */
function modSave(k){
  if(!MD.s)return;clearTimeout(MD.tm[k]);
  MD.tm[k]=setTimeout(()=>modPush(k).catch(e=>{MD.msg={k,t:'고친 값을 저장하지 못했어요: '+e.message,e:1};modDraw()}),700);
  modDraw();mcSoon();
}
async function modPush(k){
  clearTimeout(MD.tm[k]);const p=modCopy(modWork(k));
  const j=await apiRaw('mod_draft',{module:k,payload:p},APIM);
  if(modCanon(p)===modCanon(modWork(k)))MD.tm[k]=0;
  const S=MD.s[k];S.draft={...S.draft,payload:p,updated_at:new Date().toISOString()};S.changed=j.changed;
  if(MD.msg?.k===k&&MD.msg.e)MD.msg=null;
  modDraw();
}
const modWaiting=()=>Object.values(MD.tm).some(Boolean);
async function modAct(k,f){
  if(MD.busy)return;MD.busy=k;MD.msg=null;modDraw();
  try{const t=await f();await modLoad(true);MD.msg={k,t}}catch(e){MD.msg={k,t:e.message,e:1}}
  MD.busy='';modDraw();if(k==='info')infDraw();if(k==='local')lcDraw();mcSoon(0);
}
const modWho=x=>esc((x||'').split('@')[0]);
/* 모듈 다섯이 위에서 내려와 큰 엔진 하나로 합쳐지는 그림이에요. 보고 있는 모듈의 선만 색이 켜지고, 엔진 탭에서는 모두 켜져요 */
const MOD_IN=['person','taste','local','ads','info'];
const modVer=(k,S)=>!S?'확인 못 함':S.live?'v'+S.live:['engine','person','info'].includes(k)?'기본값':'없음';
const modUp=(k,S)=>S?.latest&&S.latest>(S.live||0)?`<button class="btn p s" data-mod="apply|${k}|${S.latest}" ${MD.busy?'disabled':''}>v${S.latest} 업데이트</button>`:'';
function modStrip(cur){
  const eng=cur==='engine',on=k=>eng||k===cur?'on':'';
  const card=k=>{const M=MODS[k],S=MD.s?.[k];
    return `<div class="md-c md-${k} ${k===cur?'on':''}"><button class="md-o" data-g="${M.tab}" ${k===cur?'aria-current="page"':''}><span class="md-i"><svg viewBox="0 0 24 24" aria-hidden="true">${M.i}</svg></span><b>${M.n}${mcBadge(k)}</b><span>${M.d}</span></button>
      <div class="md-v"><div><small>앱에 들어간 버전</small><strong>${modVer(k,S)}</strong></div>${modUp(k,S)||(S?`<span class="chip ${S.live?'approved':''}">${S.live?'최신이에요':'새 버전 없음'}</span>`:'')}</div></div>`};
  const line=(xs,c)=>`<svg class="md-j ${c}" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">${[...xs].sort((x,y)=>!!on(x[1])-!!on(y[1])).map(([x,k])=>`<path class="md-${k} ${on(k)}" d="M${x} 0C${x} 26 50 12 50 40"/>`).join('')}</svg>`;
  const E=MODS.engine,S=MD.s?.engine;
  return `<div class="md-s">${MOD_IN.map(card).join('')}</div>${line(MOD_IN.map((k,i)=>[i*20+10,k]),'w5')}${line([[25,cur==='local'?'local':'person'],[50,'info'],[75,cur==='ads'?'ads':'taste']],'w3')}
   <div class="md-e"><button class="md-eo" data-g="${E.tab}" ${eng?'aria-current="page"':''}><span class="md-i"><svg viewBox="0 0 24 24" aria-hidden="true">${E.i}</svg></span><span><b>${E.n}</b><small>모듈 다섯을 합치고 시간, 이동, 영업시간을 맞춰 여행 전체를 짜요</small></span></button>
   <div class="md-ev">${mcBadge('engine')}<span>앱에 들어간 버전 <b>${modVer('engine',S)}</b></span>${modUp('engine',S)}</div></div>`;
}
function modPanel(k){
  const M=MODS[k],S=MD.s?.[k],m=MD.msg?.k===k?`<div class="msg ${MD.msg.e?'err':'ok'}" role="status">${esc(MD.msg.t)}</div>`:'<div class="msg" role="status"></div>';
  if(!S)return `<div class="pan"><h2>${M.n} 버전</h2><p class="sub">버전 정보를 못 불러왔어요${MD.err?`: ${esc(MD.err)}`:''}. 고친 값은 서버에 저장되지 않아요.</p><button class="btn g s" data-mod="retry|${k}">다시 불러오기</button></div>`;
  const wait=!!MD.tm[k],has=!!modWork(k),ch=S.changed||wait||(!S.latest&&has),dis=!has||!ch||MD.busy?'disabled':'';
  const hist=S.releases.map(r=>{const on=r.version===S.live,a=S.applied.find(x=>x.version===r.version);
    return `<tr><td data-label="버전"><b>v${r.version}</b></td><td data-label="저장">${fmtD(r.created_at)} · ${modWho(r.created_by)}</td><td data-label="메모">${esc(r.note||'')}</td><td data-label="앱에 넣은 때">${a?fmtD(a.applied_at):'-'}</td><td style="white-space:nowrap">${on?'<span class="chip approved">지금 앱에 있어요</span>':`<button class="btn g s" data-mod="apply|${k}|${r.version}" ${MD.busy?'disabled':''}>${r.version<(S.live||0)?'이 버전으로 되돌리기':'업데이트'}</button>`} <button class="btn g s" data-mod="load|${k}|${r.version}" ${MD.busy?'disabled':''}>불러와서 고치기</button></td></tr>`}).join('');
  return `<div class="pan"><h2>${M.n} 버전</h2><p class="sub">고친 내용은 새 버전으로 저장한 뒤, 업데이트를 눌러야 앱에 들어가요. 다른 모듈은 그대로예요.</p>
   <div class="md-r"><label class="fld"><span>${ch&&has?(wait?'고친 내용을 저장하는 중':!S.latest?'아직 저장한 버전이 없어요':'아직 버전으로 저장하지 않은 내용이 있어요'):has?'고친 내용이 없어요':'아직 자료가 없어요'}</span><input data-modnote="${k}" maxlength="200" placeholder="무엇을 왜 바꿨는지" aria-label="새 버전 메모" value="${esc(MD.note[k]||'')}"></label><button class="btn p" data-mod="release|${k}" ${dis}>v${(S.latest||0)+1}로 저장</button></div>${m}
   ${hist?`<details class="md-h" ${MD.open?.[k]?'open':''} data-modh="${k}"><summary>버전 기록 ${S.releases.length}개</summary><div class="tw"><table><thead><tr><th>버전</th><th>저장</th><th>메모</th><th>앱에 넣은 때</th><th></th></tr></thead><tbody>${hist}</tbody></table></div></details>`:''}</div>`;
}
const modTop=k=>`<div id="modtop" data-k="${k}">${modStrip(k)}</div>${mcTop(k)}`;
function modDraw(){
  const e=$('modtop');if(!e)return;const k=e.dataset.k,a=document.activeElement,f=a?.dataset?.modnote?[a.selectionStart,a.selectionEnd]:null;
  e.innerHTML=modStrip(k);const v=$('modver');if(!v)return;v.innerHTML=modPanel(k);
  if(f){const n=v.querySelector('[data-modnote]');n?.focus();n?.setSelectionRange(...f)}
}
async function modReload(k){ // 서버의 값으로 지금 화면을 다시 그려요
  if(k==='person'||k==='engine'){MPS.cfg=modCfg();mpKeep()}
  MC.undo=null;mcSoon(0);
  if(modOf(tab)===k||(['person','engine'].includes(k)&&['person','engine'].includes(modOf(tab))))await TABF()[tab]();
}
/* 임시본(없으면 기본값)으로 개인화 + 엔진 설정을 합쳐요 */
/* mergeConfig 는 안 바꾼 칸을 엔진 기본값과 함께 써요. 고칠 때 기본값까지 바뀌지 않게 복사해요 */
const modCfg=()=>modCopy(MP.mergeConfig({...(MD.s?.engine.draft?.payload||{}),...(MD.s?.person.draft?.payload||{})}));
document.addEventListener('click',e=>{
  const h=e.target.closest?.('[data-modh]>summary');if(h){const d=h.parentElement;(MD.open??={})[d.dataset.modh]=!d.open;return}
  const b=e.target.closest?.('[data-mod]');if(!b||b.disabled)return;
  e.stopPropagation();const [a,k,v]=b.dataset.mod.split('|'),n=MODS[k].n,S=MD.s?.[k];
  if(a==='retry')return void modLoad(true).then(()=>modReload(k));
  if(a==='release'&&k==='taste'&&tasteLack().length&&!confirm(`${tasteLack().map(c=>CITY[c]||c).join(', ')} 취향 자료가 빠진 채로 저장돼요. 그래도 저장할까요?`))return;
  if(a==='release')return void modAct(k,async()=>{await modPush(k);const j=await apiRaw('mod_release',{module:k,note:MD.note[k]||''},APIM);MD.note[k]='';if(k==='person')MC.undo=null;return `v${j.version}로 저장했어요. 업데이트를 누르면 앱에 들어가요`});
  if(a==='apply'){
    const back=+v<(S.live||0),more=k==='person'?'\n앱을 처음 켤 때 나오는 질문도 이 버전대로 바뀌어요.':'';
    if(!confirm(`${n}을 v${v}로 ${back?'되돌릴까요':'업데이트할까요'}? 실제 앱 일정에 5분 안에 쓰여요.${more}`))return;
    return void modAct(k,async()=>{await apiRaw('mod_apply',{module:k,version:+v},APIM);return `앱에 v${v}를 넣었어요. 5분 안에 새 일정부터 쓰여요`});
  }
  if(a==='load'){
    if((S.changed||MD.tm[k])&&!confirm('버전으로 저장하지 않은 내용은 사라져요. 불러올까요?'))return;
    clearTimeout(MD.tm[k]);MD.tm[k]=0;
    return void modAct(k,async()=>{await apiRaw('mod_load',{module:k,version:+v},APIM);return `v${v}를 불러왔어요. 고친 뒤 새 버전으로 저장해 주세요`}).then(()=>modReload(k));
  }
},true);
document.addEventListener('input',e=>{const k=e.target.dataset?.modnote;if(k){MD.note[k]=e.target.value;e.stopPropagation()}},true);

/* ── 취향 모듈 고치기: 점수를 줄 장소 ── */
/* 세기 고르는 칸은 일단 뺐어요 (민 2026-12-25). true 로 바꾸면 다시 나와요 */
const TASTE_ST=false;
/* 앱에는 있는데 고치던 내용에는 없는 도시 */
const tasteLack=()=>{const n=MD.s?.taste?.now,p=MD.w.taste;return n&&p?Object.keys(n.cities).filter(c=>!p.cities[c]):[]};
function tasteEdit(){
  const p=MD.w.taste;if(!p)return '<div class="pan"><h2>취향 점수</h2><p class="sub" style="margin:0">아직 취향 자료가 서버에 없어요.</p></div>';
  const off=new Set(p.off||[]),no=tasteLack(),lv=MD.s?.taste?.live;
  return `${no.length?`<div class="pan md-warn"><b>고치던 내용에 ${no.map(c=>CITY[c]||c).join(', ')} 자료가 없어요.</b> 이대로 저장해서 업데이트하면 그 도시의 취향 점수가 빠져요. 지금 앱에 있는 v${lv}에서 다시 시작하면 모두 들어 있어요. <button class="btn g s" data-mod="load|taste|${lv}" ${MD.busy?'disabled':''}>v${lv}에서 다시 시작</button></div>`:''}<div class="pan" id="mdtaste"><h2>취향 점수</h2><p class="sub">여행자가 갈 확률이 높은 곳일수록 점수를 더 줘요. 끄면 그 장소에는 취향 점수를 주지 않아요.</p>
   ${TASTE_ST?`<label class="md-st"><b>취향을 얼마나 세게 반영할까요</b><input type="range" min="0" max="40" step="1" data-tst="strength" value="${p.strength}"><output>${p.strength}점</output></label>`:''}
   ${Object.entries(p.cities).map(([c,x])=>{const all=x.prob.all.any;return `<h3 class="md-t">${esc(CITY[c]||c)} ${x.spots.length}곳</h3><div class="md-g">${x.spots.map((s,i)=>[s,all[i]]).sort((a,b)=>b[1]-a[1]).map(([s,v])=>`<label class="md-sp ${off.has(s.name)||!s.give.length?'off':''}"><input type="checkbox" data-tst="off" value="${esc(s.name)}" ${off.has(s.name)||!s.give.length?'':'checked'} ${s.give.length?'':'disabled'}><span>${esc(s.name)}${s.give.length?'':' (앱에 없는 곳)'}</span><i><u style="width:${Math.round(v*100)}%"></u></i><em>${Math.round(v*100)}%</em></label>`).join('')}</div>`}).join('')}
   <p class="hint">퍼센트는 조사에서 그곳에 간 여행자의 비율이에요. 실제 점수는 나라와 기대하는 것에 따라 달라져요.</p></div>`;
}
function tasteIn(e){
  const t=e.target,k=t.dataset?.tst,p=MD.w.taste;if(!k||!p)return;
  if(k==='strength'){p.strength=+t.value;t.nextElementSibling.textContent=t.value+'점'}
  else{const s=new Set(p.off||[]);t.checked?s.delete(t.value):s.add(t.value);p.off=[...s];t.closest('.md-sp').classList.toggle('off',!t.checked)}
  modSave('taste');
}

/* ── 광고 모듈 고치기 ── */
const kst=(add=0)=>new Date(Date.now()+9*36e5+add*864e5).toISOString().slice(0,10);
const AQ={city:'seoul',q:'',r:null,err:'',n:0};
function adsEdit(){
  const p=MD.w.ads||ADS0,t=kst(),st=x=>x.off?['','꺼짐']:x.to<t?['','끝났어요']:x.from>t?['pending','시작 전']:['approved','진행 중'];
  return `<div class="pan md-warn"><b>지금 앱에는 광고가 나가지 않아요.</b> 앱이 일정에서 "광고" 표시를 보여 줄 수 있게 된 뒤에만 나가요. 그전에는 켜서 업데이트해도 마스터플랜엔진 탭의 시험 일정에서만 보여요.</div>
  <div class="pan"><h2>광고 넣기</h2><p class="sub">광고 장소에 점수를 조금 더 줘요. 영업시간이나 동선이 안 맞으면 광고라도 넣지 않아요.</p>
   <div class="row"><label class="fld"><span>일정에 광고</span><select data-ad="on"><option value="1" ${p.on?'selected':''}>켜기</option><option value="0" ${p.on?'':'selected'}>끄기</option></select></label>
   <label class="fld"><span>하루에 많아도</span><select data-ad="perDay">${[0,1,2].map(n=>`<option ${n===p.perDay?'selected':''} value="${n}">${n}곳</option>`).join('')}</select></label>
   <label class="fld"><span>여행 전체에 많아도</span><select data-ad="perTrip">${[0,1,2,3,4,5].map(n=>`<option ${n===p.perTrip?'selected':''} value="${n}">${n}곳</option>`).join('')}</select></label></div></div>
  <div class="pan"><h2>광고 장소 ${p.items.length}곳</h2>${p.items.length?p.items.map((x,i)=>{const s=st(x);return `<div class="md-ad"><div class="md-an"><b>${esc(x.name||x.place)}</b> <span class="chip ${s[0]}">${s[1]}</span></div>
    <label class="fld"><span>시작</span><input type="date" data-ad="from|${i}" value="${esc(x.from)}"></label><label class="fld"><span>끝</span><input type="date" data-ad="to|${i}" value="${esc(x.to)}"></label>
    <label class="fld"><span>세기 (0~15)</span><input type="number" min="0" max="15" step="1" data-ad="score|${i}" value="${x.score}"></label>
    <div class="links"><button class="btn g s" data-adb="off|${i}">${x.off?'다시 켜기':'잠깐 끄기'}</button><button class="btn d s" data-adb="del|${i}">빼기</button></div></div>`}).join(''):'<div class="empty">아직 광고 장소가 없어요. 아래에서 찾아 넣어 주세요.</div>'}
   <h3 class="md-t">장소 찾아 넣기</h3><form class="md-f" id="mdaf"><select id="mdac" aria-label="도시">${Object.entries(CITY).map(([k,l])=>`<option value="${k}" ${k===AQ.city?'selected':''}>${l}</option>`).join('')}</select><input id="mdaq" aria-label="장소 이름" placeholder="장소 이름" value="${esc(AQ.q)}"><button class="btn g">찾기</button></form>
   <div id="mdar" role="status">${AQ.err?`<p class="msg err">${esc(AQ.err)}</p>`:AQ.r?AQ.r.length?AQ.r.map((r,i)=>`<div class="md-q"><span><b>${esc(r.name.ko)}</b> <small>${({must:'볼거리',eat:'식당',cafe:'카페',shop:'쇼핑'})[r.kind]||''}</small></span>${p.items.some(x=>x.place===r.id)?'<span class="chip">넣었어요</span>':`<button class="btn p s" data-adb="add|${i}">넣기</button>`}</div>`).join(''):'<p class="hint">일정에 쓸 수 있는 장소 중에는 없어요. 이름을 짧게 넣어 보세요.</p>':''}</div></div>`;
}
async function adsFind(){
  AQ.city=$('mdac').value;AQ.q=$('mdaq').value.trim();const n=++AQ.n;if(!AQ.q)return;$('mdar').innerHTML='<p class="hint">찾는 중이에요</p>';AQ.err='';
  try{const r=await fetchAgain(`${SB}/rest/v1/places?select=id,kind,name&region=eq.${AQ.city}&kind=in.(must,eat,cafe,shop)&detail->plan=is.null&or=(detail->>hidden.is.null,detail->>hidden.neq.true)&name->>ko=ilike.${encodeURIComponent('*'+AQ.q.replace(/[*%,()\\]/g,' ')+'*')}&limit=12`,{headers:{apikey:SBKEY}},true);
    if(!r.ok)throw 0;const j=await r.json();if(n!==AQ.n)return;AQ.r=j}catch{if(n!==AQ.n)return;AQ.r=null;AQ.err='장소를 못 찾았어요. 잠시 뒤 다시 해 주세요'}
  if(tab==='admod')$('mdads').innerHTML=adsEdit();
}
async function adModTab(){
  await modLoad();if(tab!=='admod')return;
  put('admod','광고 장소를 여행자의 일정에 자연스럽게 넣어요',modTop('ads')+`<div id="mdads">${adsEdit()}</div>`);
  const m=$('main'),re=()=>{$('mdads').innerHTML=adsEdit()};
  m.onchange=e=>{const d=e.target.dataset?.ad;if(!d)return;const p=MD.w.ads,[k,i]=d.split('|'),v=e.target.value;
    if(i===undefined)p[k]=k==='on'?v==='1':+v;else if(k==='score')p.items[i].score=Math.max(0,Math.min(15,Math.round(+v||0)));else if(v)p.items[i][k]=v;
    if(i!==undefined&&p.items[i].from>p.items[i].to)p.items[i][k==='from'?'to':'from']=v;
    modSave('ads');re()};
  m.onsubmit=e=>{if(e.target.id==='mdaf'){e.preventDefault();adsFind()}};
  m.onclick=e=>{const d=e.target.closest('[data-adb]')?.dataset.adb;if(!d)return;const p=MD.w.ads,[k,i]=d.split('|');
    if(k==='add'){const r=AQ.r[+i];p.items.push({place:r.id,name:r.name.ko,score:5,from:kst(),to:kst(30)})}
    else if(k==='off'){const x=p.items[+i];x.off?delete x.off:x.off=true}
    else if(k==='del'){if(!confirm(`${p.items[+i].name||'이 장소'}를 광고에서 뺄까요?`))return;p.items.splice(+i,1)}
    modSave('ads');re()};
}
