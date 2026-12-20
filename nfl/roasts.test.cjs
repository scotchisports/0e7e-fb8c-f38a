const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname,'..');
const source = file => fs.readFileSync(path.join(root,file),'utf8');
const window = {};
vm.runInNewContext(source('voice-index.js') + '\n' + source('roast-index.js'), {window});
const voices = window.ticketVoice;
const script = new vm.Script(source('roasts.js')+'\n;({createMatchRoasts,matchRoastGroups})');
function storage(){
  const store = new Map();
  return {getItem:key=>store.get(key)??null, setItem:(key,value)=>store.set(key,value)};
}
function open(localStorage){
  return script.runInNewContext({localStorage}).createMatchRoasts(voices);
}
const groups = e => Array.from(script.runInNewContext({}).matchRoastGroups(e));
const banks = lang => Object.entries(voices[lang]).filter(([key])=>/^roast\d+$/.test(key));

for(const lang of ['sco','afr']){
  test(lang+' has 224 distinct, ordered clips with matching audio files',()=>{
    const ids = new Set(), captions = new Set();
    for(const [bank,clips] of banks(lang)){
      assert.ok(fs.statSync(path.join(root,'calls',lang,bank+'.mp3')).size>0);
      let end = 0;
      for(const [id,[caption,start,length]] of Object.entries(clips)){
        assert.ok(caption.trim() && start>=end && length>0 && Number.isFinite(start+length));
        end = start+length;
        ids.add(id);
        captions.add(caption);
      }
    }
    assert.equal(ids.size,224);
    assert.equal(captions.size,224);
  });

  test(lang+' exhausts compatible lines before reusing the oldest, even across reloads',()=>{
    for(const event of [
      {bucket:'up',totalSide:'over'}, {bucket:'hurt',totalSide:'under',action:'fg',late:true},
      {bucket:'rival',totalSide:'under'}, {bucket:'dead',acca:true,folds:15},
      {bucket:'dead',acca:true,folds:14}, {bucket:'won',acca:true},
      {bucket:'both',who:'both'}, {bucket:'party',who:'both',team:'SEA'}
    ]){
      const allowed = groups(event);
      const remaining = new Set(banks(lang).flatMap(([,bank])=>Object.keys(bank))
        .filter(id=>allowed.includes(id.split('-')[0])));
      const store = storage();
      let r = open(store), first;
      assert.ok(remaining.size);
      while(remaining.size){
        const {bank,id} = r.choose(lang,event);
        if(!first)assert.equal(id.split('-')[0],allowed[0]);
        first ??= id;
        assert.ok(voices[lang][bank][id] && remaining.delete(id),id);
        r.heard(lang,id);
        if(remaining.size%13===0)r = open(store);
      }
      assert.equal(r.choose(lang,event).id,first);
    }
  });
}

test('match and acca results stay separate and shared calls address both players',()=>{
  assert.deepEqual(groups({bucket:'dead'}),['dead','any']);
  assert.deepEqual(groups({bucket:'won'}),['won','any']);
  assert.deepEqual(groups({bucket:'dead',acca:true,folds:14}),['fourteen','out','dead','any']);
  assert.deepEqual(groups({bucket:'dead',acca:true,folds:15}),['fifteen','out','dead','any']);
  assert.deepEqual(groups({bucket:'party',who:'both',team:'SEA'}),['party','score']);
  assert.deepEqual(groups({bucket:'rival',totalSide:'under',action:'fg'}),['rival','under','field','any']);
  assert.deepEqual(groups({bucket:'hurt',action:'fg'}),['field','hurt','any']);
});

test('reserving calls skips simultaneous duplicates without consuming an unplayed clip',()=>{
  const store = storage(), r = open(store), e = {bucket:'score',who:'both'};
  const skip = new Set();
  for(let i=0;i<10;i++)skip.add(r.choose('sco',e,skip).id);
  assert.equal(skip.size,10);
  assert.equal(r.choose('sco',e,skip),null);
  assert.equal(store.getItem('st.nfl-roasts.1.sco'),null);
  assert.ok(skip.has(r.choose('sco',e).id));
});

test('rotation survives unavailable storage or a full disk during a session',()=>{
  for(const store of [undefined,{getItem:()=> '[]',setItem(){throw Error('full')}}]){
    const r = open(store), seen = new Set();
    for(let i=0;i<30;i++){
      const {id} = r.choose('afr',{bucket:'rival'});
      r.heard('afr',id);
      seen.add(id);
    }
    assert.equal(seen.size,30);
  }
});

