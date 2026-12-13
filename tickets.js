// scotchisports | Shared ticket views. Each sport supplies its own grading and payout rules.
function ticketBoard({ football, esc, gbp, price, project, pick }) {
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
    if (x.status === 'win') return 'ahead';
    if (x.status === 'level') return 'level';
    return 'behind';
  }
  let selected = 'all';
  let expanded=false;
  const names = {won:'Won', lost:'Lost', push:'Push', ahead:'Ahead', level:'Level', behind:'Behind', waiting:'Upcoming', check:'Check result'};
  const mapper = {won:'good', lost:'bad', push:'even', ahead:'good', level:'even', behind:'chase', waiting:'pre', check:'even'};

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
      const s=state(x);
      c[s]=(c[s]||0)+1;
      const g=x.game;
      const matchup=g ? g.teams.map(t=>t.ab).join(' @ ')+' · ' : '';
      const text=matchup+pick(x)+' · '+names[s]+(id==='pre' && g?' · '+x.note+' UK':'');
      return `<i class="${mapper[s]} leg-${s}" title="${esc(text)}"></i>`;
    }).join('');
    const counts=['won','lost','push','ahead','level','behind','check'].filter(k=>c[k])
      .map(k=>`<span class="${mapper[k]}">${c[k]} ${k==='check'?'to check':names[k].toLowerCase()}</span>`).join('');
    return `<span class="leg-phase phase-${id}${legs.length?'':' empty'}">
      <span class="phase-head"><b>${title} <strong>${legs.length}</strong></b>
        <span class="phase-counts">${counts}</span></span>
      <span class="ticket-bars">${bars}</span>
    </span>`;
  }
  function wing(p) {
    const finished = p.hasBets && p.legs.every(settled);
    const now = scoreValue(p);
    const metrics = finished
      ? [['Stake',gbp(p.staked)],['Est. return',gbp(p.banked)],['Net',signed(p.banked-p.staked),p.banked>p.staked?'good':p.banked<p.staked?'bad':'']]
      : [['Stake',gbp(p.staked)],['Banked',money(p.banked)],['If held',money(now.money)],['Max',money(p.aliveMax),'max']];
    const total=p.bets.reduce((n,b)=>n+b.totalLines,0);
    const alive=p.bets.reduce((n,b)=>n+(finished?b.bankedLines:b.aliveLines),0);
    const kind=p.bets.length===1 && /^\d+-fold$/i.test(p.bets[0].bet.type) ? p.bets[0].bet.type : '';
    const lines=kind ? `${kind} · ${!alive?'Out':finished?'Paid':'Alive'}` : total?`${number(alive)}/${number(total)} ${total===1?'line':'lines'} ${finished?'paid':'alive'}`:p.hasBets?'Picks only':'No picks';
    const chips=p.bets.map(b=>{
      const live=finished?b.bankedLines:b.aliveLines;
      const label=b.bet.type.replace(/\s*\(.+\)$/,'');
      return `<span class="fold ${!live?'out':b.bankedLines?'paid':'open'}">${esc(label)} <b>${number(live)}/${number(b.totalLines)}</b></span>`;
    }).join('');
    return `<button type="button" class="ticket-side ${p.who}" data-p="${p.who}" aria-label="Open ${esc(p.name)}’s ticket" aria-describedby="values-${p.who} summary-${p.who}">
      <span class="ticket-top">
        <span class="ticket-owner"><b>${p.who==='stu'?'S':'B'}</b>${esc(p.name)} <span class="ticket-link">↗</span></span>
        <small class="line-total ${!total?'':!alive?'out':finished?'paid':''}">${esc(lines)}</small>
      </span>
      <span class="ticket-metrics" id="values-${p.who}">${hasPrices(p)?metrics.map(([k,v,t])=>`<span class="${t||''}"><small>${k}</small>${v}</span>`).join(''):''}</span>
      <span class="leg-phases" id="summary-${p.who}">${legGroups(p).map(phaseStrip).join('')}</span>
      ${chips?`<span class="ticket-lines"><small>${finished?'Paid lines':'Lines alive'}</small>${chips}</span>`:''}
    </button>`;
  }
  function summary(m,liveLabel,slipNote) {
    return `<section class="ticket-pair${expanded?' detailed':''}" aria-label="Full tickets">${wing(m.stu)}${wing(m.bruce)}</section>
      <div class="board-tools">
        ${liveLabel}
        <div class="ticket-help">
          <button type="button" data-detail aria-expanded="${expanded}">${expanded?'Hide folds':'Show folds'}</button>
          ${slipNote?`<button type="button" data-slip-info aria-expanded="false" aria-controls="slip-note">${esc(m.stu.name)} · ${esc(m.stu.bets.length===1?m.stu.bets[0].bet.type.replace(/^Single · /i,'')+' only':'Partial totals')} <span>ⓘ</span></button>`:''}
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
        rows.push({label:team.ab+(football?' score':' +'+increment),changes});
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
  function impact(m,r) {
    const sims=scenarios(m,r);
    if(!sims.length) return '';
    const rows=sims.filter(swingRow);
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
    const done=p.legs.every(settled);
    return `<section class="swing-box"><h4>Accumulator breakdown</h4>
      ${p.bets.map(row=>{
        const standing=price(row,p.legs,p.legs.filter(canPay));
        return `<div class="slip-bet"><div><strong>${esc(row.bet.type)}</strong><span>${number(row.aliveLines)} / ${number(row.totalLines)} ${done?'paid':'alive'}</span></div>
          <div>${(done?[['Stake',row.totalLines,Number(row.bet.total_stake)],['Return',row.bankedLines,row.banked]]:[['Paid',row.bankedLines,row.banked],['If held',standing.lines,standing.money],['Max',row.aliveLines,row.aliveMax]]).map(([label,lines,value])=>`<span><small>${label} · ${number(lines)}</small>${hasPrices(p)?gbp(value):'—'}</span>`).join('')}</div>
          <small>${!done && hasPrices(p)?gbp(row.bet.total_stake)+' stake · ':''}${!row.aliveLines?'Out':row.bankedLines===row.aliveLines?'Settled':row.needMore?'Needs '+row.needMore+' more '+(row.needMore===1?'leg':'legs')+' · '+row.canDrop+' spare':'Some lines already paid'}</small></div>`;
      }).join('')}<p>Estimated gross returns include stake.${done?'':' If held excludes lines with unstarted games.'}</p></section>`;
  }


  let help=false,showSlipNote=false;
  function bind(m) {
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
    const tests={
      all:()=>true,
      picks:r=>r.stuLegs.length+r.bruLegs.length>0,
      swings:r=>scenarios(m,r).some(swingRow),
      split:r=>r.stuLegs.length && r.bruLegs.length && canPay(r.stuLegs[0])!==canPay(r.bruLegs[0]),
      misses:r=>[...r.stuLegs,...r.bruLegs].some(x=>state(x)==='lost')
    };
    const labels={all:'All',picks:'Our picks',swings:football?'Goal swings':'Score swings',split:'Split',misses:'Losses'};
    const tips={all:'All games',picks:'Games with a selection',swings:'The next score could change a leg or return',split:'One pick on track and one behind',misses:'Games with a lost leg'};
    const cards=[...root.querySelectorAll('[data-g]')].filter(el=>byKey.has(el.dataset.g));
    const grid=root.querySelector('.live-grid,.fin-tbl');
    if (!grid || root.querySelector('.pre-tbl') || !cards.length || !rows.some(tests.picks)) return;
    const nav=document.createElement('nav');
    nav.className='ticket-filters';
    nav.setAttribute('aria-label','Filter games by ticket impact');
    const available=Object.keys(tests).filter(k=>rows.some(tests[k]));
    if(!available.includes(selected)) selected='all';
    nav.innerHTML=available.map(k=>`<button type="button" title="${tips[k]}" data-filter="${k}">${labels[k]} <b>${rows.filter(tests[k]).length}</b></button>`).join('');
    root.querySelector('.ticket-help').before(nav);
    for(const card of cards) {
      if(card.matches('.gcard')) card.insertAdjacentHTML('beforeend',impact(m,byKey.get(card.dataset.g)));
      card.tabIndex=0;
      card.setAttribute('role','button');
      card.onkeydown=e=>{if(e.target===card && ['Enter',' '].includes(e.key)){e.preventDefault();card.click()}};
    }
    function apply() {
      for (const el of nav.children) el.setAttribute('aria-pressed',String(el.dataset.filter===selected));
      for (const el of cards) el.hidden=!tests[selected](byKey.get(el.dataset.g));
      for(const el of root.querySelectorAll('.live-grid,.mini-grid,.fin-tbl')) {
        const n=el.querySelectorAll('[data-g]:not([hidden])').length;
        el.hidden=!n;
        const title=el.matches('.live-grid')?root.querySelector('.live-heading'):el.previousElementSibling;
        if(title && title.matches('.sec-h')) {
          title.hidden=!n && !el.matches('.live-grid');
          title.classList.toggle('filtered',selected!=='all');
          title.dataset.visible=el.matches('.live-grid')?'Live · '+n:n+' games shown';
        }
      }
    }
    nav.onclick=e=>{const button=e.target.closest('button');if(button){selected=button.dataset.filter;apply()}};
    apply();
  }
  return { summary, breakdown, slip, bind, finalNote, state, pick, legGroups, names, mapper };
}
