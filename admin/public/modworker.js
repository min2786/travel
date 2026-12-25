/* 모듈 점검용: 화면이 멈추지 않게 따로 돌면서, 앱과 같은 엔진으로 시험 여행을 짜요 (modcheck.js 가 불러요) */
importScripts('/masterplan.js');
const PL={};
onmessage=e=>{
  const {id,places,cfg,taste,local,ads,trip,transport}=e.data;
  Object.assign(PL,places);
  try{
    const cs=[...new Set(trip.days.flat())],inp={...trip,places:c=>PL[c]||[],config:cfg,transport};
    const flat=Object.fromEntries(cs.map(c=>[c,PL[c].map(p=>({id:p.id,name:p.name.ko,kind:p.kind,minor:p.minor}))]));
    inp.boost=MP.withLocal(MP.tasteBoost(flat,taste||undefined,trip.taste),flat,local||undefined);
    inp.ads=MP.adPlan(ads||undefined,trip.dates,new Date());
    const o=MP.buildMasterPlans(inp),r={ids:[],move:0,meal:0,early:0,air:0,hop:0,late:0,ads:o.ads||[]};
    o.trace.forEach((t,i)=>{r.meal+=t.notes.length;r.early+=t.issues.length;r.late+=t.issues.filter(x=>x.includes('late_for_deadline')).length;for(const x of t.rows)r.ids.push(x.id);
      const S=o.plans[i].stops;S.forEach((s,j)=>{const l=s.legToNext;if(!l)return;if(s.id==='ap'||S[j+1]?.id==='fly')r.air+=l.minutes;else{r.move+=l.minutes;if(l.mode==='train'||l.art==='limo')r.hop+=l.minutes}})});
    postMessage({id,r});
  }catch(x){postMessage({id,err:String(x?.message||x)})}
};
