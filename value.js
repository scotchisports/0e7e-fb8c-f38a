// A single-book acca at published Covers prices. The comparison is a benchmark,
// never a synthetic price formed by combining offers from different books.
const VALUE_MIN = 0.02;
const VALUE_PEERS = new Set(['DraftKings','FanDuel','BetMGM','Caesars Odds',
  'Fanatics Sportsbook','BetRivers','Hard Rock Bet','theScore Bet',
  'Betway','William Hill','BetVictor']);
function middlePrice(values){
  const sorted=values.slice().sort((a,b)=>a-b), n=sorted.length;
  return (sorted[(n-1)>>1]+sorted[n>>1])/2;
}
function valueRank(a,b){return b.edge-a.edge || b.p-a.p || b.count-a.count}
function scoutValues(g,pred,props,now=Date.now()){
  if(g.state!=='pre' || !(Date.parse(g.date)>now))return [];
  const fresh=at=>{const age=now-Date.parse(at);return age>=-300000 && age<24*3600000};
  const price=d=>Number.isFinite(d) && d>1 && d<=1001;
  const half=n=>Number.isFinite(n) && Math.abs(n%1)===0.5;
  const rows=[];
  function add(leg,prices,chance,model,prop){
    if(!leg || leg.source!=='bet365' || !price(leg.odds) || !fresh(leg.at) ||
       prices.length<3 || !Number.isFinite(chance) || !(chance>0 && chance<1))return;
    const p=Number.isFinite(model) && model>0 && model<1 ? (chance+model)/2 : chance;
    if(!(p>0 && p<1))return;
    const edge=p*leg.odds-1;
    const minimum=Math.ceil((1+VALUE_MIN)/p*100-1e-9)/100;
    rows.push({leg,edge,p,minimum,count:prices.length,median:middlePrice(prices),...(prop?{prop}:{})});
  }
  const peers=g.comparison.filter(([name,q])=>VALUE_PEERS.has(name) && fresh(q.at));
  const model=pred?marketChances(pred,g.prices.flat(),{homeSp:g.curHomeSp,total:g.curTot}):{};
  // Two-sided markets: remove each peer's margin before taking the median.
  // Whole handicaps/totals can push, so omit them from binary EV estimates.
  g.prices.forEach((pair,i)=>{
    if(!pair.every(l=>l?.source==='bet365'))return;
    if((i===1 && !half(g.curAwaySp)) || (i===2 && !half(g.curTot)))return;
    const pairs=peers.map(([,q])=>i===0?q.moneyline:
      i===1?(q.spread===g.curAwaySp?q.spreadPrices:null):(q.total===g.curTot?q.totalPrices:null))
      .filter(v=>Array.isArray(v) && v.length===2 && v.every(price) && 1/v[0]+1/v[1]>=0.95 && 1/v[0]+1/v[1]<=1.25);
    if(pairs.length<3)return;
    pair.forEach((leg,k)=>add(leg,pairs.map(v=>v[k]),middlePrice(pairs.map(v=>v[1-k]/(v[0]+v[1]))),
      model[leg.id.split(':').pop()]));
  });
  // Covers has just one side for player props. Only compare the SAME athlete,
  // stat, selection and line. Use Scout's existing approximate margin assumptions.
  for(const {leg,r,prop,ctx} of props){
    if(!leg || r.out || !fresh(leg.at) || r.use.book!=='bet365')continue;
    const line=r.use.line, td=prop.k==='td';
    if(td ? (line!=null || prop.s!=='y') : (!half(line) || !['o','u'].includes(prop.s)))continue;
    const matches=Object.entries(prop.b).filter(([name,[n,d]])=>
      VALUE_PEERS.has(name) && n===line && price(d));
    if(matches.length<3)continue;
    const prices=matches.map(([,v])=>v[1]);
    const overround=td?1.10:PROP_OVERROUND;
    // Exclude the offer under review and any alternate lines from the prop model too.
    const estimate=propChances({...prop,b:Object.fromEntries(matches)},ctx);
    if(!estimate?.use)continue;
    add(leg,prices,middlePrice(prices.map(d=>1/(overround*d))),estimate.use.p,prop);
  }
  return rows.sort(valueRank);
}
// Apply each market's price floor BEFORE picking the highest edge in a game.
const marketColumn=leg=>leg.mkt==='prop'?2:leg.mkt==='tot'?1:0;
const meetsValue=row=>!!row && row.edge+1e-10>=VALUE_MIN;
function priceLeaders(rows,levels){
  const leaders=[null,null,null];
  for(const row of rows){
    const col=marketColumn(row.leg);
    if(fitsHeat(row,levels[col],col) && (!leaders[col] || valueRank(row,leaders[col])<0))leaders[col]=row;
  }
  return leaders;
}
function scoutValue(g,pred,props,now=Date.now()){
  return scoutValues(g,pred,props,now).find(meetsValue)||null;
}
function valueShortlist(slate,skip,flagged,now=Date.now()){
  const seen=new Set();
  return slate.filter(g=>g.value && g.state==='pre' && Date.parse(g.date)>now &&
    now-Date.parse(g.value.leg.at)<24*3600000 && (!skip || !flagged(g)))
    .map(g=>g.value).sort(valueRank).filter(({leg})=>{
      if(seen.has(leg.gameId))return false;
      seen.add(leg.gameId);return true;
    });
}
