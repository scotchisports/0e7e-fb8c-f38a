// Predicted score for one game. Starts from the betting market (spread and total
// imply a score), leans part-way to ESPN's win % and our points model, then adjusts
// for kickoff weather and missing key players. Every adjustment comes back as a chip.
const NFL_MARGIN_SD=13.5;
const logit=p=>Math.log(p/(1-p));
// Win chance from a points margin, and back (logistic stand-in for a normal curve).
const marginToWin=m=>1/(1+Math.exp(-1.702*m/NFL_MARGIN_SD));
const winToMargin=p=>NFL_MARGIN_SD*logit(Math.min(0.98,Math.max(0.02,p)))/1.702;
const round1=n=>Math.round(n*10)/10;

// Missing leaders count, at half weight: the market has usually seen the news.
function injuryHits(ab,injuries,leaders){
  const list=injuries?.[ab]||[], top=leaders?.[ab]||{};
  const hits=[];
  const status=name=>name && list.find(i=>i.name.toLowerCase()===name.toLowerCase() && !/injured reserve/i.test(i.status));
  const roles=[['passingYards','QB',[0,0.75,2,3]],['receivingYards','WR1',[0,0.25,0.75,1]],['rushingYards','RB1',[0,0.2,0.5,0.6]]];
  for(const [cat,role,cost] of roles){
    const hurt=status(top[cat]?.name);
    if(hurt)hits.push({text:`${ab} ${role} ${hurt.sev===1?'Q':hurt.sev===2?'doubtful':'out'}`,points:cost[hurt.sev]});
  }
  const line=list.filter(i=>i.isTrench && i.sev>=2 && !/injured reserve/i.test(i.status)).length;
  if(line>=3)hits.push({text:`${ab} ${line} linemen out`,points:1});
  return hits;
}

function weatherHit(w){
  if(!w || w.indoor || w.wind==null)return [];
  const out=[];
  if(w.wind>=12)out.push({text:Math.round(w.wind)+' mph wind',points:Math.min(5,0.3*(w.wind-10))});
  if(w.snow)out.push({text:'Snow',points:2});
  else if(w.rain>=60)out.push({text:'Rain '+w.rain+'%',points:1.5});
  if(w.temp!=null && w.temp<=20)out.push({text:w.temp+'°F',points:1});
  return out;
}

function predictScore({away,home,homeSp,total,fpiHome,modelTotal,weather,injuries,leaders}){
  const chips=[];
  const mktMargin=Number.isFinite(homeSp)?-homeSp:null;
  const fpiMargin=Number.isFinite(fpiHome) && fpiHome>0 && fpiHome<100?winToMargin(fpiHome/100):null;
  let margin=mktMargin!=null?(fpiMargin!=null?0.7*mktMargin+0.3*fpiMargin:mktMargin):fpiMargin;
  const mktTotal=Number.isFinite(total)?total:null;
  const model=Number.isFinite(modelTotal) && modelTotal>20?modelTotal:null;
  let points=mktTotal!=null?(model!=null?0.85*mktTotal+0.15*model:mktTotal):model;
  if(margin==null || points==null)return null;
  if(mktMargin!=null)chips.push({text:`Market ${home} ${homeSp>0?'+':''}${homeSp} · ${mktTotal??'—'}`,tone:'base'});
  if(fpiMargin!=null)chips.push({text:`ESPN ${home} ${Math.round(fpiHome)}%`,tone:'base'});
  if(model!=null && mktTotal!=null && Math.abs(model-mktTotal)>=3)chips.push({text:`Model total ${model}`,tone:model>mktTotal?'up':'down'});
  for(const hit of weatherHit(weather)){
    points-=hit.points;
    chips.push({text:`${hit.text} −${round1(hit.points)}`,tone:'down'});
  }
  for(const [ab,sign] of [[away,1],[home,-1]])for(const hit of injuryHits(ab,injuries,leaders)){
    if(!hit.points)continue;
    margin+=sign*hit.points; points-=hit.points;
    chips.push({text:`${hit.text} −${round1(hit.points)}`,tone:'down'});
  }
  points=Math.max(20,points);
  const homePts=Math.round((points+margin)/2), awayPts=Math.round((points-margin)/2);
  const lean={};
  if(mktTotal!=null && Math.abs(points-mktTotal)>=1.5)lean.total={side:points>mktTotal?'Over':'Under',line:mktTotal,edge:round1(Math.abs(points-mktTotal))};
  if(mktMargin!=null && Math.abs(margin-mktMargin)>=1.5){
    const homeSide=margin>mktMargin;
    lean.side={team:homeSide?home:away,line:homeSide?homeSp:-homeSp,edge:round1(Math.abs(margin-mktMargin))};
  }
  return {homePts,awayPts:awayPts===homePts && margin!==0?awayPts-(margin>0?1:-1):awayPts,
    margin:round1(margin),total:round1(points),homeWin:marginToWin(margin),chips,lean};
}
