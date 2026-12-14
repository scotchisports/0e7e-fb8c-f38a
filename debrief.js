// Reprice saved selections in slip order. Each round robin uses at most
// one selection from each fixture, including weeks with alternative markets.
function ticketPricing(player,row) {
  const items = row.bet.only ? row.bet.only.map(i => player.legItems[i]) : player.legItems;
  if (!items.length || items.some(x => !x || !(x.leg.odds >= 1))) return null;
  const byGame = new Map();
  for (const item of items) {
    const key = item.leg.gameKey;
    if (!byGame.has(key)) byGame.set(key, []);
    byGame.get(key).push(item);
  }
  const games = [...byGame.values()];
  const n = games.length, pennies = Math.round(row.staked * 100);
  if (n < 2 || !pennies || row.bet.stakeUnknown) return null;

  function linesFor(groups, k) {
    const lines = [];
    function add(from, left, line) {
      if (!left) { lines.push(line); return; }
      for (let i=from; i<=groups.length-left; i++)
        for (const pick of groups[i]) add(i+1,left-1,[...line,pick]);
    }
    add(0,k,[]);
    return lines;
  }
  function price(lines, stake) {
    if (!lines.length || stake < lines.length) return null;
    const stats = {money:0, open:0, paid:0, count:lines.length};
    // Split whole pennies evenly. Spare pennies go to earlier combinations.
    const unit=Math.floor(stake/lines.length), extra=stake%lines.length;
    lines.forEach((line,i) => {
      if (line.some(x => x.settled==='lose')) return;
      if (line.some(x => !x.settled)) { stats.open++; return; }
      const odds=line.reduce((v,x) => v*(x.settled==='level'?1:(x.leg.priceOdds || x.leg.odds)),1);
      stats.paid++;
      stats.money+=Math.round((unit+(i<extra?1:0))*odds+1e-8);
    });
    return stats;
  }
  return {price,linesFor,n,games,pennies};
}

function replayAcca(player,row,custom) {
  const pricing=ticketPricing(player,row);
  if(!pricing)return null;
  const {price,linesFor,n,games,pennies}=pricing;
  const original={label:row.bet.type, money:Math.round(row.banked*100), count:row.totalLines, paid:row.wonLines,
    open:Math.max(0,row.aliveLines-row.wonLines), actual:true};
  const rows=[original];
  for (const parts of [2,3]) {
    if (parts>=n) continue;
    let start=0;
    const blocks=Array.from({length:parts},(_,i)=>{
      const size=Math.floor(n/parts)+(i<n%parts?1:0);
      const block=games.slice(start,start+size);
      start+=size;
      return block;
    });
    const priced=price(blocks.flatMap(block=>linesFor(block,block.length)),pennies);
    if (priced) rows.push({label:blocks.map(x=>x.length).join(' + ')+' legs',...priced});
  }
  const whole=price(linesFor(games,n),Math.ceil(pennies/2));
  const pairs=price(linesFor(games,2),Math.floor(pennies/2));
  if (whole && pairs && n>2) rows.push({label:n+'-fold + doubles',split:true,
    ...Object.fromEntries(['money','open','paid','count'].map(k=>[k,whole[k]+pairs[k]]))});
  const sizes = [1];
  for (const group of games) {
    for (let k=sizes.length;k>0;k--) sizes[k]=(sizes[k]||0)+sizes[k-1]*group.length;
  }
  const options = sizes.map((count,k)=>({k,count,label:['','Singles','Doubles','Trebles'][k] || k+'-folds'}))
    .filter(x=>x.k && x.k<n && x.count<=pennies);
  const chosen=options.find(x=>x.k===custom) || options.find(x=>x.k===2) || options[0];
  if (chosen) {
    const same=chosen.k===row.bet.folds && chosen.count===row.totalLines;
    const value=same?{money:original.money,open:original.open,paid:original.paid}:price(linesFor(games,chosen.k),pennies);
    rows.push({...chosen,options,...value});
  }
  const singles=price(linesFor(games,1),pennies);
  if (singles && chosen?.k!==1) rows.push({label:'Singles',...singles});
  return {rows,original,pennies,n};
}

