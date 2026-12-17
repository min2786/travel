/* 비즈니스 메뉴 + 사업제휴 폼 (시안) */
(function(){
const T={
ko:{biz:'비즈니스',bp:'사업제휴',bps:'제휴·광고 문의 보내기',bm:'비즈니스 모델',bms:'광고 상품과 사업 모델 보기',
 ft:'사업제휴 문의',fd:'남겨 주시면 담당자가 메일로 연락드려요.',
 f1:'회사·상호명',f2:'담당자 이름',f3:'이메일',f4:'연락처',f5:'업종',f6:'문의 유형',f7:'문의 내용',
 o0:'선택해 주세요',i1:'음식점',i2:'카페·디저트',i3:'숙박',i4:'체험·투어',i5:'쇼핑',i6:'뷰티·건강',i7:'지자체·관광기관',i8:'기타',
 k1:'AI 추천 광고',k2:'제휴·협업',k3:'기타',
 ph7:'어떤 제휴를 생각하고 계신지 편하게 적어 주세요.',agree:'문의 답변을 위한 개인정보 수집·이용에 동의해요.',req:'필수',
 send:'문의 보내기',close:'닫기',done:'문의가 접수됐어요',doneP:'확인한 뒤 남겨 주신 메일로 연락드릴게요.',demo:'시안 화면이라 실제로 보내지지는 않아요.',err:'보내지 못했어요. 잠시 뒤 다시 시도해 주세요.',sending:'보내는 중…',bad:'입력한 내용을 다시 확인해 주세요.'},
ja:{biz:'ビジネス',bp:'事業提携',bps:'提携・広告のお問い合わせ',bm:'ビジネスモデル',bms:'広告商品と事業モデルを見る',
 ft:'事業提携のお問い合わせ',fd:'ご記入いただくと、担当者からメールでご連絡します。',
 f1:'会社名・店舗名',f2:'ご担当者名',f3:'メールアドレス',f4:'電話番号',f5:'業種',f6:'お問い合わせの種類',f7:'お問い合わせ内容',
 o0:'選択してください',i1:'飲食店',i2:'カフェ・スイーツ',i3:'宿泊',i4:'体験・ツアー',i5:'ショッピング',i6:'美容・健康',i7:'自治体・観光機関',i8:'その他',
 k1:'AI おすすめ広告',k2:'提携・コラボ',k3:'その他',
 ph7:'お考えの提携内容をお気軽にお書きください。',agree:'お問い合わせへの回答のため、個人情報の収集・利用に同意します。',req:'必須',
 send:'送信する',close:'閉じる',done:'お問い合わせを受け付けました',doneP:'内容を確認のうえ、ご記入のメールアドレスへご連絡します。',demo:'デザイン案の画面のため、実際には送信されません。',err:'送信できませんでした。しばらくしてからもう一度お試しください。',sending:'送信中…',bad:'入力内容をもう一度ご確認ください。'},
en:{biz:'Business',bp:'Partnerships',bps:'Send a partnership or ad inquiry',bm:'Business model',bms:'See our ad product and business model',
 ft:'Partnership inquiry',fd:'Leave your details and our team will reply by email.',
 f1:'Company or shop name',f2:'Contact name',f3:'Email',f4:'Phone',f5:'Industry',f6:'Inquiry type',f7:'Message',
 o0:'Choose one',i1:'Restaurant',i2:'Cafe & dessert',i3:'Stay',i4:'Experiences & tours',i5:'Shopping',i6:'Beauty & wellness',i7:'Local government & tourism',i8:'Other',
 k1:'AI recommendation ads',k2:'Partnership',k3:'Other',
 ph7:'Tell us what kind of partnership you have in mind.',agree:'I agree to the collection and use of my details to answer this inquiry.',req:'Required',
 send:'Send inquiry',close:'Close',done:'Thanks, we got your inquiry',doneP:'We will reply to the email address you gave us.',demo:'This is a design preview, so nothing was actually sent.',err:'We could not send this. Please try again in a moment.',sending:'Sending…',bad:'Please check what you entered and try again.'}
};
const L=()=>T[document.documentElement.lang]?document.documentElement.lang:'ko';
const I={
 bag:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18"/></svg>',
 hand:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16v10H8l-4 4z"/><path d="M8 10h8M8 13h5"/></svg>',
 chart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16"/><path d="M6 15l4-4 3 3 5-6"/><path d="M15 8h3v3"/></svg>'
};
const st=document.createElement('style');
st.textContent=`
.mkb{position:relative;flex:none;font-family:inherit}
.mkb-btn{display:inline-flex;align-items:center;gap:7px;min-height:44px;padding:0 14px;border-radius:99px;border:1px solid rgba(31,45,61,.14);background:#fff;color:#1f2d3d;font:inherit;font-size:15px;font-weight:700;cursor:pointer}
.mkb-btn svg{width:19px;height:19px;flex:none}
.mkb-btn[aria-expanded="true"]{background:#1f2d3d;color:#fff;border-color:#1f2d3d}
.mkb-btn:focus-visible,.mkb-menu a:focus-visible,.mkb-menu button:focus-visible{outline:3px solid #FC573F;outline-offset:2px}
@media(max-width:560px){.mkb-btn{width:44px;padding:0;justify-content:center}.mkb-btn span{display:none}}
.mkb-menu{position:fixed;z-index:50;background:#fff;border-radius:18px;box-shadow:0 18px 50px rgba(31,45,61,.22);padding:8px;border:1px solid #eee5e1}
.mkb-menu[hidden]{display:none}
.mkb-menu a,.mkb-menu button{display:flex;gap:12px;align-items:center;width:100%;min-height:60px;padding:10px 12px;border:0;border-radius:12px;background:none;color:#1f2d3d;text-decoration:none;font:inherit;text-align:left;cursor:pointer}
.mkb-menu a:hover,.mkb-menu button:hover{background:#fff3ef}
.mkb-ic{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;flex:none;background:#ffe3d6;color:#cc3a1f}
.mkb-ic.n{background:#e8edf3;color:#1f2d3d}
.mkb-ic svg{width:21px;height:21px}
.mkb-menu b{display:block;font-size:16px;line-height:1.3}
.mkb-menu small{display:block;font-size:13px;color:#5b6876;line-height:1.4;font-weight:500}
dialog.mkp{border:0;padding:0;border-radius:24px;width:min(560px,calc(100vw - 24px));max-height:calc(100dvh - 24px);color:#1f2d3d;background:#fff;box-shadow:0 30px 80px rgba(20,30,45,.35);font-family:inherit}
dialog.mkp::backdrop{background:rgba(23,33,46,.5);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
@media(max-width:560px){dialog.mkp{width:100vw;max-width:100vw;margin:auto 0 0;border-radius:24px 24px 0 0;max-height:92dvh}}
.mkp-in{padding:26px clamp(18px,5vw,30px) calc(24px + env(safe-area-inset-bottom,0px));overflow:auto;max-height:inherit}
.mkp-top{display:flex;align-items:flex-start;gap:12px;margin-bottom:18px}
.mkp-top h3{font-size:22px;margin:0 0 4px;line-height:1.3}
.mkp-top p{margin:0;color:#5b6876;font-size:15px}
.mkp-x{margin-left:auto;flex:none;width:44px;height:44px;border-radius:99px;border:0;background:#f3f1ef;color:#1f2d3d;font-size:22px;line-height:1;cursor:pointer}
.mkp form{display:grid;gap:14px}
.mkp form[hidden],.mkp-done[hidden]{display:none}
.mkp .two{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media(max-width:480px){.mkp .two{grid-template-columns:1fr}}
.mkp label{display:grid;gap:6px;font-size:14px;font-weight:700}
.mkp label i{font-style:normal;color:#cc3a1f;font-weight:700;margin-left:4px;font-size:12px}
.mkp input,.mkp select,.mkp textarea{font:inherit;font-size:16px;font-weight:500;color:#1f2d3d;background:#f7f5f3;border:1.5px solid #ebe5e1;border-radius:12px;min-height:48px;padding:10px 14px;width:100%}
.mkp textarea{min-height:120px;resize:vertical}
.mkp input:focus,.mkp select:focus,.mkp textarea:focus{outline:none;border-color:#FC573F;background:#fff}
.mkp .kinds{display:flex;flex-wrap:wrap;gap:8px;border:0;padding:0;margin:0}
.mkp .kinds legend{font-size:14px;font-weight:700;margin-bottom:6px;padding:0}
.mkp .kinds label{display:inline-flex;align-items:center;gap:0;font-weight:600}
.mkp .kinds input{position:absolute;opacity:0;width:1px;height:1px}
.mkp .kinds span{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:99px;border:1.5px solid #ebe5e1;background:#fff;cursor:pointer}
.mkp .kinds input:checked+span{background:#1f2d3d;color:#fff;border-color:#1f2d3d}
.mkp .kinds input:focus-visible+span{outline:3px solid #FC573F;outline-offset:2px}
.mkp .agree{display:flex;align-items:flex-start;gap:10px;font-weight:500;font-size:14px;color:#3d4a58}
.mkp .agree input{width:22px;height:22px;min-height:0;flex:none;margin:1px 0 0;accent-color:#FC573F}
.mkp .send{min-height:52px;border:0;border-radius:99px;background:#FC573F;color:#fff;font:inherit;font-size:17px;font-weight:800;cursor:pointer}
.mkp .send:focus-visible{outline:3px solid #1f2d3d;outline-offset:3px}
.mkp-done{text-align:center;padding:30px 6px 10px}
.mkp-done .ok{width:64px;height:64px;border-radius:99px;margin:0 auto 14px;display:grid;place-items:center;background:#e3f4ea;color:#17673a}
.mkp-done h3{font-size:22px;margin:0 0 8px}
.mkp-done p{color:#5b6876;margin:0 0 20px}
.mkp-err{margin:0;color:#a12a1e;background:#fbe4e1;border-radius:12px;padding:10px 14px;font-size:14px}
.mkp [aria-invalid="true"]{border-color:#d2442c;background:#fff5f3}
.mkp .send:disabled{opacity:.6;cursor:default}
.mkp-done .mkp-demo{font-size:13px;margin-top:-10px}
.mkp-done button{min-height:48px;padding:0 26px;border-radius:99px;border:0;background:#1f2d3d;color:#fff;font:inherit;font-weight:700;cursor:pointer}
`;
document.head.appendChild(st);

const opt=(k,n)=>Array.from({length:n},(_,i)=>`<option value="${k}${i+1}" data-b="${k}${i+1}"></option>`).join('');
const dlg=document.createElement('dialog');
dlg.className='mkp';dlg.setAttribute('aria-labelledby','mkp-t');
dlg.innerHTML=`<div class="mkp-in">
 <div class="mkp-top"><div><h3 id="mkp-t" data-b="ft"></h3><p data-b="fd"></p></div><button type="button" class="mkp-x" data-close data-ba="aria-label:close">×</button></div>
 <form novalidate>
  <div class="two">
   <label><span><span data-b="f1"></span><i data-b="req"></i></span><input name="company" required autocomplete="organization"></label>
   <label><span><span data-b="f2"></span><i data-b="req"></i></span><input name="name" required autocomplete="name"></label>
  </div>
  <div class="two">
   <label><span><span data-b="f3"></span><i data-b="req"></i></span><input name="email" type="email" required autocomplete="email" inputmode="email"></label>
   <label><span data-b="f4"></span><input name="phone" type="tel" autocomplete="tel" inputmode="tel"></label>
  </div>
  <label><span data-b="f5"></span><select name="industry"><option value="" data-b="o0"></option>${opt('i',8)}</select></label>
  <fieldset class="kinds"><legend data-b="f6"></legend>
   <label><input type="radio" name="kind" value="ad" checked><span data-b="k1"></span></label>
   <label><input type="radio" name="kind" value="partner"><span data-b="k2"></span></label>
   <label><input type="radio" name="kind" value="etc"><span data-b="k3"></span></label>
  </fieldset>
  <label><span><span data-b="f7"></span><i data-b="req"></i></span><textarea name="msg" required data-ba="placeholder:ph7"></textarea></label>
  <label class="agree"><input type="checkbox" name="agree" required><span data-b="agree"></span></label>
  <input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">
  <p class="mkp-err" role="alert" hidden data-b="err"></p>
  <button class="send" type="submit" data-b="send"></button>
 </form>
 <div class="mkp-done" hidden>
  <div class="ok"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
  <h3 data-b="done"></h3><p data-b="doneP"></p><p class="mkp-demo" hidden data-b="demo"></p><button type="button" data-close data-b="close"></button>
 </div>
</div>`;
document.body.appendChild(dlg);
const form=dlg.querySelector('form'),done=dlg.querySelector('.mkp-done');
const errEl=form.querySelector('.mkp-err'),sendBtn=form.querySelector('.send'),demoEl=done.querySelector('.mkp-demo');
const showDone=demo=>{demoEl.hidden=!demo;form.hidden=true;done.hidden=false;done.querySelector('button').focus()};
form.addEventListener('submit',async e=>{e.preventDefault();errEl.hidden=true;if(!form.reportValidity())return;
 const f=new FormData(form),v=k=>String(f.get(k)||'').trim();
 const body={company:v('company'),name:v('name'),email:v('email'),phone:v('phone'),industry:v('industry'),kind:v('kind')||'ad',message:v('msg'),lang:L(),agree:!!f.get('agree'),website:v('website')};
 if(document.documentElement.dataset.api!=='1'){showDone(true);return}
 sendBtn.disabled=true;sendBtn.textContent=T[L()].sending;
 try{const r=await fetch('/api/partner',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  if(r.ok)showDone(false);else if(r.status===404||r.status===405)showDone(true);
  else{let j={};try{j=await r.json()}catch(_){}
   if(r.status===400&&j.field){const m={message:'msg'},el=form.elements[m[j.field]||j.field];if(el&&el.focus){el.setAttribute('aria-invalid','true');el.focus();el.addEventListener('input',()=>el.removeAttribute('aria-invalid'),{once:true})}}
   throw r.status}
 }catch(s){errEl.textContent=T[L()][s===400?'bad':'err'];errEl.hidden=false}
 finally{sendBtn.disabled=false;sendBtn.textContent=T[L()].send}
});
dlg.addEventListener('click',e=>{if(e.target.closest('[data-close]')||e.target===dlg)dlg.close()});
dlg.addEventListener('close',()=>{if(!done.hidden)form.reset();form.hidden=false;done.hidden=true;errEl.hidden=true});
const openPartner=()=>{menu&&close();if(typeof dlg.showModal==='function')dlg.showModal();else dlg.setAttribute('open','')};
document.addEventListener('click',e=>{if(e.target.closest('[data-open-partner]')){e.preventDefault();openPartner()}});

let menu=null,btn=null;
const anchor=document.querySelector('header .pill')||document.getElementById('lang-top');
if(anchor){
 const w=document.createElement('div');w.className='mkb';
 w.innerHTML=`<button type="button" class="mkb-btn" aria-expanded="false" aria-controls="mkb-menu" aria-haspopup="true">${I.bag}<span data-b="biz"></span></button>`;
 anchor.parentNode.insertBefore(w,anchor);
 btn=w.querySelector('button');
 menu=document.createElement('div');menu.className='mkb-menu';menu.id='mkb-menu';menu.hidden=true;
 menu.innerHTML=`<button type="button" data-open-partner><span class="mkb-ic">${I.hand}</span><span><b data-b="bp"></b><small data-b="bps"></small></span></button>
 <a href="business.html"><span class="mkb-ic n">${I.chart}</span><span><b data-b="bm"></b><small data-b="bms"></small></span></a>`;
 document.body.appendChild(menu);
 const place=()=>{const r=btn.getBoundingClientRect(),vw=document.documentElement.clientWidth,wd=Math.min(300,vw-24);
  menu.style.width=wd+'px';menu.style.top=(r.bottom+8)+'px';menu.style.left=Math.max(12,Math.min(r.right-wd,vw-wd-12))+'px'};
 btn.addEventListener('click',()=>{if(menu.hidden){place();menu.hidden=false;btn.setAttribute('aria-expanded','true')}else close()});
 document.addEventListener('click',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!btn.contains(e.target))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){close();btn.focus()}});
 addEventListener('scroll',()=>{if(!menu.hidden)close()},{passive:true});
 addEventListener('resize',()=>{if(!menu.hidden)place()});
}
function close(){if(menu){menu.hidden=true;btn.setAttribute('aria-expanded','false')}}

const tr=()=>{const t=T[L()];
 document.querySelectorAll('[data-b]').forEach(e=>{e.textContent=t[e.dataset.b]});
 document.querySelectorAll('[data-ba]').forEach(e=>{e.dataset.ba.split(',').forEach(p=>{const[a,k]=p.split(':');e.setAttribute(a,t[k])})});
 if(btn)btn.setAttribute('aria-label',t.biz);};
new MutationObserver(tr).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
tr();
})();
