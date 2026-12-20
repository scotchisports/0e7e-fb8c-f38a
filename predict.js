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
  // erf takes z / sqrt(2) when approximating the standard normal CDF.
  const t=1/(1+0.3275911*Math.abs(z)/Math.SQRT2);
  const y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-z*z/2);
  return z>=0?(1+y)/2:(1-y)/2;
}
const shift=(p,points,sd)=>1/(1+Math.exp(-(logit(p)+1.702*points/sd)));
// Each chilli raises the minimum decimal quote. Rank by expected return within it.
const BET_ODDS_FLOOR=[1,1.75,2,2.5,4];
const passesFloor=(row,tier)=>row.leg.odds>=(BET_ODDS_FLOOR[tier]??1);
// Player chillies are price bands, so each heat finds a different kind of bet: Mild a
// likely one, Super extra hot a long shot. A minimum alone let one long shot win every heat.
const PROP_BANDS=[[1.01,1.75],[1.75,2],[2,2.5],[2.5,4],[4,8]];
// A QB scores mostly by running, so only a QB priced like a running threat is a pick.
// QB catches are trick plays. The full prop list still shows both.
const QB_TD_MAX_ODDS=4;
function sensibleProp(prop,odds){
  if(prop?.pos!=='QB')return true;
  if(prop.k==='rec' || prop.k==='recs')return false;
  return prop.k!=='td' || odds<=QB_TD_MAX_ODDS;
}
const inPropBand=(odds,tier)=>{const [lo,hi]=PROP_BANDS[tier]??PROP_BANDS[0];return odds>=lo && odds<hi};
// col: 0 ML/Spread, 1 Over/Under, 2 Player.
const fitsHeat=(row,tier,col)=>col===2?inPropBand(row.leg.odds,tier) && sensibleProp(row.prop,row.leg.odds):passesFloor(row,tier);
function heatName(tier,col){
  if(col!==2)return tier?BET_ODDS_FLOOR[tier].toFixed(2)+'+':'Any odds';
  const [lo,hi]=PROP_BANDS[tier]??PROP_BANDS[0];
  return tier?lo.toFixed(2)+'–'+(tier===PROP_BANDS.length-1?hi.toFixed(2):(hi-0.01).toFixed(2)):'Under '+hi.toFixed(2);
}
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
// extra: more candidates already priced, e.g. player props: [{leg,p}].
function bestBet(pred,legs,lines,tier,extra=[],col=0){
  if(!pred && !extra.length)return null;
  const chance=pred?marketChances(pred,legs,lines):{};
  const game=legs.filter(Boolean).map(leg=>({leg,p:chance[leg.id.split(':').pop()]}));
  const scored=[...game,...extra].map(({leg,p,prop})=>{
    if(!Number.isFinite(p) || !(leg.odds>1) || !fitsHeat({leg,prop},tier,col))return null;
    const edge=p*leg.odds-1;
    return {leg,p,edge,prop};
  }).filter(Boolean).sort((a,b)=>Math.abs(a.edge-b.edge)<1e-10?b.p-a.p:b.edge-a.edge);
  return scored[0]||null;
}

