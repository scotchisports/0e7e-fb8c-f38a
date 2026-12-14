// The heat setting moves a fixed budget between the full acca and all doubles.
// It never changes the picks, assigns a probability, or adds to the stake.
const SCOUT_HEAT=[
  ['Extra mild',10,'#6abd68'],['Mild',25,'#b8cc3a'],['Medium',50,'#ffaf35'],
  ['Hot',75,'#ff713d'],['Extra hot',90,'#ee4055']
];

function heatPlan(legs,budget,percent){
  const cents=Math.round(budget*100),n=legs.length;
  if(!Number.isSafeInteger(cents)||cents<=0||!Number.isFinite(percent)||percent<0||percent>100||
     !n||legs.some(l=>!(l.odds>1)||!Number.isFinite(l.odds))||new Set(legs.map(l=>l.gameId)).size!==n)return null;
  const odds=legs.reduce((v,l)=>v*l.odds,1);
  const full=n<3?cents:Math.round(cents*percent/100),rest=cents-full;
  const count=n<3?0:n*(n-1)/2;
  if(!full || rest<count)return {tooSmall:true,count};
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
      <div class="sc-presets">${[5,10,12,13].map(size=>`<button data-draft="${size}" aria-pressed="${num===size}" ${size>max?'disabled':''}>${size}-fold</button>`).join('')}</div>
      <div class="wk-title"><small>Acca heat</small><b style="color:${SCOUT_HEAT[heat][2]}">${SCOUT_HEAT[heat][1]}% on full acca</b></div>
      <div class="heat-scale" role="group" aria-label="Budget share on the full acca">
        ${SCOUT_HEAT.map(([name,pct,colour],i)=>`<button style="--pepper:${colour}" data-heat="${i}" aria-label="${name}, ${pct}% on full acca" aria-pressed="${heat===i}">${pepper}${name}</button>`).join('')}
      </div>
      <div class="heat-source"><select id="heat-book" aria-label="Odds source"><option value="bet365" ${book==='bet365'?'selected':''}>bet365</option><option value="espn" ${book==='espn'?'selected':''}>ESPN feed</option></select>
        <select aria-label="Preview method" id="stack-method"><option value="ml" ${mode==='ml'?'selected':''}>ESPN win %</option><option value="tot" ${mode==='tot'?'selected':''}>Model totals</option></select>
      </div>
      <div class="heat-time">${book==='bet365'?'Covers · '+esc(at):'ESPN · Match prices'}</div>
      <div class="sc-title sc-settings"><label><input type="checkbox" id="no-qb" ${skip?'checked':''}> Skip QB flags</label>
      <button class="rv-btn" id="heat-build">${preview==null?'Preview '+num+' legs':'Rebuild preview'}</button></div>
    </div>`;
  }
  function chart(legs,budget,heat,closed){
    const [,pct,colour]=SCOUT_HEAT[heat],n=legs.length;
    if(!Number.isFinite(budget)||budget<=0)return '<div class="sc-warn">Enter a positive amount in pounds and pence.</div>';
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
      <div class="heat-break"><span>${n===1?'Single':n+'-fold'} <b>${cash(p.full)}</b></span>${p.count?`<span>${p.count} doubles <b>${cash(p.rest)}</b></span>`:'<span>Heat starts at 3 legs</span>'}</div>
      <div class="heat-scenario"><span>All ${n} win <small>Est. back</small></span><b>${cash(p.all)}</b></div>
      <div class="heat-scenario"><span>One misses</span><b>${cash(p.low)}${p.low!==p.high?' – '+cash(p.high):''}</b></div>
      <div class="heat-note">${p.high<p.cents?'One miss leaves a loss.':p.low<p.cents?'One miss can leave a loss.':'More misses can still lose the stake.'} Full stake at risk.</div>
    </div>`;
  }
  return {controls,chart};
}
