// Display only. Pace never grades a leg or determines a ticket return.
function scoringPace(game){
  if(game?.state!=='in')return null;
  const points=game.teams[0].score+game.teams[1].score;
  if(!Number.isFinite(points))return null;
  const period=Number(game.period);
  const status=(text,reason)=>({points,text,reason});
  if(period>4)return status('OT','Regulation pace stops in overtime');
  const halftime=/halftime/i.test((game.detail||'')+' '+(game.name||''));
  const clock=/^(\d{1,2}):([0-5]\d)$/.exec(game.clock);
  const left=clock?Number(clock[1])*60+Number(clock[2]):NaN;
  if(!halftime && (!Number.isInteger(period) || period<1 || !Number.isFinite(left) || left>900))
    return status('No clock','Waiting for the game clock');
  const elapsed=halftime?1800:period*900-left;
  if(elapsed===3600)return status('End Q4','End of regulation');
  if(elapsed<300)return status('Early','Pace starts after 5 minutes of play');
  const perQuarter=points*900/elapsed;
  return {points,elapsed,perQuarter,projection:perQuarter*4};
}

function totalPace(pace,leg){
  if(!pace || leg?.type!=='total' || leg.props?.length ||
     !['over','under'].includes(leg.side) || !Number.isFinite(leg.line) || leg.line<=0)return null;
  const {points,elapsed,perQuarter,projection}=pace;
  const line=leg.line,over=leg.side==='over';
  const base={line,gap:null,tone:'pre',detail:points+' total points'};
  if(points>line)return {...base,text:over?'Won':'Lost',tone:over?'win':'lose'};
  if(points===line && !over)return {...base,text:'At line',tone:'level',
    detail:points+' total. A push is the best possible result. Any further score loses the under.'};

  const more=over?Math.floor(line)+1-points:Math.ceil(line)-1-points;
  const target=over?'Need '+more+' more':'Allow at most '+more+' more';
  if(pace.reason)return {...base,text:pace.text,detail:points+' total. '+target+'. '+pace.reason+'.'};

  // The bar measures points above/below the line's pace at this instant.
  // Using the projected gap instead would exaggerate early touchdowns.
  const gap=(points-line*elapsed/3600)*(over?1:-1);
  const even=Math.abs(projection-line)<0.05;
  const remaining=3600-elapsed;
  const time=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
  const rate=remaining>=900?' ('+(more*900/remaining).toFixed(1)+' pts/qtr)':'';
  return {...base,gap:even?0:gap,
    text:even?'Level':gap>0?'On pace':'Off pace',
    tone:even?'level':gap>0?'win':'lose',
    detail:points+' total at '+perQuarter.toFixed(1)+' pts/qtr combined. '+
      projection.toFixed(1)+' points over 60 minutes at this rate. '+
      target+' in the remaining '+time+' of regulation'+rate+'.'};
}
