/* 가볼만한곳디비 (민 2026-12-28): 유튜브·블로그·커뮤니티·기사에서 모은 전국 맛집·가볼 곳 리스트.
   리스트는 서버에만 있고 admin-spotlist 함수가 승인된 관리자에게만 보내요. 이 파일은 로그인 없이도 주소로 열려요. 가게 이름이나 숫자를 적지 않아요.
   받은 자료는 화면이 열려 있는 동안만 기억하고(브라우저에 저장 안 함) 로그아웃하면 지워요. */
const SP={sum:null,got:{},city:'seoul',k:'a',s:'',kr:false,multi:false,by:'n',q:'',n:50,err:''};
const SP_K={e:'맛집',c:'카페',b:'술집',s:'쇼핑',m:'시장',v:'볼거리',d:'체험'};
const SP_S={p:'추천 중 (K-Pick)',r:'추천 중',d:'DB에 있음',n:'아직 DB에 없음'};
const SP_R=[['특별시·광역시','seoul 서울 busan 부산 daegu 대구 incheon 인천 gwangju 광주 daejeon 대전 ulsan 울산 sejong 세종'],['경기','suwon 수원 seongnam 성남 uijeongbu 의정부 anyang 안양 bucheon 부천 gwangmyeong 광명 pyeongtaek 평택 dongducheon 동두천 ansan 안산 goyang 고양 gwacheon 과천 guri 구리 namyangju 남양주 osan 오산 siheung 시흥 gunpo 군포 uiwang 의왕 hanam 하남 yongin 용인 paju 파주 icheon 이천 anseong 안성 gimpo 김포 hwaseong 화성 gwangju-gg 광주(경기) yangju 양주 pocheon 포천 yeoju 여주'],['강원','chuncheon 춘천 wonju 원주 gangneung 강릉 donghae 동해 taebaek 태백 sokcho 속초 samcheok 삼척'],['충북','cheongju 청주 chungju 충주 jecheon 제천'],['충남','cheonan 천안 gongju 공주 boryeong 보령 asan 아산 seosan 서산 nonsan 논산 gyeryong 계룡 dangjin 당진'],['전북','jeonju 전주 gunsan 군산 iksan 익산 jeongeup 정읍 namwon 남원 gimje 김제'],['전남','mokpo 목포 yeosu 여수 suncheon 순천 naju 나주 gwangyang 광양'],['경북','pohang 포항 gyeongju 경주 gimcheon 김천 andong 안동 gumi 구미 yeongju 영주 yeongcheon 영천 sangju 상주 mungyeong 문경 gyeongsan 경산'],['경남','changwon 창원 jinju 진주 tongyeong 통영 sacheon 사천 gimhae 김해 miryang 밀양 geoje 거제 yangsan 양산'],['제주','jeju 제주 seogwipo 서귀포']].map(([r,t])=>[r,t.match(/\S+ \S+/g).map(x=>x.split(' '))]);
const SP_C=Object.fromEntries(SP_R.flatMap(r=>r[1]));
const spN=n=>Number(n||0).toLocaleString('ko-KR');
const spAdd=o=>Object.values(o||{}).reduce((a,v)=>a+v[0]+v[1]+v[2],0),spAll=x=>spAdd(x.k)+spAdd(x.o);
const spClear=()=>{SP.sum=null;SP.got={};SP.q='';SP.err=''};
const spGet=async city=>(await apiRaw('list',{city},APIL,true)).v;
const spUrl=u=>/^https?:\/\//i.test(u)?u:'#';
function spRows(){
  const q=SP.q.trim().toLowerCase().replace(/\s/g,''),L=SP.got[SP.city]||[];
  return L.filter(x=>(SP.k==='a'||x.k===SP.k)&&(!SP.s||SP.s.includes(x.s))&&(!SP.kr||x.kr>1)&&(!SP.multi||x.n>1)&&(!q||[x.name,x.sub,x.menu,x.area].join('').toLowerCase().replace(/\s/g,'').includes(q)))
    .sort((a,b)=>b[SP.by]-a[SP.by]||b.n-a.n||b.kr-a.kr);
}
const spItem=(x,i)=>`<li><span class="num sp-i">${i+1}</span><div><b>${esc(x.name)}</b> <span class="chip sp-${esc(x.s)}">${SP_S[x.s]||''}</span>
  <p>${esc([SP_K[x.k],x.sub,x.menu,x.area].filter(Boolean).join(' · '))}</p>${x.b!=null?`<p>${x.b?'가게 명단에 영업 중':'가게 명단에는 문 닫음'}${x.a?' · '+esc(x.a):''}</p>`:''}${x.note?`<p>${esc(x.note)}</p>`:''}
  <details><summary>나온 글 보기 (${esc(Object.entries(x.t||{}).map(([a,b])=>a+' '+b).join(', '))})</summary><ul>${(x.src||[]).map(v=>`<li><a href="${esc(spUrl(v[3]))}" target="_blank" rel="noopener noreferrer">${esc(v[0])} · ${esc(v[1])}</a> <span>${esc(v[2]||'날짜 모름')}</span></li>`).join('')}</ul></details></div>
  <div class="sp-ct num"><b>${esc(x.n)}</b><small>한국 글 ${esc(x.kr)}</small></div></li>`;
