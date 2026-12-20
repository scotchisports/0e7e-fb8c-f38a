// Scout's ledger. Every selection Scout rates is recorded at its latest bet365 price
// before kick-off, frozen at kick-off and graded from ESPN's final box score, so the
// Debrief can check whether Scout's chances come true.
// Usage: node nfl/ledger.cjs form.json previous-ledger.json out.json
'use strict';
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');

const ESPN='https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=';
const HOUR=3600000;

function loadModels(dir=path.join(__dirname,'..')){
  const ctx=vm.createContext({});
  for(const f of ['predict.js','value.js'])vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx);
  return vm.runInContext(`({predictScore,propChances,propLabel,scoutValues,meetsValue,marketColumn,
    fitsHeat,nameWords,sameName,PROP_BANDS,BET_ODDS_FLOOR})`,ctx);
}

const sign=n=>n>0?'+'+n:String(n).replace('-','−');
const TRENCH=new Set(['C','G','OG','OT','T','OL','LT','LG','RT','RG']);
// Same reading of the injury report as the live page.
function reportRows(rows){
  const list=[];
  for(const [name,pos,status,reason] of rows||[]){
    if(!/out|doubtful|questionable|injured reserve|suspended|physically unable|non.football|day.to.day/i.test(status))continue;
    const sev=/questionable|day.to.day/i.test(status)?1:/doubtful/i.test(status)?2:3;
    list.push({name,pos,status,reason,sev,isQB:pos==='QB',isSkill:['RB','TE','WR'].includes(pos),isTrench:TRENCH.has(pos)});
  }
  return list;
}
// The page's simple points model from season scoring, used as a small nudge on the total.
function modelTotal(stats,away,home){
  const a=stats?.[away]||{},h=stats?.[home]||{};
  const ok=(...v)=>v.every(Number.isFinite);
  if(!ok(a.totalPointsPerGame,a.totalPointsPerGameAllowed,h.totalPointsPerGame,h.totalPointsPerGameAllowed))return null;
  return (a.totalPointsPerGame+h.totalPointsPerGameAllowed)/2+(h.totalPointsPerGame+a.totalPointsPerGameAllowed)/2;
}

// Rebuild what Scout sees for one game in one snapshot, then rate it with Scout's own code.
// Weather and ESPN's FPI aren't in the snapshot, so those two nudges are left out here.
function rateGame(M,raw,now){
  const pv=raw.preview, kickoff=Date.parse(pv?.date);
  if(!raw.event || !(kickoff>now) || !raw.books)return null;
  const id=raw.event, away=raw.away, home=raw.home, title=away+' @ '+home;
  const books=Object.entries(raw.books).map(([name,q])=>[name,{...q,at:q.at||raw.at}]);
  const offer=raw.books.bet365, at=offer?.at||raw.at;
  const sp=offer?.spread, tot=offer?.total;
  const make=(suffix,label,odds,mkt,valid=true)=>valid && odds>1 && Number.isFinite(odds)?
    {id:id+':'+suffix,gameId:id,gameTitle:title,label,odds,mkt,source:'bet365',at}:null;
  const prices=offer?[
    [make('aml',away+' ML',offer.moneyline?.[0],'side'),make('hml',home+' ML',offer.moneyline?.[1],'side')],
    [make('asp',away+' '+sign(sp),offer.spreadPrices?.[0],'side',sp!=null),make('hsp',home+' '+sign(-sp),offer.spreadPrices?.[1],'side',sp!=null)],
    [make('ov','Over '+tot,offer.totalPrices?.[0],'tot',tot!=null),make('un','Under '+tot,offer.totalPrices?.[1],'tot',tot!=null)]
  ]:[];
  const injuries=Object.fromEntries(Object.entries(pv.reports||{}).map(([ab,rows])=>[ab,reportRows(rows)]));
  const recent=now-Date.parse(pv.at)<24*HOUR;
  const homeSp=sp!=null?-sp:null;
  const pred=recent && homeSp!=null && tot!=null?M.predictScore({away,home,homeSp,total:tot,fpiHome:null,
    modelTotal:modelTotal(pv.teamStats,away,home),weather:null,injuries,leaders:pv.leaders||{},spMove:0,totMove:0}):null;
  const teamPts={};
  if(pred){
    teamPts[home]=[(pred.total+pred.margin)/2,(tot-homeSp)/2];
    teamPts[away]=[(pred.total-pred.margin)/2,(tot+homeSp)/2];
  }
  const ctx={teamPts,wind:0,snow:false,injuries,leaders:pv.leaders||{}};
  const props=(raw.props||[]).map(prop=>{
    const r=M.propChances(prop,ctx);
    if(!r)return null;
    const o=r.use;
    const leg=r.out?null:{id:[id,'pp',prop.k,prop.full||prop.p,o.book,o.line].join(':'),gameId:id,gameTitle:title,
      label:M.propLabel(prop,o.line),odds:o.price,mkt:'prop',source:o.book,at:raw.propsAt};
    return {prop,r,leg,ctx};
  }).filter(Boolean);
  const g={id,state:'pre',date:pv.date,comparison:books,prices,curAwaySp:sp,curHomeSp:homeSp,curTot:tot};
  return {kickoff,rows:M.scoutValues(g,pred,props,now),modelled:!!pred};
}

