// Pre-game view. The preview is separate from the locally saved picks.
function createScout({perspective,state:s,esc,gbp,logoImg,toast,stages,save,refresh,redraw,firstWeek}) {
  const logo = t=>logoImg(t,'sc-logo');
  const format = value=>Number.isFinite(value)?value.toFixed(2):'—';
  const sign = n=>n>0?'+'+n:String(n).replace('-','−');
  const badge = item => /injured reserve/i.test(item.status)?'IR':item.status;
  const marketName = g=>g.away.ab+' @ '+g.home.ab;
  const time = t => new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'});
  const isOpen = g=>g.state==='pre' && Date.parse(g.date)>Date.now();
  const week = ()=>s.stage==='reg'?'Week '+s.week:stages[s.week];
  const status = ()=>week()+' · '+(s.error || (s.loading||s.enriching?'Updating ESPN':s.updated?'ESPN · '+time(s.updated)+' UK':'ESPN'));
  const btn = (id,label,disabled=false)=>`<button class="rv-btn" id="${id}" ${disabled?'disabled':''}>${label}</button>`;
  let slate=[], preview=null, undo=null, skip=false, mode='ml', marketTab='odds', railTop=0;
  const flagged = g=>g.qbs.length || !g.report;
  const pickFor = g=>s.slip.find(x=>x.gameId===g.id);

  function prepare(g){
    const home=g.home.ab, away=g.away.ab, title=marketName(g);
    const make=(suffix,label,odds,mkt,valid=true)=>valid && odds>1 && Number.isFinite(odds)?
      {id:g.id+':'+suffix,gameId:g.id,gameTitle:title,label,odds,mkt}:null;
    const prices=[
      [make('aml',away+' ML',g.awayDec,'side'),make('hml',home+' ML',g.homeDec,'side')],
      [make('asp',away+' '+sign(g.curAwaySp),g.awaySpDec,'side',g.curAwaySp!=null),
       make('hsp',home+' '+sign(g.curHomeSp),g.homeSpDec,'side',g.curHomeSp!=null)],
      [make('ov','Over '+g.curTot,g.overDec,'tot',g.curTot!=null),make('un','Under '+g.curTot,g.underDec,'tot',g.curTot!=null)]
    ];
    const qbs=[away,home].flatMap(ab=>(g.injuries?.[ab]||[]).filter(i=>i.isQB).map(i=>({...i,ab})));
    const report=[away,home].every(ab=>Array.isArray(g.injuries?.[ab])) && g.reportTime && Date.now()-g.reportTime<86400000;
    const fpi=[g.fpiAway,g.fpiHome].every(x=>Number.isFinite(x)&&x>=0&&x<=100) && g.fpiAway+g.fpiHome>0;
    const numbers=!!((g.tsA.totalPointsPerGame||g.stA.gp) && (g.tsH.totalPointsPerGame||g.stH.gp));
    const builders=g.curTot!=null && g.curAwaySp!=null && numbers && report ?
      g.combos.filter(c=>!c.title.includes('null')).map(c=>({id:c.id,gameId:g.id,gameTitle:title,mkt:'bb',label:c.title,odds:c.odds,isEst:true})):[];
    return {...g,prices,qbs,report,fpi,numbers,builders};
  }

  function sample(n) {
    const options=[];
    for(const g of slate) {
      if(!isOpen(g) || (skip && flagged(g))) continue;
      const ml=mode==='ml';
      if (ml && !g.fpi || !ml && (!g.numbers || g.curTot==null || !g.totalDiff)) continue;
      const leg=ml?g.prices[0][g.fpiAway>g.fpiHome?0:1]:g.prices[2][g.totalDiff>0?0:1];
      if(!leg) continue;
      const value=ml?Math.max(g.fpiAway,g.fpiHome):Math.abs(g.totalDiff);
      options.push({leg,value,flag:!!flagged(g)});
    }
    options.sort((a,b)=>Number(a.flag)-Number(b.flag)||b.value-a.value);
    return options.slice(0,n).map(x=>x.leg);
  }
  function qbWatch(){
    const all=slate.flatMap(g=>g.qbs.map(i=>({...i,game:g})));
    const missing=slate.filter(g=>!g.report).length;
    if (!slate.length) return '';
    return `<section class="sc-watch">
      <div><h3>QB watch <span>${all.length}</span></h3><small>${missing?missing+' games to check':'ESPN reports'}</small></div>
      <div class="sc-watch-list">${all.length?all.map(i=>`<button class="${i.sev===1?'doubt':''}" data-game="${esc(i.game.id)}" aria-pressed="${s.activeId===i.game.id}" title="${esc(i.name+' · '+i.status+' · '+marketName(i.game))}">
        ${logo({ab:i.ab})}<span>${esc(i.name.split(' ').slice(1).join(' ')||i.name)}</span><b>${esc(badge(i)==='Questionable'?'Q':badge(i))}</b></button>`).join(''):'<span class="muted">'+(missing?'Reports pending':'No QBs listed')+'</span>'}</div>
    </section>`;
  }
  function fixture(g) {
    const selected=preview===null?pickFor(g):sample(preview).find(x=>x.gameId===g.id);
    return `<button data-game="${esc(g.id)}" aria-pressed="${g.id===s.activeId}" class="sc-game">
      <span>${logo(g.away)}${esc(g.away.ab)} <i>@</i> ${esc(g.home.ab)}${logo(g.home)}</span>
      ${selected?'<b class="positive">✓</b>':g.qbs.length?'<b class="amber">QB</b>':!g.report?'<b class="muted">?</b>':''}
      <small><span class="sc-day">${esc(g.ko.full.split(' · ')[0])} · </span>${isOpen(g)?esc(g.ko.full.split(' · ').pop().replace(' UK','')):g.state==='post'?'Final':'Live'}</small></button>`;
  }
  function rail() {
    const visible=slate.filter(g=>s.filter==='qb'?g.qbs.length:s.filter==='left'?!pickFor(g) && isOpen(g):true);
    let day='';
    return `<aside class="sc-rail sc-panel"><div class="rv-switch">
      ${[['all','All '+slate.length],['qb','QB flags'],['left','Unpicked']].map(([val,label])=>`<button data-filter-game="${val}" aria-pressed="${s.filter===val}">${label}</button>`).join('')}
      </div><div id="fixture-list">${visible.map(g=>{
        const date=g.ko.full.split(' · ')[0], header=day!==date?`<div class="micro">${esc(date)} · UK</div>`:'';
        day=date;return header+fixture(g);
      }).join('')||'<div class="sc-empty">No matching games</div>'}</div></aside>`;
  }
  function team(g,side) {
    const t=g[side], form=g.last5?.[t.ab]||[];
    return `<div class="sc-team ${side}">${logo(t)}<div><h2>${esc(t.name)}</h2>
      <strong>${esc(t.rec || '—')}</strong> <span class="sc-form">${form.map(x=>`<i title="${esc(x.opp+' '+(x.my??'–')+'–'+(x.op??'–'))}" class="${x.res==='W'?'positive':x.res==='L'?'negative':''}">${esc(x.res||'–')}</i>`).join('')}</span></div></div>`;
  }
  function playerReport(g,ab,full=false){
    const players=(g.injuries?.[ab]||[]).filter(i=>full || i.isQB);
    if (!players.length) return `<span class="muted">${g.report?'None listed':'Report pending'}</span>`;
    return players.map(i=>`<div class="sc-injury"><span>${full?esc(i.pos)+' · ':''}${esc(i.name)}${i.reason && full?'<small>'+esc(i.reason)+'</small>':''}</span><b class="${i.sev===1?'amber':'negative'}">${esc(badge(i))}</b></div>`).join('');
  }
  function gameView(g){
    const ab=[g.away.ab,g.home.ab], percentages=[g.fpiAway,g.fpiHome];
    const stats=[['Points / game',g.stA.ppg,g.stH.ppg],['Allowed / game',g.stA.papg,g.stH.papg],['Passing yards',g.tsA.passingYardsPerGame,g.tsH.passingYardsPerGame],['Rushing yards',g.tsA.rushingYardsPerGame,g.tsH.rushingYardsPerGame],['Days rest',g.restAway,g.restHome]];
    const chosen=preview===null?pickFor(g):sample(preview).find(x=>x.gameId===g.id);
    const option=leg=>leg?`<button class="sc-price" data-pick="${esc(leg.id)}" aria-pressed="${leg.id===chosen?.id}" ${isOpen(g) && preview===null?'':'disabled'}>
      <span>${leg.id===chosen?.id?'✓ ':''}${esc(leg.label)}</span><b>${leg.isEst?'~':''}${format(leg.odds)}</b></button>`:'<span class="sc-no-odds">—</span>';
    const rows=g.prices.map((pair,i)=>`<div class="sc-market">${option(pair[0])}<small>${['Winner','Spread','Total'][i]}</small>${option(pair[1])}</div>`).join('');
    const full=g.reportTime?time(g.reportTime)+' UK':'Pending';
    return `<article class="sc-focus sc-panel" id="sc-match">
      <div class="sc-title"><small>${esc(g.ko.full)}${g.isDiv?' · Division':''}</small>
      <div class="sc-arrows"><button aria-label="Previous game" data-step-game="-1">‹</button><button aria-label="Next game" data-step-game="1">›</button></div></div>
      <div class="sc-matchup">${team(g,'away')}<span>@</span>${team(g,'home')}</div>
      <div class="sc-prob">${g.fpi?`<b>${percentages[0].toFixed(1)}%</b><span>ESPN win probability</span><b>${percentages[1].toFixed(1)}%</b>
        <div><i style="flex:${g.fpiAway}"></i><i style="flex:${g.fpiHome}"></i></div>`:'<span>ESPN projection unavailable</span>'}</div>
      ${perspective.compare(g,isOpen(g))}
      <div class="sc-qbs">${ab.map(k=>`<div><small>${esc(k)} · QB report</small>${playerReport(g,k)}</div>`).join('')}</div>
      <div class="sc-title sc-odds-head"><div class="rv-switch">${[['odds','Markets'],['combos','Builders'],['teams','Team stats']].map(([id,t])=>`<button data-market="${id}" aria-pressed="${marketTab===id}">${t}</button>`).join('')}</div>
      <small>${!isOpen(g)?'Closed':marketTab==='odds'?esc(g.provider||'ESPN'):marketTab==='combos'?'Model estimates':'Season'}</small></div>
      ${preview!==null && marketTab!=='teams'?'<div class="sc-warn">Preview · Use picks or cancel to edit</div>':''}
      ${marketTab==='odds'?rows:marketTab==='combos'?`<div class="sc-combos">${g.builders.map(option).join('')||'<div class="sc-empty">No builder data</div>'}</div>`:
        stats.map(([name,left,right])=>`<div class="sc-stat"><b>${left??'—'}</b>${name}<b>${right??'—'}</b></div>`).join('')}
      <div class="sc-match-meta">
        <span><small>Model total</small><b>${g.numbers?g.modelTotal:'—'}</b></span>
        <span><small>O/U move</small><b>${g.openTot??'—'} → ${g.curTot??'—'}</b></span>
        <span><small>${esc(ab[0])} spread</small><b>${g.openAwaySp!=null?sign(g.openAwaySp):'—'} → ${g.curAwaySp!=null?sign(g.curAwaySp):'—'}</b></span>
      </div>
      <details data-keep="report-${esc(g.id)}"><summary>Players &amp; injuries <small>${esc(full)}</small></summary>
        <div class="sc-report">${ab.map(k=>`<div><h3>${esc(k)}</h3>${[['passingYards','Pass'],['rushingYards','Rush'],['receivingYards','Rec']].map(([cat,label])=>{
          const x=g.leaders?.[k]?.[cat];
          return x?`<div class="sc-injury"><span>${label} · ${esc(x.short)}</span><b>${x.yds??'—'} yd</b></div>`:'';
        }).join('')}<small>Injuries</small>${playerReport(g,k,true)}</div>`).join('')}</div></details>
      <small class="sc-weather">${esc([g.venue,g.indoor?'Dome':g.weather,g.temp!=null?g.temp+'°F':''].filter(Boolean).join(' · '))}</small>
    </article>`;
  }

  function totals(legs){
    const odds=legs.length && legs.every(x=>Number.isFinite(x.odds)&&x.odds>1) && new Set(legs.map(x=>x.gameId)).size===legs.length ? legs.reduce((p,x)=>p*x.odds,1):null;
    return {odds,payout:odds?s.stake*odds:null};
  }
  function stack(){
    const draft=preview!==null, legs=draft?sample(preview):s.slip, n=legs.length;
    const {odds,payout}=totals(legs);
    const known=legs.map(x=>slate.find(g=>g.id===x.gameId)).filter(Boolean);
    const warnings=known.filter(flagged).length;
    const isClosed=known.some(g=>!isOpen(g)) || known.length!==n;
    const label=draft?'Preview':'Acca stacker';
    return `<aside class="sc-panel sc-stack" id="sc-stack"><div class="sc-title"><h3>${label}</h3><strong>${n===1?'Single':n?n+'-fold':'0 picks'}</strong></div>
      <div class="sc-presets">${[5,10,13].map(size=>`<button data-draft="${size}" aria-pressed="${preview===size}">${size}-fold</button>`).join('')}</div>
      <div class="sc-title sc-settings"><select aria-label="Preview method" id="stack-method"><option value="ml" ${mode==='ml'?'selected':''}>ESPN win %</option><option value="tot" ${mode==='tot'?'selected':''}>Model totals</option></select>
        <label><input type="checkbox" id="no-qb" ${skip?'checked':''}> Skip QB flags</label></div>
      ${draft?`<div class="sc-draft"><span>${n<preview?n+' of '+preview+' available':n+' games'}</span>${btn('discard-preview','Cancel')}${btn('apply-preview',s.slip.length?'Replace picks':'Use picks',!n||isClosed)}</div>`:''}
      ${n?`<div class="sc-slips" id="draft-list">${legs.map(x=>{
        const game=slate.find(g=>g.id===x.gameId);
        return `<div><button class="sc-jump" data-game="${esc(x.gameId)}"><span>${esc(x.gameTitle||'Game')} ${game&&flagged(game)?'<b class="amber">'+(game.qbs.length?'QB':'?')+'</b>':''}</span>
          <strong>${esc(x.label)}</strong>${perspective.warning(x)}</button><b>${x.isEst?'~':''}${format(x.odds)}</b>${draft?'':`<button data-remove="${esc(x.id)}" aria-label="Remove ${esc(x.label)}">×</button>`}</div>`;
      }).join('')}</div>`:`<div class="sc-empty"><div class="sc-empty-art" aria-hidden="true"><i></i><i></i><i></i></div>${draft?'No eligible games':'Pick a market or preview a fold'}</div>`}
      ${warnings||isClosed||n&&!odds?`<div class="sc-warn">${[warnings?warnings+' QB flags or missing reports':'',isClosed?'Check closed fixtures':'',n&&!odds?'Check duplicate games or prices':''].filter(Boolean).join(' · ')}</div>`:''}
      <div class="sc-payout"><span><small>Est. odds</small><b>${odds?format(odds)+'×':'—'}</b></span><span><small>Est. return</small><b>${payout?gbp(payout):'—'}</b></span></div>
      <div class="sc-stakes">${[5,10,20,50].map(v=>`<button data-stake="${v}" aria-pressed="${s.stake===v}">£${v}</button>`).join('')}</div>
      ${draft?'':`<div class="sc-actions">${undo?btn('undo-stack','Undo'):''}${btn('clear-stack','Clear',!n)}${btn('copy-stack','Copy picks',!n)}</div>`}
      <details data-keep="draft-info"><summary>How it works</summary>One pick per game. A new pick replaces the previous one for that game. Previews put games without reported QB flags first. Winner previews use the higher ESPN win chance. Totals rank the gap between the line and the average of the two attacks and opposing defences. No boosts. Builder prices are estimates. Drafts stay on this device.</details>
    </aside>`;
  }
  function render(games){
    slate=games.map(prepare);
    const opts=s.stage==='playoffs'?Object.entries(stages):Array.from({length:18},(_,i)=>[i+1,'Week '+(i+1)]);
    const controls=`<div class="rv-tools"><div class="rv-switch"><button data-stage="reg" aria-pressed="${s.stage==='reg'}">Regular season</button><button data-stage="playoffs" aria-pressed="${s.stage==='playoffs'}">Playoffs</button></div>
      <select id="scWeekSel" aria-label="Scout week">${opts.map(([v,label])=>`<option value="${v}" ${s.week===Number(v)?'selected':''}>${esc(label)}</option>`).join('')}</select>
      <span class="sc-meta">${s.error?'Saved · '+(s.updated?time(s.updated):'Offline'):slate.length+' games · UK'}</span>
      ${btn('scRefreshBtn',s.loading||s.enriching?'Updating…':'↻ Refresh ESPN',s.loading||s.enriching)}
      ${slate.length?btn('to-stack','Stacker · '+s.slip.length):''}</div>`;
    if(!slate.length) return `<div class="rv scout">${controls}<div class="sc-empty sc-panel">${s.loading?'Loading ESPN…':esc(s.error||'No fixtures listed')}</div></div>`;
    const g=slate.find(x=>x.id===s.activeId)||slate[0];s.activeId=g.id;
    return `<div class="rv scout">${controls}${qbWatch()}${perspective.watch(slate,g.id)}<div class="sc-workspace">${rail()}${gameView(g)}${stack()}</div></div>`;
  }
  function commit(legs) {
    undo=s.slip;
    s.slip=legs;
    preview=null;save();redraw();
  }
  function setWeek(stage,weekNumber){
    if(s.stage===stage && s.week===weekNumber)return;
    Object.assign(s,{stage,week:weekNumber,filter:'all',activeId:'',games:[],loadedKey:'',slip:[],slipKey:null,updated:null,standings:null});
    preview=undo=null;railTop=0;refresh();
  }
  function focusGame(id,fromList=false) {
    if(!slate.some(g=>g.id===id))return;
    if(!fromList){s.filter='all';railTop=0}
    s.activeId=id;redraw();
    const rail=document.getElementById('fixture-list');
    const target=rail?.querySelector('[aria-pressed=true]');
    if(target && rail.scrollWidth>rail.clientWidth)rail.scrollLeft+=target.getBoundingClientRect().left-rail.getBoundingClientRect().left-10;
    if(target && !fromList)rail.scrollTop+=target.getBoundingClientRect().top-rail.getBoundingClientRect().top-24;
    if(matchMedia('(max-width: 790px)').matches)document.getElementById('sc-match')?.scrollIntoView({block:'start'});
  }
  async function copy() {
    const {payout}=totals(s.slip);
    const text=['scotchisports · '+week()+' · '+s.slip.length+' picks',
      ...s.slip.map(x=>[x.gameTitle,x.label,format(x.odds)+(x.isEst?' est.':'')].join(' · ')),
      'Stake '+gbp(s.stake)+(payout?' · Est. return '+gbp(payout)+' (no boost)':'')].join('\n');
    try {await navigator.clipboard.writeText(text);toast('Picks copied','var(--win)')}
    catch{toast('Clipboard unavailable','var(--warn)')}
  }
  function bind(root){
    const on=(sel,fn,type='onclick')=>root.querySelectorAll(sel).forEach(el=>el[type]=()=>fn(el));
    on('[data-stage]',el=>{if(s.stage!==el.dataset.stage)setWeek(el.dataset.stage,el.dataset.stage==='playoffs'?1:firstWeek)});
    on('#scWeekSel',el=>setWeek(s.stage,Number(el.value)),'onchange');
    on('#scRefreshBtn',refresh);
    const rail=root.querySelector('#fixture-list');
    if(!rail)return;
    rail.scrollTop=railTop;rail.onscroll=()=>{if(rail.isConnected)railTop=rail.scrollTop};
    on('[data-game]',el=>{
      focusGame(el.dataset.game,rail.contains(el));
      const picks=root.querySelector('.bias-match');
      if(picks && el.hasAttribute('data-bias-game'))picks.open=true;
    });
    on('[data-filter-game]',el=>{s.filter=el.dataset.filterGame;railTop=0;redraw()});
    on('[data-step-game]',el=>{
      const i=slate.findIndex(g=>g.id===s.activeId);
      focusGame(slate[(i+slate.length+Number(el.dataset.stepGame))%slate.length].id);
    });
    on('[data-market]',el=>{marketTab=el.dataset.market;redraw()});
    on('[data-pick]',el=>{
      const game=slate.find(g=>g.id===s.activeId);
      const item=[...game.prices.flat(),...game.builders].find(x=>x?.id===el.dataset.pick);
      if (!item || !isOpen(game))return;
      const added=!s.slip.some(x=>x.id===item.id);
      const kept=s.slip.filter(x=>x.gameId!==game.id);
      if(added)kept.push(item);
      commit(kept);
      if(matchMedia('(max-width: 1080px)').matches)toast((added?'Added':'Removed')+' · '+kept.length+' picks','var(--win)');
    });
    on('#to-stack',()=>root.querySelector('#sc-stack')?.scrollIntoView());
    on('[data-draft]',el=>{preview=Number(el.dataset.draft);redraw()});
    on('#no-qb',el=>{skip=el.checked;redraw()},'onchange');
    on('#stack-method',el=>{mode=el.value;redraw()},'onchange');
    on('#discard-preview',()=>{preview=null;redraw()});
    on('#apply-preview',()=>{const picks=sample(preview);if(picks.length)commit(picks)});
    on('[data-remove]',el=>commit(s.slip.filter(x=>x.id!==el.dataset.remove)));
    on('#clear-stack',()=>commit([]));
    on('#undo-stack',()=>{if(undo){s.slip=undo;undo=null;save();redraw()}});
    on('[data-stake]',el=>{s.stake=Number(el.dataset.stake);try{localStorage.setItem('st_scout_stake',String(s.stake))}catch{}redraw()});
    on('#copy-stack',copy);
  }
  return {render,bind,status};
}
