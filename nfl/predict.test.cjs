// node --test nfl/*.test.cjs
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=file=>fs.readFileSync(require.resolve('../'+file),'utf8');
const {predictScore,heatLegs}=vm.runInNewContext(read('predict.js')+'\n'+read('heat.js')+';({predictScore,heatLegs})');
const base={away:'NE',home:'KC',homeSp:-3,total:45};

test('market alone turns spread and total into a score',()=>{
  const p=predictScore(base);
  assert.equal(p.homePts,24);assert.equal(p.awayPts,21);
  assert.equal(p.total,45);assert.deepEqual({...p.lean},{});
});
test('wind and a missing QB lower the total and move the margin',()=>{
  const p=predictScore({...base,weather:{wind:24,rain:10,temp:40},
    injuries:{NE:[{name:'Drake Maye',status:'Out',sev:3}]},leaders:{NE:{passingYards:{name:'Drake Maye'}}}});
  assert.ok(p.total<45-4);
  assert.ok(p.margin>3);
  assert.ok(p.chips.some(c=>/wind/.test(c.text)) && p.chips.some(c=>/QB out/.test(c.text)));
  assert.equal(p.lean.total.side,'Under');
});
test('domes and long-term injured reserve change nothing',()=>{
  const p=predictScore({...base,weather:{indoor:true},
    injuries:{NE:[{name:'Drake Maye',status:'Injured Reserve',sev:3}]},leaders:{NE:{passingYards:{name:'Drake Maye'}}}});
  assert.equal(p.total,45);assert.equal(p.margin,3);
});
test('no lines and no model gives no prediction',()=>{
  assert.equal(predictScore({away:'A',home:'B'}),null);
});
test('hotter heat upgrades legs until the acca reaches the aim',()=>{
  const games=Array.from({length:12},(_,i)=>{
    const fav={leg:{id:i+'f',odds:1.4},p:0.68},dog={leg:{id:i+'d',odds:3},p:0.3},spr={leg:{id:i+'s',odds:1.91},p:0.5};
    return {base:fav,options:[fav,dog,spr]};
  });
  const mild=heatLegs(games,0).reduce((v,l)=>v*l.odds,1);
  const hot=heatLegs(games,10000).reduce((v,l)=>v*l.odds,1);
  assert.ok(mild<100);
  assert.ok(hot>=10000);
});
test('best bet follows the chilli: mild picks the likely leg, hot the long shot',()=>{
  const {bestBet}=vm.runInNewContext(read('predict.js')+';({bestBet})');
  const pred=predictScore({away:'NE',home:'KC',homeSp:-7,total:45});
  const legs=[['aml',4.2],['hml',1.25],['asp',1.91],['hsp',1.91],['ov',1.91],['un',1.91]].map(([id,odds])=>({id:'g:'+id,odds,label:id}));
  const lines={awaySp:7,homeSp:-7,total:45};
  assert.equal(bestBet(pred,legs,lines,0).leg.label,'hml');
  assert.equal(bestBet(pred,legs,lines,4).leg.label,'aml');
  assert.equal(bestBet(null,legs,lines,0),null);
});
test('news the line has already moved for is not counted twice',()=>{
  const news={weather:{wind:24,rain:0,temp:40},injuries:{NE:[{name:'Drake Maye',status:'Out',sev:3}]},leaders:{NE:{passingYards:{name:'Drake Maye'}}}};
  const priced=predictScore({...base,...news,totMove:-8,spMove:8});
  assert.equal(priced.total,45);assert.equal(priced.margin,3);
  const fresh=predictScore({...base,...news,totMove:-2,spMove:1});
  assert.ok(fresh.total<45 && fresh.total>45-7.2);
  assert.ok(fresh.margin>3);
});
test('props: best book wins on value, injured players drop out, wind trims passing',()=>{
  const {propChances,propLabel}=vm.runInNewContext(read('predict.js')+';({propChances,propLabel})');
  const prop={k:'pass',p:'B. Purdy',t:'SF',s:'o',proj:276.6,b:{bet365:[265.5,1.909],Betway:[256.5,1.833]}};
  const calm=propChances(prop,{teamPts:{SF:[30,30]}});
  assert.equal(calm.best.book,'Betway');
  assert.ok(calm.best.p>calm.offers.find(o=>o.book==='bet365').p);
  const windy=propChances(prop,{teamPts:{SF:[30,30]},wind:28});
  assert.ok(windy.best.p<calm.best.p);
  assert.equal(propChances(prop,{injuries:{SF:[{name:'Brock Purdy',status:'Out',sev:3}]}}).out,true);
  assert.equal(propLabel(prop,256.5),'Purdy O 256.5 pass yds');
  const td=propChances({k:'td',p:'C. McCaffrey',t:'SF',s:'y',proj:0.91,b:{bet365:[null,1.345],'William Hill':[null,1.323]}},{});
  assert.ok(td.best.p>0.5 && td.best.p<0.8);
});
test('props bet at bet365 when it prices them, and keep the best price elsewhere',()=>{
  const {propChances}=vm.runInNewContext(read('predict.js')+';({propChances})');
  const r=propChances({k:'rush',p:'R. Stevenson',t:'NE',s:'o',proj:60,b:{bet365:[45.5,1.87],FanDuel:[43.5,1.88]}},{});
  assert.equal(r.use.book,'bet365');
  assert.equal(r.best.book,'FanDuel');
  const none=propChances({k:'rush',p:'X. Y',t:'NE',s:'o',proj:60,b:{FanDuel:[43.5,1.88]}},{});
  assert.equal(none.use.book,'FanDuel');
});

