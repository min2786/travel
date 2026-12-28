/* 앱 관리 > 여행공유. 사용자 여행공유(게시판)와 여행기 템플릿(유명인·에디터 픽)을 나눠 다룬다.
   서버 함수 admin-share 가 승인된 관리자에게만 읽고 쓰게 한다. 예전에 이 브라우저에 적어 둔 초안은 목록에서 한 번에 옮긴다. */
(()=>{
const KEY='mk-share-tpl',LS=[['ko','한국어'],['ja','일본어'],['en','영어'],['zh-Hans','중국어 간체'],['zh-Hant','중국어 번체']];
const KIND={star:'유명인',pick:'에디터 픽'},CITY=['서울','경기','부산','대구','경주','제주'];
const e=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const old=()=>{try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a:[]}catch{return[]}};
const call=(a,x)=>apiRaw(a,x,APIR,true);
const CN={seoul:'서울',gyeonggi:'경기',busan:'부산',daegu:'대구',gyeongju:'경주',jeju:'제주'},KN={eat:'식당',cafe:'카페',must:'볼거리',shop:'쇼핑'};
const when=t=>{const d=new Date(t);return isNaN(d)?'':d.toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})};
const S={view:'user',kind:'all',ed:null,lang:'ko',msg:'',U:null,T:null,fail:'',find:null,busy:false};
const blank=k=>({id:crypto.randomUUID(),kind:k,title:{},by:'',role:'',link:'',city:'부산',word:{},ok:false,ad:false,days:[[],[],[]]});
const len=n=>n===1?'당일치기':`${n-1}박 ${n}일`;
/* 올리는 데 꼭 필요한 것은 장소 한 곳뿐 (민 2026-12-28). 나머지는 비워도 올라가고, hint 로 어떻게 보일지만 알려 준다 */
const need=t=>t.days.flat().some(p=>p.name.trim())?[]:['장소 1곳'];
const hint=t=>{const m=[],P=t.days.flat().filter(p=>p.name.trim()),u=P.filter(p=>!p.pid).length,w=P.filter(p=>!p.at).length,z=t.days.filter(d=>!d.some(p=>p.name.trim())).length;
  if(!LS.some(([k])=>t.title[k]?.trim()))m.push(`제목은 '${t.city} 여행기'로 보여요`);
  if(z&&P.length)m.push(`장소가 없는 ${z}일은 빼고 올려요`);
  if(u)m.push(`DB와 안 이은 ${u}곳은 이름만 보여요 (지도·영업시간 없음)`);
  if(w)m.push(`시간을 안 적은 ${w}곳은 순서대로 채워요`);
  if(t.kind==='star'&&!t.ok)m.push('본인 허락을 아직 표시하지 않았어요');
  return m};
