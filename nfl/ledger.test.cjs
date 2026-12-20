const test=require('node:test');
const assert=require('node:assert/strict');
const L=require('./ledger.cjs');
const M=L.loadModels();

const kickoff='2026-12-20T21:05Z', K=Date.parse(kickoff);
const iso=t=>new Date(t).toISOString();
const quote=(ml,sp,spP,tot,totP,at)=>({moneyline:ml,spread:sp,spreadPrices:spP,total:tot,totalPrices:totP,at});
function form(now,bet365ML=[1.43,3.1]){
  const at=iso(now-HOUR);
  const books={bet365:quote(bet365ML,-4.5,[1.92,1.92],43.5,[1.95,1.87],at)};
  for(const name of ['DraftKings','FanDuel','BetMGM'])books[name]=quote([1.43,2.95],-4.5,[1.91,1.91],43.5,[1.91,1.91],at);
  const b={bet365:[null,4.75],Betway:[null,4.5],'William Hill':[null,4.9],BetVictor:[null,4.4]};
  return {season:2026,statsAt:iso(now),games:[{week:15,away:'NYJ',home:'ARI',event:'401',at,propsAt:at,books,
    props:[{k:'td',p:'M. Taylor',full:'Mason Taylor',pos:'TE',t:'NYJ',s:'y',b}],
    preview:{at,id:'401',date:kickoff,reports:{},leaders:{},teamStats:{}}}]};
}
const HOUR=3600000;

test('a game is rated until kick-off, then frozen with the first price kept',()=>{
  let ledger=L.update(M,null,form(K-20*HOUR,[1.43,3.0]));
  const first=ledger.picks.find(e=>e.id==='401:hml');
  assert.equal(first.odds,3.0);assert.equal(first.kind,'ml');assert.equal(first.side,'home');
  ledger=L.update(M,ledger,form(K-2*HOUR,[1.43,3.1]));
  const later=ledger.picks.find(e=>e.id==='401:hml');
  assert.equal(later.odds,3.1);assert.equal(later.first.odds,3.0);
  const frozen=L.update(M,ledger,form(K+HOUR,[1.43,9.9]));
  assert.equal(frozen.picks.find(e=>e.id==='401:hml').odds,3.1);
  const prop=ledger.picks.find(e=>e.col===2);
  assert.equal(prop.player,'Mason Taylor');assert.equal(prop.kind,'td');assert.equal(prop.heat,4);
  assert.equal(ledger.picks.find(e=>e.id==='401:asp').line,-4.5);
  assert.equal(ledger.picks.find(e=>e.id==='401:hsp').line,4.5);
});

const summary=(away,home,players=[])=>({
  header:{competitions:[{status:{type:{completed:true}},competitors:[
    {homeAway:'home',score:String(home)},{homeAway:'away',score:String(away)}]}]},
  boxscore:{players:[{team:{abbreviation:'NYJ'},statistics:players}]}
});
const group=(keys,rows)=>({keys,athletes:rows.map(([name,...stats])=>({athlete:{displayName:name},stats:stats.map(String)}))});

test('game lines grade from the final score, including pushes',()=>{
  const s=summary(24,20);
  const g=(kind,side,line)=>L.gradeEntry(M,{kind,side,line},s).result;
  assert.equal(g('ml','away'),'won');assert.equal(g('ml','home'),'lost');
  assert.equal(g('spread','away',-4.5),'lost');assert.equal(g('spread','home',4.5),'won');
  assert.equal(g('spread','away',-4),'push');
  assert.equal(g('total','over',43.5),'won');assert.equal(g('total','under',44),'push');
  assert.equal(L.gradeEntry(M,{kind:'ml',side:'away'},{header:{competitions:[{status:{type:{completed:false}}}]}}),null);
});

test('player props grade from the box score, and a player with no stats is void',()=>{
  const s=summary(24,20,[
    group(['receptions','receivingYards','yardsPerReception','receivingTouchdowns'],[['Mason Taylor',4,38,9.5,1]]),
    group(['rushingAttempts','rushingYards','yardsPerRushAttempt','rushingTouchdowns'],[['Breece Hall',18,77,4.3,0]])]);
  const p=(player,kind,side,line)=>L.gradeEntry(M,{player,team:'NYJ',kind,side,line},s);
  assert.deepEqual(p('Mason Taylor','td','y'),{result:'won',actual:1});
  assert.equal(p('Mason Taylor','recs','o',3.5).result,'won');
  assert.equal(p('Mason Taylor','rec','u',40.5).result,'won');
  assert.equal(p('Breece Hall','td','y').result,'lost');
  assert.equal(p('Breece Hall','recs','o',1.5).result,'lost');
  assert.equal(p('B. Hall','rush','o',70.5).result,'won');
  assert.equal(p('Garrett Wilson','rec','o',50.5).result,'void');
});

test('grading waits three hours after kick-off and fills in every selection for that game',async()=>{
  const ledger=L.update(M,null,form(K-2*HOUR));
  let calls=0;
  const fetch=async()=>{calls++;return summary(24,20,[group(['receptions','receivingTouchdowns'],[['Mason Taylor',3,0]])])};
  await L.grade(M,ledger,K+HOUR,fetch);
  assert.equal(calls,0);
  await L.grade(M,ledger,K+4*HOUR,fetch);
  assert.equal(calls,1);
  assert.ok(ledger.picks.every(e=>e.result));
  assert.equal(ledger.picks.find(e=>e.col===2).result,'lost');
});
