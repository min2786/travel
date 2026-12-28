/* 앱 관리 > 여행공유. 사용자 여행공유(게시판)와 여행기 템플릿(유명인·에디터 픽)을 나눠 다룬다.
   서버에 저장할 표가 아직 없어서 템플릿 초안은 이 브라우저에만 둔다. 표가 생기면 load/save 만 바꾼다. */
(()=>{
const KEY='mk-share-tpl',LS=[['ko','한국어'],['ja','일본어'],['en','영어'],['zh-Hans','중국어 간체'],['zh-Hant','중국어 번체']];
const KIND={star:'유명인',pick:'에디터 픽'},CITY=['서울','경기','부산','대구','경주','제주'];
const e=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const load=()=>{try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a:[]}catch{return[]}};
const save=a=>localStorage.setItem(KEY,JSON.stringify(a));
const S={view:'user',kind:'all',ed:null,lang:'ko',msg:''};
const blank=k=>({id:crypto.randomUUID(),kind:k,title:{},by:'',role:'',link:'',city:'부산',word:{},ok:false,ad:false,days:[[],[],[]],at:''});
const len=n=>n===1?'당일치기':`${n-1}박 ${n}일`;
/* 앱에 올리기 전에 갖춰야 하는 것 */
const need=t=>{const m=[];
  if(!t.title.ko?.trim())m.push('제목');
  if(!t.by.trim())m.push('만든 사람');
  if(t.kind==='star'&&!t.ok)m.push('본인 허락');
  if(t.days.some(d=>!d.some(p=>p.name.trim())))m.push('날마다 장소 1곳 이상');
  const l=LS.slice(1).filter(([k])=>!t.title[k]?.trim()).map(x=>x[1]);if(l.length)m.push('제목 번역('+l.join('·')+')');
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
.shr-p{display:grid;grid-template-columns:104px minmax(0,1fr) minmax(0,1.4fr) auto;gap:8px;margin-bottom:8px}.shr-p input{width:100%;min-height:44px;border:1.5px solid var(--line-2);border-radius:8px;padding:0 10px;background:#fff}.shr-p>span{display:flex;gap:4px}.shr-p button{width:40px;min-height:44px;border:1.5px solid var(--line-2);background:#fff;border-radius:8px;cursor:pointer;font-weight:700}.shr-p button:disabled{opacity:.35;cursor:default}
@media(max-width:700px){.shr-l button{grid-template-columns:minmax(0,1fr) auto}.shr-l .shr-k{grid-column:1/-1}.shr-p{grid-template-columns:104px minmax(0,1fr);padding-bottom:10px;border-bottom:1px solid var(--line)}.shr-p>input:nth-child(3){grid-column:1/-1}.shr-p>span{grid-column:1/-1;justify-content:flex-end}}
</style>`;
const user=()=>`<section class="pan"><div class="shr-h"><h2>사용자가 올린 일정</h2></div>
  <p class="empty">아직 올라온 일정이 없어요.<br>앱에 게시판이 열리면 여기에 새 글과 신고가 모여요.</p></section>
  <section class="pan"><div class="shr-h"><h2>댓글</h2></div><p class="empty">아직 댓글이 없어요.<br>신고된 댓글이 먼저 보이고, 사용자 일정과 여행기 템플릿의 댓글을 함께 다뤄요.</p></section>
  <section class="pan"><div class="shr-h"><h2>게시판 구성</h2></div><div class="shr-r">
  <div><h3>올릴 수 있는 일정</h3><ul><li>내가 짠 일정</li><li>짜고 다녀온 일정 (다녀온 표시)</li><li>올릴 때 댓글을 받을지 고름</li></ul></div>
  <div><h3>보는 사람이 하는 것</h3><ul><li>좋아요 누르기</li><li>댓글 쓰기 (내 댓글 지우기, 남의 댓글 신고)</li><li>이 일정 공유하기 (친구에게 보내기)</li><li>인기순·조회순·최신순, 도시와 며칠로 거르기</li><li>내 일정에 적용하기 (날짜·숙소만 다시 고름)</li></ul></div>
  <div><h3>올릴 때 자동으로 빼는 것</h3><ul><li>숙소와 비행기</li><li>나만 보기로 숨긴 장소</li><li>함께 간 사람 이름, 경비</li></ul></div>
  <div><h3>관리자가 하는 것</h3><ul><li>신고 들어온 글부터 확인</li><li>글과 댓글 숨기기·다시 보이기</li><li>올린 사람 차단</li><li>좋은 일정을 에디터 픽 템플릿으로 가져오기 (본인 허락 후)</li></ul></div></div></section>`;
const list=()=>{const A=load(),L=A.filter(t=>S.kind==='all'||t.kind===S.kind);
  return `<p class="shr-note">초안은 지금 이 브라우저에만 저장되고, 앱에는 나가지 않아요. 서버에 저장할 자리를 만들면 앱에 올릴 수 있어요.</p>
  <section class="pan"><div class="shr-h"><div class="shr-f" role="group" aria-label="구분">${[['all','전체'],['star','유명인'],['pick','에디터 픽']].map(([k,l])=>`<button data-kind="${k}" aria-pressed="${S.kind===k}">${l} ${k==='all'?A.length:A.filter(t=>t.kind===k).length}</button>`).join('')}</div><span class="sp"></span><button class="btn g" data-new="pick">+ 에디터 픽</button><button class="btn p" data-new="star">+ 유명인 여행기</button></div>
  ${L.length?`<ul class="shr-l">${L.map(t=>{const n=need(t);return `<li><button data-open="${e(t.id)}"><span class="shr-k ${t.kind==='star'?'star':'pick'}">${KIND[t.kind]||''}</span><span><b>${e(t.title.ko||'제목 없음')}</b><small>${e(t.by||'만든 사람 없음')} · ${e(t.city)} · ${len(t.days.length)} · 장소 ${t.days.flat().filter(p=>p.name.trim()).length}곳</small></span><span class="chip ${n.length?'pending':'approved'}">${n.length?`${n.length}가지 남음`:'준비됨'}</span></button></li>`}).join('')}</ul>`:'<p class="empty">아직 만든 여행기가 없어요.</p>'}</section>`};
const fld=(l,k,v,ph='',s='')=>`<label class="fld"><span>${l}</span><input data-f="${k}" value="${e(v)}" placeholder="${e(ph)}" maxlength="200">${s}</label>`;
const edit=t=>{const n=need(t),l=S.lang,ln=LS.find(x=>x[0]===l)[1];
  return `<section class="pan"><div class="shr-h"><button class="btn g s" data-close>← 목록</button><h2>${KIND[t.kind]} 여행기</h2><span class="sp"></span><button class="btn d s" data-del>지우기</button></div>
  <div class="shr-g"><label class="fld"><span>구분</span><select data-f="kind">${Object.entries(KIND).map(([k,v])=>`<option value="${k}" ${k===t.kind?'selected':''}>${v}</option>`).join('')}</select></label>
  <label class="fld"><span>도시</span><select data-f="city">${CITY.map(c=>`<option ${c===t.city?'selected':''}>${c}</option>`).join('')}</select></label>
  <label class="fld"><span>며칠</span><select data-f="len">${[1,2,3,4,5,6,7,8].map(i=>`<option value="${i}" ${i===t.days.length?'selected':''}>${len(i)}</option>`).join('')}</select></label></div>
  <div class="shr-g">${fld('만든 사람','by',t.by,'앱에 보이는 이름')}${fld('소개','role',t.role,'예: 여행 유튜버')}${fld('채널 주소','link',t.link,'https://')}</div>
  <div class="shr-f" role="group" aria-label="언어" style="flex-wrap:wrap;margin:6px 0 12px">${LS.map(([k,v])=>`<button data-lang="${k}" aria-pressed="${k===l}">${v}${t.title[k]?.trim()?' ✓':''}</button>`).join('')}</div>
  <div class="shr-g">${fld(`제목 (${ln})`,'title',t.title[l]||'',l==='ko'?'예: ○○○의 부산 맛집 여행기':'')}${fld(`한마디 (${ln})`,'word',t.word[l]||'')}</div>
  <div class="shr-g"><label class="shr-c"><input type="checkbox" data-f="ok" ${t.ok?'checked':''}>이름·사진·일정을 써도 된다고 본인이 허락함</label><label class="shr-c"><input type="checkbox" data-f="ad" ${t.ad?'checked':''}>협찬·광고 (앱에 표시)</label></div></section>
  <section class="pan"><div class="shr-h"><h2>날짜별 장소</h2></div>${t.days.map((d,i)=>`<div class="shr-d"><h3>${i+1}일차</h3>${d.map((p,j)=>`<div class="shr-p" data-d="${i}" data-j="${j}"><input type="time" data-p="at" value="${e(p.at)}" aria-label="시간"><input data-p="name" value="${e(p.name)}" placeholder="장소 이름" aria-label="장소 이름" maxlength="80"><input data-p="memo" value="${e(p.memo)}" placeholder="한 줄 메모" aria-label="한 줄 메모" maxlength="120"><span><button data-mv="-1" aria-label="위로" ${j?'':'disabled'}>↑</button><button data-mv="1" aria-label="아래로" ${j<d.length-1?'':'disabled'}>↓</button><button data-rm aria-label="장소 빼기">×</button></span></div>`).join('')}<button class="btn g s" data-add="${i}">+ 장소</button></div>`).join('')}
  <p class="mut">장소는 이름으로 적어 둬요. 앱에 올릴 때 우리 장소 DB와 이어요.</p></section>
  <section class="pan"><div class="shr-h"><div><b>${n.length?'올리기 전에 남은 것':'내용이 모두 준비됐어요'}</b><div class="mut">${n.length?e(n.join(', ')):'서버에 저장할 자리가 생기면 앱에 올릴 수 있어요.'}</div></div><span class="sp"></span><span class="msg ${S.err?'err':'ok'}" role="status" style="margin:0">${e(S.msg)}</span><button class="btn p" data-save>초안 저장</button></div></section>`};
window.shareTab=async()=>{
  const paint=()=>{put('share',S.view==='user'?'앱 사용자가 올리는 일정':'우리가 올리는 유명인·에디터 픽 여행기',`${css}<div id="shr"><div class="shr-sw" role="group" aria-label="여행공유 구분"><button data-view="user" aria-pressed="${S.view==='user'}">사용자 여행공유</button><button data-view="tpl" aria-pressed="${S.view==='tpl'}">여행기 템플릿</button></div>${S.view==='user'?user():S.ed?edit(S.ed):list()}</div>`);bind()};
  const say=(m,bad)=>{S.msg=m;S.err=!!bad};
  const leave=()=>!S.dirty||confirm('저장하지 않은 내용이 있어요. 그대로 나갈까요?');
  const bind=()=>{const R=document.getElementById('shr');
    R.oninput=x=>{const T=x.target,t=S.ed;if(!t)return;S.dirty=true;const f=T.dataset.f,p=T.dataset.p;
      if(p){const b=T.closest('.shr-p').dataset;t.days[b.d][b.j][p]=T.value}
      else if(f==='title'||f==='word')t[f][S.lang]=T.value;
      else if(T.type==='checkbox')t[f]=T.checked;
      else if(f!=='len'&&f)t[f]=T.value};
    R.onchange=x=>{const T=x.target,t=S.ed;if(!t||T.dataset.f!=='len')return;
      const n=+T.value,cut=t.days.slice(n).flat().filter(p=>p.name.trim()).length;
      if(cut&&!confirm(`줄어든 날의 장소 ${cut}곳이 빠져요. 계속할까요?`)){T.value=t.days.length;return}
      while(t.days.length<n)t.days.push([]);t.days.length=n;S.dirty=true;paint()};
    R.onclick=x=>{const b=x.target.closest('button');if(!b||b.disabled)return;const D=b.dataset,t=S.ed;
      if(D.view){if(D.view===S.view&&!t)return;if(!leave())return;S.view=D.view;S.ed=null;S.dirty=false}
      else if(D.kind)S.kind=D.kind;
      else if(D.new){S.ed=blank(D.new);S.lang='ko';S.dirty=false;say('')}
      else if(D.open){const o=load().find(y=>y.id===D.open);if(!o)return;S.ed=o;S.lang='ko';S.dirty=false;say('')}
      else if('close' in D){if(!leave())return;S.ed=null;S.dirty=false}
      else if(D.lang)S.lang=D.lang;
      else if(D.add){t.days[D.add].push({at:'',name:'',memo:''});S.dirty=true}
      else if('rm' in D||D.mv){const r=b.closest('.shr-p').dataset,d=t.days[r.d],j=+r.j;S.dirty=true;if(D.mv)d.splice(j+ +D.mv,0,d.splice(j,1)[0]);else d.splice(j,1)}
      else if('del' in D){if(!confirm('이 여행기 초안을 지울까요? 되돌릴 수 없어요.'))return;try{save(load().filter(y=>y.id!==t.id))}catch{}S.ed=null;S.dirty=false}
      else if('save' in D){try{const A=load(),i=A.findIndex(y=>y.id===t.id);t.at=new Date().toISOString();i<0?A.unshift(t):A[i]=t;save(A);S.dirty=false;say('저장했어요')}catch{say('이 브라우저에 저장하지 못했어요',true)}}
      else return;
      paint();if(D.add)[...document.querySelectorAll(`.shr-p[data-d="${D.add}"] [data-p=name]`)].pop()?.focus()}};
  paint()};
})();