const css=`<style>
.shr-sw{display:inline-flex;gap:4px;background:#dfe4ee;border-radius:14px;padding:4px;margin-bottom:18px;flex-wrap:wrap}.shr-sw button{border:0;background:none;border-radius:11px;min-height:44px;padding:0 18px;font-weight:700;color:var(--ink-2);cursor:pointer}.shr-sw button[aria-pressed=true]{background:#fff;color:var(--ink)}
.shr-h{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:14px}.shr-h h2{font-size:18px;margin:0}.shr-h .sp{flex:1}
.shr-f{display:flex;gap:6px}.shr-f button{border:1.5px solid var(--line-2);background:#fff;border-radius:99px;min-height:40px;padding:0 14px;font-weight:600;cursor:pointer}.shr-f button[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:#fff}
.shr-note{background:#fff6e2;color:#6b4700;border-radius:12px;padding:11px 14px;margin:0 0 16px;font-size:14px}
.shr-r{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:22px 32px}.shr-r h3{font-size:15px;margin:0 0 8px}.shr-r ul{margin:0;padding-left:18px;color:var(--ink-2);font-size:14px}.shr-r li{margin:4px 0}
.shr-l{list-style:none;margin:0;padding:0}.shr-l li{border-top:1px solid var(--line)}.shr-l li:first-child{border-top:0}
.shr-l button{all:unset;box-sizing:border-box;width:100%;cursor:pointer;display:grid;grid-template-columns:88px minmax(0,1fr) auto;gap:14px;align-items:center;padding:14px 6px}.shr-l button:hover{background:var(--sea)}.shr-l button:focus-visible{outline:3px solid var(--coral)}
.shr-l small{display:block;color:var(--ink-2);font-size:13px}.shr-k{justify-self:start;border-radius:99px;padding:4px 11px;font-size:13px;font-weight:700}.shr-k.star{background:#fde7ee;color:#a3214c}.shr-k.pick{background:#e2f1f0;color:#0b5f5a}
.shr-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:4px 18px}.shr-c{display:flex;gap:10px;align-items:center;min-height:44px;font-weight:600}.shr-c input{width:20px;height:20px;accent-color:var(--coral)}
.shr-d{border:1.5px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px}.shr-d h3{font-size:15px;margin:0 0 10px}
.shr-p{display:grid;grid-template-columns:138px minmax(0,1fr) auto minmax(0,1.2fr) auto;gap:8px;margin-bottom:8px}.shr-p input{width:100%;min-height:44px;border:1.5px solid var(--line-2);border-radius:8px;padding:0 10px;background:#fff}.shr-p>span{display:flex;gap:4px}.shr-p button{width:40px;min-height:44px;border:1.5px solid var(--line-2);background:#fff;border-radius:8px;cursor:pointer;font-weight:700}.shr-p button:disabled{opacity:.35;cursor:default}
@media(max-width:700px){.shr-l button{grid-template-columns:minmax(0,1fr) auto}.shr-l .shr-k{grid-column:1/-1}.shr-p{grid-template-columns:138px minmax(0,1fr);padding-bottom:10px;border-bottom:1px solid var(--line)}.shr-p>.shr-j{grid-column:2}.shr-p>input:nth-child(4){grid-column:1/-1}.shr-p>span{grid-column:1/-1;justify-content:flex-end}}
.shr-p button.shr-j{width:auto;padding:0 12px;white-space:nowrap}.shr-p button.shr-j.on{background:#e2f1f0;border-color:#0b5f5a;color:#0b5f5a}
.shr-q{border-radius:10px;background:var(--sea);padding:8px;margin:0 0 12px}.shr-q button{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;padding:10px;border-radius:8px;min-height:44px}.shr-q button:hover{background:#fff}.shr-q button:focus-visible{outline:3px solid var(--coral)}.shr-q small{color:var(--ink-2);font-size:13px;display:block}.shr-q p{margin:8px 10px}
.shr-i{border-top:1px solid var(--line);padding:14px 0;display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start}.shr-i:first-of-type{border-top:0}.shr-i>div:first-child{flex:1 1 320px;min-width:0}.shr-i b{overflow-wrap:anywhere}.shr-i p{margin:4px 0 0;overflow-wrap:anywhere}.shr-i>div>small{display:block;margin-top:4px}.shr-i small{color:var(--ink-2);font-size:13px}.shr-i summary{cursor:pointer;min-height:36px;display:flex;align-items:center;font-size:14px}.shr-b{display:flex;gap:6px;flex-wrap:wrap}
</style>`;
const flag=x=>`${x.reports?`<span class="chip pending">신고 ${x.reports}</span> `:''}${x.status==='hidden'?`<span class="chip">${x.byReports?'신고로 숨김':'숨김'}</span> `:''}${x.banned?'<span class="chip">막은 사람</span> ':''}`;
const btns=(x,k)=>`<div class="shr-b">${x.reports&&x.status!=='hidden'?`<button class="btn g s" data-do="show" data-k="${k}" data-id="${e(x.id)}">문제없음</button>`:''}<button class="btn g s" data-do="${x.status==='hidden'?'show':'hide'}" data-k="${k}" data-id="${e(x.id)}">${x.status==='hidden'?'다시 보이기':'숨기기'}</button>${x.banned?'':`<button class="btn g s" data-ban="${e(x.who)}" data-nm="${e(x.name)}">올린 사람 막기</button>`}<button class="btn d s" data-do="del" data-k="${k}" data-id="${e(x.id)}">지우기</button></div>`;
const wait=()=>S.fail?`<section class="pan"><p class="empty" role="alert">${e(S.fail)}<br><br><button class="btn g" data-again>다시 불러오기</button></p></section>`:'<section class="pan"><p class="empty" role="status">불러오는 중이에요</p></section>';
const user=()=>{const U=S.U;if(!U)return wait();
  return `${S.msg?`<p class="msg ${S.err?'err':'ok'}" role="status">${e(S.msg)}</p>`:''}<section class="pan"><div class="shr-h"><h2>사용자가 올린 일정 ${U.logs.length||''}</h2><span class="sp"></span><button class="btn g s" data-again>새로 고침</button></div>
  ${U.logs.map(x=>`<div class="shr-i"><div>${flag(x)}<b>${e(x.title)}</b>${x.word?`<p>${e(x.word)}</p>`:''}<small>${e(x.name)} · ${e(x.cities.map(c=>CN[c]||c).join('·'))} · ${len(x.days)} · ${x.visited?'다녀온 일정':'짜 둔 일정'} · 좋아요 ${x.likes} · 조회 ${x.views} · 댓글 ${x.comments} · ${when(x.at)}</small><details><summary>장소 보기</summary>${x.stops.map((d,i)=>`<p><small>${i+1}일차</small> ${e(d.join(' → ')||'없음')}</p>`).join('')}</details></div>${btns(x,'log')}</div>`).join('')||'<p class="empty">아직 올라온 일정이 없어요.</p>'}</section>
  <section class="pan"><div class="shr-h"><h2>댓글 ${U.comments.length||''}</h2></div>${U.comments.map(x=>`<div class="shr-i"><div>${flag(x)}<b>${e(x.text)}</b><small>${e(x.name)} · ${e(x.on)} · ${when(x.at)}</small></div>${btns(x,'comment')}</div>`).join('')||'<p class="empty">아직 댓글이 없어요.</p>'}</section>
  <section class="pan"><div class="shr-h"><h2>추천 일정 ${U.suggests?.length||''}</h2></div>${(U.suggests||[]).map(x=>`<div class="shr-i"><div>${flag(x)}<b>${e(x.text||'한마디 없음')}</b><p><small>${x.day}일차</small> ${e(x.stops.join(' → '))}</p><small>${e(x.name)} · ${e(x.on)} · ${x.applied?`${x.applied}가지 적용됨 · `:''}${when(x.at)}</small></div>${btns(x,'suggest')}</div>`).join('')||'<p class="empty">아직 추천 일정이 없어요.</p>'}</section>
  ${U.banned.length?`<section class="pan"><div class="shr-h"><h2>막은 사람</h2></div>${U.banned.map(b=>`<div class="shr-i"><div><b>${e(b.name)}</b></div><div class="shr-b"><button class="btn g s" data-unban="${e(b.who)}">다시 허용</button></div></div>`).join('')}</section>`:''}
  <section class="pan"><div class="shr-h"><h2>게시판 구성</h2></div><div class="shr-r">
  <div><h3>올릴 수 있는 일정</h3><ul><li>내가 짠 일정</li><li>짜고 다녀온 일정 (다녀온 표시)</li><li>올릴 때 댓글을 받을지 고름</li></ul></div>
  <div><h3>보는 사람이 하는 것</h3><ul><li>좋아요 누르기</li><li>댓글 쓰기 (내 댓글 지우기, 남의 댓글 신고)</li><li>일정 추천하기 (순서와 장소를 바꿔 글쓴이에게 보내기)</li><li>이 일정 공유하기 (친구에게 보내기)</li><li>인기순·조회순·최신순, 도시와 며칠로 거르기</li><li>내 일정에 적용하기 (날짜·숙소만 다시 고름)</li></ul></div>
  <div><h3>올릴 때 자동으로 빼는 것</h3><ul><li>숙소와 비행기</li><li>나만 보기로 숨긴 장소</li><li>함께 간 사람 이름, 경비</li></ul></div>
  <div><h3>관리자가 하는 것</h3><ul><li>신고 들어온 것부터 확인 (서로 다른 3명이 신고하면 먼저 숨겨져요)</li><li>글과 댓글 숨기기·다시 보이기·지우기</li><li>올린 사람 막기</li><li>좋은 일정을 에디터 픽 템플릿으로 가져오기 (본인 허락 후)</li></ul></div></div></section>`};
