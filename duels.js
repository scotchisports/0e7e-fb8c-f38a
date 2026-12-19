// Score direction and settlement are different. A touchdown can help an over
// while the under is still ahead. Only opposite picks get the head-to-head tag.
function scoreDuel(game,stuLegs,bruLegs){
  // A separate player market on the same game never changes the total/spread matchup.
  const sides=[stuLegs,bruLegs].map(xs=>xs.filter(x=>x.leg.type!=='prop'));
  if(sides.some(legs=>!legs.length))return null;
  const direction=p=>p.type==='ml' || p.type==='spread';
  const parts=sides.map(items=>items.flatMap(({leg})=>leg.parts || [leg]));
  const opposite=(a,b)=>a.type==='total' && b.type==='total' && a.side!==b.side ||
    direction(a) && direction(b) && a.team!==b.team;
  const direct=parts[0].some(a=>parts[1].some(b=>opposite(a,b)));
  // Builders and multiple selections can pull in different directions.
  // Identify opposing parts, but never predict a swing for the whole leg.
  const simple=sides.every(xs=>xs.length===1 && !xs[0].leg.props?.length &&
    (xs[0].leg.type==='total' || direction(xs[0].leg)));
  if(!simple)return direct?{direct,moves:[]}:null;
  const [a,b]=sides.map(xs=>xs[0]);
  const settled=a.settled || b.settled || game.state==='post';
  const moves=[];
  const helps=(leg,team)=>leg.type==='total'?leg.side==='over':leg.team===team;
  if(!settled){
    for(const team of game.teams){
      const up=helps(a.leg,team.ab);
      if(up!==helps(b.leg,team.ab))moves.push({team:team.ab,up:up?0:1});
    }
    if(moves.length===2 && moves[0].up===moves[1].up){
      moves[0].team=null;
      moves.pop();
    }
  }
  if(!direct && !moves.length)return null;
  const result={direct,moves};
  if(!direct)return result;
  if(a.settled && b.settled){
    result.outcome=[a.settled,b.settled];
  }
  if(a.leg.type==='total' && b.leg.type==='total' && a.leg.line===b.leg.line &&
    !Number.isInteger(a.leg.line)){
    const target=Math.ceil(a.leg.line);
    const points=game.teams.reduce((sum,t)=>sum+Number(t.score),0);
    result.total={over:a.leg.side==='over'?0:1,target,points};
  }
  return result;
}

function duelView(esc){
  const symbol='<svg class="duel-icon" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6h15m-4-4 4 4-4 4M18 14H3m4-4-4 4 4 4"/></svg>';
  const badge=()=>'<strong class="duel-tag" aria-label="Head-to-head">'+symbol+'H2H</strong>';
  function describe(r,m,place){
    const d=r.duel;
    if(!d || (!d.direct && (place==='mini'||place==='final')))return '';
    const names=[esc(m.stu.name),esc(m.bruce.name)];
    const mini=place==='mini', popup=place==='popup';
    const title=d.direct?(popup?'<strong class="duel-title">'+symbol+'Head-to-head</strong>':badge()):'';
    let text='';
    if(d.outcome){
      const [s,b]=d.outcome;
      const winner=d.outcome.indexOf('win');
      const outcome=s===b ? ({win:'Both won',lose:'Both lost',level:'Both pushed'})[s] :
        winner>=0?names[winner]+' won':names[d.outcome.indexOf('level')]+' pushed';
      text='<span class="duel-result">'+outcome+'</span>';
    }else{
      text=d.moves.map(({team,up})=>{
        if(mini && team)return '';
        const label=team?'If '+esc(team)+' scores':'Any score';
        return '<span class="duel-move"><span class="duel-trigger">'+label+'</span>'+
          '<span><b class="duel-up" aria-label="helps">↑</b> '+names[up]+'</span>'+
          '<span><b class="duel-down" aria-label="hurts">↓</b> '+names[1-up]+'</span></span>';
      }).join('');
    }
    let note='';
    if(d.total && (popup || place==='live')){
      const {points,target,over}=d.total;
      if(r.game.state==='pre')note=names[1-over]+' needs '+(target-1)+' or fewer. '+names[over]+' needs '+target+' or more.';
      else if(d.outcome)note=points+' total points';
      else note=points+' total · '+(target-points)+' more for '+names[over]+' to win this leg';
    }
    if(!title&&!text)return '';
    return '<div class="duel-line duel-'+place+(d.direct?' direct':'')+'">'+title+text+
      (note?'<span class="duel-note">'+note+'</span>':'')+'</div>';
  }
  return {describe,symbol};
}
