/* 모듈 점검용: 화면이 멈추지 않게 따로 돌면서, 앱과 같은 엔진으로 시험 여행을 짜요 (modcheck.js 가 불러요) */
importScripts('/masterplan.js');
const PL={};
onmessage=e=>{
  const {id,city,places,cfg,taste,ads,trip}=e.data;
  if(places)PL[city]=places;
  try{
    const pl=PL[city],inp={...trip,places:()=>pl,config:cfg};
    inp.boost=MP.tasteBoost({[city]:pl.map(p=>({id:p.id,name:p.name.ko,kind:p.kind,minor:p.minor}))},taste||undefined,trip.taste);
    inp.ads=MP.adPlan(ads||undefined,trip.dates,new Date());
    const o=MP.buildMasterPlans(inp),r={ids:[],move:0,meal:0,early:0,ads:o.ads||[]};
    o.trace.forEach((t,i)=>{r.meal+=t.notes.length;r.early+=t.issues.length;for(const x of t.rows)r.ids.push(x.id);
      const S=o.plans[i].stops;S.forEach((s,j)=>{if(s.id!=='ap'&&S[j+1]?.id!=='fly')r.move+=s.legToNext?.minutes||0})});
    postMessage({id,r});
  }catch(x){postMessage({id,err:String(x?.message||x)})}
};