const list=()=>{if(!S.T)return wait();const A=S.T,L=A.filter(t=>S.kind==='all'||t.kind===S.kind),O=old();
  return `${S.msg?`<p class="msg ${S.err?'err':'ok'}" role="status">${e(S.msg)}</p>`:''}${O.length?`<p class="shr-note">이 브라우저에만 저장된 초안이 ${O.length}개 있어요. <button class="btn g s" data-move>서버로 옮기기</button></p>`:''}
  <section class="pan"><div class="shr-h"><div class="shr-f" role="group" aria-label="구분">${[['all','전체'],['star','유명인'],['pick','에디터 픽']].map(([k,l])=>`<button data-kind="${k}" aria-pressed="${S.kind===k}">${l} ${k==='all'?A.length:A.filter(t=>t.kind===k).length}</button>`).join('')}</div><span class="sp"></span><button class="btn g" data-new="pick">+ 에디터 픽</button><button class="btn p" data-new="star">+ 유명인 여행기</button></div>
  ${L.length?`<ul class="shr-l">${L.map(t=>{const n=need(t);return `<li><button data-open="${e(t.id)}"><span class="shr-k ${t.kind==='star'?'star':'pick'}">${KIND[t.kind]||''}</span><span><b>${e(t.title.ko||'제목 없음')}</b><small>${e(t.by||'만든 사람 없음')} · ${e(t.city)} · ${len(t.days.length)} · 장소 ${t.days.flat().filter(p=>p.name.trim()).length}곳</small></span><span class="chip ${t.live?'approved':n.length?'pending':''}">${t.live?`앱에 있음 · 좋아요 ${t.likes}`:n.length?`${n.length}가지 남음`:'준비됨'}</span></button></li>`}).join('')}</ul>`:'<p class="empty">아직 만든 여행기가 없어요.</p>'}</section>`};
