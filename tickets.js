// scotchisports | Shared ticket views. Each sport supplies its own grading and payout rules.
function ticketBoard({ football, esc, gbp, price, project, pick, duel }) {
  const people = ['stu','bruce'];
  const number = n => n.toLocaleString('en-GB');
  const signed = n => (Math.abs(n)<.005 ? '' : n<0?'−':'+') + gbp(Math.abs(n));
  const keyOf = x => football ? x.leg.match : x.leg.gameKey;
  const settled = x => football ? ({locked:'won',dead:'lost',push:'push'})[x.status]
                               : ({win:'won',lose:'lost',level:'push'})[x.settled];
  function state(x) {
    if (settled(x)) return settled(x);
    if (x.status === 'pre') return 'waiting';
    if (x.status === 'manual') return 'check';
    if(!football && x.leg.type==='prop' && x.status==='open' &&
       x.leg.props?.some(p=>p._live==null))return 'pending';
    if (x.status === 'win') return 'ahead';
    if (x.status === 'level') return 'level';
    return 'behind';
  }
  const params=duel?new URLSearchParams(location.search):null;
  let selected=params?.get('players')==='1'?'players':params?.get('h2h')==='1'?'h2h':'all';
  let expanded=false;
  const names = {won:'Won', lost:'Lost', push:'Push', ahead:'Ahead', level:'Level', close:'In the balance', behind:'Behind', waiting:'Upcoming', pending:'Pending', check:'Check result'};
  const mapper = {won:'good', lost:'bad', push:'even', ahead:'good', level:'even', close:'even', behind:'chase', waiting:'pre', pending:'pre', check:'even'};
  // Display only. A live under is "met" for most of a game and an over is short until it lands,
  // so totals with a chance to land show that chance instead. Returns still use state().
  function shown(x) {
    const s=state(x), p=x.pace;
    if (!['ahead','behind','level'].includes(s) || p?.chance==null || p.chance===0 || p.chance===1)
      return {s,label:names[s]};
    return {s:p.tone==='win'?'ahead':p.tone==='lose'?'behind':'close',sure:p.sure,
      label:p.text+' · '+p.pct+'% to land'};
  }

  // A settled loss removes lines from the ceiling. A live deficit only affects the
  // score snapshot. Future games and unconfirmed player stats cannot pay yet.
  function totals(p, legs, pool) {
    const result = {money:0,lines:0};
    for (const row of p.bets) {
      const value = price(row,legs,pool);
      result.money += value.money;
      result.lines += value.lines;
    }
    return result;
  }
  const hasPrices = p => p.bets.length && p.bets.every(b=>!b.bet.stakeUnknown) && (!football || p.hasStakes);
  const canPay = x => ['won','push','ahead','level'].includes(state(x));
  const money = n => n>=1e6 ? '£'+(n/1e6).toFixed(2)+'m' : n>=10000 ? '£'+(n/1000).toFixed(1)+'k' : gbp(n);
  function scoreValue(p, legs=p.legs) { return totals(p,legs,legs.filter(canPay)); }

  // Use the game's phase for grouping, independently of a leg settling early.
  // Only sort the display copy. The original indices are used to price combinations.
  const phases=[
    ['post','Finished','Final scores'],
    ['in','Live','Scores can still change'],
    ['pre','Upcoming','Not started · UK kick-offs']
  ];
  function legGroups(p) {
    return phases.map(([id,title,hint])=>{
      const legs=p.legs.filter(x=>(x.game?.state || 'pre')===id).sort((a,b)=>
        (Date.parse(a.game?.date)-Date.parse(b.game?.date)) ||
        (a.game?.teams[1].ab || '').localeCompare(b.game?.teams[1].ab || ''));
      return {id,title,hint,legs};
    });
  }
  function phaseStrip({id,title,legs}) {
    const c={};
    const bars=legs.map(x=>{
      const {s,sure,label}=shown(x);
      c[s]=(c[s]||0)+1;
      const g=x.game;
      const matchup=g ? g.teams.map(t=>t.ab).join(' @ ')+' · ' : '';
      const text=matchup+pick(x)+' · '+label+(id==='pre' && g?' · '+x.note+' UK':'');
      return `<i class="${mapper[s]} leg-${s}${sure?' leg-sure':''}" title="${esc(text)}"></i>`;
    }).join('');
    const counts=['won','lost','push','ahead','level','close','behind','pending','check'].filter(k=>c[k])
      .map(k=>`<span class="${mapper[k]}">${c[k]} ${k==='check'?'to check':names[k].toLowerCase()}</span>`).join('');
    return `<span class="leg-phase phase-${id}${legs.length?'':' empty'}">
      <span class="phase-head"><b>${title} <strong>${legs.length}</strong></b>
        <span class="phase-counts">${counts}</span></span>
      <span class="ticket-bars">${bars}</span>
    </span>`;
  }
  // A won line is included in the return ceiling, but is no longer open.
  const openLines = b => Math.max(0,b.aliveLines-b.bankedLines);
  function lineStatus(b,summary=false) {
    const open=openLines(b), won=b.bankedLines;
    if (b.totalLines===1) return open?'Open':won?'Won':'Out';
    const unit=summary && !football ? (won===1?' line':' lines') : '';
    return [won?number(won)+unit+' won':'',open?number(open)+' open':''].filter(Boolean).join(' · ') || 'Out';
  }
  function wing(p) {
    const pending=p.pending || [];
    const bankLabel=p.accas?.some(a=>a.estimate)?'Est. banked':'Banked';
    const finished = p.hasBets && p.legs.every(settled) && !pending.length;
    const now = scoreValue(p);
    const left=new Set(p.legs.filter(x=>!settled(x)).map(keyOf)).size;
    const metrics = pending.length
      ? [['Total stake',gbp(p.totalStake)],['Banked',money(p.banked),'good'],[p.accas.length+' accas',gbp(p.accas.reduce((s,a)=>s+a.total_stake,0))],['Picks left',left,'max']]
      : finished
      ? [['Stake',gbp(p.staked)],['Est. return',gbp(p.banked)],['Net',signed(p.banked-p.staked),p.banked>p.staked?'good':p.banked<p.staked?'bad':'']]
      : [['Stake',gbp(p.staked)],[bankLabel,money(p.banked),p.banked?'good':''],['If held',money(now.money)],['Max',money(p.aliveMax),'max']];
    const total=p.bets.reduce((n,b)=>n+b.totalLines,0);
    const open=p.bets.reduce((n,b)=>n+openLines(b),0);
    const won=p.bets.reduce((n,b)=>n+b.bankedLines,0);
    const single=p.bets.length===1 && total===1;
    const caption=single?p.bets[0].bet.type.replace(/^Single · /i,''):'';
    const lines=single ? caption+' · '+lineStatus(p.bets[0]) :
      total?(duel && total===p.bets.length?total+' slips · ':'')+lineStatus({totalLines:total,aliveLines:open+won,bankedLines:won},true):p.hasBets?'Picks only':'No picks';
    const chips=p.bets.map(b=>{
      const label=b.bet.type.replace(/^Single · /i,'').replace(/\s*\(.+\)$/,'');
      return `<span class="fold ${openLines(b)?'open':b.bankedLines?'paid':'out'}">${esc(label)} <b>${lineStatus(b)}</b></span>`;
    }).join('')+pending.map(a=>`<span class="fold open">${gbp(a.total_stake)} · Check folds</span>`).join('');
    return `<button type="button" class="ticket-side ${p.who}" data-p="${p.who}" aria-label="Open ${esc(p.name)}’s ticket" aria-describedby="values-${p.who} summary-${p.who}">
      <span class="ticket-top">
        <span class="ticket-owner"><b>${p.who==='stu'?'S':'B'}</b>${esc(p.name)} <span class="ticket-link">↗</span></span>
        <small class="line-total ${!total || open?'':won?'paid':'out'}">${esc(lines)}</small>
      </span>
      <span class="ticket-metrics" id="values-${p.who}">${hasPrices(p)?metrics.map(([k,v,t])=>`<span class="${t||''}"><small>${k}</small>${v}</span>`).join(''):''}</span>
      <span class="leg-phases" id="summary-${p.who}">${legGroups(p).map(phaseStrip).join('')}</span>
      ${chips?`<span class="ticket-lines"><small>Slips</small>${chips}</span>`:''}
    </button>`;
  }
  function summary(m,liveLabel,slipNote) {
    return `<section class="ticket-pair${expanded?' detailed':''}" aria-label="Full tickets">${wing(m.stu)}${wing(m.bruce)}</section>
      <div class="board-tools">
        ${liveLabel}
        <div class="ticket-help">
          <button type="button" data-detail aria-expanded="${expanded}">${expanded?'Hide folds':'Show folds'}</button>
          ${slipNote?`<button type="button" data-slip-info aria-expanded="false" aria-controls="slip-note">Slip notes <span>ⓘ</span></button>`:''}
          <button type="button" data-help aria-expanded="false" aria-controls="ticket-guide">How it works</button>
        </div>
      </div>
      ${slipNote?`<div class="ticket-notes" id="slip-note" hidden>${esc(slipNote)}</div>`:''}
      <div class="ticket-notes" id="ticket-guide" hidden>Finished games show final results. Live legs can still change unless marked won or lost. Upcoming games haven’t started. Each bar represents one leg. A lost leg only knocks out lines that use it. A push counts at odds of 1.00. Banked counts completed lines. If held includes only combinations where all games have started and all selections are currently met or level. Max assumes all unresolved picks come in. Included is the return on lines using a pick. Missed is what that single pick would have added had it won. These figures overlap across games. Returns are estimated from saved odds and stakes. Check the bookmaker for settlement.</div>`;
  }

  // Compare both whole tickets with only this game's score changed.
  function scenarios(m,r) {
    if (r.game.state!=='in' || !(r.stuLegs.length+r.bruLegs.length)) return [];
    if (r.simulations) return r.simulations;
    const teams=football?[r.game.home,r.game.away]:r.game.teams;
    const before=people.map(who=>scoreValue(m[who]));
    const rows=[];
    for (const [side,team] of teams.entries()) {
      if(side && r.duel?.total)break;
      for (const increment of football?[1]:[3,7]) {
        const changes=people.map((who,i)=>{
          const p=m[who];
          const items=p.legs.filter(x=>keyOf(x)===r.key);
          if(!items.length) return null;
          const updated=p.legs.map(x=>keyOf(x)===r.key && !settled(x)?project(x,r.game,side,increment):x);
          const after=scoreValue(p,updated);
          const flipped=updated.filter(x=>keyOf(x)===r.key).map((x,j)=>state(x)!==state(items[j])?names[state(x)]:'').filter(Boolean);
          return {lines:after.lines-before[i].lines, money:hasPrices(p)?after.money-before[i].money:0, flipped};
        });
        rows.push({label:(r.duel?.total?'Either team':team.ab)+(football?' score':' +'+increment),changes});
      }
    }
    r.simulations=rows;
    return rows;
  }
  function delta(d) {
    if(!d) return '—';
    const amount=Math.abs(d.money)>=.005?signed(d.money):'';
    const lines=d.lines?(d.lines>0?'+':'')+number(d.lines)+' line'+(Math.abs(d.lines)===1?'':'s'):'';
    return [amount,lines].filter(Boolean).join(' · ') || d.flipped.join(' · ') || 'No change';
  }
  function swingRow(s) { return s.changes.some(d=>d && (d.lines || d.flipped.length || Math.abs(d.money)>=.005)); }
  function impact(m,r,compact=false) {
    const sims=scenarios(m,r);
    if(!sims.length) return '';
    const rows=sims.filter(swingRow);
    if(!rows.length && compact)return '';
    if(!rows.length && people.some((who,i)=>m[who].pending?.length && (i?r.bruLegs:r.stuLegs).length))
      return '<div class="swing-summary quiet">Acca returns pending fold sizes</div>';
    if(!rows.length) return `<div class="swing-summary quiet">${football?'Next goal':'3 or 7 points'} · no change to held returns</div>`;
    const best=rows.slice().sort((a,b)=>weight(b)-weight(a))[0];
    function weight(row){ return row.changes.reduce((s,x)=>s+(x?Math.abs(x.money)+Math.abs(x.lines)*.001:0),0); }
    return `<div class="swing-summary"><strong>If ${esc(best.label)}</strong>${best.changes.map((d,i)=>{
      if(!d || delta(d)==='No change') return '';
      const value=Math.abs(d.money)>=.005?signed(d.money):d.flipped.join(', ')||delta(d);
      return `<span class="${people[i]}"><b>${i?'B':'S'}</b> ${esc(value)}</span>`;
    }).join('')}<i>›</i></div>`;
  }
  // Count each line once. When a single lost selection is changed, every other
  // result, including pushes and player markets on other games, stays fixed.
  function finalImpact(p,r) {
    const match=p.legs.filter(x=>keyOf(x)===r.key);
    if(match.length!==1 || !p.legs.every(settled) || !hasPrices(p)) return null;
    const x=match[0];
    const rest=p.legs.filter(y=>y!==x && state(y)!=='lost');
    const missed=state(x)==='lost';
    const asWon={...x,status:football?'locked':'win',settled:'win',leg:{...x.leg,_st:'win',_settled:'win'}};
    const difference=totals(p,p.legs,rest.concat(missed?asWon:x)).money-totals(p,p.legs,rest).money;
    return {missed, money:Math.max(0,difference)};
  }
  function finalNote(p,r){
    const result=finalImpact(p,r);
    if(!result || result.money<.005) return '';
    return `<span class="final-note ${result.missed?'miss':'hit'}">${gbp(result.money)} ${result.missed?'missed':'included'}</span>`;
  }
  function breakdown(m,r) {
    if(!r.stuLegs.length && !r.bruLegs.length) return '';
    const rows=scenarios(m,r);
    const players=people.map(k=>m[k]);
    const header=`<div class="swing-row head"><span>${rows.length?'Score change':'Ticket'}</span>${players.map(p=>`<span class="${p.who}">${esc(p.name)}</span>`).join('')}</div>`;
    let body;
    if (rows.length) {
      body=rows.map(s=>`<div class="swing-row"><strong>${esc(s.label)}</strong>${s.changes.map(d=>`<span class="${d && d.money>0?'good':d && d.money<0?'bad':''}">${esc(delta(d))}</span>`).join('')}</div>`).join('');
    } else {
      const stats=players.map(p=>{
        if(!p.legs.some(x=>keyOf(x)===r.key)) return ['—','—'];
        const count=pool=>totals(p,p.legs,pool).lines-totals(p,p.legs,pool.filter(x=>keyOf(x)!==r.key)).lines;
        const pool=p.legs.filter(x=>state(x)!=='lost');
        const paid=pool.filter(x=>settled(x));
        return [number(count(p.legs)),number(count(r.game.state==='pre'?pool:paid))];
      });
      body=['Lines using pick',r.game.state==='pre'?'Still alive':'Paid so far'].map((label,i)=>`<div class="swing-row"><strong>${label}</strong>${stats.map(a=>`<span>${a[i]}</span>`).join('')}</div>`).join('');
    }
    const results=r.game.state==='post'?players.map(p=>finalImpact(p,r)):[];
    if(results.some(Boolean)) {
      body+=`<div class="swing-row"><strong>Est. return</strong>${players.map(p=>`<span>${finalNote(p,r)||'—'}</span>`).join('')}</div>`;
    }
    return `<section class="swing-box"><h4>${rows.length?(football?'Next goal':'Next score')+' · change if held':'Accumulator impact'}</h4>${header}${body}
      <p>${rows.length?'Estimated change across started lines, keeping every other score and player stat fixed.':results.some(Boolean)?'Included is the part of your return on lines using this pick. Missed is the extra return if this pick alone had won. These amounts overlap across games.':'Only lines containing a selection from this game are counted.'}</p></section>`;
  }
  function slip(p) {
    const slips=[...p.bets].sort((a,b)=>openLines(b)-openLines(a));
    const estimated=p.accas?.some(a=>a.estimate);
    return `<section class="swing-box"><h4>Bet breakdown${estimated?' · Estimated folds':''}</h4>
      ${slips.map(row=>{
        const standing=price(row,p.legs,p.legs.filter(canPay));
        const open=openLines(row), tone=open?'live':row.bankedLines?'good':'bad';
        const stake=row.bet.total_stake;
        const locked=[['Stake',gbp(stake)],['Return',gbp(row.banked)],['Net',signed(row.banked-stake)]];
        const live=[[estimated?'Est. banked':'Banked',gbp(row.banked)],['If held',gbp(standing.money)],['Max',gbp(row.aliveMax)]];
        const lost=row.totalLines-row.aliveLines;
        const counts=row.totalLines>1 ? number(row.totalLines)+' lines'+(row.bet.stake_per_line?' × '+gbp(row.bet.stake_per_line):'')+' · '+number(lost)+' out' : '';
        const original=row.bet.originalReturn?'Original max '+gbp(row.bet.originalReturn):'';
        const info=open && row.needMore?'Needs '+row.needMore+' more '+(row.needMore===1?'leg':'legs')+' · '+row.canDrop+' spare':'';
        const details=[open && hasPrices(p)?gbp(stake)+' stake':'',counts,info,original,row.resultDetail].filter(Boolean).join(' · ');
        return `<div class="slip-bet${open?' slip-running':''}"><div><strong>${esc(row.bet.type)}</strong><b class="slip-state ${tone}">${lineStatus(row)}</b></div>
          <div>${(open?live:locked).map(([label,value])=>`<span><small>${label}</small>${hasPrices(p)?value:'—'}</span>`).join('')}</div>
          ${details?`<small>${esc(details)}</small>`:''}</div>`;
      }).join('')}<p>Estimated returns include stake. Open lines exclude wins already banked.</p></section>`;
  }

  let help=false,showSlipNote=false;
  function bind(m,preFilters=null) {
    const root=document.getElementById('app');
    const board=root.querySelector('.ticket-pair');
    if(!board) return;
    const btn=root.querySelector('[data-help]');
    const detail=root.querySelector('[data-detail]');
    detail.onclick=()=>{
      expanded=!expanded;
      detail.setAttribute('aria-expanded',String(expanded));
      detail.textContent=expanded?'Hide folds':'Show folds';
      board.classList.toggle('detailed',expanded);
    };
    const notice=root.querySelector('[data-slip-info]');
    const showHelp=()=>{
      btn.setAttribute('aria-expanded',String(help));
      root.querySelector('#ticket-guide').hidden=!help;
      if(notice){
        notice.setAttribute('aria-expanded',String(showSlipNote));
        root.querySelector('#slip-note').hidden=!showSlipNote;
      }
    };
    showHelp();
    if(notice)notice.onclick=()=>{showSlipNote=!showSlipNote;help=false;showHelp()};
    btn.onclick=()=>{help=!help;showSlipNote=false;showHelp()};
    const rows=football?m.rows:m.games;
    const byKey=new Map(rows.map(r=>[r.key,r]));
    const tracker=root.querySelector('#player-board');
    const tests={
      all:()=>true,
      ...(!football && m.liveGames.length?{upcoming:r=>r.game.state==='pre'}:{}),
      ...(tracker?{players:r=>[...r.stuLegs,...r.bruLegs].some(x=>x.leg.props?.length)}:{}),
      ...(duel?{h2h:r=>r.duel?.direct}:{}),
      picks:r=>r.stuLegs.length+r.bruLegs.length>0,
      swings:r=>scenarios(m,r).some(swingRow),
      split:r=>r.stuLegs.length && r.bruLegs.length && canPay(r.stuLegs[0])!==canPay(r.bruLegs[0]),
      misses:r=>[...r.stuLegs,...r.bruLegs].some(x=>state(x)==='lost')
    };
    const labels={all:'All',upcoming:'Upcoming',players:'Players',h2h:'Head-to-head',picks:'Our picks',swings:football?'Goal swings':'Score swings',split:duel?'One ahead':'Split',misses:'Losses'};
    const tips={all:'All games',upcoming:'Games still to start',players:'Player bets and live stats',h2h:'Opposite totals or opposing teams',picks:'Games with a selection',swings:'The next score could change a leg or return',split:'One pick on track and one behind',misses:'Games with a lost leg'};
    if(preFilters){
      for(const [key,label,tip,test] of preFilters){
        tests[key]=r=>r.game.state==='pre' && test(r);
        labels[key]=label;
        tips[key]=tip;
      }
    }
    const cards=[...root.querySelectorAll('[data-g]')].filter(el=>byKey.has(el.dataset.g));
    const pre=root.querySelector('.pre-tbl');
    const grid=root.querySelector('.live-grid,.fin-tbl') || pre;
    if (!grid || (pre && !preFilters) || !cards.length || !rows.some(tests.picks)) return;
    const nav=document.createElement('nav');
    nav.className='ticket-filters';
    nav.setAttribute('aria-label','Filter games by ticket impact');
    const available=Object.keys(tests).filter(k=>rows.some(tests[k]));
    if(!available.includes(selected)) selected='all';
    nav.innerHTML=available.map(k=>`<button type="button" title="${tips[k]}" data-filter="${k}">${k==='h2h'?duel.symbol:''}${labels[k]} <b>${k==='players'?tracker.querySelectorAll('[data-stat]').length:rows.filter(tests[k]).length}</b></button>`).join('');
    if(pre)root.querySelector('.pre-flts').append(nav);
    else root.querySelector('.ticket-help').before(nav);
    for(const card of cards) {
      if(card.matches('.gcard')){
        const hint=impact(m,byKey.get(card.dataset.g),!!card.querySelector('.extra-pick,.duel-line'));
        if(hint)card.insertAdjacentHTML('beforeend',hint);
      }
      card.tabIndex=0;
      card.setAttribute('role','button');
      card.onkeydown=e=>{if(e.target===card && ['Enter',' '].includes(e.key)){e.preventDefault();card.click()}};
    }
    function apply() {
      for (const el of nav.children) el.setAttribute('aria-pressed',String(el.dataset.filter===selected));
      const playerView=selected==='players';
      if(tracker)tracker.hidden=!playerView;
      for (const el of cards) el.hidden=playerView || !tests[selected](byKey.get(el.dataset.g));
      if(pre){
        for(const wave of pre.querySelectorAll('.pt-wave')){
          let n=0;
          for(let r=wave.nextElementSibling;r?.matches('.pt-row');r=r.nextElementSibling)if(!r.hidden)n++;
          wave.hidden=!n;
          wave.lastElementChild.textContent=n+(n===1?' game':' games');
        }
      }
      for(const el of root.querySelectorAll('.live-grid,.mini-grid,.fin-tbl,.pre-tbl')) {
        const n=el.querySelectorAll('[data-g]:not([hidden])').length;
        el.hidden=!n;
        const title=el.matches('.live-grid')?root.querySelector('.live-heading'):
          el===pre?root.querySelector('.pre-heading'):el.previousElementSibling;
        if(title && title.matches('.sec-h')) {
          title.hidden=!n && (!el.matches('.live-grid') || playerView || selected==='upcoming');
          title.classList.toggle('filtered',selected!=='all');
          title.dataset.visible=(el.matches('.live-grid')?'Live':el===pre?'Pre-game slate':el.matches('.fin-tbl')?'Finished':'Upcoming')+' · '+n;
        }
      }
    }
    nav.onclick=e=>{
      const button=e.target.closest('button');
      if(!button)return;
      selected=button.dataset.filter;
      apply();
      if(duel && location.protocol!=='file:'){
        const url=new URL(location.href);
        if(selected==='players')url.searchParams.set('players','1');
        else url.searchParams.delete('players');
        if(selected==='h2h')url.searchParams.set('h2h','1');
        else url.searchParams.delete('h2h');
        history.replaceState(history.state,'',url);
      }
    };
    apply();
  }
  return { summary, breakdown, slip, bind, finalNote, state, pick, legGroups, names, mapper };
}