// The weekly replay reallocates only accas built from the same selections.
// Singles and slips with other selections retain their recorded returns.
function weeklyReplay(player,percent=50) {
  const rows=player.betItems;
  const stake=Math.round(100*player.staked), back=Math.round(100*player.returned);
  const pending=rows.filter(r=>r.aliveLines>r.wonLines);
  const top=rows.filter(r=>r.banked>0).sort((a,b)=>b.banked-a.banked)[0];
  const state={stake,back,pending,top,unknown:player.hasUnknownStake || rows.some(r=>r.stakeUnknown),alternatives:[]};
  if(state.unknown || !stake || pending.length)return state;
  const source=rows.filter(r=>r.staked && r.bet.folds>=3).sort((a,b)=>b.bet.folds-a.bet.folds)[0];
  if(!source)return state;
  const ids=row=>[...(row.bet.only || player.legItems.map((_,i)=>i))].sort((a,b)=>a-b).join(',');
  const key=ids(source);
  const pool=rows.filter(r=>r.bet.folds>=2 && ids(r)===key);
  const budget=pool.reduce((v,r)=>v+Math.round(100*r.staked),0);
  const keep=Math.round(100*rows.filter(r=>!pool.includes(r)).reduce((v,r)=>v+r.banked,0));
  const pricing=ticketPricing(player,source);
  if(!pricing || pricing.games.flat().some(x=>!['win','lose','level'].includes(x.settled)))return state;
  const {games,price,linesFor,n}=pricing;
  const fullStake=Math.round(budget*percent/100);
  const full=price(linesFor(games,n),fullStake);
  if(!full)return state;
  for(const [k,label] of [[2,'Doubles'],[3,'Trebles'],[4,'4-folds']]){
    if(k>=n)break;
    const small=price(linesFor(games,k),budget-fullStake);
    if(small)state.alternatives.push({label,back:full.money+small.money+keep});
  }
  return {...state,n,budget,fullStake,keep};
}