// Player props. Each prop is one side (over, under or "yes" to score) priced by
// several books at their own lines. Our middle starts at the books' consensus line,
// leans a quarter of the way to Covers' projection, then moves with our predicted team score,
// and kickoff wind. Chances use simple spreads per market.
const PROP_NAMES={pass:'pass yds',ptd:'pass TDs',rush:'rush yds',rec:'rec yds',recs:'catches',td:'anytime TD'};
const medianSorted=xs=>(xs[(xs.length-1)>>1]+xs[xs.length>>1])/2;
const PASS_KINDS=new Set(['pass','ptd','rec','recs']);
function poissonAtLeast(k,lambda){
  let term=Math.exp(-lambda),below=0;
  for(let i=0;i<k;i++){below+=term;term*=lambda/(i+1)}
  return Math.max(0,1-below);
}
// 'J. Milton' matches 'Joe Milton III': suffixes and full stops are ignored.
const nameWords=name=>String(name).toLowerCase().replace(/\./g,'').split(/\s+/).filter(w=>w && !/^(jr|sr|ii|iii|iv|v)$/.test(w));
const sameName=(short,full)=>{
  const [a,...rest]=nameWords(short), words=nameWords(full);
  const last=rest.join(' ');
  return !!a && !!last && words.slice(1).join(' ')===last &&
    (a.length===1?words[0]?.[0]===a:words[0]===a);
};
// ctx: {teamPts:{AB:[ours,market]}, wind, snow, injuries}
function propChances(prop,ctx){
  const status=(ctx.injuries?.[prop.t]||[]).find(i=>sameName(prop.full||prop.p,i.name));
  if(status && status.sev>=2)return {out:true,status};
  const [ours,market]=ctx.teamPts?.[prop.t]||[];
  const ratio=ours>0 && market>0?ours/market:1;
  const wind=Math.max(0,(ctx.wind||0)-12);
  // Prop lines go up after injury news and usually some weather news, so wind counts at
  // half the game-total rate and missing teammates are left to the line itself.
  let factor=PASS_KINDS.has(prop.k)?Math.max(0.85,1-0.006*wind)*(ctx.snow?0.95:1):prop.k==='rush'?1+0.003*wind:1;
  factor*=prop.k==='rush'?Math.pow(ratio,0.3):prop.k==='td'||prop.k==='ptd'?ratio:Math.pow(ratio,0.5);
  const notes=[];
  if(wind>=3 && prop.k!=='td')notes.push(Math.round(ctx.wind)+' mph');
  if(status?.sev===1)notes.push('Q');
  const lines=Object.values(prop.b).map(([line])=>line).filter(Number.isFinite).sort((a,b)=>a-b);
  const books=Object.entries(prop.b);
  let chance;
  if(prop.k==='td'){
    // Market chance from the best-supported price, less a typical 10% margin.
    const prices=books.map(([,[,d]])=>d).sort((a,b)=>a-b), mid=medianSorted(prices);
    const fromMarket=-Math.log(1-Math.min(0.95,1/mid/1.1));
    const lambda=(Number.isFinite(prop.proj)?0.75*fromMarket+0.25*prop.proj:fromMarket)*factor;
    chance=()=>1-Math.exp(-lambda);
  } else {
    if(!lines.length)return null;
    const sdOf=m=>prop.k==='pass'?60:prop.k==='rush'?Math.max(12,0.45*m):Math.max(10,0.6*m);
    // Touchdowns and catches are small whole numbers: count them, don't smooth them.
    const overAt=(line,m)=>prop.k==='ptd'||prop.k==='recs'?poissonAtLeast(Math.floor(line)+1,m):1-normalCdf((line-m)/sdOf(m));
    // A line is only the book's 50/50 point at even juice. Over 1.5 catches at 2.70 says
    // the book expects fewer than 1.5, so read each book's middle from its line AND price.
    const middles=books.map(([,[line,price]])=>Number.isFinite(line) && price>1?impliedMiddle(line,price,prop.s,overAt,prop.k==='rush'?-40:0):null)
      .filter(Number.isFinite).sort((a,b)=>a-b);
    if(!middles.length)return null;
    const consensus=medianSorted(middles);
    const middle=(Number.isFinite(prop.proj)?0.75*consensus+0.25*prop.proj:consensus)*factor;
    chance=line=>{const over=overAt(line,middle);return prop.s==='o'?over:1-over};
  }
  // Questionable: overs and TDs lose some chance to limited snaps; unders are left alone.
  const doubt=status?.sev===1 && prop.s!=='u'?0.9:1;
  const offers=books.map(([book,[line,price]])=>{
    const p=chance(line)*doubt;
    return {book,line,price,p,edge:p*price-1};
  }).filter(o=>Number.isFinite(o.p)).sort((a,b)=>b.edge-a.edge);
  // bet365 is the book we bet with; the best price anywhere is shown alongside it.
  const home=offers.find(o=>o.book==='bet365');
  return offers.length?{best:offers[0],use:home||offers[0],offers,notes,status}:null;
}
// Props are priced one side at a time; assume a typical two-way margin (1.87 each way).
const PROP_OVERROUND=1.07;
// The expected value at which this book's price would be fair, found by bisection.
// A rushing projection can be negative, especially for QB lines near zero.
function impliedMiddle(line,price,side,overAt,lo=0){
  const fair=Math.min(0.97,Math.max(0.03,1/price/PROP_OVERROUND));
  const over=side==='u'?1-fair:fair;
  let hi=Math.max(4,line*3+10);
  for(let i=0;i<60;i++){const m=(lo+hi)/2;if(overAt(line,m)<over)lo=m;else hi=m}
  return (lo+hi)/2;
}
const propLabel=(prop,line)=>`${prop.full||prop.p.split(' ').slice(1).join(' ')} ${prop.k==='td'?'anytime TD':(prop.s==='o'?'O ':'U ')+line+' '+PROP_NAMES[prop.k]}`;
