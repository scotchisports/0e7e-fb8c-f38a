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
  test(lang+' has 200 distinct, ordered clips with matching audio files',()=>{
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
    assert.equal(ids.size,200);
    assert.equal(captions.size,200);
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
  for(let i=0;i<5;i++)skip.add(r.choose('sco',e,skip).id);
  assert.equal(skip.size,5);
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