// Which chilli a selection falls under: price band for players, minimum odds for the rest.
function heatOf(M,row){
  const col=M.marketColumn(row.leg);
  let tier=-1;
  for(let t=0;t<5;t++)if(M.fitsHeat(row,t,col))tier=t;
  return tier;
}
function entryFor(M,raw,row,kickoff,now,modelled){
  const leg=row.leg, suffix=leg.id.split(':').pop(), b=raw.books.bet365||{};
  const base={id:leg.id,week:raw.week,event:raw.event,game:raw.away+' @ '+raw.home,away:raw.away,home:raw.home,
    kickoff:new Date(kickoff).toISOString(),col:M.marketColumn(leg),heat:heatOf(M,row),label:leg.label,
    odds:leg.odds,p:+row.p.toFixed(4),edge:+row.edge.toFixed(4),books:row.count,median:row.median,
    pick:M.meetsValue(row),modelled,at:new Date(now).toISOString()};
  if(row.prop){
    const pr=row.prop, line=pr.b?.bet365?.[0]??null;
    return {...base,kind:pr.k,side:pr.s,line,player:pr.full||pr.p,team:pr.t,pos:pr.pos||null};
  }
  const kind=suffix.endsWith('ml')?'ml':suffix.endsWith('sp')?'spread':'total';
  const side={aml:'away',hml:'home',asp:'away',hsp:'home',ov:'over',un:'under'}[suffix];
  const line=kind==='spread'?(side==='away'?b.spread:-b.spread):kind==='total'?b.total:null;
  return {...base,kind,side,line};
}

// Each snapshot replaces a game's selections until kick-off. The first price seen is kept
// so the price at the time of betting can later be compared with the final one.
function update(M,ledger,form){
  const now=Date.parse(form.statsAt);
  const out={v:1,season:form.season,updatedAt:form.statsAt,picks:(ledger?.picks||[]).slice()};
  if(ledger?.season && ledger.season!==form.season)out.picks=[];
  for(const raw of form.games||[]){
    const rated=rateGame(M,raw,now);
    if(!rated)continue;
    const old=new Map(out.picks.filter(e=>e.event===raw.event).map(e=>[e.id,e]));
    // Prop prices refresh less often than game lines. If they've gone stale, keep the
    // last fresh ones rather than dropping a market for this game.
    const cols=new Set(rated.rows.map(r=>M.marketColumn(r.leg)));
    out.picks=out.picks.filter(e=>e.event!==raw.event || !cols.has(e.col));
    for(const row of rated.rows){
      const e=entryFor(M,raw,row,rated.kickoff,now,rated.modelled), was=old.get(e.id);
      e.first=was?.first||{odds:e.odds,p:e.p,edge:e.edge,at:e.at};
      out.picks.push(e);
    }
  }
  return out;
}

