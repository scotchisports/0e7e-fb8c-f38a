// Count decisions, not the number of acca lines or slips carrying them.
function seasonRound(w) {
  return (w.stage==='playoffs'?18:0)+Number(w.week);
}
function sideHistory(weeks,who) {
  const teams={};
  for(const w of [...weeks].reverse()){
    const decisions=new Map();
    for(const x of w.players[who].legItems){
      const l=x.leg;
      if(!['ml','spread'].includes(l.type)||l.props?.length||l.parts?.length||!l.team||!l.opp)continue;
      const key=l.gameKey, prior=decisions.get(key);
      // Two different sides or handicaps in one game have no single outcome.
      if(!decisions.has(key))decisions.set(key,x);
      else if(prior && (prior.leg.team!==l.team || prior.leg.type!==l.type ||
        prior.leg.line!==l.line || prior.settled!==x.settled))decisions.set(key,null);
    }
    for(const x of decisions.values()){
      if(!x || !['win','lose'].includes(x.settled))continue;
      const team=x.leg.team;
      const rec=teams[team]??={team,w:0,l:0,legs:[]};
      rec[x.settled==='win'?'w':'l']++;
      rec.legs.push({...x,round:seasonRound(w)});
    }
  }
  return teams;
}
function createPerspective({esc,logoImg,signal,redraw,season}) {
  const sources={
    results:'https://github.com/nflverse/nfldata/blob/master/data/games.csv',
    odds:'https://www.covers.com/sport/football/nfl/odds'
  };
  const stamp=t=>new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'})+' UK';
  const link=(url,label)=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
  const signed=n=>n>0?'+'+n:String(n).replace('-','−');
  const logo=ab=>logoImg({ab},'bias-logo');
  const players=['stu','bruce'], names={stu:'Scotchi',bruce:'Boet'};
  const record=r=>r.w+'–'+r.l;
  const colour=r=>r.w<r.l?'negative':r.w>r.l?'positive':'muted';
  const flag=r=>r?.l>=2 && r.l>r.w;
  const order=(a,b)=>b.l/b.legs.length-a.l/a.legs.length||
    b.legs.length-a.legs.length||b.legs.at(-1).round-a.legs.at(-1).round||a.team.localeCompare(b.team);
  const label=n=>n>18?'PO'+(n-18):'W'+n;
  const dateKey=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'America/New_York'});
  let data=null, requested=0, history={}, range='', through=0, rounds=[];
  const sortMode={}, focus={}, completed={};
  const raw='https://raw.githubusercontent.com/scotchisports/0e7e-fb8c-f38a/nfl-data/form.json';
  async function read(url) {
    try {
      const res=await fetch(url,{cache:'no-cache',signal:AbortSignal.any([signal,AbortSignal.timeout(9000)])});
      if(!res.ok)return;
      const d=await res.json();
      if(signal.aborted || d.season!==season || !Number.isFinite(Date.parse(d.statsAt)) ||
         !Array.isArray(d.games) || !d.games.every(g=>g && typeof g.day==='string' && g.home && g.away &&
           Number.isInteger(g.week) && (!g.score || Array.isArray(g.score) && g.score.length===2 && g.score.every(Number.isFinite)) &&
           (!g.ml || Array.isArray(g.ml) && g.ml.length===2)))return;
      if(!data || d.statsAt>data.statsAt || (d.statsAt===data.statsAt && url.startsWith(raw))){
        data=d;redraw();
      }
    }catch(e){if(!signal.aborted)console.warn('NFL comparison feed unavailable',e.message)}
  }
  function prepare(weeks,scope,pre=false){
    if(Date.now()-requested>30*60000){
      requested=Date.now();
      if(!data)read('nfl/form.json');
      read(raw);
    }
    through=seasonRound(scope)-(pre?1:0);
    const prior=weeks.filter(w=>+w.season===+scope.season && seasonRound(w)<=through);
    for(const who of players){
      const done=prior.find(w=>w.players[who].legItems.length && w.players[who].legItems.every(x=>['win','lose','level'].includes(x.settled)));
      completed[who]=done?seasonRound(done):null;
    }
    rounds=prior.map(seasonRound);
    range=prior.length?[...new Set([label(seasonRound(prior.at(-1))),label(seasonRound(prior[0]))])].join('–'):'';
    history=Object.fromEntries(players.map(who=>[who,sideHistory(prior,who)]));
  }
  // Quote shares exclude the two-way overround. They aren't spread probabilities.
  const share=(a,h)=>h/(a+h);
  const american=n=>1+(n<0?-100/n:n/100);
  function reference(x){
    const l=x.leg;
    const g=data?.games.find(g=>g.week===x.round && g.score && [g.home,g.away].sort().join('|')===l.gameKey);
    if(!g)return '—';
    const i=Number(g.home===l.team);
    if(l.type==='spread')return Number.isFinite(g.spread)?signed(i?-g.spread:g.spread):'—';
    const pct=winShare(x);
    return pct==null?'—':Math.round(100*pct)+'%';
  }
  function form(team){
    const games=(data?.games||[]).filter(g=>g.week<=through && g.score && (g.home===team || g.away===team))
      .sort((a,b)=>a.day.localeCompare(b.day)).slice(-5);
    const box=(v,tip)=>`<i class="${v==null?'muted':v>0?'positive':v<0?'negative':'muted'}" title="${esc(tip)}">${v==null?'–':v>0?'W':v<0?'L':'='}</i>`;
    const strip=spread=>games.map(g=>{
      const i=Number(g.home===team), diff=g.score[i]-g.score[1-i];
      const line=g.spread==null?null:(i?-g.spread:g.spread);
      return box(!spread?diff:line==null?null:diff+line, label(g.week)+' vs '+(i?g.away:g.home)+' · '+g.score[i]+'–'+g.score[1-i]+(spread && line!=null?' · '+signed(line):''));
    }).join('');
    return games.length?`<div class="bias-form"><small>${esc(team)} · Last ${games.length}</small>
      <span>Wins ${strip(false)}</span><span>Spread ${strip(true)}</span></div>`:'';
  }
  function evidence(r){
    const result=x=>x.settled==='win'?'<b class="positive">W</b>':'<b class="negative">L</b>';
    const games=data?.games.filter(g=>rounds.includes(g.week) && g.score && [g.away,g.home].includes(r.team));
    const played=games && r.legs.every(x=>games.some(g=>g.week===x.round && [g.away,g.home].includes(x.leg.opp)));
    const won=games?.filter(g=>g.score[Number(g.home===r.team)]>g.score[Number(g.away===r.team)]).length;
    const drawn=games?.filter(g=>g.score[0]===g.score[1]).length;
    return `${played?`<div class="bias-frequency"><span>Backed <b>${r.legs.length} of ${games.length}</b> games</span>
      <span>${esc(r.team)} outright <b>${won}–${games.length-won-drawn}${drawn?'–'+drawn:''}</b></span></div>`:''}
      <div class="bias-games">
      <div><small>Week</small><small>Pick</small><small>Score</small><small>Market</small><small>Bet</small></div>
      ${r.legs.map(x=>{
        const l=x.leg, teams=x.game?.teams, own=teams?.find(t=>t.ab===l.team), opp=teams?.find(t=>t.ab===l.opp);
        const score=own && opp && x.game.state==='post'?own.score+'–'+opp.score:'–';
        return `<div><span>${label(x.round)}</span><b>${esc(l.team)} ${l.type==='ml'?'ML':signed(l.line)}</b><span>${score} ${esc(l.opp)}</span><span>${reference(x)}</span>${result(x)}</div>`;
      }).join('')}</div>`;
  }
  function note(){
    return `<div class="bias-note">Small sample · ${link(sources.results,'nflverse')} ${data?stamp(data.statsAt):''}
      <details class="bias-info"><summary>How to read this</summary>
      One decided moneyline or spread per game. Totals, builders, props, pushes and mixed picks excluded.
      Score shows your team first. Market shows the reference spread or margin-free win share.
      Form runs oldest to newest. An equals sign means a tie or push.</details></div>`;
  }
  function summary(r){
    return `${logo(r.team)}<strong>${esc(r.team)}</strong><b class="${colour(r)}">${record(r)}</b>`;
  }
  function panel(who){
    const often=sortMode[who]==='often';
    const repeats=Object.values(history[who]).filter(r=>r.legs.length>=2)
      .sort(often?(a,b)=>b.legs.length-a.legs.length||order(a,b):order);
    if(!repeats.length)return `<div class="bias-box"><small>Bias check · ${range} · No repeat picks</small></div>`;
    const key=who+'-'+through;
    return `<div class="bias-box">
      <div class="bias-heading"><h3>Bias check</h3><small>${range}<span> · Picks W–L</span></small>
      <select data-bias-sort="${who}" aria-label="${names[who]} repeat picks order">
        <option value="loss" ${often?'':'selected'}>Worst record</option>
        <option value="often" ${often?'selected':''}>Most backed</option>
      </select>
      <button data-all-repeats="${key}" aria-expanded="false">All ${repeats.length} ▾</button></div>
      <div class="bias-pair">${repeats.slice(0,2).map(r=>`<button data-show-team="${key}-${esc(r.team)}" aria-expanded="false">
        ${summary(r)}<span>›</span></button>`).join('')}</div>
      <details class="bias-all" data-keep="list-${key}"><summary>All repeat picks</summary>
        ${repeats.map(r=>`<details data-keep="row-${key}-${esc(r.team)}">
          <summary>${summary(r)}<span class="bias-run">${r.legs.map(x=>`<i class="${x.settled==='win'?'positive':'negative'}">${x.settled==='win'?'W':'L'}</i>`).join('')}</span></summary>
          ${evidence(r)}${form(r.team)}</details>`).join('')}${note()}</details>
    </div>`;
  }
  function bind(root){
    for(const box of root.querySelectorAll('.bias-box')){
      const list=box.querySelector('.bias-all');
      if(!list)continue;
      const all=box.querySelector('[data-all-repeats]'), buttons=box.querySelectorAll('[data-show-team]');
      const sort=box.querySelector('[data-bias-sort]'), key=all.dataset.allRepeats;
      const items=[...list.querySelectorAll(':scope > details')];
      sort.onchange=()=>{
        sortMode[sort.dataset.biasSort]=sort.value;
        delete focus[key];list.open=false;redraw();
      };
      const sync=()=>{
        const solo=list.open && focus[key];
        list.classList.toggle('solo',!!solo);
        all.setAttribute('aria-expanded',!!(list.open && !solo));
        all.textContent=list.open && !solo?'Close ×':'All '+items.length+' ▾';
        for(const d of items){
          d.hidden=!!(solo && d.dataset.keep!==solo);
          if(solo)d.open=!d.hidden;
        }
        for(const btn of buttons)btn.setAttribute('aria-expanded',solo==='row-'+btn.dataset.showTeam);
      };
      all.onclick=()=>{list.open=!list.open || !!focus[key];delete focus[key];sync()};
      for(const btn of buttons)btn.onclick=()=>{
        const id='row-'+btn.dataset.showTeam;
        list.open=!list.open || id!==focus[key];
        focus[key]=list.open?id:null;
        sync();
      };
      sync();
    }
  }
  function watch(slate,active){
    const flags=players.flatMap(who=>Object.values(history[who]).filter(flag).map(r=>({who,r})));
    const chips=flags.sort((a,b)=>order(a.r,b.r)).map(({who,r})=>{
      const game=slate.find(g=>g.away.ab===r.team || g.home.ab===r.team);
      return game?`<button data-bias-game data-game="${esc(game.id)}" aria-pressed="${game.id===active}">
        <span class="bias-${who}">${names[who]}</span>${summary(r)}</button>`:'';
    }).join('');
    return chips?`<div class="bias-watch"><div><h3>Bias check</h3><small>${range} · Losing records</small></div>
      <div id="bias-list">${chips}</div></div>`:'';
  }
  function warning(leg){
    if(leg.mkt!=='side')return '';
    const team=leg.label.split(' ')[0];
    return players.filter(who=>flag(history[who][team])).map(who=>
      `<span class="bias-warning">${names[who]} · ${esc(team)} ${record(history[who][team])}</span>`).join('');
  }
  // Only weeks strictly before the selected Scout slate can inform the next round.
  function lesson(who,scope){
    const picked=Object.values(history[who]).flatMap(t=>t.legs);
    const recent=scope==='next'?completed[who]:through;
    const legs=scope==='season'?picked:picked.filter(x=>x.round===recent);
    if(!legs.length)return '';
    const ml=legs.filter(x=>x.leg.type==='ml');
    const spreads=legs.filter(x=>x.leg.type==='spread');
    const miss=spreads.flatMap(x=>{
      const own=x.game?.teams.find(t=>t.ab===x.leg.team), other=x.game?.teams.find(t=>t.ab===x.leg.opp);
      if(!own || !other || x.game.state!=='post' || x.settled!=='lose' || own.score<=other.score || x.leg.line>=0)return [];
      return [{team:x.leg.team,by:own.score-other.score,need:Math.floor(-x.leg.line)+1}];
    });
    const spreadCount=picked.filter(x=>x.leg.type==='spread').length;
    const useSpread=!ml.length || (spreads.length>0 && spreadCount>picked.length/2);
    const picks=useSpread?spreads:ml;
    const wins=picks.filter(x=>x.settled==='win').length;
    const refs=ml.map(winShare).filter(Number.isFinite);
    const benchmark=refs.length===ml.length?refs.reduce((a,b)=>a+b,0).toFixed(1):null;
    const tag=scope==='season'?range:label(recent);
    const headline=useSpread?miss.length?miss.length+' won but missed the spread':wins+' of '+picks.length+' spreads covered':
      wins+' wins'+(benchmark!=null?' · '+benchmark+' expected':' from '+ml.length+' picks');
    const detail=useSpread?miss.length?miss.map(m=>esc(m.team)+' won by '+m.by+', needed '+m.need).join(' · '):'Check the winning margin':
      benchmark!=null?ml.length+' outright picks · nflverse market estimate':'Market comparison unavailable';
    const tips=useSpread?'Check the margin':'Check the price';
    return `<details class="wk-lesson" data-keep="lesson-${who}-${tag}-${scope}"><summary>
      <span class="wk-owner bias-${who}">${scope==='next'?names[who]+' · '+tag:useSpread?'Spreads':'Winners'}</span>
      <b>${headline}</b><span class="wk-trail">${scope==='next'?tips:useSpread?miss.map(m=>esc(m.team)).slice(0,3).join(' · '):ml.length+' picks'} ▾</span>
      </summary><div class="wk-explain">${detail}${useSpread?'':' · Based on margin-free prices'}</div></details>`;
  }
  function winShare(x){
    const l=x.leg;
    const g=data?.games.find(g=>g.week===x.round && g.score && [g.home,g.away].sort().join('|')===l.gameKey);
    if(!g?.ml?.every(n=>Number.isFinite(n) && Math.abs(n)>=100))return null;
    const i=Number(g.home===l.team);
    return share(american(g.ml[i]),american(g.ml[1-i]));
  }
  function bookInfo(g,open){
    const teams=[g.away.ab,g.home.ab];
    const match=data?.games.find(x=>x.week===through+1 && x.away===teams[0] && x.home===teams[1] && x.day===dateKey(g.date));
    // Each book keeps its own quote time: one refresh can miss a book that the last one saw.
    const fresh=at=>{const age=Date.now()-Date.parse(at);return age<=24*3600000 && age>=-300000};
    const stale=Date.now()-Date.parse(match?.at)>24*3600000;
    const books=open?Object.entries(match?.books||{}).filter(([,q])=>fresh(q?.at||match.at) &&
      Array.isArray(q?.moneyline) && q.moneyline.length===2 && q.moneyline.every(n=>Number.isFinite(n)&&n>1)):[];
    const pct=books.length?100*books.reduce((p,[,q])=>p+share(...q.moneyline),0)/books.length:0;
    const lines=books.map(([,q])=>q.spread).filter(Number.isFinite).sort((a,b)=>a-b);
    const m=Math.floor(lines.length/2);
    const median=lines.length>=2?(lines[m]+lines[lines.length-1-m])/2:null;
    // Player props come from the same snapshot; keep them for a day and a half.
    const props=open && Array.isArray(match?.props) && Date.now()-Date.parse(match.propsAt)<36*3600000?match.props:[];
    return {match,books,pct,median,stale,teams,props,propsAt:match?.propsAt};
  }
  function priceHint(g,leg,info) {
    if(!leg || leg.mkt!=='side')return '';
    const id=leg.id.split(':').pop();
    const home=id.startsWith('h');
    if(id.endsWith('ml')){
      const implied=(100/leg.odds).toFixed(1);
      const share=info.books.length?(home?100-info.pct:info.pct).toFixed(1):'—';
      return `<span class="wk-price">Break-even ${implied}%${info.books.length?' · Market '+share+'%':''}</span>`;
    }
    if(!id.endsWith('sp'))return '';
    const line=home?g.curHomeSp:g.curAwaySp;
    if(!Number.isFinite(line))return '';
    const margin=line<0?'Win by '+(Math.floor(-line)+1)+'+':line<=1?'Win outright':'Can lose by '+(Math.ceil(line)-1);
    const market=info.median==null?null:home?-info.median:info.median;
    const tougher=market!=null && line<market;
    return `<span class="wk-price ${tougher?'harder':''}">${margin}${market==null?'':' · '+(tougher?'Tougher · ':'')+'Median '+signed(market)}</span>`;
  }
  function compare(g,open){
    const {teams,match,books,stale,pct}=bookInfo(g,open);
    const n=books.length;
    const title=n?n+(n===1?' book':' books')+' · Win share':!open?'Pre-game prices closed':stale?'Prices expired':'No matched prices';
    const records=teams.map(team=>players.flatMap(who=>{
      const r=history[who][team];
      return r && r.legs.length>=2?[{who,r}]:[];
    }));
    const row=(name,a,h,spread,total)=>`<div><span>${esc(name)}</span><b>${a}</b><b>${h}</b><span>${spread}</span><span>${total}</span></div>`;
    const prices=books.map(([book,q])=>row(book,...q.moneyline.map(d=>d.toFixed(2)),Number.isFinite(q.spread)?signed(q.spread):'—',Number.isFinite(q.total)?q.total:'—')).join('');
    const diff=g.fpi && n?g.fpiAway-pct:null;
    const detail=diff==null?'':Math.abs(diff)<0.05?'Aligned':'ESPN +'+Math.abs(diff).toFixed(1)+' pp for '+esc(teams[diff>0?0:1]);
    return `<details class="market-check" data-keep="check-${esc(g.id)}">
      <summary aria-label="Compare bookmaker odds and recent form">
        <div class="sc-prob">
          <b>${n?pct.toFixed(1)+'%':'—'}</b><span>${title} ▾</span><b>${n?(100-pct).toFixed(1)+'%':'—'}</b>
          ${n?`<div><i style="flex:${pct}"></i><i style="flex:${100-pct}"></i></div>`:''}
        </div>
        <div class="bias-source"><span>${n?'Covers · '+stamp(match.at):'Form &amp; lines'}</span><strong>${detail}</strong><span>Compare ›</span></div>
      </summary>
      ${n?`<div class="market-table">
        ${row('Winner',esc(teams[0]),esc(teams[1]),esc(teams[0])+' line','Total')}${prices}
      </div><div class="bias-note">${link(sources.odds,'Covers')} · Win share averages two-way odds after removing each book’s margin. Gap in percentage points. UK prices may differ. Select the price feed in the stacker.</div>`:
      `<div class="bias-note">${link(sources.odds,'Covers')}${stale?' · Last checked '+stamp(match.at):''}</div>`}
      <div class="bias-forms">${teams.map(form).join('')||'<span class="muted">No prior results</span>'}</div>
      <div class="bias-note">${link(sources.results,'nflverse')} · Wins and spread covers, oldest first. = Push or tie. ${data?stamp(data.statsAt):''}</div>
    </details>
    ${records.some(list=>list.length)?`<details class="bias-match" data-keep="picks-${esc(g.id)}">
      <summary><small>Repeat picks · ${range} ▾</small>${records.map((list,i)=>list.length?`<span><strong>${esc(teams[i])}</strong> ${list.map(({who,r})=>`<span>${names[who]} <b class="${colour(r)}">${record(r)}</b></span>`).join('')}</span>`:'').join('')}</summary>
      ${records.flat().map(({who,r})=>`<div class="bias-sub"><span class="bias-${who}">${names[who]}</span> ${summary(r)}</div>${evidence(r)}`).join('')}
      ${note()}</details>`:''}`;
  }
  function reload(){requested=Date.now();return read(raw+'?v='+Math.floor(requested/60000))}
  return {prepare,panel,bind,compare,watch,warning,lesson,bookInfo,priceHint,reload};
}
