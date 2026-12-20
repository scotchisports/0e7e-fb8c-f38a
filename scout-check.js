// Debrief: does Scout's estimated chance come true? Reads the ledger that the data
// refresh keeps on the nfl-data branch (see nfl/ledger.cjs).
function scoutRecord(picks){
  const graded=picks.filter(e=>['won','lost','push'].includes(e.result));
  const decided=graded.filter(e=>e.result!=='push');
  const sum=(list,f)=>list.reduce((s,e)=>s+f(e),0);
  const profit=e=>e.result==='won'?e.odds-1:e.result==='lost'?-1:0;
  const tally=list=>{
    const d=list.filter(e=>e.result!=='push');
    const wins=d.filter(e=>e.result==='won').length;
    return {n:list.length,decided:d.length,wins,losses:d.length-wins,expected:sum(d,e=>e.p),
      spread:Math.sqrt(sum(d,e=>e.p*(1-e.p))),profit:sum(list,profit)};
  };
  const buckets=[[0,.2],[.2,.4],[.4,.6],[.6,.8],[.8,1.01]].map(([lo,hi])=>{
    const list=decided.filter(e=>e.p>=lo && e.p<hi);
    return {lo,hi,n:list.length,avg:list.length?sum(list,e=>e.p)/list.length:null,
      hit:list.length?list.filter(e=>e.result==='won').length/list.length:null};
  });
  return {all:tally(graded),picks:tally(graded.filter(e=>e.pick)),buckets,
    byMarket:[0,1,2].map(col=>tally(graded.filter(e=>e.col===col))),
    byHeat:[0,1,2,3,4,-1].map(t=>tally(graded.filter(e=>e.col===2 && e.heat===t))),
    weeks:[...new Set(graded.map(e=>e.week))].sort((a,b)=>a-b),
    games:new Set(graded.map(e=>e.event)).size,
    open:picks.filter(e=>!e.result).length,voids:picks.filter(e=>e.result==='void').length};
}

function createScoutCheck({esc,redraw}){
  const url='https://raw.githubusercontent.com/scotchisports/0e7e-fb8c-f38a/nfl-data/ledger.json';
  let ledger=null, state='idle';
  async function load(){
    state='loading';
    try{
      const res=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(9000)});
      const d=res.ok?await res.json():null;
      if(!Array.isArray(d?.picks))throw new Error('No ledger');
      ledger=d;state='ready';
    }catch(e){state='failed'}
    redraw();
  }
  const pct=n=>Math.round(n*100)+'%';
  const money=n=>(n<-.004?'−':n>.004?'+':'')+'£'+Math.abs(n).toFixed(2);
  const markets=['ML / Spread','Over/Under','Player'];
  function verdict(t){
    const gap=t.wins-t.expected, z=t.spread?gap/t.spread:0;
    const line=`Scout expected ${t.expected.toFixed(1)} winners from ${t.decided} settled selections, and ${t.wins} came in.`;
    if(t.decided<150)return {tone:'warn',text:line+` Too early to judge: at this sample, luck alone moves the result by about ±${Math.round(2*t.spread)} winners. It takes a few hundred before a gap means much.`};
    if(Math.abs(z)<=2)return {tone:'ok',text:line+' That’s within normal luck, so Scout’s chances are holding up.'};
    return {tone:'bad',text:line+(gap<0?' That’s more than luck explains: Scout is too optimistic. Trust its edges less.':' That’s more than luck explains: Scout is too cautious, which is the better way to be wrong.')};
  }
  function splitTable(title,rows){
    const body=rows.filter(r=>r.t.n).map(r=>`<tr><td>${r.label}</td><td>${r.t.decided}</td>
      <td>${r.t.expected.toFixed(1)}</td><td>${r.t.wins}</td><td class="${r.t.profit>=0?'positive':'negative'}">${money(r.t.profit)}</td></tr>`).join('');
    return `<div><h4>${title}</h4><table><thead><tr><th></th><th>Settled</th><th>Expected wins</th><th>Actual</th><th>£1 each</th></tr></thead>
      <tbody>${body||'<tr><td colspan="5">Nothing settled yet</td></tr>'}</tbody></table></div>`;
  }
  function body(){
    if(state==='idle')load();
    if(state!=='ready')return `<p class="sc-check-note">${state==='failed'?'Scout’s record isn’t available yet. It starts filling in after the next data refresh.':'Loading Scout’s record…'}</p>`;
    const r=scoutRecord(ledger.picks), a=r.all, p=r.picks;
    if(!a.decided)return `<p class="sc-check-note">No settled selections yet. ${r.open} are waiting for their games to finish.</p>`;
    const v=verdict(a);
    const calib=r.buckets.filter(b=>b.n).map(b=>`<div class="sc-calib-row">
      <span>${Math.round(b.lo*100)}–${Math.min(100,Math.round(b.hi*100))}%</span>
      <span class="sc-calib-track" title="Scout said ${pct(b.avg)} on average · ${pct(b.hit)} won"><i style="width:${(b.hit*100).toFixed(1)}%"></i><b style="left:${(b.avg*100).toFixed(1)}%"></b></span>
      <span>${pct(b.hit)} won · ${b.n}</span></div>`).join('');
    const heatNames=[...SCOUT_HEAT.map(h=>h[0]),'No chilli'];
    return `<div class="sc-check-stats">
        <div><small>Graded</small><b>${a.n}</b><span>${r.games} games · Week ${r.weeks.join(', ')}</span></div>
        <div><small>Expected vs actual</small><b>${a.expected.toFixed(1)} → ${a.wins}</b><span>winners</span></div>
        <div><small>+2% picks</small><b>${p.wins}–${p.losses}</b><span>${p.n?money(p.profit)+' at £1 each':'None settled yet'}</span></div>
        <div><small>Everything at £1</small><b class="${a.profit>=0?'positive':'negative'}">${money(a.profit)}</b><span>${a.n?((a.profit/a.n)*100).toFixed(1).replace('-','−')+'% return':''}</span></div>
      </div>
      <p class="sc-check-verdict ${v.tone}">${esc(v.text)}</p>
      <div class="sc-calib"><h4>Said vs happened</h4>${calib}
        <div class="sc-calib-key"><span><i></i>How often they won</span><span><b></b>Scout’s average chance</span></div></div>
      <div class="sc-check-split">
        ${splitTable('By market',r.byMarket.map((t,i)=>({label:markets[i],t})))}
        ${splitTable('Player bets by chilli · No chilli = long shots and QB TDs',r.byHeat.map((t,i)=>({label:heatNames[i],t})))}
      </div>
      <p class="sc-check-note">Every selection Scout rates is recorded at its last bet365 price before kick-off and graded from ESPN’s final box score. When the bar reaches the marker, Scout’s chances were right for that band. “£1 each” is the profit from £1 on every selection, which shows the bookmaker’s margin when most edges are negative.
        ${r.voids?r.voids+' player selections were void (no recorded stats). ':''}${r.open?r.open+' are still to be graded. ':''}The record leaves out weather and ESPN’s power index, and started in Week 15.</p>`;
  }
  function render(){
    const r=state==='ready'?scoutRecord(ledger.picks).all:null;
    return `<details class="rv-extra sc-check" data-keep="scout-check" open><summary>Is Scout right? <b>${r?r.decided+' settled':'Scout’s record'}</b></summary>${body()}</details>`;
  }
  return {render};
}
if(typeof module!=='undefined')module.exports={scoutRecord};
