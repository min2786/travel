/* K-Pick 모듈 (민 2026-12-25, 이름은 2026-12-26 에 정함. 서버 안쪽 이름은 local): 한국인이 많이 가는 맛집과 가볼 곳에 점수를 더 줘서 일정이 먼저 고르게 해요.
   목록과 점수는 서버에만 있어요. 이 파일은 로그인 없이도 주소로 열려요. 가게 목록이나 회사 안에서만 보는 숫자를 적지 않아요. */
const LC={city:'seoul',kind:'',q:'',n:30};
/* K-Pick 이 있는 도시. 시험 여행을 짜는 네 도시(MC_C)보다 많아요 */
const LC_C=['seoul','gyeonggi','busan','daegu','gyeongju','jeju'];
/* 왜 K-Pick 인지 (payload.why 의 글자) */
const LC_W={l:'현지인 검색 순위',v:'외지인 검색 순위',g:'공무원이 간 곳',m:'국회의원이 간 곳',p:'여러 사람이 추천',h:'직접 넣음'};
const LC_K={eat:'식당',cafe:'카페',must:'볼거리',shop:'쇼핑'};
/* 직접 넣은 곳의 세기 (0~1) */
const LC_HAND=.7;
const lcFind=id=>{for(const c of LC_C){const p=mcById(c).get(id);if(p)return [c,p]}return null};
/* 일정에 쓰는 장소에 없는 K-Pick 의 이름과 까닭 (숨겼거나 꺼 둔 곳, 일본어 이름이 없어 일정이 못 읽는 곳) */
const LC_X=new Map();
async function lcOut(){
  const ids=lcCount().none.filter(id=>!LC_X.has(id)),part=[];for(let i=0;i<ids.length;i+=100)part.push(ids.slice(i,i+100));
  await Promise.all(part.map(async a=>{const x=await fetch(`${SB}/rest/v1/places?select=id,region,kind,name,detail->plan,detail->hidden&id=in.(${a.map(encodeURIComponent).join(',')})`,{headers:{apikey:SBKEY}});if(x.ok)for(const p of await x.json())LC_X.set(p.id,p)}));
}
const lcOff=id=>{const p=LC_X.get(id);return !p?'일정에 쓰는 장소에 없어요':p.hidden||p.plan!=null?'일정에서 꺼 둔 곳이에요':!p.name?.ja?'일본어 이름이 없어 일정에 못 나와요':'일정에 쓰는 장소에 없어요'};
const lcPt=v=>`+${mcNum((MD.w.local?.score||0)*v,1)}점`;
const lcName=id=>lcFind(id)?.[1].name.ko||LC_X.get(id)?.name?.ko||id;
const lcWhy=id=>[...(MD.w.local?.why?.[id]||'')].map(w=>`<span class="chip">${LC_W[w]}</span>`).join('');
const lcRow=(id,p,v)=>`<div class="lc-r"><div><b>${esc(p?.name.ko||lcName(id))}</b> <small>${p?LC_K[p.kind]||'':lcOff(id)}</small><div class="lc-w">${lcWhy(id)}</div></div><span class="num">${lcPt(v)}</span><button class="btn g s" data-lc="del|${esc(id)}" aria-label="${esc(lcName(id))} 빼기">빼기</button></div>`;
function lcCount(){
  const o=Object.fromEntries(LC_C.map(c=>[c,{eat:0,cafe:0,must:0,shop:0,n:0}]));o.none=[];
  for(const id in MD.w.local.picks){const f=lcFind(id);if(!f){o.none.push(id);continue}o[f[0]].n++;o[f[0]][f[1].kind]=(o[f[0]][f[1].kind]||0)+1}
  return o;
}
/* 이름으로 찾은 결과: K-Pick 이 먼저, 아직 아닌 곳은 넣을 수 있게 아래에 */
function lcList(){
  const L=MD.w.local.picks,q=LC.q.trim().replace(/\s+/g,'').toLowerCase(),hit=p=>(!LC.kind||p.kind===LC.kind)&&(!q||p.name.ko.replace(/\s+/g,'').toLowerCase().includes(q)),by=mcById(LC.city);
  const mine=[...by.values()].filter(p=>p.id in L&&hit(p)).sort((a,b)=>L[b.id]-L[a.id]||a.name.ko.localeCompare(b.name.ko,'ko'));
  const rest=q?[...by.values()].filter(p=>!(p.id in L)&&LC_K[p.kind]&&hit(p)):[];
  return `${mine.length?mine.slice(0,LC.n).map(p=>lcRow(p.id,p,L[p.id])).join(''):`<div class="empty">${q?`"${esc(LC.q.trim())}" 이름은 K-Pick에 없어요.`:LC.kind?`${CITY[LC.city]}에는 ${LC_K[LC.kind]} K-Pick이 없어요.`:'이 도시에는 K-Pick이 없어요.'}</div>`}
   ${mine.length>LC.n?`<button class="btn g" data-lc="more|">더 보기 (남은 ${mcNum(mine.length-LC.n)}곳)</button>`:''}
   ${q?`<h3 class="md-t">아직 K-Pick이 아닌 곳 ${rest.length}곳</h3>${rest.slice(0,20).map(p=>`<div class="lc-r"><div><b>${esc(p.name.ko)}</b> <small>${LC_K[p.kind]}</small></div><span class="num">${lcPt(LC_HAND)}</span><button class="btn p s" data-lc="add|${esc(p.id)}" aria-label="${esc(p.name.ko)} 넣기">넣기</button></div>`).join('')||'<p class="hint">일정에 쓰는 장소 중에는 더 없어요.</p>'}${rest.length>20?'<p class="hint">20곳만 보여요. 이름을 더 길게 넣어 보세요.</p>':''}`:''}`;
}
/* 지금 앱에 든 목록과 다른 곳 */
function lcDiff(){
  const a=MD.s?.local?.now?.picks,b=MD.w.local.picks;if(!a)return '';
  const add=Object.keys(b).filter(id=>!(id in a)),del=Object.keys(a).filter(id=>!(id in b));if(!add.length&&!del.length)return '';
  const row=(t,ids,k)=>ids.length?`<h3 class="md-t">${t} ${ids.length}곳</h3><div class="lc-d">${ids.map(id=>`<button class="btn g s" data-lc="${k}|${esc(id)}" aria-label="${esc(lcName(id))} 되돌리기">${esc(lcName(id))}<i>되돌리기</i></button>`).join('')}</div>`:'';
  return `<div class="pan"><h2>지금 앱과 다른 점</h2><p class="sub">새 버전으로 저장하고 업데이트해야 앱에 들어가요.</p>${row('새로 넣은 곳',add,'del')}${row('뺀 곳',del,'back')}</div>`;
}
/* 우리 리스트에서 저절로 넣기가 켜져 있는지. 앱에 들어간 버전으로 정해져요 (되돌리면 멈춰요) */
function lcAuto(){
  const S=MD.s?.local,on=S?.now?.list?.on===true,back=S?.applied?.[0]?.kind==='rollback',w=MD.w.local?.list?.on===true;
  const now=!on?'지금 앱에 있는 버전은 저절로 바뀌지 않아요.':back?'되돌린 버전이라 저절로 넣기가 멈춰 있어요. 새 버전으로 저장해서 업데이트하면 다시 움직여요.':'우리 리스트가 바뀌면 10분 안에 저절로 새 버전이 생겨 앱에 들어가요. 저절로 든 곳을 여기서 빼면 다시 넣지 않아요.';
  return `<p class="lc-a">${now}${on&&!w?' <b>지금 고치는 내용에는 저절로 넣기가 없어요.</b> 이대로 저장해서 업데이트하면 저절로 넣기가 꺼져요.':''}</p>`;
}
function lcEdit(){
  const p=MD.w.local;if(!p)return '<div class="pan"><h2>K-Pick</h2><p class="sub" style="margin:0">아직 K-Pick 자료가 서버에 없어요.</p></div>';
  const C=lcCount(),v=Object.values(p.picks),nw=Object.keys(p.picks).filter(id=>!p.why?.[id]).length,pt=x=>mcNum(p.score*x,1);
  return `${lcDiff()}<div class="pan"><h2>K-Pick ${mcNum(v.length)}곳</h2>
   <p class="sub">한국인이 많이 가는 식당, 카페, 볼거리, 쇼핑할 곳이에요. 일정을 짤 때 곳마다 ${pt(Math.min(...v))}점에서 ${pt(Math.max(...v))}점을 더 줘서 먼저 고르게 해요.${p.back?` 덜 알려진 곳이면 깎았던 ${p.back}점도 돌려줘요.`:''}</p>
   <p class="lc-a">사람이 하나씩 정한 목록이 아니에요. 티맵 검색 순위, 공무원과 국회의원이 식사한 기록, 여러 사람이 추천한 글에서 자동으로 뽑았어요.${nw?` ${nw===v.length?'곳마다 뽑은 까닭은':`${mcNum(nw)}곳은 뽑은 까닭이`} 아직 서버에 없어요.`:''}</p>
   ${lcAuto()}
   <div class="lc-c" role="group" aria-label="도시">${LC_C.map(c=>`<button data-lc="city|${c}" aria-pressed="${c===LC.city}"><span>${CITY[c]}</span><b class="num">${C[c].n}곳</b><small>${Object.keys(LC_K).filter(k=>C[c][k]).map(k=>`${LC_K[k]} ${C[c][k]}`).join(', ')}</small></button>`).join('')}</div>
   <div class="mc-seg lc-s" role="group" aria-label="종류">${[['','전체'],...Object.entries(LC_K)].map(([k,l])=>`<button data-lc="kind|${k}" aria-pressed="${k===LC.kind}">${l}</button>`).join('')}</div>
   <label class="fld lc-q"><span>${CITY[LC.city]}에서 이름으로 찾기</span><input id="lcq" type="search" placeholder="K-Pick을 찾거나, 새로 넣을 곳을 찾아요" value="${esc(LC.q)}" autocomplete="off"></label>
   <div id="lcres">${lcList()}</div>
   ${C.none.length?`<details class="md-h" ${LC.out?'open':''}><summary data-lcout>일정에 안 나오는 곳 ${C.none.length}곳</summary>${C.none.map(id=>lcRow(id,null,p.picks[id])).join('')}</details>`:''}</div>`;
}
const lcDraw=()=>{const e=$('mdlocal');if(e)e.innerHTML=lcEdit()};
async function localModTab(){
  await mpBoot();await modLoad();if(MD.w.local)await lcOut().catch(()=>{});if(tab!=='localmod')return;
  put('localmod','한국인이 많이 가는 맛집과 가볼 곳을 일정에 먼저 넣어요',modTop('local')+`<div id="mdlocal">${lcEdit()}</div>`);
  const m=$('main');
  m.oninput=e=>{if(e.target.id!=='lcq')return;LC.q=e.target.value;LC.n=30;$('lcres').innerHTML=lcList()};
  m.onclick=e=>{if(e.target.closest('[data-lcout]')){LC.out=!LC.out;return}const d=e.target.closest('[data-lc]')?.dataset.lc;if(!d)return;const i=d.indexOf('|'),k=d.slice(0,i),id=d.slice(i+1),p=MD.w.local;
    if(k==='more'){LC.n+=60;$('lcres').innerHTML=lcList();return}
    if(k==='city'){LC.city=id;LC.n=30;LC.q='';lcDraw();$('mdlocal').querySelector(`[data-lc="city|${id}"]`)?.focus({preventScroll:true});return}
    if(k==='kind'){LC.kind=id;LC.n=30;lcDraw();$('mdlocal').querySelector(`[data-lc="kind|${id}"]`)?.focus({preventScroll:true});return}
    if(k==='del'){if(Object.keys(p.picks).length===1)return alert('K-Pick은 한 곳은 있어야 해요');delete p.picks[id];if(p.why){delete p.why[id];if(!Object.keys(p.why).length)delete p.why}}
    else if(k==='add'){p.picks[id]=LC_HAND;(p.why??={})[id]='h';if(p.list)p.list.ids=p.list.ids.filter(x=>x!==id)}
    else if(k==='back'){const o=MD.s.local.now;p.picks[id]=o.picks[id];if(o.why?.[id])(p.why??={})[id]=o.why[id]}
    modSave('local');lcDraw()};
}
/* 부족한 점 */
function mcLocalIss(){
  const p=MD.w.local;if(!p)return [{t:'K-Pick 자료가 아직 없어요',c:[]}];
  const C=lcCount(),o=[],few=LC_C.filter(c=>C[c].n<30);
  if(C.none.length)o.push({t:`일정에 안 나오는 K-Pick이 ${C.none.length}곳 있어요`,c:[],d:'꺼 둔 곳이거나, 일본어 이름이 아직 없어 일정이 못 읽는 곳이에요. 점수를 줘도 일정에 안 나와요.'});
  if(few.length)o.push({t:'K-Pick이 적은 도시가 있어요',c:few,d:few.map(c=>`${CITY[c]} ${C[c].n}곳`).join(' · ')+'. 적으면 같은 집만 되풀이해서 나올 수 있어요.'});
  const nh=LC_C.map(c=>[c,[...mcById(c).values()].filter(x=>x.id in p.picks&&!x.info?.hours).length]).filter(x=>x[1]);
  if(nh.length)o.push({t:'영업시간을 모르는 K-Pick이 있어요',c:nh.map(x=>x[0]),d:nh.map(([c,n])=>`${CITY[c]} ${n}곳`).join(' · ')+'. 문 닫은 때에 넣을 수 있으니 영업시간을 채워 주세요.'});
  return o;
}
