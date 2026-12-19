// Run with node --test nfl/perspective.test.cjs. No network or saved slips needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../perspective.js'), 'utf8');
const pick = (team='TEN',type='spread',settled='lose',extra={})=>({
  leg:{team,opp:team==='TEN'?'JAX':'TEN',gameKey:'JAX|TEN',type,line:3,...extra},settled
});
const week=(n,...picks)=>({season:2026,week:n,stage:'reg',players:{stu:{legItems:picks},bruce:{legItems:[]}}});
test('repeats count once per person and fixture, excluding non-team and ambiguous bets',()=>{
  const {sideHistory}=vm.runInNewContext(source+';({sideHistory})');
  const weeks=[
    week(9,pick(),pick()),
    week(8,pick('TEN','total'),pick('TEN','prop'),pick('TEN','combo')),
    week(7,pick('TEN','ml','lose',{props:[{}]})),
    week(6,pick('TEN','spread',null)),
    week(5,pick('TEN','spread','level')),
    week(4,pick(),pick('JAX')),
    week(3,pick(),pick('TEN','spread','win',{line:12})),
    week(2,pick('TEN','ml')),
    week(1,pick('TEN','spread','win'))
  ];
  const stats=sideHistory(weeks,'stu');
  assert.equal(stats.TEN.w,1);
  assert.equal(stats.TEN.l,2);
  assert.equal(stats.TEN.legs.map(x=>x.round).join(','),'1,2,9');
  assert.equal(stats.JAX,undefined);
  assert.equal(sideHistory(weeks,'bruce').TEN,undefined);
});
test('no future weeks, reversed fixtures, stale odds or live prices in the Scout comparison', async()=>{
  const fixture={week:15,away:'TEN',home:'JAX',day:'2026-12-20',books:{
    A:{moneyline:[1.5,3]},B:{moneyline:[2,2]},C:{moneyline:[null,4]}
  },at:new Date().toISOString()};
  const {createPerspective}=vm.runInNewContext(source+';({createPerspective})',{
    AbortSignal,console,fetch:async()=>({ok:true,json:async()=>({season:2026,statsAt:fixture.at,games:[fixture]})})
  });
  const view=createPerspective({esc:String,logoImg:()=>'',signal:new AbortController().signal,redraw:()=>{},season:2026});
  view.prepare([week(15,pick()),week(14,pick()),week(13,pick())],week(15),true);
  await new Promise(resolve=>setImmediate(resolve));
  const g={away:{ab:'TEN'},home:{ab:'JAX'},date:'2026-12-20T20:00:00Z'};
  assert.match(view.panel('stu'),/0–2/);
  assert.match(view.compare(g,true),/58.3%/);
  assert.match(view.compare(g,true),/2 books/);
  assert.doesNotMatch(view.compare(g,false),/market-table/);
  assert.doesNotMatch(view.compare({...g,home:g.away,away:g.home},true),/market-table/);
  assert.doesNotMatch(view.compare({...g,date:'2026-12-21T20:00:00Z'},true),/market-table/);
  // A book carried over from an earlier refresh counts only while its own quote is fresh.
  fixture.books.D={moneyline:[1.2,4],at:new Date(Date.now()-25*3600000).toISOString()};
  assert.match(view.compare(g,true),/2 books/);
  fixture.books.D.at=new Date(Date.now()-3600000).toISOString();
  assert.match(view.compare(g,true),/3 books/);
  delete fixture.books.D;
  fixture.at=new Date(Date.now()-25*3600000).toISOString();
  assert.match(view.compare(g,true),/Prices expired/);
  assert.doesNotMatch(view.compare(g,true),/market-table/);
});
