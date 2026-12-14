// node --test nfl/*.test.cjs
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=file=>fs.readFileSync(require.resolve('../'+file),'utf8');
const {heatPlan,weeklyReplay}=vm.runInNewContext(read('heat.js')+'\n'+read('debrief.js')+';({heatPlan,weeklyReplay})');
const legs=Array.from({length:12},(_,idx)=>({gameId:String(idx),odds:2}));

test('fixed budget is shared once across a full acca and unique doubles',()=>{
  const p=heatPlan(legs,200,90);
  assert.equal(p.full,18000);
  assert.equal(p.count,66);
  assert.equal(p.rest,2000);
  assert.equal(p.full+p.unit*p.count+p.extra,p.cents);
  assert.equal(p.all,18000*4096+2000*4);
  assert.equal(p.low,(2000-11*31)*4);
  assert.equal(heatPlan(legs,0.10,90).tooSmall,true);
  assert.equal(heatPlan(legs,0,90),null);
  assert.equal(heatPlan([legs[0],legs[0]],20,50),null);
});
test('one miss uses the best and worst surviving doubles, with penny rounding',()=>{
  const p=heatPlan([2,3,4].map((odds,gameId)=>({odds,gameId})),12,50);
  assert.equal(p.low,1200);
  assert.equal(p.high,2400);
  assert.equal(p.all,600*24+200*(6+8+12));
});
test('weekly replays pool identical selections only and exclude unknown or open weeks',()=>{
  const bet=(folds,staked,banked,only=null)=>({bet:{folds,only},staked,banked,aliveLines:0,wonLines:0});
  const player={staked:14,returned:6,legItems:legs.slice(0,3).map((l,i)=>({leg:{...l,gameKey:l.gameId},settled:i===2?'lose':'win'})),
    betItems:[bet(3,8,0),bet(2,4,2),bet(1,2,4,[0])]};
  const p=weeklyReplay(player);
  assert.equal(p.budget,1200);
  assert.equal(p.keep,400);
  assert.equal(p.alternatives[0].back,1200);
  assert.equal(weeklyReplay({...player,hasUnknownStake:true}).alternatives.length,0);
  player.betItems[0].aliveLines=1;
  assert.equal(weeklyReplay(player).alternatives.length,0);
});
