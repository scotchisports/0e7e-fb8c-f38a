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

// News the line has already moved for is treated as priced in: only the part
// beyond the move since open counts. spMove and totMove are ESPN open → now.
function unpriced(news,moved){
  if(!Number.isFinite(moved) || !news || Math.sign(news)!==Math.sign(moved))return news;
  return Math.sign(news)*Math.max(0,Math.abs(news)-Math.abs(moved));
}

function predictScore({away,home,homeSp,total,fpiHome,modelTotal,weather,injuries,leaders,spMove,totMove}){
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
  let totalNews=0, marginNews=0;
  for(const hit of weatherHit(weather)){
    totalNews-=hit.points;
    chips.push({text:`${hit.text} −${round1(hit.points)}`,tone:'down',news:true});
  }
  for(const [ab,sign] of [[away,1],[home,-1]])for(const hit of injuryHits(ab,injuries,leaders)){
    if(!hit.points)continue;
    marginNews+=sign*hit.points; totalNews-=hit.points;
    chips.push({text:`${hit.text} −${round1(hit.points)}`,tone:'down',news:true});
  }
  const totalUsed=mktTotal!=null?unpriced(totalNews,totMove):totalNews;
  const marginUsed=mktMargin!=null?unpriced(marginNews,spMove):marginNews;
  points+=totalUsed; margin+=marginUsed;
  if(Math.abs(totalNews-totalUsed)>=0.5 || Math.abs(marginNews-marginUsed)>=0.5)
    chips.push({text:'Line already moved · priced in',tone:'base'});
  // Fully priced news stays visible but greyed out.
  if(Math.abs(totalUsed)<0.5 && Math.abs(marginUsed)<0.5)for(const c of chips)if(c.news)c.tone='base';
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

// Chance of each market. Start from the bookmaker's own chance (margin removed), then
// shift it by how far our prediction differs from the line. With one price missing,
// fall back to curves around the prediction. Value only appears where we disagree.
const NFL_TOTAL_SD=10;
function normalCdf(z){
  const t=1/(1+0.3275911*Math.abs(z));
  const y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-z*z/2);
  return z>=0?(1+y)/2:(1-y)/2;
}
const shift=(p,points,sd)=>1/(1+Math.exp(-(logit(p)+1.702*points/sd)));
// Best bet for a chosen risk: the chilli decides how likely the leg should be; value breaks ties.
// Tier targets run from Mild (about 72% to win) to Super extra hot (about 20%).
const BET_HEAT_TARGET=[0.72,0.58,0.45,0.32,0.2];
function marketChances(pred,legs,lines){
  const by=Object.fromEntries(legs.filter(Boolean).map(l=>[l.id.split(':').pop(),l.odds]));
  const ok=Number.isFinite;
  const fair=(a,b)=>by[a]>1 && by[b]>1?(1/by[a])/(1/by[a]+1/by[b]):null;
  const sideMove=ok(lines.homeSp)?pred.margin+lines.homeSp:0;
  const totalMove=ok(lines.total)?pred.total-lines.total:0;
  const pair=(a,b,market,move,sd,fallback)=>{
    const p=market!=null?shift(market,move,sd):fallback;
    return p==null?{}:{[a]:p,[b]:1-p};
  };
  return {
    ...pair('hml','aml',fair('hml','aml'),sideMove,NFL_MARGIN_SD,pred.homeWin),
    ...pair('hsp','asp',fair('hsp','asp'),sideMove,NFL_MARGIN_SD,ok(lines.homeSp)?normalCdf((pred.margin+lines.homeSp)/NFL_MARGIN_SD):null),
    ...pair('ov','un',fair('ov','un'),totalMove,NFL_TOTAL_SD,ok(lines.total)?normalCdf(totalMove/NFL_TOTAL_SD):null)
  };
}
function bestBet(pred,legs,lines,tier){
  if(!pred)return null;
  const chance=marketChances(pred,legs,lines);
  const target=BET_HEAT_TARGET[tier]??BET_HEAT_TARGET[0];
  const scored=legs.filter(Boolean).map(leg=>{
    const p=chance[leg.id.split(':').pop()];
    if(!Number.isFinite(p) || !(leg.odds>1))return null;
    const edge=p*leg.odds-1;
    return {leg,p,edge,score:edge-2*Math.abs(p-target)};
  }).filter(Boolean).sort((a,b)=>b.score-a.score);
  return scored[0]||null;
}
