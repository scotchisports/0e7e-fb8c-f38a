const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const read=file=>fs.readFileSync(require.resolve('../'+file),'utf8');
const create=read('nfl-feed.js')+';createNFLFeed';
const event={id:'123',competitions:[{status:{type:{state:'in'}}}]};
function mock(){
  let now=Date.parse('2026-12-20T18:10:00Z');
  const calls=[],summaries={},responses={};
  const make=vm.runInNewContext(create,{Date:class extends Date{static now(){return now}},AbortSignal,
    fetch:async(url,options)=>{
      const key=url.startsWith('https:')?new URL(url).hostname:url.split('&')[0];
      calls.push(key);
      return {ok:!!responses[key],json:()=>responses[key]};
    }});
  const feed=make({season:2026,week:15,stage:2,signal:new AbortController().signal,summaries,summaryUrl:'summary/'});
  return {calls,responses,feed,summaries,tick:ms=>now+=ms,
    saved:(age=0)=>({key:'2026/2/15',at:now-age,events:[event],summaries:{}})};
}
const raw='raw.githubusercontent.com',api='api.github.com';
function box(rec,final=false){
  return {header:{competitions:[{id:'123',status:{type:{completed:final}}}]},
    boxscore:{players:[{team:{abbreviation:'CLE'},statistics:[
      {keys:['receptions'],athletes:[{athlete:{displayName:'Harold Fannin Jr.'},stats:[rec]}]}]}]}};
}
test('a blocked scoreboard still gets matching stats, and a later poll advances both',async()=>{
  const {responses,feed,calls,summaries,tick,saved}=mock();
  for(const count of [0,2]){
    const data=saved();
    data.summaries[123]={t:data.at,final:false,data:box(count)};
    responses[raw]=data;
    const board=await feed.scoreboard('scores');
    assert.equal(board.source,'Backup');
    assert.equal(await feed.summary(123,false,board),true);
    assert.equal(summaries[123].data.boxscore.players[0].statistics[0].athletes[0].stats[0],count);
    tick(60000);
  }
  assert.deepEqual(calls,['scores',raw,'scores',raw]);
});
test('if only a summary fails, use the backup once and never overwrite newer direct stats',async()=>{
  const {responses,feed,calls,summaries,tick,saved}=mock();
  responses.scores={events:[event]};
  responses[raw]=saved();
  responses[raw].summaries[123]={t:responses[raw].at,final:false,data:box(1)};
  const board=await feed.scoreboard('scores');
  await Promise.all([feed.summary(123,false,board),feed.summary(123)]);
  assert.equal(summaries[123].source,'Backup');
  assert.equal(calls.filter(x=>x===raw).length,1);
  tick(30000);
  responses['summary/123']=box(2);
  await feed.summary(123);
  assert.equal(summaries[123].source,'ESPN');
  tick(30000);
  delete responses['summary/123'];
  assert.equal(await feed.summary(123),false);
  assert.equal(summaries[123].source,'ESPN');
});
test('reject other weeks, prefer newer branch data and bound fallback traffic',async()=>{
  const {responses,feed,calls,tick,saved}=mock();
  responses[raw]={...saved(),key:'2026/2/14'};
  await assert.rejects(feed.scoreboard('scores'));
  tick(120000);
  responses[raw]=saved(250000);
  responses[api]=saved(5000);
  assert.equal((await feed.scoreboard('scores')).at,responses[api].at);
  tick(30000);
  assert.equal((await feed.scoreboard('scores')).at,responses[api].at);
  assert.equal(calls.filter(x=>x===api).length,2);
  tick(200000);
  assert.equal((await feed.scoreboard('scores')).stale,true);
});
test('an unlisted receiver stays pending while a recorded zero is a live under',()=>{
  const page=read('index.html');
  const cut=(a,b)=>page.slice(page.indexOf(a),page.indexOf(b));
  const {extractPlayerRows,gradeProp}=vm.runInNewContext(
    cut('  function normName(', '  function gradeTeamStat(')+cut('  function cmpOp(', '  function gradeScorePart(')+
      ';({extractPlayerRows,gradeProp})',{summaryCache:{123:{data:box(0)}}});
  const game={state:'in',id:123};
  const stats=extractPlayerRows(game);
  const prop={team:'CLE',stat:'receptions',op:'<',line:4.5,player:'Someone Else'};
  assert.equal(gradeProp(game,prop,stats),'open');
  assert.equal(prop._live,null);assert.equal(prop._unlisted,true);
  assert.equal(gradeProp({...game,state:'post'},prop,stats),'manual');
  prop.player='Harold Fannin';
  assert.equal(gradeProp(game,prop,stats),'win');
  assert.equal(prop._live,0);assert.equal(prop._lock,null);
});
