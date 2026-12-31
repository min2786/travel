/* 앱 관리 > 후기 에디터. 지정한 사람은 도착이나 도장 없이도 앱의 어느 장소에나 여행자 후기를 쓴다.
   서버 함수 admin-share 가 승인된 관리자에게만 읽고 쓰게 한다. */
(()=>{
const e=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const call=(a,x)=>apiRaw(a,x,APIR,true);
const day=t=>{const d=new Date(t);return isNaN(d)?'':d.toLocaleDateString('ko-KR',{year:'numeric',month:'numeric',day:'numeric'})};
const who=x=>x.name||'이름 없음';
const S={L:null,F:null,q:'',msg:'',err:false,fail:'',busy:false};
const css=`<style>
.edr-h{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.edr-h h2{font-size:18px;margin:0}.edr-h .sp{flex:1}
.edr-s{display:flex;gap:8px;flex-wrap:wrap}.edr-s input{flex:1 1 240px;min-width:0;min-height:44px;border:1.5px solid var(--line-2);border-radius:10px;padding:0 12px;background:#fff}
.edr-i{border-top:1px solid var(--line);padding:14px 0;display:flex;gap:10px 16px;flex-wrap:wrap;align-items:center}.edr-h+.edr-i{border-top:0}.edr-s+.edr-i{border-top:0;margin-top:8px}
.edr-i>div{flex:1 1 240px;min-width:0}.edr-i b,.edr-i small{display:block;overflow-wrap:anywhere}.edr-i small{color:var(--ink-2);font-size:13px;margin-top:3px}
.edr-i form{flex:1 1 260px;display:flex;gap:8px}.edr-i form input{flex:1;min-width:0;min-height:44px;border:1.5px solid var(--line-2);border-radius:10px;padding:0 12px;background:#fff}
.edr-i .btn{min-height:44px;white-space:nowrap}
</style>`;
const list=()=>S.fail?`<p class="empty" role="alert">${e(S.fail)}<br><br><button class="btn g" data-again>다시 불러오기</button></p>`
  :!S.L?'<p class="empty" role="status">불러오는 중이에요</p>'
  :S.L.map(x=>`<div class="edr-i"><div><b>${e(who(x))}</b><small>${e(x.email||'이메일 없음')}</small><small>쓴 후기 ${x.reviews}개 · ${day(x.at)} 지정${x.by?` (${e(x.by)})`:''}</small></div>
    <form data-memo="${e(x.id)}"><input value="${e(x.memo)}" maxlength="200" placeholder="메모 (관리자만 봐요)" aria-label="${e(who(x))} 메모"><button class="btn g s">메모 저장</button></form>
    <button class="btn d s" data-off="${e(x.id)}">지정 풀기</button></div>`).join('')||'<p class="empty">아직 지정한 에디터가 없어요. 위에서 사람을 찾아 지정해 주세요.</p>';
const found=()=>!S.F?'':S.F.map(x=>`<div class="edr-i"><div><b>${e(who(x))}</b><small>${e(x.email||'이메일 없음')}</small><small>${day(x.at)} 가입</small></div>${x.on?'<span class="chip">이미 에디터예요</span>':`<button class="btn s" data-on="${e(x.id)}">에디터로 지정</button>`}</div>`).join('')
  ||'<p class="empty">맞는 사람이 없어요. 앱에 한 번이라도 로그인한 사람만 찾을 수 있어요.</p>';
window.editorsTab=async()=>{
  const paint=()=>{if(tab!=='editors')return;
    put('editors','어느 장소에나 여행자 후기를 쓸 수 있는 사람',`${css}<div id="edr">${S.msg?`<p class="msg ${S.err?'err':'ok'}" role="status">${e(S.msg)}</p>`:''}
    <section class="pan"><div class="edr-h"><h2>사람 찾기</h2></div><form class="edr-s" data-find><input id="edrQ" type="search" value="${e(S.q)}" maxlength="60" placeholder="닉네임이나 이메일" aria-label="닉네임이나 이메일"><button class="btn"${S.busy?' disabled':''}>찾기</button></form>${found()}</section>
    <section class="pan"><div class="edr-h"><h2>에디터 ${S.L?.length||''}</h2><span class="sp"></span><button class="btn g s" data-again>새로 고침</button></div>${list()}
    <p class="mut">에디터는 앱의 설정에 '후기 쓰기'가 생겨요. 지정을 풀어도 이미 쓴 후기는 남아요. 후기 숨기기는 앱 분석의 후기에서 할 수 있어요.</p></section></div>`);bind()};
  const say=(m,bad)=>{S.msg=m;S.err=!!bad};
  const load=async()=>{S.fail='';try{S.L=(await call('editors')).rows}catch(x){S.fail=x.message||'불러오지 못했어요'}paint()};
  const act=async(a,x,m)=>{if(S.busy)return;S.busy=true;try{await call(a,x);say(m);if(S.F)S.F=S.F.map(y=>y.id===x.who&&a!=='ed_memo'?{...y,on:a==='ed_add'}:y)}catch(z){say(z.message,true)}S.busy=false;await load()};
  const bind=()=>{const R=document.getElementById('edr');
    R.oninput=x=>{if(x.target.id==='edrQ')S.q=x.target.value};
    R.onsubmit=async x=>{x.preventDefault();const f=x.target;
      if(f.dataset.memo)return act('ed_memo',{who:f.dataset.memo,memo:f.querySelector('input').value},'메모를 저장했어요');
      if(S.busy)return;S.busy=true;say('');try{S.F=(await call('ed_find',{q:S.q})).rows}catch(z){S.F=null;say(z.message,true)}S.busy=false;paint();document.getElementById('edrQ')?.focus()};
    R.onclick=x=>{const b=x.target.closest('button');if(!b||b.disabled||S.busy)return;const D=b.dataset;
      if('again' in D){S.L=null;say('');paint();load()}
      else if(D.on){const p=S.F.find(y=>y.id===D.on);if(confirm(`${who(p)} 님을 에디터로 지정할까요? 모든 장소에 여행자 후기를 쓸 수 있게 돼요.`))act('ed_add',{who:D.on},`${who(p)} 님을 에디터로 지정했어요`)}
      else if(D.off){const p=S.L.find(y=>y.id===D.off);if(confirm(`${who(p)} 님의 에디터 지정을 풀까요? 이미 쓴 후기는 남아요.`))act('ed_del',{who:D.off},'지정을 풀었어요')}}};
  S.msg='';paint();await load()};
window.editorsClear=()=>{S.L=S.F=null;S.q=S.msg=S.fail=''};
})();