const fld=(l,k,v,ph='',s='',mx=100)=>`<label class="fld"><span>${l}</span><input data-f="${k}" value="${e(v)}" placeholder="${e(ph)}" maxlength="${mx}">${s}</label>`;
const edit=t=>{const n=need(t),l=S.lang,ln=LS.find(x=>x[0]===l)[1];
  return `<section class="pan"><div class="shr-h"><button class="btn g s" data-close>← 목록</button><h2>${KIND[t.kind]} 여행기</h2><span class="sp"></span><button class="btn d s" data-del>지우기</button></div>
  <div class="shr-g"><label class="fld"><span>구분</span><select data-f="kind">${Object.entries(KIND).map(([k,v])=>`<option value="${k}" ${k===t.kind?'selected':''}>${v}</option>`).join('')}</select></label>
  <label class="fld"><span>도시</span><select data-f="city">${CITY.map(c=>`<option ${c===t.city?'selected':''}>${c}</option>`).join('')}</select></label>
  <label class="fld"><span>며칠</span><select data-f="len">${Array.from({length:Math.max(14,t.days.length)},(_,i)=>i+1).map(i=>`<option value="${i}" ${i===t.days.length?'selected':''}>${len(i)}</option>`).join('')}</select></label></div>
  <div class="shr-g">${fld('만든 사람','by',t.by,'앱에 보이는 이름')}${fld('소개','role',t.role,'예: 여행 유튜버')}${fld('채널 주소 (관리용)','link',t.link,'https://','',500)}</div>
  <div class="shr-f" role="group" aria-label="언어" style="flex-wrap:wrap;margin:6px 0 12px">${LS.map(([k,v])=>`<button data-lang="${k}" aria-pressed="${k===l}">${v}${t.title[k]?.trim()?' ✓':''}</button>`).join('')}</div>
  <div class="shr-g">${fld(`제목 (${ln})`,'title',t.title[l]||'',l==='ko'?'예: ○○○의 부산 맛집 여행기':'')}${fld(`한마디 (${ln})`,'word',t.word[l]||'','','',1000)}</div>
  <p class="mut">한국어만 적어도 돼요. 비워 둔 언어에서는 한국어로 보여요.</p>
  <div class="shr-g"><label class="shr-c"><input type="checkbox" data-f="ok" ${t.ok?'checked':''}>이름·사진·일정을 써도 된다고 본인이 허락함</label><label class="shr-c"><input type="checkbox" data-f="ad" ${t.ad?'checked':''}>협찬·광고 (앱에 표시)</label></div></section>
  <section class="pan"><div class="shr-h"><h2>날짜별 장소</h2></div>${t.days.map((d,i)=>`<div class="shr-d"><h3>${i+1}일차</h3>${d.map((p,j)=>`<div class="shr-p" data-d="${i}" data-j="${j}"><input type="time" data-p="at" value="${e(p.at)}" aria-label="시간"><input data-p="name" value="${e(p.name)}" placeholder="장소 이름" aria-label="장소 이름" maxlength="120"><button class="shr-j ${p.pid?'on':''}" data-find title="${p.pid?'이어진 장소를 바꾸려면 누르세요':'우리 DB에서 찾아 잇기'}">${p.pid?'이음 ✓':'DB 찾기'}</button><input data-p="memo" value="${e(p.memo)}" placeholder="한 줄 메모" aria-label="한 줄 메모" maxlength="500"><span><button data-mv="-1" aria-label="위로" ${j?'':'disabled'}>↑</button><button data-mv="1" aria-label="아래로" ${j<d.length-1?'':'disabled'}>↓</button><button data-rm aria-label="장소 빼기">×</button></span></div>${S.find&&S.find.d===i&&S.find.j===j?`<div class="shr-q" role="status">${S.find.rows?S.find.rows.map(r=>`<button data-link="${e(r.id)}"><b>${e(r.name)}</b><small>${KN[r.kind]||''} · ${e(r.addr||'주소 없음')}</small></button>`).join('')||'<p>맞는 장소가 없어요. 이름을 짧게 적어 다시 찾아 보세요.</p>':`<p>${e(S.find.err||'찾는 중이에요')}</p>`}</div>`:''}`).join('')}<button class="btn g s" data-add="${i}">+ 장소</button></div>`).join('')}
  <p class="mut">장소 이름을 적고 'DB 찾기'로 우리 장소와 이으면 앱에서 지도와 영업시간이 나와요. 안 이어도 올릴 수 있어요.</p></section>
  <section class="pan"><div class="shr-h"><div style="flex:1 1 260px"><b>${n.length?'앱에 올리기 전에 남은 것':t.live?'앱에 올라가 있어요':'앱에 올릴 준비가 됐어요'}</b><div class="mut">${n.length?e(n.join(', ')):hint(t).map(e).join('<br>')}</div></div><span class="msg ${S.err?'err':'ok'}" role="status" style="margin:0">${e(S.msg)}</span>${t.live?`<button class="btn g" data-off>앱에서 내리기</button><button class="btn p" data-pub ${n.length||S.busy?'disabled':''}>고친 내용 올리기</button>`:`<button class="btn g" data-save ${S.busy?'disabled':''}>초안 저장</button><button class="btn p" data-pub ${n.length||S.busy?'disabled':''}>앱에 올리기</button>`}</div></section>`};
