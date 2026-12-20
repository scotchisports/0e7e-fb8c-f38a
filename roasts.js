// Choose by the effect of the play. The scoreboard and the settlement logic own
// the outcome. Shared calls address both brothers, so keep them in plural pools.
function matchRoastGroups(e){
  if(e.who==='both'){
    if(e.bucket==='both' || e.bucket==='party')return [e.bucket,...(e.team?['score']:[])];
    return ['score'];
  }
  const groups=[];
  if((e.bucket==='dead' || e.bucket==='rival') && ['hook','qb','catch'].includes(e.lossTopic)){
    groups.push(e.lossTopic);
  }
  if(e.bucket==='rival' && e.duelMove && e.report?.before?.duel?.direct)groups.push('derby');
  if(e.acca && e.bucket==='dead'){
    if(e.remaining>0)groups.push('spare');
    if(e.folds===14)groups.push('fourteen');
    if(e.folds===15)groups.push('fifteen');
    groups.push('out');
  } else if(e.acca && e.bucket==='won')groups.push('in');
  else if(e.bucket==='up' && e.totalSide==='over')groups.push('over');
  else if(e.bucket==='hurt' || e.bucket==='rival'){
    if(e.bucket==='rival')groups.push('rival');
    if(e.totalSide==='under')groups.push('under');
    if(e.action==='fg')groups.push('field');
    if(e.late)groups.push('late');
  }
  if(!groups.includes(e.bucket))groups.push(e.bucket);
  groups.push('any');
  return groups;
}

function createMatchRoasts(voices){
  const catalog={},memory={},unsaved=new Set();
  const english=new Map();
  let count=0;
  for(const language of ['sco','afr']){
    const groups=catalog[language]={};
    for(const [bank,clips] of Object.entries(voices[language])){
      if(language==='afr' && bank.startsWith('english')){
        for(const [id,[text]] of Object.entries(clips))english.set(id,{bank,id,text});
      }
      if(!/^roast\d+$/.test(bank))continue;
      for(const id of Object.keys(clips)){
        count++;
        const group=id.split('-')[0];
        (groups[group]??=[]).push({bank,id});
      }
    }
  }

  // An ID is shared across all event types that can use it. Re-reading on
  // selection also respects what another tab has played on this device.
  const key=language=>'st.nfl-roasts.1.'+language;
  function history(language){
    if(unsaved.has(language))return memory[language];
    try{
      const seen=JSON.parse(localStorage.getItem(key(language)));
      if(Array.isArray(seen))return seen;
    }catch{}
    return memory[language]||[];
  }
  function heard(language,id){
    const seen=history(language).filter(old=>old!==id);
    seen.push(id);
    memory[language]=seen;
    try{
      localStorage.setItem(key(language),JSON.stringify(seen));
      unsaved.delete(language);
    }catch{unsaved.add(language)}
  }
  function choose(language,e,skip=new Set()){
    const groups=matchRoastGroups(e).map(k=>catalog[language][k]||[]);
    const order=history(language);
    const used=new Set(order);
    const fresh=groups.map(list=>list.filter(x=>!used.has(x.id) && !skip.has(x.id))).filter(list=>list.length);
    if(fresh.length){
      // Lead with the specific moment, then mix in related reactions. No
      // repeats until every applicable line has actually played.
      const first=fresh[0];
      const other=fresh.slice(1).flat();
      const pool=first.length===groups[0].length || !other.length || Math.random()<.84 ? first : other;
      return pool[Math.floor(Math.random()*pool.length)];
    }
    const eligible=new Map(groups.flat().map(x=>[x.id,x]));
    for(const id of order)if(eligible.has(id) && !skip.has(id))return eligible.get(id);
    // Every eligible line is already in this batch. Use a score-only call.
    return null;
  }
  return {choose,heard,count,translation:(bank,id)=>english.get(bank.startsWith('roast')?id:bank+'-'+id)};
}
