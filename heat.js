// The heat setting picks how big a price the full acca chases and how the fixed
// budget is split between the full acca and all doubles. Mild keeps the likeliest
// leg in each game; hotter tiers swap in bigger prices until the acca reaches the aim.
// Columns: name, % of budget on the full acca, colour, aimed acca odds (0 = no aim).
const SCOUT_HEAT=[
  ['Mild',90,'#6abd68',0],['Medium',90,'#b8cc3a',300],['Hot',95,'#ffaf35',1000],
  ['Extra hot',100,'#ff713d',3000],['Super extra hot',100,'#ee4055',10000]
];

// Upgrade one game at a time, always taking the move that adds the most price
// for the least lost chance, until the combined odds reach the aim.
// games: [{base:{leg,p},options:[{leg,p}]}], one entry per game.
function heatLegs(games,aim){
  const picks=games.map(g=>({options:g.options,cur:g.base}));
  let odds=picks.reduce((v,x)=>v*x.cur.leg.odds,1);
  while(aim && odds<aim){
    let best=null;
    const need=Math.log(aim/odds);
    for(const x of picks)for(const o of x.options){
      if(!(o.leg.odds>x.cur.leg.odds) || !(o.p>0))continue;
      const gain=Math.min(Math.log(o.leg.odds/x.cur.leg.odds),need);
      const cost=Math.max(Math.log(x.cur.p/o.p),1e-6);
      const score=gain/cost;
      if(!best || score>best.score)best={x,o,score};
    }
    if(!best)break;
    odds*=best.o.leg.odds/best.x.cur.leg.odds;
    best.x.cur=best.o;
  }
  return picks.map(x=>x.cur.leg);
}

function heatPlan(legs,budget,percent){
  const cents=Math.round(budget*100),n=legs.length;
  if(!Number.isSafeInteger(cents)||cents<=0||!Number.isFinite(percent)||percent<0||percent>100||
     !n||legs.some(l=>!(l.odds>1)||!Number.isFinite(l.odds))||new Set(legs.map(l=>l.gameId)).size!==n)return null;
  const odds=legs.reduce((v,l)=>v*l.odds,1);
  const full=n<3?cents:Math.round(cents*percent/100),rest=cents-full;
  const count=n<3||percent>=100?0:n*(n-1)/2;
  if(!full || count && rest<count)return {tooSmall:true,count};
  const unit=count?Math.floor(rest/count):0;
  const lost=Array(n).fill(0);
  let pairs=0,k=0;
  if(count)for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const size=unit+(k++<rest%count?1:0);
    const back=Math.round(size*legs[i].odds*legs[j].odds+1e-8);
    lost[i]+=back;lost[j]+=back;pairs+=back;
  }
  const all=Math.round(full*odds+1e-8)+pairs;
  if(!Number.isSafeInteger(all))return null;
  return {cents,full,rest,odds,count,unit,extra:count?rest%count:0,all,
    low:pairs-Math.max(...lost),high:pairs-Math.min(...lost)};
}

const heatAim=i=>SCOUT_HEAT[i][3]?'Aim '+SCOUT_HEAT[i][3].toLocaleString('en-GB')+'x':'Favourites';

