const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const {scoringPace,totalPace}=vm.runInNewContext(
  fs.readFileSync(require.resolve('../nfl-pace.js'),'utf8')+';({scoringPace,totalPace})');
const game=(period,clock,a=7,b=7,changes={})=>({state:'in',period,clock,teams:[{score:a},{score:b}],...changes});
const rate=(g,side='over',line=42.5)=>totalPace(scoringPace(g),{type:'total',side,line});

test('scoring pace belongs to every live game, even without a total',()=>{
  const g=game(2,'7:30',13,8);
  const p=scoringPace(g);
  assert.equal(p.elapsed,1350);assert.equal(p.perQuarter,14);assert.equal(p.projection,56);
  for(const type of ['ml','spread','team_stat','prop','combo'])
    assert.equal(totalPace(p,{type,side:'under',line:42.5}),null);
  assert.equal(totalPace(p,{type:'total',side:'under',line:42.5,props:[{}]}),null);
  for(const state of ['pre','post'])assert.equal(scoringPace({...g,state}),null);
});

test('the same 14 points switch the two directions when a scoreless quarter passes',()=>{
  const q1=game(1,'0:00'),half=game(2,'0:00');
  assert.equal(rate(q1).gap,3.375);
  assert.equal(rate(q1).text,'On pace');assert.equal(rate(q1,'under').text,'Off pace');
  assert.equal(rate(half).gap,-7.25);
  assert.equal(rate(half).text,'Off pace');assert.equal(rate(half,'under').text,'On pace');
  assert.match(rate(half).detail,/Need 29 more.*30:00.*14.5 pts\/qtr/);
  assert.match(rate(half,'under').detail,/at most 28 more.*14.0 pts\/qtr/);
  assert.equal(rate(game(2,'15:00')).gap,rate(q1).gap);
  assert.equal(rate(game(2,'15:00',7,7,{name:'STATUS_HALFTIME'})).gap,rate(half).gap);
  assert.equal(rate(game(3,'15:00')).gap,rate(half).gap);
});
test('each ticket uses its own line, and pace never settles a bet',()=>{
  const g=game(2,'0:00',10,10);
  assert.equal(rate(g,'under',42.5).text,'On pace');
  assert.equal(rate(g,'over',39.5).text,'On pace');
  assert.equal(rate(g,'over',40).text,'Level');
  assert.equal(rate(g,'under',40).gap,0);
  assert.match(rate(g,'over',40).detail,/21 more/);
  assert.match(rate(g,'under',40).detail,/19 more/);
  const push=game(4,'0:06',20,20);
  assert.equal(rate(push,'under',40).text,'At line');
  assert.match(rate(push,'over',40).detail,/Need 1 more/);
  assert.doesNotMatch(rate(push,'over',40).detail,/Infinity/);
  assert.equal(rate(push,'under',39.5).text,'Lost');
  assert.equal(rate(push,'over',39.5).text,'Won');
});
test('early games, clock gaps, end of regulation and overtime avoid misleading rates',()=>{
  for(const [period,clock,expected] of [[1,'15:00','Early'],[1,'10:01','Early'],[1,'','No clock'],
      [2,'15:01','No clock'],[4,'1:60','No clock'],[0,'11:32','No clock'],[4,'0:00','End Q4'],[5,'8:01','OT']]){
    const g=game(period,clock);
    assert.equal(scoringPace(g).projection,undefined);
    assert.equal(rate(g).gap,null);assert.equal(rate(g,'under').text,expected);
  }
  assert.equal(scoringPace(game(1,'10:00',0,0)).projection,0);
  assert.equal(rate(game(5,'0:20',24,21)).text,'Won');
  assert.equal(rate(game(5,'0:20',24,21),'under').text,'Lost');
});
