// Pre-game view. The preview is separate from the locally saved picks.
function createScout({perspective,state:s,esc,gbp,logoImg,toast,stages,save,refresh,redraw,firstWeek}) {
  const logo = t=>logoImg(t,'sc-logo');
  const format = value=>Number.isFinite(value)?value.toFixed(3).replace(/0$/,''):'—';
  const sign = n=>n>0?'+'+n:String(n).replace('-','−');
  const badge = item => /injured reserve/i.test(item.status)?'IR':item.status;
  const marketName = g=>g.away.ab+' @ '+g.home.ab;
  const time = t => new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'});
  const isOpen = g=>g.state==='pre' && Date.parse(g.date)>Date.now();
  const week = ()=>s.stage==='reg'?'Week '+s.week:stages[s.week];
  const status = ()=>week()+' · '+(s.error && slate.some(g=>g.fromSnapshot)?'ESPN snapshot':s.error || (s.loading||s.enriching?'Updating ESPN':s.updated?'ESPN · '+time(s.updated)+' UK':'ESPN'));
  const btn = (id,label,disabled=false)=>`<button class="rv-btn" id="${id}" ${disabled?'disabled':''}>${label}</button>`;
  let slate=[], preview=null, undo=null, skip=false, mode='value', marketTab='odds', railTop=0;
  const planner=createHeatControls({gbp,esc,time});
  const sky=createWeather({redraw});
  // One chilli per bet type, like a bookmaker's tabs. Moneyline also uses the handicap
  // lines so its middle levels have real choices.
  const BET_TYPES=[['win','ML / Spread',['aml','hml','asp','hsp']],['ou','Over/Under',['ov','un']],['player','Player',null]];
  let betHeat=[0,0,0];
  try{const v=JSON.parse(localStorage.getItem('st_bet_heat3')||'[]');if(Array.isArray(v))betHeat=betHeat.map((x,i)=>Number.isInteger(v[i]) && SCOUT_HEAT[v[i]]?v[i]:x)}catch{}
  const floorName=i=>i?BET_ODDS_FLOOR[i].toFixed(2)+'+':'Any odds';
  function setFloors(levels){
    betHeat=levels;
    showAllValue=false;
    try{localStorage.setItem('st_bet_heat3',JSON.stringify(betHeat))}catch{}
    redraw();
  }
  let book='bet365',heat=0,num=3, showAllValue=false, edgeMarket='all', edgeAll=false, edgeLong=false;
  try{
    const prefs=JSON.parse(localStorage.getItem('st_heat')||'{}');
    if(prefs.book==='espn'){book='espn';mode='ml'}
    if(['ml','tot'].includes(prefs.mode))mode=prefs.mode;
    if(prefs.v===2 && Number.isInteger(prefs.heat) && SCOUT_HEAT[prefs.heat])heat=prefs.heat;
    if((prefs.mode || mode!=='value') && Number.isInteger(prefs.num)&&prefs.num>=2 && prefs.num<=16)num=prefs.num;
  }catch{}
  function remember(){
    try{localStorage.setItem('st_heat',JSON.stringify({v:2,book,heat,num,mode}))}catch{}
  }
  const qbFlag = g=>g.qbs.length || g.qbSwap.length;
  const flagged = g=>qbFlag(g) || !g.report;
  const pickFor = g=>s.slip.find(x=>x.gameId===g.id);

  function prepare(g){
    const home=g.home.ab, away=g.away.ab, title=marketName(g);
    const info=perspective.bookInfo(g,isOpen(g));
    if(info.match?.score && g.state==='pre')g={...g,state:'post'};
    const offer=info.books.find(([key])=>key.toLowerCase()==='bet365')?.[1];
    const quoteTime=offer?offer.at||info.match.at:null;
    // No bet365 quote for this game: fall back to ESPN's prices, labelled as ESPN.
    const use365=book==='bet365' && !!offer;
    const modelBase=g;
    if(use365){
      const sp=offer?.spread,tot=offer?.total;
      g={...g,provider:'bet365',awayDec:offer?.moneyline[0],homeDec:offer?.moneyline[1],
        awaySpDec:offer?.spreadPrices?.[0],homeSpDec:offer?.spreadPrices?.[1],
        overDec:offer?.totalPrices?.[0],underDec:offer?.totalPrices?.[1],
        curAwaySp:sp,curHomeSp:sp!=null?-sp:null,curTot:tot,
        totalDiff:tot!=null?g.modelTotal-tot:0};
    }
    const make=(suffix,label,odds,mkt,valid=true)=>valid && odds>1 && Number.isFinite(odds)?
      {id:g.id+':'+suffix,gameId:g.id,gameTitle:title,label,odds,mkt,source:use365?'bet365':'espn',book:use365?'bet365':g.provider||'ESPN',at:use365?quoteTime:s.updated}:null;
    const prices=[
      [make('aml',away+' ML',g.awayDec,'side'),make('hml',home+' ML',g.homeDec,'side')],
      [make('asp',away+' '+sign(g.curAwaySp),g.awaySpDec,'side',g.curAwaySp!=null),
       make('hsp',home+' '+sign(g.curHomeSp),g.homeSpDec,'side',g.curHomeSp!=null)],
      [make('ov','Over '+g.curTot,g.overDec,'tot',g.curTot!=null),make('un','Under '+g.curTot,g.underDec,'tot',g.curTot!=null)]
    ];
    const qbs=[away,home].flatMap(ab=>(g.injuries?.[ab]||[]).filter(i=>i.isQB).map(i=>({...i,ab})));
    const report=[away,home].every(ab=>Array.isArray(g.injuries?.[ab])) && g.reportTime && Date.now()-g.reportTime<86400000;
    // A different priced QB from the season leader flags a possible change.
    // The presence of prices cannot confirm who starts.
    const qbSwap=[away,home].flatMap(ab=>{
      const lead=g.leaders?.[ab]?.passingYards;
      const priced=[...new Set((info.props||[]).filter(p=>p.t===ab && p.pos==='QB' && (p.k==='pass'||p.k==='ptd')).map(p=>p.full||p.p))];
      if(!lead?.name || priced.length!==1 || sameName(priced[0],lead.name))return [];
      // A leader on the injury report is already in the QB watch: only flag the unexplained.
      if((g.injuries?.[ab]||[]).some(i=>i.name.toLowerCase()===lead.name.toLowerCase()))return [];
      return [{ab,starter:priced[0],leader:lead.short||lead.name,yds:lead.yds}];
    });
    const fpi=[g.fpiAway,g.fpiHome].every(x=>Number.isFinite(x)&&x>=0&&x<=100) && g.fpiAway+g.fpiHome>0;
    const numbers=!!((g.tsA.totalPointsPerGame||g.stA.gp) && (g.tsH.totalPointsPerGame||g.stH.gp));
    const builders=!g.fromSnapshot && modelBase.curTot!=null && modelBase.curAwaySp!=null && numbers && report ?
      g.combos.filter(c=>!c.title.includes('null')).map(c=>({id:c.id,gameId:g.id,gameTitle:title,mkt:'bb',label:c.title,odds:c.odds,isEst:true})):[];
    const prepared={...g,comparison:info.books,prices,qbs,qbSwap,report,fpi,numbers,builders,quoteTime,rawProps:info.props,propsAt:info.propsAt,espnLine:{homeSp:modelBase.curHomeSp,tot:modelBase.curTot}};
    if(book==='bet365' && isOpen(prepared)){
      // A baked roster can be several days old. Don't let it reprice fresh markets.
      const recent=g.summaryAt && Date.now()-g.summaryAt<86400000;
      const pred=recent?predictFor(prepared):null;
      const props=propsFor(prepared,!recent);
      prepared.values=scoutValues(prepared,pred,props);
      const leaders=priceLeaders(prepared.values,betHeat).filter(Boolean).sort(valueRank);
      prepared.value=leaders.find(meetsValue)||null;
      prepared.watch=prepared.value?null:leaders[0];
    }
    return prepared;
  }

  function sample(n) {
    if(mode==='value')return valueShortlist(slate,skip,flagged).slice(0,n).map(v=>v.leg);
    const options=[];
    for(const g of slate) {
      if(!isOpen(g) || (skip && flagged(g))) continue;
      const ml=mode==='ml';
      if (ml && !g.fpi || !ml && (!g.numbers || g.curTot==null || !g.totalDiff)) continue;
      const leg=ml?g.prices[0][g.fpiAway>g.fpiHome?0:1]:g.prices[2][g.totalDiff>0?0:1];
      if(!leg) continue;
      const value=ml?Math.max(g.fpiAway,g.fpiHome):Math.abs(g.totalDiff);
      options.push({g,leg,value,flag:!!flagged(g)});
    }
    options.sort((a,b)=>Number(a.flag)-Number(b.flag)||b.value-a.value);
    const chosen=options.slice(0,n), aim=SCOUT_HEAT[heat][3];
    if(!aim)return chosen.map(x=>x.leg);
    return heatLegs(chosen.map(({g,leg})=>{
      const opts=chances(g);
      return {base:opts.find(o=>o.leg.id===leg.id)||{leg,p:0.95/leg.odds},options:opts};
    }),aim);
  }
  // Chance of each leg: ESPN win % for winners when available, otherwise the
  // book's own two prices with the margin removed. Builders are left out.
  function chances(g){
    const out=[];
    g.prices.forEach((pair,i)=>{
      const [a,b]=pair;
      const p=i===0 && g.fpi?[g.fpiAway/100,g.fpiHome/100]:
        a && b?[(1/a.odds)/(1/a.odds+1/b.odds),(1/b.odds)/(1/a.odds+1/b.odds)]:[a?0.95/a.odds:0,b?0.95/b.odds:0];
      pair.forEach((leg,k)=>{if(leg && p[k]>0)out.push({leg,p:p[k]})});
    });
    return out;
  }
  // Short colour chips: weather at kickoff, then big line moves since opening.
  function weatherChips(g){
    const w=sky.get(g), level=weatherLevel(w);
    if(!w)return '<span class="sc-chip unknown">Weather —</span>';
    if(w.indoor)return '<span class="sc-chip dome">Dome · no effect</span>';
    const chip=(text,warn)=>`<span class="sc-chip ${warn}">${esc(text)}</span>`;
    if(w.espn!=null && w.wind==null)return chip([w.espn,w.temp!=null?w.temp+'°F':''].filter(Boolean).join(' · ')||'Weather —',level);
    return [chip(level==='bad'?'Weather risk':level==='watch'?'Weather watch':'No weather effect','head '+level),
      w.temp!=null?chip(w.temp+'°F',w.temp<=25?'watch':''):'',
      w.wind!=null?chip(Math.round(w.wind)+' mph wind'+(w.gust>=25?' · '+Math.round(w.gust)+' gusts':''),w.wind>=20||w.gust>=30?'bad':w.wind>=13?'watch':''):'',
      w.rain!=null?chip((w.snow?'Snow ':'Rain ')+w.rain+'%',w.snow||w.rain>=60?'bad':w.rain>=35?'watch':''):''].join('');
  }
  function moves(g){
    const out=[];
    if(Math.abs(g.spMove)>=2 && g.openAwaySp!=null){
      const to=g.spMove<0?g.away.ab:g.home.ab;
      out.push({g,text:`${g.away.ab} ${sign(g.openAwaySp)} → ${sign(+(g.openAwaySp+g.spMove).toFixed(1))}`,why:'Toward '+to,size:Math.abs(g.spMove)});
    }
    if(Math.abs(g.totMove)>=2.5 && g.openTot!=null)
      out.push({g,text:`Total ${g.openTot} → ${+(g.openTot+g.totMove).toFixed(1)}`,why:g.totMove>0?'Up':'Down',size:Math.abs(g.totMove)});
    return out;
  }
  function predictFor(g){
    const ok=Number.isFinite;
    return predictScore({away:g.away.ab,home:g.home.ab,
      homeSp:ok(g.curHomeSp)?g.curHomeSp:g.espnLine.homeSp,total:ok(g.curTot)?g.curTot:g.espnLine.tot,
      fpiHome:g.fpi?g.fpiHome:null,modelTotal:g.numbers?g.modelTotal:null,
      weather:sky.get(g),injuries:g.injuries,leaders:g.leaders,spMove:g.spMove,totMove:g.totMove});
  }
  // Player props priced with our prediction, weather and injuries. Best book first.
  function propsFor(g,marketOnly=!g.summaryAt){
    if(!g.rawProps?.length)return [];
    const p=marketOnly?null:predictFor(g), w=marketOnly?{}:sky.get(g)||{};
    const homeSp=Number.isFinite(g.curHomeSp)?g.curHomeSp:g.espnLine.homeSp, tot=Number.isFinite(g.curTot)?g.curTot:g.espnLine.tot;
    const teamPts={};
    if(p && Number.isFinite(homeSp) && Number.isFinite(tot)){
      teamPts[g.home.ab]=[(p.total+p.margin)/2,(tot-homeSp)/2];
      teamPts[g.away.ab]=[(p.total-p.margin)/2,(tot+homeSp)/2];
    }
    const ctx={teamPts,wind:w.indoor?0:w.wind,snow:!w.indoor && w.snow,injuries:g.injuries,leaders:g.leaders};
    if(g.propRows)return g.propRows;
    return g.propRows=g.rawProps.map(prop=>{
      const r=propChances(prop,ctx);
      if(!r)return null;
      const o=r.use;
      const leg=r.out?null:{id:[g.id,'pp',prop.k,prop.full||prop.p,o.book,o.line].join(':'),gameId:g.id,gameTitle:marketName(g),
        label:propLabel(prop,o.line),odds:o.price,mkt:'prop',source:o.book,at:g.propsAt};
      return {prop,r,leg,ctx};
    }).filter(Boolean).sort((a,b)=>(a.r.out?1:0)-(b.r.out?1:0)||(b.r.use?.edge??-9)-(a.r.use?.edge??-9));
  }
  // Highest estimated return above each minimum price. Below-threshold rows are watch-only.
  function bestFor(g){
    if(book==='bet365')return priceLeaders(g.values||[],betHeat);
    const pred=predictFor(g), lines={awaySp:g.curAwaySp,homeSp:g.curHomeSp,total:g.curTot};
    const extra=propsFor(g).filter(x=>x.leg).map(x=>({leg:x.leg,p:x.r.use.p,prop:x.prop}));
    return BET_TYPES.map(([,,ids],i)=>ids?
      bestBet(pred,g.prices.flat().filter(l=>l && ids.includes(l.id.split(':').pop())),lines,betHeat[i]):
      bestBet(null,[],lines,betHeat[i],extra,2));
  }
  function propRows(g,bestIds){
    const byId=new Map(g.values?.map(v=>[v.leg.id,v]));
    const ordered=row=>byId.get(row.leg?.id)?.edge??(row.leg?-5:-10);
    const list=propsFor(g).slice().sort((a,b)=>ordered(b)-ordered(a));
    if(!list.length)return '<div class="sc-empty">No player props yet</div>';
    const open=isOpen(g) && preview===null;
    return `<div class="sc-props">${list.map(({prop,r,leg})=>{
      if(r.out)return `<div class="sc-prop out"><span><strong>${esc(prop.full||prop.p)}</strong> ${esc(PROP_NAMES[prop.k])}</span><b class="negative">${esc(badge(r.status))}</b></div>`;
      const o=r.use, mine=pickFor(g)?.id===leg.id;
      const estimate=book==='bet365'?byId.get(leg.id):o;
      return `<button class="sc-prop${bestIds.has(leg.id)?' best':''}" data-pick="${esc(leg.id)}" aria-pressed="${mine}" ${open?'':'disabled'}>
        <span class="sc-prop-name"><strong>${mine?'✓ ':''}${esc(leg.label)}</strong>${r.notes.map(n=>`<i>${esc(n)}</i>`).join('')}</span>
        <span class="sc-prop-book"><b>${format(o.price)}</b>${esc(o.book)}${estimate?.count?`<small class="sc-top">${estimate.count}-book median ${format(estimate.median)}</small>`:''}</span>
        ${estimate?`<span><b>${(estimate.p*100).toFixed(1)}%</b></span>
        <span class="${meetsValue(estimate)?'positive':estimate.edge<0?'negative':''}"><b>${edgeText(estimate.edge)}</b></span>`:'<span class="sc-unrated">No match</span>'}
      </button>`;
    }).join('')}</div>`;
  }
  function bestBlock(g){
    if(!isOpen(g))return '';
    const picks=bestFor(g), blended=book==='bet365';
    return `<div class="sc-best">${BET_TYPES.map(([type,title],col)=>{
      const b=picks[col], level=betHeat[col], colour=SCOUT_HEAT[level][2];
      const scale=SCOUT_HEAT.map(([name,,c],i)=>`<button style="--pepper:${c}" data-bet-heat="${col}:${i}" aria-pressed="${level===i}" aria-label="${title} ${name} · ${heatName(i,col)}" title="${name} · ${heatName(i,col)}">${planner.pepper}</button>`).join('');
      const mine=b && pickFor(g)?.id===b.leg.id;
      const qualified=meetsValue(b), minimum=b && (b.minimum??Math.ceil(102/b.p-1e-9)/100);
      const props=type==='player'?propsFor(g).filter(x=>x.leg && !x.r.out && (!blended || x.leg.source==='bet365')):[];
      const above=props.filter(x=>fitsHeat(x,level,col)).length;
      const jump=props.length?`<button type="button" class="show-props" data-show-props>View all ${props.length} props ↓</button>
        <span class="prop-count">${above} at ${heatName(level,col)}</span>`:'';
      const empty=props.length && above?'Too few matching prices':props.length?'No pick at '+heatName(level,col):level?'No match at '+heatName(level,col):'No comparable prices';
      const details=b?`<strong>${mine?'✓ ':''}${esc(b.leg.label)}</strong>
        <span><b>${format(b.leg.odds)}</b>odds</span><span><b>${(b.p*100).toFixed(1)}%</b>chance</span>
        <span class="${qualified?'positive':b.edge<0?'negative':''}"><b>${edgeText(b.edge)}</b>est. edge</span>
        <small>${qualified?'Min odds':'Watch only · need'} ${format(minimum)}</small>`:'';
      return `<div class="sc-best-col${qualified?'':' unqualified'}" style="--pepper:${colour}">
        <div class="sc-best-head"><small>${title}</small><span>${heatName(level,col)}</span></div>
        <div class="sc-best-heat" role="group" aria-label="${title} minimum odds">${scale}</div>
        ${qualified?`<button class="sc-best-pick" data-pick="${esc(b.leg.id)}" ${preview===null?'':'disabled'} aria-pressed="${mine}">${details}</button>`:
          b?`<div class="sc-best-pick watch">${details}</div>`:
          `<div class="sc-best-pick empty">${empty}</div>`}
        ${jump}
      </div>`;
    }).join('')}</div>
    <div class="sc-criteria">${blended?'bet365 · 3+ matching books':'Scout estimates · see market sources below'} · Chillies set minimum odds for ML/Spread and Over/Under, and a price band for Player bets. QB touchdowns only count at ${QB_TD_MAX_ODDS.toFixed(2)} or shorter. Only edges of +2% or more qualify. Covers prices may differ from bet365 UK.</div>`;
  }
  // The headline: predicted score, win chance, and any lean against the market.
  function prediction(g){
    const p=predictFor(g);
    if(!p)return `<div class="sc-predict empty">Score unavailable${bestBlock(g)}</div>`;
    // Same chance as the Moneyline column: the book's price, moved by our margin.
    const home=g.values?.find(v=>v.leg.id===g.id+':hml')?.p??
      marketChances(p,g.prices[0],{homeSp:g.curHomeSp,total:g.curTot}).hml;
    const homeWin=Number.isFinite(home)?home:p.homeWin;
    const fav=homeWin>=0.5?g.home.ab:g.away.ab, win=Math.max(homeWin,1-homeWin);
    const leans=[p.lean.side?`<span class="sc-chip lean">${esc(p.lean.side.team)} ${sign(p.lean.side.line)} <b>+${p.lean.side.edge}</b></span>`:'',
      p.lean.total?`<span class="sc-chip lean">${p.lean.total.side} ${p.lean.total.line} <b>+${p.lean.total.edge}</b></span>`:''].join('');
    return `<div class="sc-predict">
      <small>${g.summaryAt?'Predicted score':'Market estimate'}${g.fromSnapshot?' · ESPN snapshot '+time(g.summaryAt)+' UK':''}</small>
      ${!g.report && isOpen(g)?'<div class="sc-warn">Current injury report incomplete</div>':''}
      <div class="sc-score"><span>${logo(g.away)}${esc(g.away.ab)}</span><b class="${p.awayPts>p.homePts?'win':''}">${p.awayPts}</b><i>–</i><b class="${p.homePts>p.awayPts?'win':''}">${p.homePts}</b><span>${esc(g.home.ab)}${logo(g.home)}</span></div>
      <div class="sc-facts"><span><b>${Math.round(win*100)}%</b> ${esc(fav)} win</span><span><b>${Math.abs(p.margin)}</b> margin</span><span><b>${p.total}</b> total</span></div>
      ${leans?`<div class="sc-chips center">${leans}</div>`:''}
      ${book==='bet365' && isOpen(g) && !g.quoteTime?`<div class="sc-warn">No bet365 game quote${g.provider?' · '+esc(g.provider)+' via ESPN':''}</div>`:''}
      ${bestBlock(g)}
      <div class="sc-chips center why">${p.chips.map(c=>`<span class="sc-chip ${c.tone}">${esc(c.text)}</span>`).join('')}</div>
    </div>`;
  }
  function moveChips(g){
    return moves(g).map(m=>`<span class="sc-chip move" title="ESPN open → now">${esc(m.text)} <b>${esc(m.why)}</b></span>`).join('');
  }
  function conditions(){
    const open=slate.filter(isOpen);
    if(!open.length)return '';
    const domes=open.filter(g=>sky.get(g)?.indoor).length;
    const outdoor=open.filter(g=>!sky.get(g)?.indoor).map(g=>({g,level:weatherLevel(sky.get(g))}))
      .sort((a,b)=>['bad','watch','ok','unknown'].indexOf(a.level)-['bad','watch','ok','unknown'].indexOf(b.level));
    const shifts=open.flatMap(moves).sort((a,b)=>b.size-a.size).slice(0,8);
    const game=(g,body,cls)=>`<button class="${cls}" data-game="${esc(g.id)}" aria-pressed="${s.activeId===g.id}">${logo(g.home)}<span>${esc(g.away.ab+' @ '+g.home.ab)}</span>${body}</button>`;
    const w=x=>sky.get(x.g);
    return `<section class="sc-cond">
      <div class="sc-cond-row"><h3>Weather</h3><div class="sc-cond-list">${outdoor.map(x=>game(x.g,`<b>${x.level==='unknown'?esc([w(x)?.espn,w(x)?.temp!=null?w(x).temp+'°':''].filter(Boolean).join(' ')||'—'):x.level==='ok'?'No effect':
        esc([w(x).wind!=null?Math.round(w(x).wind)+'mph':'',w(x).rain!=null?w(x).rain+'%':'',w(x).temp!=null?w(x).temp+'°':''].filter(Boolean).join(' ')||w(x).espn||'—')}</b>`,'wx '+x.level)).join('')}
        ${domes?`<span class="sc-chip dome">${domes} dome${domes>1?'s':''} · no effect</span>`:''}</div></div>
      ${shifts.length?`<div class="sc-cond-row"><h3>Line moves<small>since open</small></h3><div class="sc-cond-list">${shifts.map(m=>game(m.g,`<b>${esc(m.text.replace('Total ','O/U '))}</b>`,'mv')).join('')}</div></div>`:''}
    </section>`;
  }
  function qbWatch(){
    const open=slate.filter(isOpen);
    const all=open.flatMap(g=>g.qbs.map(i=>({...i,game:g})));
    const swaps=open.flatMap(g=>g.qbSwap.map(x=>({...x,game:g})));
    const missing=open.filter(g=>!g.report).length;
    if (!slate.length) return '';
    return `<section class="sc-watch">
      <div><h3>QB watch <span>${all.length+swaps.length}</span></h3><small>${missing?missing+' games to check':'ESPN reports'}</small></div>
      <div class="sc-watch-list">${swaps.map(x=>`<button class="doubt" data-game="${esc(x.game.id)}" aria-pressed="${s.activeId===x.game.id}" title="${esc(x.starter+' priced · season leader '+x.leader+' · '+marketName(x.game))}">
        ${logo({ab:x.ab})}<span>${esc(x.starter.split(' ').slice(1).join(' ')||x.starter)}</span><b>Priced</b></button>`).join('')}${all.length?all.map(i=>`<button class="${i.sev===1?'doubt':''}" data-game="${esc(i.game.id)}" aria-pressed="${s.activeId===i.game.id}" title="${esc(i.name+' · '+i.status+' · '+marketName(i.game))}">
        ${logo({ab:i.ab})}<span>${esc(i.name.split(' ').slice(1).join(' ')||i.name)}</span><b>${esc(badge(i)==='Questionable'?'Q':badge(i))}</b></button>`).join(''):swaps.length?'':'<span class="muted">'+(missing?'Reports pending':'No QBs listed')+'</span>'}</div>
    </section>`;
  }
  function fixture(g) {
    const selected=preview===null?pickFor(g):sample(preview).find(x=>x.gameId===g.id);
    return `<button data-game="${esc(g.id)}" aria-pressed="${g.id===s.activeId}" class="sc-game">
      <span>${logo(g.away)}${esc(g.away.ab)} <i>@</i> ${esc(g.home.ab)}${logo(g.home)}</span>
      ${selected?'<b class="positive">✓</b>':qbFlag(g)?'<b class="amber">QB</b>':!g.report?'<b class="muted">?</b>':''}
      <small>${(p=>p?`<em class="sc-mini">${p.awayPts}–${p.homePts}</em>`:'')(predictFor(g))}<span class="sc-day">${esc(g.ko.full.split(' · ')[0])} · </span>${isOpen(g)?esc(g.ko.full.split(' · ').pop().replace(' UK','')):g.state==='post'?'Final':'Live'}</small></button>`;
  }
  const listed=g=>s.filter==='open'?isOpen(g):s.filter==='qb'?qbFlag(g):s.filter==='left'?!pickFor(g) && isOpen(g):true;
  function rail() {
    const visible=slate.filter(listed);
    let day='';
    return `<aside class="sc-rail sc-panel"><div class="rv-switch">
      ${[['open','Open '+slate.filter(isOpen).length],['all','All '+slate.length],['qb','QB flags'],['left','Unpicked']].map(([val,label])=>`<button data-filter-game="${val}" aria-pressed="${s.filter===val}">${label}</button>`).join('')}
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
    const swap=full?null:g.qbSwap.find(x=>x.ab===ab);
    const change=swap?`<div class="sc-injury"><span>QB priced · ${esc(swap.starter)}<small>Season leader ${esc(swap.leader)}${swap.yds!=null?' · '+esc(swap.yds)+' yd':''}</small></span><b class="amber">Check QB</b></div>`:'';
    if (!players.length) return change||`<span class="muted">${g.report?'None listed':'Report pending'}</span>`;
    if (change) return change+players.map(i=>`<div class="sc-injury"><span>${esc(i.name)}</span><b class="${i.sev===1?'amber':'negative'}">${esc(badge(i))}</b></div>`).join('');
    return players.map(i=>`<div class="sc-injury"><span>${full?esc(i.pos)+' · ':''}${esc(i.name)}${i.reason && full?'<small>'+esc(i.reason)+'</small>':''}</span><b class="${i.sev===1?'amber':'negative'}">${esc(badge(i))}</b></div>`).join('');
  }
  function gameView(g){
    const ab=[g.away.ab,g.home.ab], percentages=[g.fpiAway,g.fpiHome];
    const stats=[['Points / game',g.tsA.totalPointsPerGame??g.stA.ppg,g.tsH.totalPointsPerGame??g.stH.ppg],['Allowed / game',g.tsA.totalPointsPerGameAllowed??g.stA.papg,g.tsH.totalPointsPerGameAllowed??g.stH.papg],['Passing yards',g.tsA.passingYardsPerGame,g.tsH.passingYardsPerGame],['Rushing yards',g.tsA.rushingYardsPerGame,g.tsH.rushingYardsPerGame],['Days rest',g.restAway,g.restHome]];
    const chosen=preview===null?pickFor(g):sample(preview).find(x=>x.gameId===g.id);
    const info=perspective.bookInfo(g,isOpen(g));
    const reflects=leg=>leg.id===chosen?.id && leg.label===chosen.label && leg.source===chosen.source;
    const bestIds=new Set(bestFor(g).filter(meetsValue).map(b=>b.leg.id));
    const option=leg=>leg?`<button class="sc-price${bestIds.has(leg.id)?' best':''}" data-pick="${esc(leg.id)}" aria-pressed="${reflects(leg)}" ${isOpen(g) && preview===null?'':'disabled'}>
      <span>${reflects(leg)?'✓ ':''}${esc(leg.label)}</span><b>${leg.isEst?'~':''}${format(leg.odds)}</b>${isOpen(g)?perspective.priceHint(g,leg,info):''}</button>`:'<span class="sc-no-odds">—</span>';
    const rows=g.prices.map((pair,i)=>`<div class="sc-market">${option(pair[0])}<small>${['Winner','Spread','Total'][i]}</small>${option(pair[1])}</div>`).join('');
    const full=g.reportTime?time(g.reportTime)+' UK':'Pending';
    return `<article class="sc-focus sc-panel" id="sc-match">
      <div class="sc-title"><small>${esc(g.ko.full)}${g.isDiv?' · Division':''}</small>
      <div class="sc-arrows"><button aria-label="Previous game" data-step-game="-1">‹</button><button aria-label="Next game" data-step-game="1">›</button></div></div>
      <div class="sc-chips">${g.qbSwap.map(x=>`<span class="sc-chip watch">${esc(x.ab)} QB priced · ${esc(x.starter)}</span>`).join('')}${weatherChips(g)}${moveChips(g)}</div>
      <div class="sc-matchup">${team(g,'away')}<span>@</span>${team(g,'home')}</div>
      ${valueDetail(g)}
      ${prediction(g)}
      <div class="sc-prob">${g.fpi?`<b>${percentages[0].toFixed(1)}%</b><span>ESPN win probability</span><b>${percentages[1].toFixed(1)}%</b>
        <div><i style="flex:${g.fpiAway}"></i><i style="flex:${g.fpiHome}"></i></div>`:'<span>ESPN projection unavailable</span>'}</div>
      ${perspective.compare(g,isOpen(g))}
      <div class="sc-qbs">${ab.map(k=>`<div><small>${esc(k)} · QB report</small>${playerReport(g,k)}</div>`).join('')}</div>
      <div class="wk-coach">${perspective.lesson('stu','next')}${perspective.lesson('bruce','next')}</div>
      <div class="sc-title sc-odds-head"><div class="rv-switch">${[['odds','Markets'],['props','Props'],['combos','Builders'],['teams','Team stats']].map(([id,t])=>`<button data-market="${id}" aria-pressed="${marketTab===id}">${t}</button>`).join('')}</div>
      <small>${!isOpen(g)?'Closed':marketTab==='odds'?esc(g.provider||'ESPN'):marketTab==='props'?'Price · chance · value':marketTab==='combos'?'Model estimates':'Season'}</small></div>
      ${marketTab==='odds' && book==='bet365' && isOpen(g) && !g.quoteTime?`<div class="sc-warn">No bet365 game quote${g.provider?' · '+esc(g.provider)+' via ESPN':''}</div>`:''}
      ${marketTab==='props' && book==='bet365'?'<div class="sc-criteria">Blended estimates require bet365 and three other books on the same line. Unmatched prices are unrated.</div>':''}
      ${preview!==null && marketTab!=='teams'?'<div class="sc-warn">Preview · Use picks or cancel to edit</div>':''}
      ${marketTab==='odds'?rows:marketTab==='props'?propRows(g,bestIds):marketTab==='combos'?`<div class="sc-combos">${g.builders.map(option).join('')||'<div class="sc-empty">No builder data</div>'}</div>`:
        stats.map(([name,left,right])=>`<div class="sc-stat"><b>${left??'—'}</b>${name}<b>${right??'—'}</b></div>`).join('')}
      <div class="sc-match-meta">
        <span><small>Model total</small><b>${g.numbers?g.modelTotal:'—'}</b></span>
        ${book==='bet365'?`<span><small>Total</small><b>${g.curTot??'—'}</b></span><span><small>bet365 · Covers</small><b>${g.quoteTime?time(g.quoteTime):'—'}</b></span>`:`<span><small>O/U move</small><b>${g.openTot??'—'} → ${g.curTot??'—'}</b></span>
        <span><small>${esc(ab[0])} spread</small><b>${g.openAwaySp!=null?sign(g.openAwaySp):'—'} → ${g.curAwaySp!=null?sign(g.curAwaySp):'—'}</b></span>`}
      </div>
      <details data-keep="report-${esc(g.id)}"><summary>Players &amp; injuries <small>${esc(full)}</small></summary>
        <div class="sc-report">${ab.map(k=>`<div><h3>${esc(k)}</h3>${[['passingYards','Pass'],['rushingYards','Rush'],['receivingYards','Rec']].map(([cat,label])=>{
          const x=g.leaders?.[k]?.[cat];
          return x?`<div class="sc-injury"><span>${label} · ${esc(x.short)}</span><b>${x.yds??'—'} yd</b></div>`:'';
        }).join('')}<small>Injuries</small>${playerReport(g,k,true)}</div>`).join('')}</div></details>
      <small class="sc-weather">${esc([g.venue,sky.get(g)?.source==='Open-Meteo'?'Forecast: Open-Meteo, 3 hours from kickoff':''].filter(Boolean).join(' · '))}</small>
    </article>`;
  }

  function totals(legs){
    const odds=legs.length && legs.every(x=>Number.isFinite(x.odds)&&x.odds>1) && new Set(legs.map(x=>x.gameId)).size===legs.length ? legs.reduce((p,x)=>p*x.odds,1):null;
    return {odds};
  }
  // Local comparisons are deliberately separate from the saved draft and live tickets.
  const pinKey=()=>['st_scout_pins',s.season,s.stage,s.week].join('_');
  const samePick=(a,b)=>a.gameId===b.gameId && a.label===b.label && a.mkt===b.mkt;
  const duplicate=(pin,legs)=>pin.length===legs.length && legs.every(l=>pin.some(x=>samePick(x,l)));
  function snapshots(){
    try{
      const pins=JSON.parse(localStorage.getItem(pinKey())||'[]');
      return pins.filter(pin=>Array.isArray(pin) && pin.length && pin.every(x=>x && typeof x.label==='string' && typeof x.gameId==='string'));
    }catch{return []}
  }
  function updatePins(index){
    const pins=snapshots();
    if(index!=null)pins.splice(index,1);
    else if(s.slip.length && !pins.some(pin=>duplicate(pin,s.slip))){
      pins.push(s.slip.map(({gameId,gameTitle,label,mkt})=>({gameId,gameTitle,label,mkt})));
    }
    try {localStorage.setItem(pinKey(),JSON.stringify(pins));redraw()}
    catch{toast('Could not keep this comparison on this device','var(--warn)')}
  }
  function overlap(legs,draft){
    const pins=snapshots();
    const pinned=pins.some(pin=>duplicate(pin,legs));
    const slips=pinned || !legs.length?pins:[...pins,legs];
    const matches=new Map();
    for(const slip of slips)for(const x of slip){
      const group=matches.get(x.gameId)||[];
      group.push(x);matches.set(x.gameId,group);
    }
    const shared=[...matches.values()].filter(group=>group.length>=2).map(group=>{
      const count=Math.max(...group.map(a=>group.filter(b=>samePick(a,b)).length));
      const first=group.find(a=>group.filter(b=>samePick(a,b)).length===count);
      return `<button data-game="${esc(first.gameId)}"><b>${esc(count>1?first.label:first.gameTitle)}</b>
        <span>${count>1?count+' slips · same pick':group.length+' slips · same game'}</span></button>`;
    });
    if(!pins.length && (!legs.length || draft))return '';
    return `<section class="wk-pins">
      <div class="wk-title"><small>Compare slips · This device</small>
        ${draft?'':`<button id="pin-slip" class="rv-btn" ${pinned || !legs.length?'disabled':''}>${pinned?'Pinned ✓':'Pin slip +'}</button>`}</div>
      ${!pins.length?'<div class="wk-explain">Pin this draft, then change picks to see overlap.</div>':''}
      ${pins.map((pin,i)=>`<div class="wk-pinned"><details data-keep="pin-${esc(pinKey())}-${i}"><summary>Slip ${i+1} · ${pin.length} ${pin.length===1?'pick':'picks'}</summary>
        ${pin.map(x=>`<div>${esc(x.gameTitle)} · ${esc(x.label)}</div>`).join('')}</details>
        <button data-unpin="${i}" aria-label="Unpin slip ${i+1}">Remove</button></div>`).join('')}
      ${slips.length>=2?`<div class="wk-share"><small>${shared.length?shared.length+' shared '+(shared.length===1?'game':'games'):'No shared games'} · ${slips.length} slips</small>${shared.join('')}</div>`:''}
    </section>`;
  }

  const edgeText=e=>Math.abs(e)<0.0005?'0.0%':(e>0?'+':'')+(e*100).toFixed(1)+'%';
  function valueDetail(g){
    if(!g.value || !isOpen(g))return '';
    const {leg,p,minimum,edge,count,median}=g.value;
    const picked=pickFor(g)?.id===leg.id && pickFor(g)?.source===leg.source && pickFor(g)?.label===leg.label && pickFor(g)?.odds===leg.odds;
    return `<div class="value-detail" id="value-detail">
      <div class="sc-title"><strong>Acca shortlist · ${esc(leg.label)}</strong>
        <button class="rv-btn" data-pick="${esc(leg.id)}" aria-pressed="${picked}" ${preview!==null?'disabled':''}>${picked?'Remove':'Add to stack'}</button>
      </div>
      <p>bet365 ${format(leg.odds)} · ${count}-book median ${format(median)} · ${time(leg.at)} UK</p>
      <p>Blended chance ${(p*100).toFixed(1)}% · Estimated edge ${edgeText(edge)} · Min odds ${format(minimum)}</p>
    </div>`;
  }
  // Every rated selection on the open slate, best edge first, so value is visible at a glance
  // rather than hidden inside each game's three columns.
  const EDGE_SCALE=0.15;
  function heatTier(v){
    const col=marketColumn(v.leg);
    let tier=-1;
    for(let t=0;t<SCOUT_HEAT.length;t++)if(fitsHeat(v,t,col))tier=t;
    return tier;
  }
  function edgeBoard(eligible){
    const all=eligible.flatMap(g=>(g.values||[]).map(v=>({v,g,tier:heatTier(v)})));
    if(!all.length)return '';
    // Long shots and QB touchdowns sit outside every chilli, so no chilli would ever pick them.
    const outside=all.filter(x=>x.tier<0).length;
    const tabs=[['all','All'],['0','ML / Spread'],['1','Over/Under'],['2','Player']];
    const shown=all.filter(({v,tier})=>(edgeMarket==='all' || marketColumn(v.leg)===Number(edgeMarket)) && (edgeLong || tier>=0))
      .sort((a,b)=>valueRank(a.v,b.v));
    const picks=shown.filter(({v,tier})=>meetsValue(v) && tier>=0).length;
    const list=edgeAll?shown:shown.slice(0,8);
    const pos=e=>50+50*Math.max(-1,Math.min(1,e/EDGE_SCALE));
    const mark=pos(VALUE_MIN);
    const rows=list.map(({v,g,tier})=>{
      const pick=meetsValue(v) && tier>=0, x=pos(v.edge);
      const colour=tier>=0?SCOUT_HEAT[tier][2]:'var(--dim)';
      return `<button class="edge-row${pick?' pick':''}" data-game="${esc(g.id)}" title="${esc(tier>=0?SCOUT_HEAT[tier][0]+' chilli':'Outside the chilli bands')}">
        <i class="edge-chilli" style="--pepper:${colour}">${tier>=0?planner.pepper:''}</i>
        <span class="edge-name"><strong>${esc(v.leg.label)}</strong><small>${esc(v.leg.gameTitle)} · ${v.count} books</small></span>
        <span class="edge-num"><b>${format(v.leg.odds)}</b><small>bet365</small></span>
        <span class="edge-num"><b>${(v.p*100).toFixed(0)}%</b><small>chance</small></span>
        <span class="edge-bar" aria-hidden="true" style="--mark:${mark}%"><i style="left:${Math.min(50,x)}%;width:${Math.abs(x-50)}%" class="${v.edge>=0?'up':'down'}"></i></span>
        <span class="edge-num ${pick?'positive':v.edge<0?'negative':''}"><b>${edgeText(v.edge)}</b><small>${tier<0?'No chilli':pick?'Pick':'Need '+format(v.minimum)}</small></span>
      </button>`;
    }).join('');
    return `<div class="edge-board">
      <div class="edge-head"><strong>Edge board</strong><span>${shown.length} rated · ${picks} at +2% or better</span>
        <div class="edge-tabs" role="group" aria-label="Edge board market">${tabs.map(([k,l])=>`<button data-edge-market="${k}" aria-pressed="${edgeMarket===k}">${l}</button>`).join('')}</div></div>
      <div class="edge-scale" aria-hidden="true"><i></i><i></i><i></i><i></i><span><em>−15%</em><em style="left:${mark}%">+2%</em><em>+15%</em></span><i></i></div>
      ${rows||'<p class="edge-none">Nothing rated in this market yet.</p>'}
      <div class="edge-foot">
        ${shown.length>8?`<button class="edge-more" id="edge-more">${edgeAll?'Show top 8':'Show all '+shown.length}</button>`:''}
        ${outside?`<button class="edge-more" id="edge-long" aria-pressed="${edgeLong}">${edgeLong?'Hide':'Show'} ${outside} long shots and QB TDs</button>`:''}
      </div>
    </div>`;
  }
  function valueBoard(){
    if(book!=='bet365')return '';
    const list=valueShortlist(slate,skip,flagged);
    const eligible=slate.filter(g=>isOpen(g) && (!skip || !flagged(g)));
    const uniform=betHeat.every(v=>v===betHeat[0]);
    const filters=SCOUT_HEAT.map(([name,,colour],i)=>{
      const n=eligible.filter(g=>g.values?.some(v=>meetsValue(v) && fitsHeat(v,i,marketColumn(v.leg)))).length;
      const tip=`${name} · lines ${heatName(i,0)} · players ${heatName(i,2)}`;
      return `<button data-odds-tier="${i}" style="--pepper:${colour}" aria-pressed="${uniform && betHeat[0]===i}"
        aria-label="${tip} · ${n} qualifying games" title="${tip}">
        ${planner.pepper}<b>${name}</b><small>${n} ${n===1?'game':'games'}</small></button>`;
    }).join('');
    const watch=eligible.map(g=>g.watch).filter(Boolean).sort(valueRank).slice(0,3);
    const count=Math.min(3,list.length);
    const top=showAllValue?list:list.slice(0,count);
    const oldest=list.length?time(Math.min(...list.map(v=>Date.parse(v.leg.at)))):'';
    const cards=top.map(({leg,median,minimum,count,edge})=>{
      const game=slate.find(g=>g.id===leg.gameId);
      const warning=qbFlag(game)?'QB flag':!game.report?'Check team news':'';
      return `<button class="value-card" data-game="${esc(game.id)}" aria-label="${esc(leg.gameTitle+' · '+leg.label+' · estimated edge '+edgeText(edge))}">
        <span class="value-fixture">${logo(game.away)}${esc(leg.gameTitle)}${logo(game.home)} ${warning?`<i>${warning}</i>`:''}</span>
        <span class="value-label"><strong>${esc(leg.label)}</strong><b>${edgeText(edge)} <small>est.</small></b></span>
        <span class="value-line"><span>bet365 <b>${format(leg.odds)}</b></span><span>${count}-book median <b>${format(median)}</b></span><span>Min odds <b>${format(minimum)}</b></span></span>
      </button>`;
    }).join('');
    return `<section class="sc-panel value-board" aria-label="Acca shortlist">
      <div class="value-heading"><h3>Acca shortlist</h3><span>${list.length} qualifying · Covers snapshots${oldest?' · '+oldest+' UK':''}</span>
        ${list.length>3?btn('value-more',showAllValue?'Show top 3':'All '+list.length):''}
        ${count>=2?btn('value-preview','Preview top '+count):''}
      </div>
      <div class="value-floors" role="group" aria-label="Minimum decimal odds for all markets">
        <span><b>Chilli</b><small>${uniform?'Lines: min odds · Players: price band':'Custom by market'}</small></span>${filters}
      </div>
      ${list.length?`<div class="value-grid">${cards}</div>`:`<div class="value-none">${s.loading?'Checking prices…':skip?'No qualifying games with the QB filter on.':'No qualifying picks at these odds. The estimated edge must reach +2%.'}</div>`}
      ${watch.length && list.length<3?`<div class="price-watch"><strong>Price watch · below +2%</strong>
        ${watch.map(({leg,edge,minimum})=>`<button data-game="${esc(leg.gameId)}"><span>${esc(leg.gameTitle)} · ${esc(leg.label)}</span>
          <span>${format(leg.odds)} · ${edgeText(edge)} est.</span><b>Need ${format(minimum)}</b></button>`).join('')}
      </div>`:''}
      ${edgeBoard(eligible)}
      <details data-keep="value-info"><summary>How the blend works · UK prices may differ</summary>
        One selection per game, ranked by estimated net return per £1 at bet365. At least three other sportsbooks must quote the same selection and line within the past 24 hours. Their median price is a comparison only.
        The shortlist and game cards average the median margin-adjusted chance and Scout’s estimate. Game lines use the market alone if ESPN is stale. One-sided props assume 7% margin or 10% for anytime TDs.
        Edge = estimated chance × decimal odds − 1. These are model estimates, with no proven profit record.
        The minimum is the decimal price needed for a 2% estimated edge on that exact selection. A different line needs a new estimate. Change all minimum odds above, or adjust each market’s chillies separately. Price watch shows the closest misses and excludes them from value previews. Check UK prices and player availability before kickoff. 18+.
      </details></section>`;
  }
  function stack(){
    const draft=preview!==null, legs=draft?sample(preview):s.slip, n=legs.length;
    const {odds}=totals(legs);
    const known=legs.map(x=>slate.find(g=>g.id===x.gameId)).filter(Boolean);
    const warnings=known.filter(flagged).length;
    const isClosed=known.some(g=>!isOpen(g)) || known.length!==n;
    const label=draft?'Preview':'Acca stacker';
    const mixedBooks=new Set(legs.filter(x=>!x.isEst).map(x=>x.source==='espn'?(x.book||'ESPN'):x.source)).size>1;
    const savedMismatch=legs.some(leg=>{
      if(leg.isEst)return false;
      const game=slate.find(g=>g.id===leg.gameId);
      const quote=game && [...game.prices.flat(),...(leg.mkt==='prop'?propsFor(game).map(x=>x.leg):[])].find(x=>x?.id===leg.id);
      return !quote || leg.source!==quote.source || leg.odds!==quote.odds || leg.label!==quote.label;
    });
    const blocked=draft && n<preview?'short':isClosed || savedMismatch || mixedBooks;
    return `<aside class="sc-panel sc-stack" id="sc-stack"><div class="sc-title"><h3>${label}</h3><strong>${n===1?'Single':n?n+'-fold':'0 picks'}</strong></div>
      ${planner.controls({budget:s.stake,heat,book,slate,num,preview,skip,mode})}
      ${mixedBooks?'<div class="sc-warn">Mixed sources · Check all legs at one bookmaker before estimating a return.</div>':''}
      ${savedMismatch?'<div class="sc-warn">Saved picks differ from current quotes. Review prices before comparing returns.</div>':''}
      <div id="heat-chart" data-blocked="${blocked}">${planner.chart(legs,s.stake,heat,blocked,mode==='value')}</div>
      ${draft?`<div class="sc-draft"><span>${n<preview?n+' of '+preview+' available':n+' games'}</span>${btn('discard-preview','Cancel')}${btn('apply-preview',s.slip.length?'Replace picks':'Use picks',!n||isClosed||n!==preview)}</div>`:''}
      ${n?`<div class="sc-slips" id="draft-list">${legs.map(x=>{
        const game=slate.find(g=>g.id===x.gameId);
        const rating=game?.values?.find(v=>v.leg.id===x.id && x.odds===v.leg.odds && x.source==='bet365' && v.leg.label===x.label);
        return `<div><button class="sc-jump" data-game="${esc(x.gameId)}"><span>${esc(x.gameTitle||'Game')} · ${x.isEst?'Model':x.source==='espn'?esc(x.book||'ESPN'):esc(x.source)} ${game&&flagged(game)?'<b class="amber">'+(qbFlag(game)?'QB':'?')+'</b>':''}</span>
          <strong>${esc(x.label)}</strong>${rating?'<span class="value-hint">'+(meetsValue(rating)?'Min odds ':'Below +2% · need ')+format(rating.minimum)+' · '+edgeText(rating.edge)+' est.</span>':''}${perspective.warning(x)}</button><b>${x.isEst?'~':''}${format(x.odds)}</b>${draft?'':`<button data-remove="${esc(x.id)}" aria-label="Remove ${esc(x.label)}">×</button>`}</div>`;
      }).join('')}</div>`:`<div class="sc-empty"><div class="sc-empty-art" aria-hidden="true"><i></i><i></i><i></i></div>${draft?'No eligible games':'Pick a market or preview a fold'}</div>`}
      ${warnings||isClosed||n&&!odds?`<div class="sc-warn">${[warnings?warnings+' QB flags or missing reports':'',isClosed?'Check closed fixtures':'',n&&!odds?'Check duplicate games or prices':''].filter(Boolean).join(' · ')}</div>`:''}
      ${draft?'':`<div class="sc-actions">${undo?btn('undo-stack','Undo'):''}${btn('clear-stack','Clear',!n)}${btn('copy-stack','Copy picks',!n)}</div>`}
      ${overlap(legs,draft)}
      <details data-keep="draft-info"><summary>How the split works</summary>
        Acca value uses the highest qualifying edge in each game at your chosen minimum odds. The budget split control changes how much goes on the full acca. In other modes, hotter previews also target bigger prices. The rest is split over every double, with spare pennies going to the first pairs. All picks can lose. One miss assumes all other legs win. Estimates exclude boosts, payout caps and minimum stakes.
        <br>Winner previews rank ESPN win chances. Totals use the model gap. Games without QB flags come first. Covers supplies prices twice daily. Check each UK line and price. Drafts stay on this device.</details>
    </aside>`;
  }
  function render(games){
    slate=games.map(prepare).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    if(slate.length)num=Math.min(num,Math.max(2,slate.length));
    const opts=s.stage==='playoffs'?Object.entries(stages):Array.from({length:18},(_,i)=>[i+1,'Week '+(i+1)]);
    const remaining=slate.filter(isOpen);
    const next=remaining.length && remaining.length<slate.length?
      '<button class="rv-btn" id="go-open">Open games · '+remaining.length+' ↓</button>':'';
    const controls=`<div class="rv-tools">${next}<div class="rv-switch"><button data-stage="reg" aria-pressed="${s.stage==='reg'}">Regular season</button><button data-stage="playoffs" aria-pressed="${s.stage==='playoffs'}">Playoffs</button></div>
      <select id="scWeekSel" aria-label="Scout week">${opts.map(([v,label])=>`<option value="${v}" ${s.week===Number(v)?'selected':''}>${esc(label)}</option>`).join('')}</select>
      <span class="sc-meta">${s.error && slate.some(g=>g.fromSnapshot)?'ESPN snapshot · '+time(slate.find(g=>g.fromSnapshot).summaryAt)+' UK':s.error?'Saved fixtures · '+(s.updated?time(s.updated):'Offline'):slate.length+' games · UK'}</span>
      ${btn('scRefreshBtn',s.loading||s.enriching?'Updating…':'↻ Refresh data',s.loading||s.enriching)}
      ${slate.length?btn('to-stack','Stacker · '+s.slip.length):''}</div>`;
    if(!slate.length) return `<div class="rv scout">${controls}<div class="sc-empty sc-panel">${s.loading?'Loading ESPN…':esc(s.error||'No fixtures listed')}</div></div>`;
    if(s.filter==='open' && !slate.some(isOpen))s.filter='all';
    const visible=slate.filter(listed);
    const g=visible.find(x=>x.id===s.activeId)||visible.find(isOpen)||visible[0]||slate.find(isOpen)||slate[0];
    s.activeId=g.id;
    sky.load(slate);
    return `<div class="rv scout">${controls}${valueBoard()}${conditions()}${qbWatch()}${perspective.watch(slate,g.id)}<div class="sc-workspace">${rail()}${gameView(g)}${stack()}</div></div>`;
  }
  function commit(legs) {
    undo=s.slip;
    s.slip=legs;
    preview=null;save();redraw();
  }
  function setWeek(stage,weekNumber){
    if(s.stage===stage && s.week===weekNumber)return;
    Object.assign(s,{stage,week:weekNumber,filter:'open',activeId:'',games:[],loadedKey:'',slip:[],slipKey:null,updated:null,standings:null});
    preview=undo=null;showAllValue=false;railTop=0;refresh();
  }
  function focusGame(id,fromList=false) {
    if(!slate.some(g=>g.id===id))return;
    if(!fromList && !slate.some(g=>g.id===id && listed(g))){s.filter='all';railTop=0}
    s.activeId=id;redraw();
    const rail=document.getElementById('fixture-list');
    const target=rail?.querySelector('[aria-pressed=true]');
    if(target && rail.scrollWidth>rail.clientWidth)rail.scrollLeft+=target.getBoundingClientRect().left-rail.getBoundingClientRect().left-10;
    if(target && !fromList)rail.scrollTop+=target.getBoundingClientRect().top-rail.getBoundingClientRect().top-24;
    if(matchMedia('(max-width: 790px)').matches)document.getElementById('sc-match')?.scrollIntoView({block:'start'});
  }
  async function copy() {
    const chart=document.getElementById('heat-chart');
    const plan=chart?.dataset.blocked==='false' && document.getElementById('heat-budget')?.validity.valid && heatPlan(s.slip,s.stake,SCOUT_HEAT[heat][1]);
    const text=['scotchisports · '+week()+' · '+s.slip.length+' picks',
      ...s.slip.map(x=>[x.gameTitle,x.label,format(x.odds),x.isEst?'Model':x.source==='espn'?(x.book||'ESPN')+' via ESPN':x.source+' via Covers'].join(' · ')),
      'Budget '+gbp(s.stake)+(plan && !plan.tooSmall?' · Full '+gbp(plan.full/100)+' · Doubles '+gbp(plan.rest/100):' · Split unavailable')].join('\n');
    try {await navigator.clipboard.writeText(text);toast('Picks copied','var(--win)')}
    catch{toast('Clipboard unavailable','var(--warn)')}
  }
  function bind(root){
    const on=(sel,fn,type='onclick')=>root.querySelectorAll(sel).forEach(el=>el[type]=()=>fn(el));
    on('[data-stage]',el=>{if(s.stage!==el.dataset.stage)setWeek(el.dataset.stage,el.dataset.stage==='playoffs'?1:firstWeek)});
    on('#scWeekSel',el=>setWeek(s.stage,Number(el.value)),'onchange');
    on('#go-open',()=>{
      s.filter='open';railTop=0;redraw();
      document.querySelector('.sc-workspace')?.scrollIntoView({block:'start'});
    });
    on('#scRefreshBtn',()=>{perspective.reload();refresh()});
    const rail=root.querySelector('#fixture-list');
    if(!rail)return;
    rail.scrollTop=railTop;rail.onscroll=()=>{if(rail.isConnected)railTop=rail.scrollTop};
    on('[data-game]',el=>{
      const valueClick=el.classList.contains('value-card');
      focusGame(el.dataset.game,rail.contains(el));
      if(valueClick || el.closest('.price-watch, .edge-board'))document.getElementById(valueClick?'value-detail':'sc-match')?.scrollIntoView({block:valueClick?'center':'start'});
      const picks=root.querySelector('.bias-match');
      if(picks && el.hasAttribute('data-bias-game'))picks.open=true;
    });
    on('[data-filter-game]',el=>{s.filter=el.dataset.filterGame;railTop=0;redraw()});
    on('[data-step-game]',el=>{
      const games=slate.filter(listed);
      if(!games.length)return;
      const i=games.findIndex(g=>g.id===s.activeId);
      focusGame(games[(i+games.length+Number(el.dataset.stepGame))%games.length].id);
    });
    on('[data-show-props]',()=>{
      marketTab='props';redraw();
      const header=document.querySelector('.sc-odds-head');
      header?.querySelector('[data-market=props]')?.focus({preventScroll:true});
      header?.scrollIntoView({block:'start'});
    });
    on('[data-market]',el=>{marketTab=el.dataset.market;redraw()});
    on('[data-pick]',el=>{
      const game=slate.find(g=>g.id===s.activeId);
      const item=[...game.prices.flat(),...game.builders,...propsFor(game).map(x=>x.leg)].find(x=>x?.id===el.dataset.pick);
      if (!item || !isOpen(game))return;
      const added=!s.slip.some(x=>x.id===item.id && x.label===item.label && x.source===item.source && x.odds===item.odds);
      const kept=s.slip.filter(x=>x.gameId!==game.id);
      if(added)kept.push(item);
      commit(kept);
      if(matchMedia('(max-width: 1080px)').matches)toast((added?'Added':'Removed')+' · '+kept.length+' picks','var(--win)');
    });
    on('#to-stack',()=>root.querySelector('#sc-stack')?.scrollIntoView());
    const build=count=>{num=count;preview=count;remember();redraw()};
    on('[data-odds-tier]',el=>setFloors(betHeat.map(()=>Number(el.dataset.oddsTier))));
    on('#value-more',()=>{showAllValue=!showAllValue;redraw()});
    on('[data-edge-market]',el=>{edgeMarket=el.dataset.edgeMarket;edgeAll=false;redraw()});
    on('#edge-more',()=>{edgeAll=!edgeAll;redraw()});
    on('#edge-long',()=>{edgeLong=!edgeLong;redraw()});
    on('#value-preview',()=>{
      const count=Math.min(3,valueShortlist(slate,skip,flagged).length);
      if(count<2)return;
      mode='value';build(count);
      document.getElementById('sc-stack')?.scrollIntoView({block:'start'});
    });
    on('[data-draft]',el=>build(Number(el.dataset.draft)));
    on('[data-step-legs]',el=>build(num+Number(el.dataset.stepLegs)));
    on('#heat-build',()=>{if(root.querySelector('#heat-budget').reportValidity())build(num)});
    on('[data-heat]',el=>{heat=Number(el.dataset.heat);remember();redraw()});
    on('[data-bet-heat]',el=>{
      const [col,level]=el.dataset.betHeat.split(':').map(Number);
      setFloors(betHeat.map((old,i)=>i===col?level:old));
    });
    on('#heat-book',el=>{book=el.value;if(book==='espn' && mode==='value')mode='ml';remember();redraw()},'onchange');
    on('#heat-budget',el=>{
      const valid=el.validity.valid && Number.isSafeInteger(Math.round(el.valueAsNumber*100));
      const budget=valid?el.valueAsNumber:NaN;
      if(valid){s.stake=budget;try{localStorage.setItem('st_scout_stake',String(budget))}catch{}}
      el.setAttribute('aria-invalid',String(!valid));
      const legs=preview===null?s.slip:sample(preview);
      const state=root.querySelector('#heat-chart').dataset.blocked;
      const blocked=state==='short'?state:state==='true';
      root.querySelector('#heat-chart').innerHTML=planner.chart(legs,budget,heat,blocked,mode==='value');
    },'oninput');
    on('#no-qb',el=>{skip=el.checked;redraw()},'onchange');
    on('#stack-method',el=>{mode=el.value;if(mode==='value')book='bet365';remember();redraw()},'onchange');
    on('#discard-preview',()=>{preview=null;redraw()});
    on('#apply-preview',()=>{
      const picks=sample(preview);
      if(picks.length===preview && picks.every(l=>slate.some(g=>g.id===l.gameId && isOpen(g))))commit(picks);
    });
    on('[data-remove]',el=>commit(s.slip.filter(x=>x.id!==el.dataset.remove)));
    on('#clear-stack',()=>commit([]));
    on('#undo-stack',()=>{if(undo){s.slip=undo;undo=null;save();redraw()}});
    on('#copy-stack',copy);
    on('#pin-slip',()=>updatePins());
    on('[data-unpin]',el=>updatePins(Number(el.dataset.unpin)));
  }
  function selectUpcoming(stage,week,id){
    setWeek(stage,week);
    s.filter='open';s.activeId=id;railTop=0;preview=null;marketTab='odds';
  }
  // Best bets: one chilli, a few bet cards, one acca. Every market uses the same price
  // bands here, so a chilli always means the same range of prices.
  // Until a chilli is chosen, open on the first one that has a value bet.
  let bestHeat=null;
  try{const v=localStorage.getItem('st_best_heat');if(v!==null && SCOUT_HEAT[Number(v)])bestHeat=Number(v)}catch{}
  const bandOf=v=>PROP_BANDS.findIndex((_,t)=>inPropBand(v.leg.odds,t));
  const usable=v=>bandOf(v)>=0 && (marketColumn(v.leg)!==2 || sensibleProp(v.prop,v.leg.odds));
  function bestFlags(g,leg){
    const out=[];
    // Only the starting QB matters here: a backup on the report is noise.
    const starters=g.qbs.filter(q=>{const lead=g.leaders?.[q.ab]?.passingYards?.name;return lead && sameName(q.name,lead) || lead===q.name});
    if(starters.length)out.push(starters.map(q=>q.name.split(' ').slice(1).join(' ')+' '+badge(q).toLowerCase()).join(', '));
    else if(g.qbSwap.length)out.push('QB change?');
    const w=sky.get(g);
    if(weatherLevel(w)==='bad')out.push(w.wind>=20?Math.round(w.wind)+' mph wind':w.snow?'Snow':'Rain');
    const moved=leg.mkt==='tot'?g.totMove:leg.mkt==='side'?g.spMove:0;
    if(Math.abs(moved||0)>=1.5)out.push('Line moved '+(moved>0?'+':'−')+Math.abs(moved));
    return out.join(' · ');
  }
  function bestCard(v,g){
    const pick=meetsValue(v), need=1/v.leg.odds, max=Math.min(1,Math.max(v.p,need)*1.3);
    const mine=s.slip.some(x=>x.id===v.leg.id), flag=bestFlags(g,v.leg);
    return `<div class="bb-card${pick?' value':''}">
      <div class="bb-price">${format(v.leg.odds)}<small>bet365</small></div>
      <div class="bb-main"><strong>${esc(v.leg.label)}</strong>
        <small>${esc(v.leg.gameTitle)}${flag?` · <b class="amber">⚠ ${esc(flag)}</b>`:''}</small>
        <span class="bb-track" role="img" aria-label="Scout ${Math.round(v.p*100)}% against ${Math.round(need*100)}% needed by the price">
          <i class="${pick?'up':v.edge>=0?'close':''}" style="width:${(100*v.p/max).toFixed(1)}%"></i><b style="left:${(100*need/max).toFixed(1)}%"></b></span>
        <span class="bb-labels"><span>Scout ${Math.round(v.p*100)}%</span><span>Price needs ${Math.round(need*100)}%</span></span></div>
      <div class="bb-side"><b class="${pick?'positive':''}">${edgeText(v.edge).replace(/\.\d/,'')}</b>
        ${pick?`<button class="bb-add" data-best-add="${esc(v.leg.id)}" aria-pressed="${mine}">${mine?'✓ Added':'+ Add'}</button>`:`<small>Watch · ${format(v.minimum)}</small>`}</div>
    </div>`;
  }
  function renderBest(games){
    slate=games.map(prepare).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    const open=slate.filter(isOpen);
    const quoted=slate.filter(isOpen).map(g=>Date.parse(g.quoteTime)).filter(Number.isFinite);
    const head=`<div class="bb-head"><h2>Best bets</h2><span>${quoted.length?'bet365 prices via Covers · '+time(Math.min(...quoted))+' UK':esc(status())}</span>
      <button class="rv-btn" data-view="scout">Full detail in Scout ↗</button></div>`;
    if(book!=='bet365')return `<div class="rv best">${head}<div class="sc-empty sc-panel">Best bets use bet365 prices. Switch the odds source back to bet365 in Scout.</div></div>`;
    if(!open.length)return `<div class="rv best">${head}<div class="sc-empty sc-panel">${s.loading||s.enriching?'Checking prices…':'No open games this week.'}</div></div>`;
    const rows=open.flatMap(g=>(g.values||[]).filter(usable).map(v=>({v,g,band:bandOf(v)})));
    const heatNow=bestHeat ?? Math.max(0,SCOUT_HEAT.findIndex((_,i)=>rows.some(r=>r.band===i && meetsValue(r.v))));
    const heats=SCOUT_HEAT.map(([name,,colour],i)=>{
      const n=rows.filter(r=>r.band===i && meetsValue(r.v)).length;
      const [lo,hi]=PROP_BANDS[i];
      return `<button data-best-heat="${i}" style="--pepper:${colour}" aria-pressed="${heatNow===i}" title="${name} · ${i?lo.toFixed(2)+' to '+(hi-.01).toFixed(2):'under '+hi.toFixed(2)}">
        ${planner.pepper}<b>${name}</b><small>${n?n+' value':'none'}</small></button>`;
    }).join('');
    const band=rows.filter(r=>r.band===heatNow).sort((a,b)=>valueRank(a.v,b.v));
    const value=band.filter(r=>meetsValue(r.v)), watch=band.filter(r=>!meetsValue(r.v)).slice(0,value.length?2:3);
    const [lo,hi]=PROP_BANDS[heatNow];
    const range=heatNow?'Prices '+lo.toFixed(2)+' to '+(hi-.01).toFixed(2):'Prices under '+hi.toFixed(2);
    const cards=[...value,...watch].map(r=>bestCard(r.v,r.g)).join('');
    const legs=s.slip, rated=legs.map(x=>slate.find(g=>g.id===x.gameId)?.values?.find(v=>v.leg.id===x.id)?.p);
    const odds=legs.reduce((v,x)=>v*x.odds,1), chance=rated.every(Number.isFinite)?rated.reduce((v,p)=>v*p,1):null;
    const acca=legs.length?`<div class="bb-acca-stats">
        <div><small>${legs.length===1?'Single':legs.length+'-fold'}</small><b>${odds<100?odds.toFixed(1):Math.round(odds).toLocaleString('en-GB')}x</b></div>
        <div><small>${gbp(s.stake)} returns</small><b>${gbp(odds*s.stake)}</b></div>
        <div><small>Chance it lands</small><b>${chance==null?'—':(chance*100).toFixed(chance<.1?1:0)+'%'}</b></div></div>
      <div class="bb-acca-legs">${legs.map(x=>`<span>${esc(x.label)} <b>${format(x.odds)}</b><button data-best-remove="${esc(x.id)}" aria-label="Remove ${esc(x.label)}">×</button></span>`).join('')}</div>
      <div class="bb-acca-actions"><button class="rv-btn" id="best-copy">Copy picks</button><button class="rv-btn" id="best-clear">Clear</button></div>`
      :`<p class="bb-empty">Add a value bet to start.</p>`;
    return `<div class="rv best">${head}
      <div class="bb-heats" role="group" aria-label="Risk">${heats}</div>
      <p class="bb-range">${range} · green bar past the line = value</p>
      <div class="bb-cards">${cards||'<p class="bb-empty">Nothing priced in this range yet.</p>'}
        ${value.length?'':`<p class="bb-empty">No value bets in this range right now. Closest shown, with the price they need.</p>`}</div>
      <section class="bb-acca"><div class="bb-acca-head"><h3>Your acca</h3>${value.length?`<button class="rv-btn" id="best-all">Add all ${value.length} value</button>`:''}</div>${acca}</section>
    </div>`;
  }
  function addBest(ids){
    const items=ids.map(id=>slate.flatMap(g=>g.values||[]).find(v=>v.leg.id===id)?.leg).filter(Boolean);
    let kept=s.slip.slice();
    for(const item of items){
      const had=kept.some(x=>x.id===item.id);
      kept=kept.filter(x=>x.gameId!==item.gameId);
      if(!had || ids.length>1)kept.push(item);
    }
    commit(kept);
  }
  function bindBest(root){
    const on=(sel,fn)=>root.querySelectorAll(sel).forEach(el=>el.onclick=()=>fn(el));
    on('[data-best-heat]',el=>{bestHeat=Number(el.dataset.bestHeat);try{localStorage.setItem('st_best_heat',bestHeat)}catch{};redraw()});
    on('[data-best-add]',el=>addBest([el.dataset.bestAdd]));
    on('[data-best-remove]',el=>commit(s.slip.filter(x=>x.id!==el.dataset.bestRemove)));
    on('#best-all',()=>addBest([...root.querySelectorAll('[data-best-add]')].map(el=>el.dataset.bestAdd)));
    on('#best-clear',()=>commit([]));
    on('#best-copy',async()=>{
      const text=['scotchisports · '+week()+' · '+s.slip.length+' picks',...s.slip.map(x=>[x.gameTitle,x.label,format(x.odds)].join(' · '))].join('\n');
      try{await navigator.clipboard.writeText(text);toast('Picks copied','var(--win)')}catch{toast('Clipboard unavailable','var(--warn)')}
    });
  }
  return {render,bind,status,selectUpcoming,renderBest,bindBest};
}
