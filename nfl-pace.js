// Display only. Pace never grades a leg or determines a ticket return.
function scoringPace(game){
  if(game?.state!=='in')return null;
  const points=game.teams[0].score+game.teams[1].score;
  if(!Number.isFinite(points))return null;
  const period=Number(game.period);
  const status=(text,reason,extra)=>({points,text,reason,...extra});
  if(period>4)return status('OT','Regulation pace stops in overtime');
  const halftime=/halftime/i.test((game.detail||'')+' '+(game.name||''));
  const clock=/^(\d{1,2}):([0-5]\d)$/.exec(game.clock);
  const left=clock?Number(clock[1])*60+Number(clock[2]):NaN;
  if(!halftime && (!Number.isInteger(period) || period<1 || !Number.isFinite(left) || left>900))
    return status('No clock','Waiting for the game clock');
  const elapsed=halftime?1800:period*900-left;
  if(elapsed===3600)return status('End Q4','End of regulation');
  // A rate from the first few minutes is noise, but the chance a total lands is still
  // meaningful because it leans on the line for the time left.
  if(elapsed<300)return status('Early','Pace starts after 5 minutes of play',{elapsed});
  const perQuarter=points*900/elapsed;
  return {points,elapsed,perQuarter,projection:perQuarter*4};
}

// NFL final totals land about 13.5 points either side of the closing line (one standard
// deviation). The spread of points still to come shrinks with the square root of time left.
const TOTAL_SD=13.5;
function normalCdf(z){
  // Abramowitz and Stegun 7.1.26, accurate to about 1e-7.
  const t=1/(1+0.3275911*Math.abs(z)/Math.SQRT2);
  const erf=1-t*(0.254829592+t*(-0.284496736+t*(1.421413741+t*(-1.453152027+t*1.061405429))))*
    Math.exp(-z*z/2);
  return z>=0?(1+erf)/2:(1-erf)/2;
}
// Chance the total lands if the rest of regulation scores at the line's own rate.
// "more" is the fewest extra points an over needs, or the most an under can allow.
function landChance(over,more,line,elapsed){
  const share=(3600-elapsed)/3600;
  const mean=line*share,sd=TOTAL_SD*Math.sqrt(share);
  return over?1-normalCdf((more-0.5-mean)/sd):normalCdf((more+0.5-mean)/sd);
}
// Bands shared by the game cards and the ticket summary.
const TRACK_BANDS=[
  [0.85,'Cruising','win'],
  [0.65,'On track','win'],
  [0.35,'In the balance','level'],
  [0,'Off track','lose']
];
function trackBand(chance){
  const [,text,tone]=TRACK_BANDS.find(([min])=>chance>=min);
  return {text,tone,sure:chance>=TRACK_BANDS[0][0]};
}

function totalPace(pace,leg){
  if(!pace || leg?.type!=='total' || leg.props?.length ||
     !['over','under'].includes(leg.side) || !Number.isFinite(leg.line) || leg.line<=0)return null;
  const {points,elapsed,perQuarter,projection}=pace;
  const line=leg.line,over=leg.side==='over';
  const base={line,gap:null,chance:null,tone:'pre',detail:points+' total points'};
  if(points>line)return {...base,text:over?'Won':'Lost',tone:over?'win':'lose',chance:over?1:0};
  if(points===line && !over)return {...base,text:'At line',tone:'level',
    detail:points+' total. A push is the best possible result. Any further score loses the under.'};

  const more=over?Math.floor(line)+1-points:Math.ceil(line)-1-points;
  const target=over?'Need '+more+' more':'Allow at most '+more+' more';
  if(!Number.isFinite(elapsed))return {...base,text:pace.text,detail:points+' total. '+target+'. '+pace.reason+'.'};

  const chance=landChance(over,more,line,elapsed);
  const band=trackBand(chance);
  const pct=Math.round(chance*100);
  // The bar measures points above/below the line's pace at this instant.
  // Using the projected gap instead would exaggerate early touchdowns.
  const gap=(points-line*elapsed/3600)*(over?1:-1);
  const remaining=3600-elapsed;
  const time=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
  const rate=remaining>=900?' ('+(more*900/remaining).toFixed(1)+' pts/qtr)':'';
  const sofar=pace.reason?points+' total. '+pace.reason+'.':
    points+' total at '+perQuarter.toFixed(1)+' pts/qtr combined. '+
    projection.toFixed(1)+' points over 60 minutes at this rate.';
  return {...base,gap:Math.abs(gap)<0.05?0:gap,chance,pct,sure:band.sure,
    text:band.text,tone:band.tone,
    detail:sofar+' '+target+' in the remaining '+time+' of regulation'+rate+'. '+
      'About '+pct+'% to land if the rest of the game scores at the line’s rate.'};
}