function createDebrief({perspective,esc,gbp,logoImg,legShort,redraw}) {
  const choices=new Map(), folds=new Map(), selected=new Map();
  const money=n=>gbp(Math.abs(n));
  const signed=n=>(n<-.004?'−':n>.004?'+':'')+money(n);
  const tone=n=>n<-.004?'negative':n>.004?'positive':'';
  const percentages=new Map();
  function cover(state) {
    const {stake,back,pending,unknown,top}=state;
    const pendingLabel=pending.length?pending.length+' open slip'+(pending.length===1?'':'s'):'';
    if(unknown || !stake)return `<div class="wk-cover"><small>${unknown?'Partial week · stake missing':'No stakes logged'}</small></div>`;
    const covered=back>=stake, scale=Math.max(stake*1.23,back);
    const title=covered?(pending.length?'Already covered':'Stake covered'):pending.length?'In progress':'Below stake';
    return `<div class="wk-cover">
      <div class="wk-title"><strong class="${covered?'positive':pending.length?'amber':'negative'}">${title}</strong>
        <span>${pendingLabel || (top?esc(top.bet.type)+' · '+money(top.banked)+' back':'No paid lines')}</span></div>
      <div class="wk-meter ${covered?'paid':''}" role="img" aria-label="${money(back/100)} returned against ${money(stake/100)} staked" style="--stake:${100*stake/scale}%;--fill:${100*back/scale}%"><i></i></div>
    </div>`;
  }
  function weekChart(state,key,p){
    const {stake,back,n,budget,fullStake,alternatives:alts}=state;
    if(!alts.length)return '';
    const pct=percentages.get(key)??50;
    const rows=[{label:'As placed',back},...alts];
    const scale=Math.max(stake*1.15,...rows.map(r=>r.back));
    const none=rows.every(r=>r.back<stake);
    return `<section class="week-replay">
      <div class="wk-title"><h3>${esc(p.name)} · Week replay</h3>
        <select data-week-share="${key}" aria-label="${esc(p.name)} full acca share">${[25,50,75].map(v=>`<option value="${v}" ${pct===v?'selected':''}>${v}% on ${n}-fold</option>`).join('')}</select></div>
      <div class="wk-row"><small>${money(stake/100)} stake</small><small>Break-even</small><small>Est. back</small><small>Week net</small></div>
      ${rows.map((r,i)=>`<div class="wk-row ${i===0?'actual':''}"><span>${i?'+ ':''}${r.label}</span>
        <div class="wk-meter ${r.back>=stake?'paid':''}" style="--fill:${100*r.back/scale}%;--stake:${100*stake/scale}%"><i></i></div>
        <span>${money(r.back/100)}</span><b class="${tone((r.back-stake)/100)}">${signed((r.back-stake)/100)}</b></div>`).join('')}
      <div class="wk-foot">${none?'<strong>No version covered the stake</strong>':rows.slice(1).every(r=>r.back<stake)?'<strong>Only the original covered</strong>':''}
        <span>${money(fullStake/100)} full acca · ${money((budget-fullStake)/100)} smaller folds${budget<stake?' · '+money((stake-budget)/100)+' unchanged':''}</span></div>
    </section>`;
  }

  function card(p,an) {
    const key=an.weeks[0].id+p.who, single=an.isSingle, net=p.returned-p.staked;
    const priced=p.staked>0;
    const state=single?weeklyReplay(an.weeks[0].players[p.who],percentages.get(key)):null;
    const chart=state?weekChart(state,key,p):'';
    const hit=p.won+p.lost ? Math.round(p.won*100/(p.won+p.lost)) : null;
    const total=p.legs.length || 1;
    const bands=[['win',p.won],['lose',p.lost],['push',p.push],['wait',p.open]];
    let offset=0;
    const arcs=bands.map(([status,count])=>{
      const len=count/total*100;
      const arc=count?`<circle class="arc-${status}" cx="50" cy="50" r="43" pathLength="100" stroke-dasharray="${Math.max(.15,len-(len===100?0:.8))} 100" stroke-dashoffset="${-offset}"/>`:'';
      offset+=len;return arc;
    }).join('');
    const netLabel=p.open?'Banked less stake':single?'Week net':'Net';
    const focus=selected.get(key), detail=single?p.legs[focus]:null;
    const strip=single ? `<div class="reel-teams">${p.legs.map((x,i)=>{
      const state=x.settled||'open', name=legShort(x.leg)+' · '+({win:'Won',lose:'Lost',level:'Push',open:'Open'})[state];
      return `<button data-review-leg="${key}" data-index="${i}" class="mark-${state}" aria-pressed="${i===focus}" title="${esc(name)}" aria-label="${esc(name)}">${logoImg({ab:x.leg.team},'reel-logo')}<span>${{win:'✓',lose:'×',level:'–',open:'…'}[state]}</span></button>`;
    }).join('')}</div>${detail?`<div class="reel-pick">${esc(legShort(detail.leg))} <strong>${detail.game?.state==='post'?esc(detail.game.teams.map(t=>t.ab+' '+t.score).join(' – ')):esc(detail.note || 'Open')}</strong></div>`:''}`:'';
    return `<article class="reel-player ${p.who}">
      <div class="reel-top"><div class="reel-result">
        <div class="reel-ring"><svg aria-hidden="true" viewBox="0 0 100 100">${arcs}</svg><strong>${hit==null?'—':hit+'%'}</strong><small>Hit rate</small></div>
        <div class="reel-id"><h2>${esc(p.name)}</h2><div class="reel-record"><strong class="positive">${p.won} won</strong><strong class="negative">${p.lost} lost</strong>${p.push?'<b>'+p.push+' push</b>':''}${p.open?'<b>'+p.open+' open</b>':''}</div></div>
        <div class="reel-net"><small>${netLabel}${p.unloggedWeeks.length?' · part':''}</small><strong class="${tone(net)}">${priced?signed(net):'—'}</strong></div>
      </div>
      <div class="reel-values"><span>Staked <b>${priced?money(p.staked):'—'}</b></span><span>Back <b>${priced?money(p.returned):'—'}</b></span><span>ROI <b class="${tone(net)}">${priced?(net>0?'+':'')+Math.round(net/p.staked*100)+'%':'—'}</b></span></div>
      ${state?cover(state):''}${strip}
      ${perspective.lesson(p.who,single?'week':'season')}${perspective.panel(p.who)}</div>
      ${chart}
      ${single?(chart?`<details class="wk-slip" data-keep="slip-${key}"><summary data-name="${esc(p.name)}">Individual slip replay</summary>${replay(an.weeks[0].players[p.who],key,p)}</details>`:replay(an.weeks[0].players[p.who],key,p)):history(an,p)}
    </article>`;
  }
  function history(an,p){
    const weeks=an.weeks.map(w=>({w,player:w.players[p.who]}));
    const max=Math.max(1,...weeks.map(({player:a})=>Math.abs(a.returned-a.staked)));
    return `<div class="reel-sim"><h3>${esc(p.name)} · Weekly net</h3>${weeks.map(({w,player:a})=>{
      const net=a.returned-a.staked;
      return `<button class="reel-week" data-scope="${esc(w.isCurrent?'current':w.id)}">
        ${esc(w.label)}${a.hasUnknownStake?' *':''}<span><i style="width:${Math.abs(net)/max*50}%;${net<0?'right':'left'}:50%;background:var(--${net<0?'lose':'win'})"></i></span>
        <b class="${tone(net)}">${a.staked?signed(net):'—'}</b></button>`;
    }).join('')}${p.unloggedWeeks.length?'<small>* Known stakes only</small>':''}</div>`;
  }
  function replay(pl,key,p) {
    const list=pl.betItems.filter(x=>x.staked && x.bet.folds>=2).sort((a,b)=>b.bet.folds-a.bet.folds);
    const bet=list.find(x=>x.bet.idx===choices.get(key))||list[0];
    const sim=bet && replayAcca(pl,bet,folds.get(key));
    if (!sim) return `<div class="reel-sim"><h3>${esc(p.name)} · Acca replay</h3><p>${list.length?'Missing odds':'No priced acca'}</p></div>`;
    const {rows,original,pennies}=sim;
    const max=Math.max(pennies,...rows.map(r=>r.money));
    const best=rows.reduce((a,b)=>b.money>a.money?b:a);
    const net=(best.money-pennies)/100;
    const outcome=p.open?'In progress':best.money===0?'No winning lines':(best.actual?'Original':best.label);
    const compare=!p.open && best.money>0;
    const select=`<select data-replay="${key}" aria-label="${esc(p.name)} slip">${list.map(x=>`<option value="${x.bet.idx}" ${x===bet?'selected':''}>${esc(x.bet.type)} · ${money(x.staked)}</option>`).join('')}</select>`;
    return `<section class="reel-sim">
      <div class="reel-head"><h3><span>${esc(p.name)} · </span>Acca replay</h3>${list.length>1?select:'<b>'+esc(original.label)+' · '+money(bet.staked)+'</b>'}</div>
      <div class="reel-line reel-headings"><small>Same stake</small><small>Won / lines</small><small>Back${p.open?' so far':''}</small><small>vs slip</small></div>
      ${rows.map(r=>{
        const delta=(r.money-original.money)/100;
        const label=r.options?`<select data-replay-size="${key}" aria-label="${esc(p.name)} alternative fold size">${r.options.map(o=>`<option value="${o.k}" ${r.k===o.k?'selected':''}>${esc(o.label)}</option>`).join('')}</select>`:esc(r.actual?'Original':r.label);
        return `<div class="reel-line ${r.actual?'original':''}">
          <span>${label}${r.split?'<small>50 / 50</small>':''}</span>
          <span class="reel-bar"><span>${r.paid} / ${r.count.toLocaleString('en-GB')}${r.open?' · '+r.open+' open':''}</span><i style="--fill:${100*r.money/max}%;--stake:${100*pennies/max}%" class="${r.money>=pennies?'covered':''}"></i></span>
          <strong>${money(r.money/100)}</strong><b class="${tone(delta)}">${r.actual?'—':delta?signed(delta):'£0.00'}</b>
        </div>`;
      }).join('')}
      <div class="reel-best"><span><small>${compare?'Highest shown':'Replay'}</small> ${esc(outcome)}</span>${compare?`<b class="${tone(net)}">${signed(net)} net</b>`:''}</div>
    </section>`;
  }
  function render(an) {
    perspective.prepare(an.seasonCtx.weeks,an.weeks[0]);
    return `<div class="reel-duo">${card(an.stu,an)}${card(an.bruce,an)}</div>
      ${an.isSingle?`<div class="reel-caption"><span><i></i> Stake marker · Estimated returns</span><details data-keep="method"><summary>How splits work</summary>
        Week replay pools accas with the same selections as the longest acca. The chosen share stays on the full acca. Each alternative spreads the rest over all smaller folds of that size. Other slips stay unchanged. The marker shows total stake. The individual replay changes one slip only. Groups split it equally. The 50 / 50 row puts half on the full acca and half on doubles. Fold rows cover every combination, one pick per game. Spare pennies go to the first lines. Pushes pay at 1.00. Only completed lines count. Replays exclude boosts and bookmaker minimums. Some prices and fold sizes are inferred.</details></div>`:''}`;
  }
  function bind(root) {
    perspective.bind(root);
    for (const el of root.querySelectorAll('[data-week-share]')) el.onchange=()=>{percentages.set(el.dataset.weekShare,Number(el.value)); redraw()};
    for (const el of root.querySelectorAll('[data-review-leg]')) el.onclick=()=>{
      const key=el.dataset.reviewLeg, i=Number(el.dataset.index);
      if (selected.get(key)===i) selected.delete(key); else selected.set(key,i);
      redraw();
    };
    for (const el of root.querySelectorAll('[data-replay]')) el.onchange=()=>{choices.set(el.dataset.replay,Number(el.value)); redraw()};
    for (const el of root.querySelectorAll('[data-replay-size]')) el.onchange=()=>{folds.set(el.dataset.replaySize,Number(el.value)); redraw()};
  }
  return {render,bind};
}