test('specific losses, surviving multiples and direct clashes take priority',()=>{
  const e={bucket:'dead',acca:true,folds:15,remaining:455};
  assert.deepEqual(groups(e),['spare','fifteen','out','dead','any']);
  for(const lossTopic of ['qb','catch','hook']){
    assert.equal(groups({...e,lossTopic})[0],lossTopic);
    assert.equal(groups({bucket:'won',lossTopic}).includes(lossTopic),false);
  }
  const duel={bucket:'rival',duelMove:{up:1},report:{before:{duel:{direct:true}}}};
  assert.deepEqual(groups(duel),['derby','rival','any']);
  assert.equal(groups({...duel,duelMove:null})[0],'rival');
  assert.equal(groups({...duel,report:null})[0],'rival');
});

test('every Afrikaans roast and clean joke has a unique English recording outside the draw',()=>{
  const r=open(storage());
  assert.equal(r.count,448);
  const english=new Set();
  for(const [sourceName,clips] of Object.entries(voices.afr)){
    if(!/^(roast|clean)/.test(sourceName))continue;
    for(const [key,[original]] of Object.entries(clips)){
      const {bank,id,text}=r.translation(sourceName,key);
      assert.ok(bank.startsWith(sourceName.startsWith('clean')?'englishClean':'english'));
      assert.ok(text && text!==original && !english.has(text));
      english.add(text);
      assert.ok(fs.statSync(path.join(root,'calls','afr',bank+'.mp3')).size>0);
      const [line,start,duration]=voices.afr[bank][id];
      assert.equal(line,text);
      assert.ok(start>=0 && duration>0);
    }
  }
  assert.equal(english.size,256);
  assert.match(r.translation('roast01','rival-b2').text,/hung up/);
});

test('a prop needs a settled loss and passing stats before it gets a quarterback joke',()=>{
  const html=source('index.html');
  const loss=vm.runInNewContext(html.slice(html.indexOf('  function lossTopic('),html.indexOf('  const reactionBoard='))+';lossTopic',{
    namesMatch:(a,b)=>a===b,extractPlayerRows:g=>({rows:g.rows})
  });
  const x={leg:{type:'prop',props:[{stat:'rushingYards',op:'>=',team:'SEA',player:'Sam'}]},game:{state:'post',rows:[]},settled:'lose'};
  assert.equal(loss(x),null);
  x.game.rows=[{team:'SEA',name:'Sam',passingYards:210}];
  assert.equal(loss(x),'qb');
  assert.equal(loss({...x,settled:'win'}),null);
  x.leg.props[0].stat='receptions';
  assert.equal(loss(x),'catch');
  x.leg={type:'total'};
  x.cushion=-.5;
  assert.equal(loss(x),'hook');
  x.game.state='in';
  assert.equal(loss(x),null);
});

test('Monday cards keep their lines through refreshes and use the actual ten-pence permutations',()=>{
  const localStorage=storage();
  const openCard=()=>vm.runInNewContext(source('monday-roasts.js')+';createMondayRoasts',{localStorage})({
    legShort:x=>x.label,gbp:n=>'£'+n.toFixed(2)
  });
  const openLeg={leg:{type:'total'},settled:null};
  const player={legs:[openLeg],open:1,won:0,lost:0,staked:192,returned:0,unloggedWeeks:[]};
  const multiples=[455,1365].map(n=>({bet:{stake_per_line:.1},totalLines:n,staked:n/10}));
  const week={id:'week',players:{
    bruce:{betItems:multiples,legItems:[openLeg]},
    stu:{betItems:[],legItems:[openLeg]}
  }};
  const an={weeks:[week],stu:player,bruce:player};
  const draw=openCard(), start=draw(an);
  assert.match(start.bruce,/1,820/);
  assert.match(start.bruce,/£182\.00/);
  assert.deepEqual(draw(an),start);
  const seen={};
  for(let i=0;i<16;i++){
    const card=i===0?start:i===8?openCard()(an):draw(an,true);
    for(const [slot,copy] of Object.entries(card)){
      const items=seen[slot]??=new Set();
      assert.ok(!items.has(copy) && !copy.includes('Down £'));
      items.add(copy);
    }
  }
});

test('Monday cards withdraw settled-result jokes if a result reopens',()=>{
  const draw=vm.runInNewContext(source('monday-roasts.js')+';createMondayRoasts',{})({gbp:n=>'£'+n.toFixed(2)});
  const p={legs:[{leg:{type:'ml'},settled:'lose'}],open:0,lost:1,won:0,staked:10,returned:0,unloggedWeeks:[]};
  const an={weeks:[{id:'a'},{id:'b'}],stu:p,bruce:p};
  assert.match(draw(an).stu,/Down £10\.00/);
  p.legs[0].settled=null;
  p.open=1;
  p.lost=0;
  assert.doesNotMatch(draw(an).stu,/Down £/);
});
