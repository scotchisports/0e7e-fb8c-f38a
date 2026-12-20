const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=file=>fs.readFileSync(require.resolve('../'+file),'utf8');
const {scoutValue,valueShortlist}=vm.runInNewContext(read('predict.js')+'\n'+read('value.js')+'\n;({scoutValue,valueShortlist})');
const now=Date.parse('2026-12-19T17:00:00Z');
const at=new Date(now).toISOString();
const names=['BetMGM','DraftKings','FanDuel','BetRivers'];
function game(id='g'){
  const side=(s,d)=>({id:id+':'+s,gameId:id,source:'bet365',odds:d,at});
  return {id,state:'pre',date:'2026-12-19T22:00:00Z',curAwaySp:-3.5,curHomeSp:3.5,curTot:41.5,
    comparison:names.map(book=>[book,{moneyline:[1.9,1.9],spread:-3.5,spreadPrices:[1.9,1.9],
      total:41.5,totalPrices:[1.9,1.9],at}]),
    prices:[[side('aml',2.1),side('hml',1.75)],[side('asp',1.9),side('hsp',1.9)],[side('ov',1.91),side('un',1.91)]]};
}
const value=g=>scoutValue(g,null,[],now);
test('margin-free peer median, exact threshold, actual price and named book',()=>{
  const g=game();
  g.comparison[3][1].moneyline=[1.1,8.5];
  const v=value(g);
  assert.equal(v.p,.5);
  assert.equal(v.leg.odds,2.1);
  assert.equal(v.median,1.9);
  assert.equal(v.minimum,2.04);
  assert.equal(v.count,4);
  g.prices[0][0].odds=2.04;assert.ok(value(g));
  g.prices[0][0].odds=2.039;assert.equal(value(g),null);
  g.prices[0][0].odds=2.25;g.prices[0][0].source='espn';assert.equal(value(g),null);
});
test('spread and total compare exact lines only, and cannot mix push lines or exchanges',()=>{
  for(const [i,field,key] of [[1,'spread','curAwaySp'],[2,'total','curTot']]){
    const g=game();g.prices[0]=[null,null];g.prices[i][1].odds=2.2;
    assert.equal(value(g).leg,g.prices[i][1]);
    g.comparison[0][1][field]+=1;
    g.comparison[1][0]='Polymarket';
    assert.equal(value(g),null);
    g[key]=4;g.comparison.forEach(q=>q[1][field]=4);assert.equal(value(g),null);
  }
});
test('rejects closed games, kickoff, stale or malformed data and insufficient support',()=>{
  const g=game();
  assert.equal(value({...g,state:'in'}),null);
  assert.equal(value({...g,date:at}),null);
  const old=new Date(now-86400000).toISOString();
  g.prices[0][0].at=old;assert.equal(value(g),null);
  g.prices[0][0].at=at;g.comparison[0][1].at=old;
  g.comparison[1][1].moneyline=[0,2];assert.equal(value(g),null);
});
test('props require peers at the exact line and omit out players',()=>{
  const g=game();g.prices=[];
  const leg={gameId:'g',id:'g:pp',source:'bet365',odds:2.4,at};
  const b=Object.fromEntries(names.map(n=>[n,[5.5,1.9]]));
  b.bet365=[5.5,2.4];
  const row={leg,prop:{k:'rush',p:'A. Player',s:'o',t:'SEA',b},ctx:{},r:{use:{book:'bet365',line:5.5}}};
  const check=()=>scoutValue(g,null,[row],now);
  assert.equal(check().count,4);
  b.BetMGM=[20.5,1.2];assert.equal(check().count,3);
  row.r.out=true;assert.equal(check(),null);
  row.r.out=false;b.FanDuel=[6.5,1.8];assert.equal(check(),null);
  row.prop.k='td';row.prop.s='y';row.r.use.line=null;
  for(const k of Object.keys(b))b[k]=[null,1.8];
  assert.ok(check());
});
test('one leg per game, ordered by edge, respecting the skip filter and late kickoff',()=>{
  const a=game('a'),b=game('b');
  b.prices[0][0].odds=2.4;
  a.value=value(a);b.value=value(b);
  const items=[a,b,b],flagged=g=>g===b;
  assert.equal(valueShortlist(items,false,flagged,now).map(v=>v.leg.gameId).join(),'b,a');
  assert.equal(valueShortlist(items,true,flagged,now).length,1);
  assert.equal(valueShortlist(items,false,flagged,now+6*3600000).length,0);
});

