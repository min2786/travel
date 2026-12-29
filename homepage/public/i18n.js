/* 언어: 사용자가 고른 것 > 접속 지역 추정 > 한국어.
   Cloudflare Worker 가 request.cf.country 로 <html data-geo="JP"> 처럼 넣어 주면 그걸 먼저 쓰고,
   없으면 시간대·브라우저 언어로 정해요. */
window.mkI18n=function(D,onChange){
  const KEY='michikusa-lang',els=[...document.querySelectorAll('[data-t]')],ko={};
  els.forEach(e=>ko[e.dataset.t]=e.innerHTML);
  const attrs=[...document.querySelectorAll('[data-ta]')],koA={};
  attrs.forEach(e=>e.dataset.ta.split(',').forEach(p=>{const[a,k]=p.split(':');koA[k]=e.getAttribute(a)}));
  const guess=()=>{
    const g=document.documentElement.dataset.geo;
    if(g)return g==='KR'?'ko':g==='JP'?'ja':'en';
    let tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){}
    if(tz==='Asia/Seoul')return'ko';if(tz==='Asia/Tokyo')return'ja';
    const l=(navigator.languages&&navigator.languages[0]||navigator.language||'').toLowerCase();
    if(!l)return'ko';if(l.startsWith('ko'))return'ko';if(l.startsWith('ja'))return'ja';return'en';
  };
  let saved=null;try{saved=localStorage.getItem(KEY)}catch(e){}
  const set=(lang,keep)=>{
    if(!['ko','ja','en'].includes(lang))lang='ko';
    document.documentElement.lang=lang;
    els.forEach(e=>{const k=e.dataset.t;e.innerHTML=lang==='ko'?ko[k]:(D[lang]&&D[lang][k])||ko[k]});
    attrs.forEach(e=>e.dataset.ta.split(',').forEach(p=>{const[a,k]=p.split(':');e.setAttribute(a,lang==='ko'?koA[k]:(D[lang]&&D[lang][k])||koA[k])}));
    // 이름만 있는 칸: 일본어는 새 이름이 정해질 때까지 예전 이름
    document.querySelectorAll('[data-nm]').forEach(e=>e.textContent=lang==='ja'?'ミチクサ韓国':'Local-Picks');
    document.querySelectorAll('.lang').forEach(s=>s.value=lang);
    if(keep)try{localStorage.setItem(KEY,lang)}catch(e){}
    onChange&&onChange(lang);
  };
  document.querySelectorAll('.lang').forEach(s=>s.addEventListener('change',()=>set(s.value,1)));
  set(saved||guess());
};
