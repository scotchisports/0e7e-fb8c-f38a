// Game-time scores are independent of the twice-daily market snapshots.
// Prefer the direct ESPN response. Share a single backup request across games.
function createNFLFeed({season,stage,week,signal,summaries,summaryUrl}){
  const url='https://raw.githubusercontent.com/scotchisports/0e7e-fb8c-f38a/nfl-live/scores.json';
  const key=[season,stage,week].join('/');
  const pending=new Map();
  const contents='https://api.github.com/repos/scotchisports/0e7e-fb8c-f38a/contents/scores.json?ref=nfl-live';
  let fallback,latest,requested=0,checked=0;
  async function read(path,headers){
    const res=await fetch(path,{headers,cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(9000)])});
    if(!res.ok)throw Error('HTTP '+res.status);
    return res.json();
  }
  function keep(d){
    if(d?.key===key && Number.isFinite(d.at) && d.at<=Date.now()+90000 &&
       d.events?.length && (!latest || d.at>latest.at))latest=d;
  }
  const active=event=>{
    const state=event.competitions[0].status.type.state;
    return state==='in' || state==='pre' && Date.parse(event.date)<Date.now();
  };
  async function snapshot(now){
    try{keep(await read(url+'?t='+Math.floor(now/30000)))}catch{}
    // Raw files can stay cached for five minutes. When a game is active,
    // check the branch through the Contents API at most once per 100s.
    if(!signal.aborted && now-checked>=100000 && (!latest ||
        now-latest.at>90000 && latest.events.some(active))){
      checked=now;
      try{keep(await read(contents,{Accept:'application/vnd.github.raw+json'}))}catch{}
    }
    return latest;
  }
  function backup(){
    const now=Date.now();
    if(!fallback || now-requested>=20000){
      requested=now;
      fallback=snapshot(now);
    }
    return fallback;
  }
  async function scoreboard(path){
    try{
      const data=await read(path);
      if(!data.events?.length || data.week && +data.week.number!==+week ||
          data.season && +data.season.year!==+season)throw Error('Wrong slate');
      return {events:data.events,at:Date.now(),source:'ESPN'};
    }catch{
      const saved=await backup();
      if(!saved)throw Error('No saved scores');
      const stale=Date.now()-saved.at>180000 && saved.events.some(active);
      return {...saved,source:'Backup',stale};
    }
  }
  function hasPlayers(data){
    return data?.boxscore?.players?.some(b=>b.statistics?.some(g=>g.athletes?.length && g.keys?.length));
  }
  function accept(id,row){
    const old=summaries[id];
    if(!row?.data || !Number.isFinite(row.t) || row.t>Date.now()+90000 ||
       old && (old.final && !row.final || old.t>=row.t && !row.final))return false;
    if(!hasPlayers(row.data) && hasPlayers(old?.data))return false;
    summaries[id]=row;
    return true;
  }
  async function update(id,force,fromBoard){
    const old=summaries[id];
    if(!force && (old?.final && hasPlayers(old.data) || old?.data && Date.now()-old.t<20000))return false;
    const saved=fromBoard?.summaries?.[id];
    if(saved && (saved.final || Date.now()-saved.t<120000)){
      return accept(id,{...saved,source:'Backup'});
    }
    let partial;
    try{
      const data=await read(summaryUrl+encodeURIComponent(id)+'&_='+Date.now());
      const comp=data.header?.competitions?.[0];
      if(comp?.id && String(comp.id)!==id)throw Error('Wrong game');
      const row={t:Date.now(),data,final:!!comp?.status?.type?.completed,source:'ESPN'};
      if(hasPlayers(data))return accept(id,row);
      if(data.boxscore?.teams?.length || data.scoringPlays?.length)partial={...row,final:false};
    }catch{}
    const alternate=saved || (await backup())?.summaries?.[id];
    if(alternate && accept(id,{...alternate,source:'Backup'}))return true;
    return partial?accept(id,partial):false;
  }
  function summary(id,force=false,fromBoard){
    const sid=String(id);
    if(!pending.has(sid)){
      const request=update(sid,force,fromBoard).finally(()=>pending.delete(sid));
      pending.set(sid,request);
    }
    return pending.get(sid);
  }
  return {scoreboard,summary,hasPlayers};
}