const props=vm.runInNewContext(read('predict.js')+';({propChances,sameName})');
test('names match across initials, full stops and suffixes',()=>{
  assert.ok(props.sameName('J. Milton','Joe Milton III'));
  assert.ok(props.sameName('S. Darnold','Sam Darnold'));
  assert.ok(!props.sameName('J. Milton','Jalen Hurts'));
});
test('a prop line priced at plus money is not read as a coin flip',()=>{
  // Every book has over 1.5 catches near 2.6: the market makes it about 37%.
  const prop={k:'recs',p:'S. Barkley',pos:'RB',t:'PHI',s:'o',proj:null,
    b:{A:[1.5,2.55],B:[1.5,2.7],C:[1.5,2.6]}};
  const r=props.propChances(prop,{teamPts:{}});
  assert.ok(r.use.p<0.42,'chance '+r.use.p);
  assert.ok(Math.abs(r.use.edge)<0.06,'edge '+r.use.edge);
});
test('a line at standard juice keeps its middle',()=>{
  const prop={k:'rush',p:'A. Back',pos:'RB',t:'X',s:'o',proj:null,b:{A:[60.5,1.87],B:[60.5,1.87]}};
  const r=props.propChances(prop,{teamPts:{}});
  assert.ok(Math.abs(r.use.p-0.5)<0.01,'chance '+r.use.p);
});

test('yardage CDF agrees with standard normal quantiles in both tails',()=>{
  const cdf=vm.runInNewContext(read('predict.js')+';normalCdf');
  for(const [z,p] of [[-1.96,.024997895],[0,.5],[.5,.691462461],[1,.841344746],[2,.977249868]])
    assert.ok(Math.abs(cdf(z)-p)<1e-7);
});
test('a near-zero rushing line can imply a negative middle',()=>{
  const r=props.propChances({k:'rush',p:'A. QB',t:'A',s:'o',b:{A:[0.5,2.2]}},{});
  assert.ok(Math.abs(r.use.p-1/(2.2*1.07))<1e-6);
});
test('two RBs sharing an initial and surname do not share an injury status',()=>{
  const p={k:'recs',p:'B. Robinson',full:'Bijan Robinson',s:'u',t:'ATL',b:{bet365:[3.5,2.05]}};
  const ctx={injuries:{ATL:[{name:'Brian Robinson Jr.',status:'Injured Reserve',sev:3}]}};
  assert.ok(props.propChances(p,ctx).use);
  assert.ok(props.propChances({...p,full:'Brian Robinson'},ctx).out);
});
test('the alternative estimate mode respects minimum odds and highest edge',()=>{
  const best=vm.runInNewContext(read('predict.js')+';bestBet');
  const extra=[{p:.55,leg:{odds:2.10}},{p:.43,leg:{odds:2.5}},{p:.27,leg:{odds:3.5}}];
  assert.equal(best(null,[],{},0,extra).leg.odds,2.10);
  assert.equal(best(null,[],{},3,extra).leg.odds,2.5);
  assert.equal(best(null,[],{},4,extra),null);
});
