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
