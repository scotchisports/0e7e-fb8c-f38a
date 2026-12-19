// Kickoff weather for outdoor NFL games from Open-Meteo (no key needed).
// Domes and roofs (ESPN's venue flag or a known roofed stadium) are never fetched.
// Stadiums are placed by home team, so a neutral-site game falls back to ESPN's text.
const NFL_STADIUMS={
  ARI:[33.5276,-112.2626],ATL:[33.7554,-84.4008],BAL:[39.2780,-76.6227],BUF:[42.7738,-78.7870],
  CAR:[35.2258,-80.8528],CHI:[41.8623,-87.6167],CIN:[39.0955,-84.5161],CLE:[41.5061,-81.6995],
  DAL:[32.7473,-97.0945],DEN:[39.7439,-105.0201],DET:[42.3400,-83.0456],GB:[44.5013,-88.0622],
  HOU:[29.6847,-95.4107],IND:[39.7601,-86.1639],JAX:[30.3239,-81.6373],KC:[39.0489,-94.4839],
  LV:[36.0909,-115.1833],LAC:[33.9535,-118.3392],LAR:[33.9535,-118.3392],MIA:[25.9580,-80.2389],
  MIN:[44.9737,-93.2581],NE:[42.0909,-71.2643],NO:[29.9511,-90.0812],NYG:[40.8135,-74.0745],
  NYJ:[40.8135,-74.0745],PHI:[39.9008,-75.1675],PIT:[40.4468,-80.0158],SF:[37.4030,-121.9700],
  SEA:[47.5952,-122.3316],TB:[27.9759,-82.5033],TEN:[36.1665,-86.7713],WSH:[38.9077,-76.8645]
};
// Covered or retractable roofs: weather makes no difference.
const NFL_ROOFED=new Set(['ARI','ATL','DAL','DET','HOU','IND','LV','LAC','LAR','MIN','NO']);
const SNOW_CODES=new Set([71,73,75,77,85,86]);

// Worst three hours from kickoff: strongest wind, highest rain chance, temperature at kickoff.
function kickoffWeather(hourly,kickoff){
  const start=Math.floor(Date.parse(kickoff)/3600000)*3600000;
  const rows=[];
  hourly.time.forEach((t,i)=>{
    const at=Date.parse(t+'Z');
    if(at>=start && at<start+3*3600000)rows.push(i);
  });
  if(!rows.length)return null;
  const pick=key=>rows.map(i=>hourly[key][i]).filter(Number.isFinite);
  const max=key=>pick(key).length?Math.max(...pick(key)):null;
  const temp=hourly.temperature_2m[rows[0]];
  return {temp:Number.isFinite(temp)?Math.round(temp):null,wind:max('wind_speed_10m'),gust:max('wind_gusts_10m'),
    rain:max('precipitation_probability'),snow:rows.some(i=>SNOW_CODES.has(hourly.weather_code[i]))};
}

// 'bad' = likely to drag passing and totals, 'watch' = worth a look, 'ok' = no effect.
function weatherLevel(w){
  if(!w)return 'unknown';
  if(w.indoor)return 'dome';
  // ESPN's text alone has no wind or rain chance: say unknown, not clear.
  if(w.wind==null && w.rain==null && !w.snow)return w.temp!=null && w.temp<=25?'watch':'unknown';
  if(w.wind>=20 || w.gust>=30 || w.rain>=60 || w.snow)return 'bad';
  if(w.wind>=13 || w.rain>=35 || w.temp!=null && w.temp<=25)return 'watch';
  return 'ok';
}

function createWeather({redraw}){
  const cache=new Map();
  const roofed=g=>g.indoor || NFL_ROOFED.has(g.home.ab);
  let asked='';
  function load(games){
    const now=Date.now(), horizon=now+15*86400000;
    const todo=games.filter(g=>!roofed(g) && NFL_STADIUMS[g.home.ab] && !cache.has(g.id) &&
      Date.parse(g.date)<horizon && Date.parse(g.date)>now-4*3600000);
    const key=todo.map(g=>g.id).join(',');
    if(!todo.length || key===asked)return;
    asked=key;
    const spots=todo.map(g=>NFL_STADIUMS[g.home.ab]);
    const url='https://api.open-meteo.com/v1/forecast?latitude='+spots.map(s=>s[0]).join(',')+
      '&longitude='+spots.map(s=>s[1]).join(',')+
      '&hourly=temperature_2m,precipitation_probability,wind_speed_10m,wind_gusts_10m,weather_code'+
      '&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=GMT&forecast_days=16&past_days=1';
    fetch(url).then(r=>r.ok?r.json():Promise.reject(r.status)).then(data=>{
      const list=Array.isArray(data)?data:[data];
      todo.forEach((g,i)=>{
        const w=list[i]?.hourly && kickoffWeather(list[i].hourly,g.date);
        if(w)cache.set(g.id,{...w,source:'Open-Meteo'});
      });
      redraw();
    }).catch(()=>{
      // Rate limits and outages: try again in ten minutes rather than never.
      setTimeout(()=>{if(asked===key)asked=''},600000);
    });
  }
  // Forecast when we have it, otherwise ESPN's own line.
  function get(g){
    if(roofed(g))return {indoor:true};
    return cache.get(g.id)||(g.weather||g.temp!=null?{espn:g.weather,temp:g.temp,source:'ESPN'}:null);
  }
  return {load,get};
}