function createHeatControls({gbp,esc,time}){
  const pepper=`<svg viewBox="0 0 28 28" width="24" height="24" aria-hidden="true">
    <path fill="currentColor" d="M16 7c3 0 6 3 7 5 2 7-8 15-21 12-1-.3-1-1.2.1-1.5C12 19 9.3 7.7 16 7Z"/>
    <path d="M17 6c4 1 6 3 7 6 2-1 1-5-1-6 0-2 2-3 3-3 1.4-.3.9-2-1-2-2.2.3-4 2-4.6 4C19 4.5 17 5 17 6Z" fill="#82b673"/>
    <path d="M16 10c-2 1-2 4-4 7" stroke="white" opacity=".65" fill="none" stroke-linecap="round" stroke-width="2"/>
  </svg>`;
  function controls({budget,heat,book,slate,num,preview,skip,mode}){
    const quotes=slate.filter(g=>g.quoteTime);
    const at=quotes.length?time(Math.min(...quotes.map(g=>Date.parse(g.quoteTime))))+' UK':'Unavailable';
    const max=Math.max(2,slate.length);
    return `<div class="heat-config">
      <div class="heat-inputs"><label><small>Budget</small><span class="heat-money">£<input aria-label="Budget in pounds" id="heat-budget" type="number" inputmode="decimal" min="0.01" step="0.01" required value="${budget}"></span></label>
      <div><small>Acca legs</small><div class="heat-step">
        <button aria-label="Fewer legs" data-step-legs="-1" ${num<=2?'disabled':''}>−</button>
        <output id="heat-count">${num}</output><button aria-label="More legs" data-step-legs="1" ${num>=max?'disabled':''}>+</button>
      </div></div></div>
      <div class="sc-presets">${(mode==='value'?[2,3,4,5]:[5,10,12,13]).map(size=>`<button data-draft="${size}" aria-pressed="${num===size}" ${size>max?'disabled':''}>${size}-fold</button>`).join('')}</div>
      <div class="wk-title"><small>${mode==='value'?'Budget split':'Acca heat'}</small><b style="color:${SCOUT_HEAT[heat][2]}">${mode==='value'?'Value first':heatAim(heat)} · ${SCOUT_HEAT[heat][1]}% on acca</b></div>
      <div class="heat-scale" role="group" aria-label="Budget share on the full acca">
        ${SCOUT_HEAT.map(([name,pct,colour],i)=>`<button style="--pepper:${colour}" data-heat="${i}" aria-label="${name}: ${mode==='value'?'value first':heatAim(i)}, ${pct}% on full acca" aria-pressed="${heat===i}">${pepper}${name}</button>`).join('')}
      </div>
      <div class="heat-source"><select id="heat-book" aria-label="Odds source"><option value="bet365" ${book==='bet365'?'selected':''}>bet365 · Covers</option><option value="espn" ${book==='espn'?'selected':''}>ESPN feed</option></select>
        <select aria-label="Preview method" id="stack-method"><option value="value" ${mode==='value'?'selected':''}>Acca value</option><option value="ml" ${mode==='ml'?'selected':''}>ESPN win %</option><option value="tot" ${mode==='tot'?'selected':''}>Model totals</option></select>
      </div>
      <div class="heat-time">${book==='bet365'?'Covers · '+esc(at):'ESPN · Match prices'}</div>
      <div class="sc-title sc-settings"><label><input type="checkbox" id="no-qb" ${skip?'checked':''}> Skip QB flags</label>
      <button class="rv-btn" id="heat-build">${preview==null?'Preview '+num+' legs':'Rebuild preview'}</button></div>
    </div>`;
  }
  function chart(legs,budget,heat,closed,valueMode=false){
    const [,pct,colour,aim]=SCOUT_HEAT[heat],n=legs.length;
    if(!Number.isFinite(budget)||budget<=0)return '<div class="sc-warn">Enter a positive amount in pounds and pence.</div>';
    if(closed==='short' && valueMode)return '<div class="sc-warn">Too few qualifying games. Choose a smaller fold or wait for fresh prices.</div>';
    if(closed==='short')return '<div class="sc-warn">Too few eligible games. Reduce the leg count or check the filters.</div>';
    const p=heatPlan(legs,budget,pct);
    if(!n){
      const amount=Math.round(Math.round(100*budget)*pct/100);
      return `<div class="heat-break"><span>Full acca <b>${gbp(amount/100)}</b></span><span>Doubles <b>${gbp(budget-amount/100)}</b></span></div>`;
    }
    if(!p || closed)return '<div class="sc-warn">Estimate unavailable. Check fixtures and prices.</div>';
    if(p.tooSmall)return `<div class="sc-warn">Too few pennies for this split across ${p.count} doubles.</div>`;
    const cash=c=>gbp(c/100);
    return `<div class="heat-result" style="--pepper:${colour}">
      <div class="heat-bar" style="--portion:${100*p.full/p.cents}%"></div>
      <div class="heat-break"><span>${n===1?'Single':n+'-fold'} <b>${cash(p.full)}</b></span>${p.count?`<span>${p.count} doubles <b>${cash(p.rest)}</b></span>`:`<span>${n<3?'Doubles start at 3 legs':'No doubles'}</span>`}</div>
      <div class="heat-scenario"><span>Acca odds</span><b>${p.odds<100?p.odds.toFixed(1):Math.round(p.odds).toLocaleString('en-GB')}x</b></div>
      ${!valueMode && aim && p.odds<aim*0.8?`<div class="sc-warn">Short of the ${aim.toLocaleString('en-GB')}x aim. Add legs or preview again.</div>`:''}
      <div class="heat-scenario"><span>All ${n} win <small>Est. back</small></span><b>${cash(p.all)}</b></div>
      <div class="heat-scenario"><span>One misses</span><b>${cash(p.low)}${p.low!==p.high?' – '+cash(p.high):''}</b></div>
      <div class="heat-note">${!p.count?'One miss loses everything.':p.high<p.cents?'One miss leaves a loss.':p.low<p.cents?'One miss can leave a loss.':'More misses can still lose the stake.'} Full stake at risk.</div>
    </div>`;
  }
  return {controls,chart,pepper};
}
