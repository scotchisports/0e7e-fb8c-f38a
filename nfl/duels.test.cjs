const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const {scoreDuel,duelView}=vm.runInNewContext(read('duels.js')+'\n;({scoreDuel,duelView})');
const total=(side,line=42.5,settled=null)=>({leg:{type:'total',side,line},settled});
const spread=(team,line)=>({leg:{type:'spread',team,line}});
const game={state:'in',teams:[{ab:'MIA',score:17},{ab:'GB',score:21}]};
const prop={leg:{type:'prop',props:[{stat:'receptions'}]}};
const render=(d,place='live')=>duelView(s=>s).describe({game,duel:d},{stu:{name:'Scotchi'},bruce:{name:'Boet'}},place);

test('the total decides the head-to-head even with a second, unrelated player pick',()=>{
  const d=scoreDuel(game,[total('over'),prop],[total('under')]);
  assert.ok(d.direct);
  assert.equal(d.moves.length,1);
  assert.equal(d.moves[0].team,null);
  assert.equal(d.moves[0].up,0);
  assert.match(render(d),/5 more for Scotchi/);
  const reversed=scoreDuel(game,[total('under',51.5),prop],[total('over',51.5)]);
  assert.equal(reversed.moves[0].up,1);
  assert.match(render(reversed),/14 more for Boet/);
});
test('only opposing markets are head-to-head, and mixed picks identify a specific scorer',()=>{
  assert.equal(scoreDuel(game,[total('over'),prop],[total('over',41.5)]),null);
  assert.equal(scoreDuel(game,[spread('MIA',-3.5)],[spread('MIA',-3.5)]),null);
  assert.equal(scoreDuel(game,[prop],[total('under')]),null);
  assert.equal(scoreDuel(game,[],[spread('GB',4)]),null);
  const mixed=scoreDuel(game,[spread('MIA',-2.5),prop],[total('over')]);
  assert.equal(mixed.direct,false);
  assert.equal(mixed.moves[0].team,'GB');
  assert.equal(mixed.moves[0].up,1);
  assert.equal(render(mixed,'mini'),'');
  const opposing=scoreDuel(game,[spread('MIA',-3.5)],[{leg:{type:'ml',team:'GB'}}]);
  assert.ok(opposing.direct);
  assert.equal(opposing.moves[0].up,0);
  assert.equal(opposing.moves[1].up,1);
});
test('settled legs do not keep giving next score advice or claim a winner for gaps and pushes',()=>{
  const done=scoreDuel(game,[total('under',36.5,'lose'),prop],[total('over',36.5,'win')]);
  assert.equal(done.moves.length,0);
  assert.match(render(done),/Boet won/);
  assert.doesNotMatch(render(done),/more for|Any score/);
  const gap=scoreDuel(game,[total('over',36.5,'win')],[total('under',39.5,'win')]);
  assert.match(render(gap),/Both won/);
  const push=scoreDuel(game,[total('under',38,'level')],[total('over',38,'level')]);
  assert.match(render(push),/Both pushed/);
});

// Exercise the same pricing and player grading routines as the static board.
const page=read('index.html');
const section=(a,b)=>page.slice(page.indexOf(a),page.indexOf(b,page.indexOf(a)));
const {calcBet,mapBet,gradeProp,namesMatch}=vm.runInNewContext([
  section('  function foldsOf(','  // A saved fold choice'),
  section('  function normName(','  function extractPlayerRows('),
  section('  function cmpOp(','  function gradeScorePart('),
  section('  function groupedSum(','  /* ---------- Exact Witching'),
  ';({calcBet,mapBet,gradeProp,namesMatch})'
].join('\n'));
test('a single loss ends the 15-fold while 1,092 of the smaller lines survive',()=>{
  const legs=Array.from({length:15},(_,gameKey)=>({gameKey,odds:1.91}));
  for(const [folds,lines,oneLoss,twoLoss] of [[15,1,0,0],[12,455,91,13],[4,1365,1001,715]]){
    const b=mapBet({type:folds+'-fold',lines,stake_per_line:folds===15?10:.1});
    for(const [i,count] of [lines,oneLoss,twoLoss].entries()){
      const result=calcBet(b,legs,legs.slice(i),null,'alive');
      assert.equal(result.lines,count);
      assert.ok(Math.abs(result.money-count*b.stake_per_line*1.91**folds)<.00001);
    }
  }
});
test('receiving unders, QB rushing and scorer markets use their own stat and boundary',()=>{
  const result=(stat,op,line,stats,state='post')=>{
    const p={player:'Josh Allen',team:'BUF',stat,op,line};
    const rows=stats.map(row=>({name:p.player,team:'BUF',...row}));
    return gradeProp({state},p,{hasBox:true,rows});
  };
  assert.equal(result('anytimeTouchdowns','>=',1,[{passingTouchdowns:3}]),'lose');
  assert.equal(result('anytimeTouchdowns','>=',1,[{passingTouchdowns:2},{rushingTouchdowns:1}]),'win');
  assert.equal(result('rushingYards','>=',20,[{rushingYards:19}]),'lose');
  assert.equal(result('rushingYards','>=',20,[{rushingYards:20}]),'win');
  assert.equal(result('rushingYards','>',.5,[{rushingYards:-2}]),'lose');
  assert.equal(result('receptions','<',3.5,[{receptions:3}]),'win');
  assert.equal(result('receptions','<',3.5,[{receptions:4}]),'lose');
  assert.equal(result('receptions','<',3.5,[]),'manual');
  assert.equal(result('receptions','<',3.5,[{team:'NYJ',receptions:3}],'in'),'open');
  assert.equal(namesMatch('Harold Fannin Jr.','H. Fannin'),true);
});