function spList(){
  const e=$('splist');if(!e)return;
  if(SP.err){e.innerHTML=`<div class="empty" role="alert">${esc(SP.err)}<br><br><button class="btn g" data-sp="again|">다시 불러오기</button></div>`;return}
  if(!SP.got[SP.city]){e.innerHTML='<div class="empty" role="status">리스트를 불러오는 중이에요</div>';return}
  const r=spRows();
  e.innerHTML=`<p class="sp-c" role="status">${r.length?spN(r.length)+'곳':'맞는 곳이 없어요. 이름이나 조건을 바꿔 보세요.'}</p><ol class="sp-l">${r.slice(0,SP.n).map(spItem).join('')}</ol>${r.length>SP.n?`<button class="btn g w" data-sp="more|">더 보기 (남은 ${spN(r.length-SP.n)}곳)</button>`:''}`;
}
function spTop(){
  const e=$('sptop');if(!e||!SP.sum)return;
  const S=Object.fromEntries(SP.sum.map(x=>[x.id,x])),x=S[SP.city],M={};
  for(const a in SP_K){const p=x.k[a],q=x.o[a];if(p||q)M[a]=[0,1,2].map(i=>(p?.[i]||0)+(q?.[i]||0))}
  if(SP.k!=='a'&&!M[SP.k])SP.k='a';
  const sum=v=>v[0]+v[1]+v[2],T=Object.values(M).reduce((a,v)=>a.map((y,i)=>y+v[i]),[0,0,0]);
  const card=(k,l,v)=>`<button data-sp="k|${k}" aria-pressed="${SP.k===k}"><span>${l}</span><b class="num">${spN(sum(v))}</b><small>추천 중 ${spN(v[0])}</small></button>`;
  const tg=(d,l,on)=>`<button class="btn g s" data-sp="${d}" aria-pressed="${on}">${l}</button>`;
  e.innerHTML=`<label class="fld sp-city"><span>도시</span><select id="spcity">${SP_R.map(([r,cs])=>{const g=cs.filter(c=>S[c[0]]);return g.length?`<optgroup label="${r} ${spN(g.reduce((a,c)=>a+spAll(S[c[0]]),0))}곳">${g.map(c=>`<option value="${c[0]}"${c[0]===SP.city?' selected':''}>${c[1]} ${spN(spAll(S[c[0]]))}곳</option>`).join('')}</optgroup>`:''}).join('')}</select></label>
  <div class="sp-k" role="group" aria-label="분류">${card('a','전체',T)}${Object.keys(M).map(a=>card(a,SP_K[a],M[a])).join('')}</div>
  <div class="sp-f" role="group" aria-label="앱에 들어 있는지">${tg('s|','모두',!SP.s)}${tg('s|pr','추천 중',SP.s==='pr')}${tg('s|d','DB에 있음',SP.s==='d')}${tg('s|n','아직 DB에 없음',SP.s==='n')}</div>
  <div class="sp-f" role="group" aria-label="더 거르기">${tg('multi|','2군데 이상 나온 곳만',SP.multi)}${tg('kr|','한국 글 2개 이상만',SP.kr)}</div>`;
}
async function spLoad(){
  const c=SP.city;SP.err='';spTop();spList();
  if(!SP.got[c])try{const v=await spGet(c);SP.got[c]=v}catch(e){if(SP.city===c)SP.err=e.message}
  if(tab==='spots'&&SP.city===c)spList();
}
async function spotTab(){
  put('spots','사람들이 많이 말한 맛집과 가볼 곳이에요. 승인된 관리자만 볼 수 있어요','<div class="pan"><div class="empty" role="status">리스트를 불러오는 중이에요</div></div>');
  if(!SP.sum)try{SP.sum=await spGet('summary')}catch(e){if(tab==='spots')put('spots','',`<div class="pan"><div class="empty" role="alert">${esc(e.message)}<br><br><button class="btn g" onclick="show('spots')">다시 불러오기</button></div></div>`);return}
  if(tab!=='spots'||!SP.sum)return;
  put('spots',`전국 ${SP.sum.length}개 시, ${spN(SP.sum.reduce((a,x)=>a+spAll(x),0))}곳이에요. 승인된 관리자만 볼 수 있어요`,`<div class="pan"><div id="sptop"></div>
   <div class="sp-q"><label class="fld"><span>이름·메뉴·동네로 찾기</span><input id="spq" type="search" autocomplete="off" value="${esc(SP.q)}"></label><label class="fld"><span>차례</span><select id="spby">${[['n','많이 나온 차례'],['kr','한국 글이 많은 차례'],['new','2024년 뒤 글이 많은 차례']].map(([v,l])=>`<option value="${v}"${v===SP.by?' selected':''}>${l}</option>`).join('')}</select></label></div>
   <div id="splist"></div></div>
   <p class="hint">큰 숫자는 그 집을 말한 사람과 채널의 수예요. 회사 안에서만 보는 자료이니 화면이나 파일을 밖에 보내지 마세요.</p>`);
  const m=$('main');
  m.oninput=e=>{if(e.target.id==='spq'){SP.q=e.target.value;SP.n=50;spList()}};
  m.onchange=e=>{if(e.target.id==='spcity'){SP.city=e.target.value;SP.n=50;spLoad();$('spcity').focus()}else if(e.target.id==='spby'){SP.by=e.target.value;SP.n=50;spList()}};
  m.onclick=e=>{const d=e.target.closest('[data-sp]')?.dataset.sp;if(!d)return;const [k,v]=d.split('|');
    if(k==='again')return spLoad();
    if(k==='more'){SP.n+=100;return spList()}
    if(k==='kr'||k==='multi')SP[k]=!SP[k];else SP[k]=v;
    SP.n=50;spTop();spList();$('sptop').querySelector(`[data-sp="${d}"]`)?.focus({preventScroll:true})};
  spLoad();
}