const rules=vm.runInNewContext(read('predict.js')+'\n'+read('value.js')+';({scoutValues,priceLeaders,meetsValue})');
test('minimum odds filter each market before ranking and keep the best qualifying edge',()=>{
  const candidate=(mkt,odds,edge)=>({leg:{odds,mkt},p:(1+edge)/odds,edge});
  const top=candidate('prop',1.75,.11), high=candidate('prop',2.5,.045);
  const rows=[top,candidate('prop',4.4,-.18),high,candidate('side',4.2,.035),candidate('tot',1.94,.05)];
  assert.equal(rules.priceLeaders(rows,[0,0,1])[2],top);
  const [side,tot,player]=rules.priceLeaders(rows,[4,2,3]);
  assert.equal(side.leg.odds,4.2);
  assert.equal(tot,null);
  assert.equal(player,high);
  assert.equal(rules.meetsValue(rules.priceLeaders(rows,[4,4,4])[2]),false);
});
test('near misses are visible for price watch but excluded from value picks',()=>{
  const g=game();
  g.prices[0][0].odds=2.03;
  const watch=rules.scoutValues(g,null,[],now)[0];
  assert.ok(Math.abs(watch.edge-.015)<1e-9);
  assert.equal(watch.minimum,2.04);
  assert.equal(value(g),null);
});
test('minimum odds round up and edge uses the unrounded probability',()=>{
  const g=game();
  g.comparison.forEach(([,q])=>q.moneyline=[2.7,1.5]);
  g.prices[0][0].odds=3.1;g.prices[0][1].odds=1.38;
  const v=value(g);
  assert.ok(v.p*v.minimum>=1.02);
  assert.ok(v.p*(v.minimum-.01)<1.02);
  assert.ok(Math.abs(v.edge-(3.1*1.5/4.2-1))<1e-9);
});

test('Covers touchdown prices with three matching international peers show in their price band',()=>{
  const g=game();g.prices=[];
  const books={bet365:[null,4.75],Betway:[null,4.5],'William Hill':[null,4.9],BetVictor:[null,4]};
  const row={leg:{gameId:'g',id:'g:pp',mkt:'prop',source:'bet365',odds:4.75,at},
    prop:{k:'td',s:'y',t:'NYJ',p:'M. Taylor',b:books},ctx:{},r:{use:{book:'bet365',line:null}}};
  const candidates=()=>rules.scoutValues(g,null,[row],now);
  assert.equal(candidates()[0].count,3);
  assert.equal(candidates()[0].median,4.5);
  assert.equal(rules.priceLeaders(candidates(),[4,3,4])[2].leg.id,'g:pp');
  for(const tier of [0,3])assert.equal(rules.priceLeaders(candidates(),[4,3,tier])[2],null);
  books.BetVictor=[1.5,4];
  assert.equal(candidates().length,0);
});

test('each player chilli is a price band, so one long shot cannot win every heat',()=>{
  const prop=(odds,edge,pos='WR',k='td')=>({leg:{odds,mkt:'prop'},p:(1+edge)/odds,edge,prop:{pos,k}});
  const rows=[prop(1.5,.03),prop(1.9,.02),prop(2.2,.04),prop(3.1,.05),prop(5.5,.2)];
  const picks=[0,1,2,3,4].map(t=>rules.priceLeaders(rows,[0,0,t])[2].leg.odds);
  assert.deepEqual(picks,[1.5,1.9,2.2,3.1,5.5]);
  // Over 8.00 is a lottery ticket, not a pick.
  assert.equal(rules.priceLeaders([prop(10.5,.4)],[0,0,4])[2],null);
});
test('a QB touchdown only counts when he is priced like a running threat',()=>{
  const qb=(odds,k='td')=>({leg:{odds,mkt:'prop'},p:.3,edge:.1,prop:{pos:'QB',k}});
  assert.equal(rules.priceLeaders([qb(5)],[0,0,4])[2],null);
  assert.equal(rules.priceLeaders([qb(3.5)],[0,0,3])[2].leg.odds,3.5);
  assert.equal(rules.priceLeaders([qb(2.2,'recs')],[0,0,2])[2],null);
  assert.equal(rules.priceLeaders([qb(1.9,'rush')],[0,0,1])[2].leg.odds,1.9);
});