// ESPN box score rows: one per player per stat group.
function boxRows(summary){
  const rows=new Map();
  for(const blk of summary?.boxscore?.players||[]){
    const ab=blk.team?.abbreviation;
    for(const grp of blk.statistics||[])for(const ath of grp.athletes||[]){
      const name=ath.athlete?.displayName||'';
      const key=ab+'|'+name;
      const row=rows.get(key)||{name,team:ab};
      (grp.keys||[]).forEach((k,i)=>{const m=String(ath.stats?.[i]??'').match(/-?\d+(?:\.\d+)?/);if(m)row[k]=Number(m[0])});
      rows.set(key,row);
    }
  }
  return [...rows.values()];
}
function finalScore(summary){
  const c=summary?.header?.competitions?.[0];
  if(!c?.status?.type?.completed)return null;
  const by=Object.fromEntries((c.competitors||[]).map(t=>[t.homeAway,Number(t.score)]));
  return Number.isFinite(by.away) && Number.isFinite(by.home)?[by.away,by.home]:null;
}
const over=(v,line)=>v>line?'won':v<line?'lost':'push';
function gradeEntry(M,e,summary){
  const score=finalScore(summary);
  if(!score)return null;
  const [a,h]=score;
  if(e.kind==='ml'){const d=e.side==='away'?a-h:h-a;return {result:d>0?'won':d<0?'lost':'push',actual:d}}
  if(e.kind==='spread'){const d=(e.side==='away'?a-h:h-a)+e.line;return {result:d>0?'won':d<0?'lost':'push',actual:e.side==='away'?a-h:h-a}}
  if(e.kind==='total'){const t=a+h;return {result:e.side==='over'?over(t,e.line):over(e.line,t),actual:t}}
  // A player missing from every stat group may not have played: books usually void those.
  const words=M.nameWords(e.player).join(' ');
  const row=boxRows(summary).find(r=>r.team===e.team && (M.nameWords(r.name).join(' ')===words || M.sameName(e.player,r.name)));
  if(!row)return {result:'void',actual:null};
  const n=k=>row[k]||0;
  const value={pass:n('passingYards'),ptd:n('passingTouchdowns'),rush:n('rushingYards'),rec:n('receivingYards'),
    recs:n('receptions'),td:n('rushingTouchdowns')+n('receivingTouchdowns')+n('kickReturnTouchdowns')+n('puntReturnTouchdowns')}[e.kind];
  if(value==null)return null;
  if(e.kind==='td')return {result:value>0?'won':'lost',actual:value};
  return {result:e.side==='o'?over(value,e.line):over(e.line,value),actual:value};
}
async function grade(M,ledger,now,fetchSummary){
  const open=[...new Set(ledger.picks.filter(e=>!e.result && Date.parse(e.kickoff)+3*HOUR<now).map(e=>e.event))];
  for(const event of open){
    let summary;
    try{summary=await fetchSummary(event)}catch(err){console.warn('ESPN summary',event,err.message);continue}
    for(const e of ledger.picks)if(e.event===event && !e.result){
      const g=gradeEntry(M,e,summary);
      if(g)Object.assign(e,g,{gradedAt:new Date(now).toISOString()});
    }
  }
  return ledger;
}
async function espn(event){
  const res=await fetch(ESPN+event,{signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw new Error('HTTP '+res.status);
  return res.json();
}

module.exports={loadModels,rateGame,update,gradeEntry,grade,boxRows,finalScore,reportRows};

if(require.main===module){
  const [formPath,prevPath,outPath]=process.argv.slice(2);
  const M=loadModels();
  const form=JSON.parse(fs.readFileSync(formPath,'utf8'));
  let prev=null;
  try{prev=JSON.parse(fs.readFileSync(prevPath,'utf8'))}catch{}
  const next=update(M,prev,form);
  grade(M,next,Date.now(),espn).then(l=>{
    l.picks.sort((x,y)=>x.kickoff.localeCompare(y.kickoff)||x.id.localeCompare(y.id));
    fs.writeFileSync(outPath,JSON.stringify(l));
    const done=l.picks.filter(e=>e.result).length;
    console.log(`Ledger: ${l.picks.length} selections, ${done} graded, ${l.picks.filter(e=>e.pick).length} picks`);
  });
}
