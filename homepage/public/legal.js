/* 이용약관·개인정보 처리방침 페이지: legal-data.js 의 글을 고른 언어로 그려요. <body data-doc="terms|privacy"> */
{
  const doc=document.body.dataset.doc==='privacy'?'PRIVACY':'TERMS';
  const L=window.LEGAL,box=document.getElementById('doc'),eff=document.getElementById('eff');
  const el=(t,txt)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;return e};
  const draw=lang=>{
    const blocks=(L[doc]&&L[doc][lang])||L[doc].ko;
    box.replaceChildren();
    let list=null;
    blocks.forEach(b=>{
      if('li' in b){
        if(!list){list=el('ol');box.append(list)}
        const li=el('li',b.li);if(b.n)li.value=b.n;list.append(li);return;
      }
      list=null;
      if('h' in b)box.append(el('h2',b.h));
      else if('p' in b)box.append(el('p',b.p));
      else if('table' in b){
        const wrap=el('div');wrap.className='tw';const t=el('table');
        b.table.forEach((r,i)=>{const tr=el('tr');r.forEach(c=>tr.append(el(i?'td':'th',c)));t.append(tr)});
        wrap.append(t);box.append(wrap);
      }
    });
    const e=L.EFFECTIVE&&L.EFFECTIVE[lang];
    eff.hidden=!e;if(e)eff.querySelector('b').textContent=e;
  };
  mkI18n(window.LEGAL_T||{},draw);
}