window.shareTab=async()=>{
  const paint=()=>{put('share',S.view==='user'?'앱 사용자가 올리는 일정':'우리가 올리는 유명인·에디터 픽 여행기',`${css}<div id="shr"><div class="shr-sw" role="group" aria-label="여행공유 구분"><button data-view="user" aria-pressed="${S.view==='user'}">사용자 여행공유</button><button data-view="tpl" aria-pressed="${S.view==='tpl'}">여행기 템플릿</button></div>${S.view==='user'?user():S.ed?edit(S.ed):list()}</div>`);bind()};
  const draw=()=>{if(tab==='share')paint()};
  const row=r=>({...blank(r.kind),...r.src,id:r.id,kind:r.kind,live:r.status==='live',likes:r.likes,seen:r.updated_at});
  const fetchIt=async()=>{S.fail='';const v=S.view;try{if(v==='user')S.U=await call('user');else S.T=(await call('tpl')).rows.map(row)}catch(x){S.fail=x.message||'불러오지 못했어요'}if(S.view===v&&!S.ed)draw()};
  const act=async(a,x,m)=>{try{await call(a,x);say(m)}catch(z){say(z.message,true)}await fetchIt()};
  const store=async(live)=>{const t=S.ed;S.busy=true;say('저장하는 중이에요');draw();
    const {id,seen,live:_,likes:__,...src}=t;
    try{const r=row((await call('tpl_save',{id,seen,live,t:src})).row);S.T=[r,...(S.T||[]).filter(y=>y.id!==id)];t.seen=r.seen;t.live=r.live;S.dirty=false;say(live===true?'앱에 올렸어요':live===false?'앱에서 내렸어요':'저장했어요')}catch(x){say(x.message,true)}
    S.busy=false;if(S.ed===t)draw()};
  const seek=async(d,j)=>{const p=S.ed.days[d][j],f=S.find={d,j};if(p.name.trim().length<2)f.err='이름을 두 글자 이상 적어 주세요';draw();if(f.err)return;
    try{f.rows=(await call('find',{city:S.ed.city,q:p.name.trim()})).rows}catch(x){f.err=x.message}if(S.find===f)draw()};
  const say=(m,bad)=>{S.msg=m;S.err=!!bad};
  const leave=()=>!S.dirty||confirm('저장하지 않은 내용이 있어요. 그대로 나갈까요?');
  const bind=()=>{const R=document.getElementById('shr');
    R.oninput=x=>{const T=x.target,t=S.ed;if(!t)return;S.dirty=true;const f=T.dataset.f,p=T.dataset.p;
      if(p){const b=T.closest('.shr-p').dataset;const q=t.days[b.d][b.j];q[p]=T.value;if(p==='name'&&q.pid){q.pid='';const k=T.nextElementSibling;k.textContent='DB 찾기';k.classList.remove('on')}}
      else if(f==='title'||f==='word')t[f][S.lang]=T.value;
      else if(T.type==='checkbox')t[f]=T.checked;
      else if(f!=='len'&&f)t[f]=T.value};
    R.onchange=x=>{const T=x.target,t=S.ed;if(!t)return;if(T.dataset.f==='city'){t.days.flat().forEach(p=>p.pid='');S.find=null;paint();return}if(T.dataset.f!=='len')return;S.find=null;
      const n=+T.value,cut=t.days.slice(n).flat().filter(p=>p.name.trim()).length;
      if(cut&&!confirm(`줄어든 날의 장소 ${cut}곳이 빠져요. 계속할까요?`)){T.value=t.days.length;return}
      while(t.days.length<n)t.days.push([]);t.days.length=n;S.dirty=true;paint()};
    R.onclick=x=>{const b=x.target.closest('button');if(!b||b.disabled||S.busy)return;const D=b.dataset,t=S.ed;
      if(D.view){if(D.view===S.view&&!t)return;if(!leave())return;S.view=D.view;S.ed=null;S.dirty=false;S.find=null;say('');fetchIt()}
      else if(D.kind)S.kind=D.kind;
      else if(D.new){S.ed=blank(D.new);S.lang='ko';S.dirty=false;say('')}
      else if(D.open){const o=S.T.find(y=>y.id===D.open);if(!o)return;S.ed=structuredClone(o);S.lang='ko';S.dirty=false;say('')}
      else if('close' in D){if(!leave())return;S.ed=null;S.dirty=false;S.find=null;say('');fetchIt()}
      else if('again' in D){S.fail='';if(S.view==='user')S.U=null;else S.T=null;say('');fetchIt()}
      else if(D.do){if(D.do==='del'&&!confirm(D.k==='log'?'이 일정과 달린 댓글을 지울까요? 되돌릴 수 없어요.':D.k==='suggest'?'이 추천 일정을 지울까요? 되돌릴 수 없어요.':'이 댓글과 답글을 지울까요? 되돌릴 수 없어요.'))return;act('mark',{kind:D.k,id:D.id,what:D.do},{del:'지웠어요',hide:'숨겼어요',show:'앱에 보여요'}[D.do]);return}
      else if(D.ban){if(!confirm(`${D.nm} 님이 글과 댓글을 못 쓰게 하고, 올린 것도 앱에서 안 보이게 할까요? 나중에 다시 허용할 수 있어요.`))return;act('ban',{who:D.ban,on:true},'막았어요');return}
      else if(D.unban){act('ban',{who:D.unban,on:false},'다시 허용했어요');return}
      else if('move' in D){S.busy=true;(async()=>{let n=0,A=old();try{for(const o of A){const {id,at,...src}=o;await call('tpl_save',{id,t:src,live:false});n++;localStorage.setItem(KEY,JSON.stringify(A.slice(n)))}localStorage.removeItem(KEY);say(`${n}개를 옮겼어요`)}catch(z){say(`${n}개를 옮기고 멈췄어요. ${z.message}`,true)}S.busy=false;fetchIt()})();return}
      else if('find' in D){const r=b.closest('.shr-p').dataset;seek(+r.d,+r.j);return}
      else if(D.link){const f=S.find,h=f.rows.find(y=>y.id===D.link),p=t.days[f.d][f.j];p.pid=h.id;p.name=h.name;S.find=null;S.dirty=true}
      else if('pub' in D){if(!confirm(t.live?'고친 내용을 앱에 바로 올릴까요?':'이 여행기를 앱에 올릴까요? 모든 사용자에게 보여요.'))return;store(true);return}
      else if('off' in D){if(!confirm('이 여행기를 앱에서 내릴까요? 초안으로 남아요.'))return;store(false);return}
      else if(D.lang)S.lang=D.lang;
      else if(D.add){t.days[D.add].push({at:'',name:'',memo:'',pid:''});S.find=null;S.dirty=true}
      else if('rm' in D||D.mv){const r=b.closest('.shr-p').dataset,d=t.days[r.d],j=+r.j;S.dirty=true;S.find=null;if(D.mv)d.splice(j+ +D.mv,0,d.splice(j,1)[0]);else d.splice(j,1)}
      else if('del' in D){if(!confirm(t.live?'앱에 올라가 있는 여행기예요. 좋아요와 댓글까지 지울까요? 되돌릴 수 없어요.':'이 여행기 초안을 지울까요? 되돌릴 수 없어요.'))return;S.ed=null;S.dirty=false;if(t.seen)act('tpl_del',{id:t.id},'지웠어요')}
      else if('save' in D){store();return}
      else return;
      paint();if(D.add)[...document.querySelectorAll(`.shr-p[data-d="${D.add}"] [data-p=name]`)].pop()?.focus()}};
  S.msg='';paint();if(!S.ed)fetchIt()};
window.shareClear=()=>{S.U=S.T=S.ed=S.find=null;S.dirty=false;S.msg=S.fail=''};
})();
