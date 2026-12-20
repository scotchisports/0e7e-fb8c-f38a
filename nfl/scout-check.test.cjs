const test=require('node:test');
const assert=require('node:assert/strict');
const {scoutRecord}=require('../scout-check.js');

test('the record compares expected winners with actual ones and keeps pushes and voids out',()=>{
  const e=(p,odds,result,extra={})=>({p,odds,result,col:0,event:'1',week:15,pick:false,...extra});
  const r=scoutRecord([e(.6,1.8,'won'),e(.6,1.8,'lost'),e(.3,3.5,'won',{pick:true,col:2,heat:3}),
    e(.5,2,'push'),e(.4,2.5,'void'),e(.5,2,undefined)]);
  assert.equal(r.all.n,4);assert.equal(r.all.decided,3);assert.equal(r.all.wins,2);
  assert.ok(Math.abs(r.all.expected-1.5)<1e-9);
  assert.ok(Math.abs(r.all.profit-(0.8-1+2.5))<1e-9);
  assert.equal(r.picks.wins,1);assert.equal(r.picks.losses,0);
  assert.equal(r.voids,1);assert.equal(r.open,1);
  assert.equal(r.byHeat[3].wins,1);
  const mid=r.buckets.find(b=>b.lo===.6);
  assert.equal(mid.n,2);assert.equal(mid.hit,.5);
});
