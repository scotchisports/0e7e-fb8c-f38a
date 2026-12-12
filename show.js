// scotchisports • Numbered scenes. Each row directs a launch, a performance,
// an effect for the punchline and a second effect for the score reveal.
window.reactionShow = (() => {
  'use strict';
  const roles = `Double trouble|split|swoop|jab|bolt|halo
Caught you|split|dash|point|lens|burst
Court jester|split|loop|laugh|bells|star
Tea break|split|glide|sip|steam|ring
Bell ringer|split|punch|jab|burst|bolt
Tiny violin|hurt|slide|waltz|notes|rain
Roll with it|split|spin|roll|paper|swirl
Honk twice|split|bounce|duet|waves|burst
Tongue out|split|hook|taunt|drops|pop
Poker face|win|deal|lean|cards|gold
Screenshot|split|blink|snap|lens|spark
Banana skin|hurt|skid|dizzy|stars|swirl
Box office|split|vault|laugh|corn|pop
Downvote|split|drop|slam|fire|cross
Sock it to me|split|spring|chat|waves|pop
Mirror check|split|glide|pose|heart|spark
Check the time|late|tick|tick|clock|ring
Head in hands|loss|drop|cry|rain|cross
Shipwreck|both|wave|float|tide|drops
Rain delay|hurt|fall|slump|storm|bolt
The receipt|loss|unroll|shock|paper|cross
Feeling green|hurt|wave|gag|bubbles|drops
Cone of shame|loss|spin|droop|stars|rain
Broken heart|loss|split|pulse|broken|shatter
Bin day|loss|fall|slam|flies|smoke
Paper shredder|both|dash|rip|paper|shatter
Ghosted|loss|ghost|haunt|smoke|swirl
All tied up|hurt|spiral|shake|bands|spark
Last rose|loss|glide|droop|petals|broken
Meltdown|both|skid|melt|drip|fire
Ice box|hurt|slide|shiver|snow|shatter
Remote rage|both|hook|rip|bolt|shatter
We surrender|both|swoop|wave|flag|smoke
Crowned|win|vault|bow|gold|halo
Medal ceremony|win|glide|pose|spark|gold
Title belt|win|punch|flex|rays|burst
Rock star|party|dash|rock|bolt|notes
Mic check|party|slide|sing|notes|waves
Guitar hero|party|spin|rock|notes|bolt
On the decks|party|loop|scratch|disco|waves
Crash landing|party|bounce|slam|ring|notes
Bottle pop|party|spring|pop|bubbles|gold
Island time|win|wave|sip|petals|tide
Pool party|party|spiral|float|tide|bubbles
Disco fever|party|deal|dance|disco|rays
Ringside|win|punch|point|diamond|spark
Rodeo|win|bounce|wave|stars|gold
Party cannon|party|pop|pop|confetti|burst
Starstruck|win|blink|pulse|stars|halo
On air|score|glide|chat|signal|waves
Cheer squad|party|spring|dance|confetti|star
Signal given|score|vault|slam|rays|ring
In the book|hurt|deal|point|cards|cross
Master plan|score|unroll|lean|chalk|burst
Eagle eyes|score|blink|scan|lens|ring
Instant replay|score|dash|snap|lens|rays
Do the maths|split|tick|tick|numbers|spark
Pulse check|late|pulse|pulse|trace|heart
Wings up|win|swoop|flex|feathers|gold
Under review|score|skid|scan|target|lens
Tiny flex|split|punch|flex|drops|rays
Against time|late|tick|shake|clock|bolt
Photo finish|late|dash|wave|flag|confetti
Panic stations|late|pulse|shock|beacon|waves
Number one|win|pop|point|paper|star
Rabbit trick|win|ghost|pop|spark|swirl
Crystal ball|score|spiral|haunt|swirl|star
Power surge|late|blink|shiver|bolt|spark
Boiling point|hurt|pulse|shake|steam|fire
Seeing stars|both|loop|dizzy|stars|ring
Hide and seek|hurt|fall|shiver|snow|star
Spit take|split|pop|gag|drops|burst
Down the pan|both|spiral|wave|swirl|tide
Cooked|loss|vault|shake|smoke|fire
Can’t look|late|drop|shock|rain|bolt
Daylight robbery|win|skid|lean|smoke|gold
Save me|hurt|wave|float|drops|tide
Bag of shame|both|fall|slump|paper|rain
Kiss goodbye|split|glide|taunt|heart|petals
Cold snap|hurt|slide|shiver|snow|drip
Fuming|loss|punch|jab|fire|smoke
Flying high|win|swoop|lean|rays|star
Lift off|score|ghost|float|stars|ring
Rocket fuel|party|spring|flex|fire|stars
Pure wizardry|win|spiral|waltz|spark|bolt
Lucky charm|win|hook|dance|clover|gold
Dice roll|score|spin|roll|dice|burst
Horseshoes|party|bounce|duet|gold|spark
Divine help|late|ghost|haunt|feathers|halo
On the case|score|blink|scan|target|numbers
Hush now|split|dash|lean|waves|cross
Loudmouth|split|swoop|chat|waves|rays
Unboxed|party|pop|pop|confetti|star
Flat out|late|skid|shake|flag|fire
Going over|hurt|wave|roll|tide|shatter
Thunderstruck|score|pulse|flex|bolt|rays
Two thumbs up|win|deal|duet|star|gold
Parting shot|split|hook|point|fire|cross
Cup final|win|vault|pose|rays|confetti
Up in flames|loss|split|rip|fire|shatter`.split('\n').map((row,i)=>{
    const [name,group,entry,act,effect,finale]=row.split('|');
    return {id:i+1,name,group,entry,act,effect,finale};
  });
  // Per-pose alpha bounds in six sheets. The four returning classics use the original atlases.
  const boxes = [[410.674,1.405,1.141,0,1.859,0.713,0],[394.41,32.854,-0.264,0.777,0,0.463,1.721],[406.484,66.393,0.82,0,0,0.729,0],[410.674,99.491,0.825,0,0,0.058,0],[405.106,1.242,33.535,0,0.089,0,0],[423.781,33.77,33.718,0,0,0,0],[422.283,66.352,34.379,0,0,0,0],[409.268,99.388,33.643,0,0,0,0],[413.516,1.407,66.461,0,1.196,0,0],[410.674,33.872,66.392,0,0,0,0],[398.354,65.918,66.077,1.715,0,0,2.509],[413.516,99.382,66.25,0,0,0,0],[416.398,0.569,99.064,0,0,0,0],[422.283,33.439,99.371,0,0,0,0],[406.484,65.653,99.868,0,0,0,0.729],[412.09,99.331,99.595,0,0,0,0],[423.781,2.353,1.779,0,1.843,0,0],[406.484,33.924,1.243,0,0.729,0,0],[393.112,66.791,-0.16,0.469,1.096,0.783,0.783],[425.289,98.637,2.093,0,0,0.654,0],[419.32,1.358,33.612,0,0,0,0],[428.338,33.303,33.251,1.154,0,0,0],[422.283,65.778,33.543,0,0,0,0],[419.32,98.118,33.402,0,0,0,1.012],[414.952,1.04,66.285,0,0,0,0],[399.686,33.781,66.059,1.872,1.394,0,0],[416.398,66.162,66.11,0,0,0,0],[423.781,99.265,65.813,0,0,0,0],[413.516,0.828,99.593,0,0,0,0],[406.484,33.236,99.603,0,0,0,0],[416.398,66.32,98.959,0,0,0,0],[397.031,99.832,99.938,0.767,0,0,0.767],[379.385,0.783,-0.895,2.501,0.535,2.804,0],[412.09,34.153,0.826,0,0.543,0,3.829],[410.674,66.708,0.403,0,0,0,0],[407.871,99.812,2.353,0,0,5.44,0],[412.09,1.458,33.837,0,1.036,0,0],[398.354,33.763,33.177,0.444,1.556,0,0],[405.106,65.882,33.218,0,0,0,1.542],[414.952,98.75,34.24,0,0,0.695,0.034],[420.796,2.092,65.795,0,0,0,0],[425.289,33.579,66.212,0,0,0,0],[398.354,65.971,67.089,0,0,1.556,1.715],[397.031,99.352,66.575,0.45,0,0.134,2.508],[417.854,0.938,99.796,0,0,0,0],[403.737,33.199,99.714,0.096,0,0,0],[412.09,66.532,99.384,0,0,0,0],[416.398,98.854,99.693,0,0,0,0],[420.796,1.255,1.935,0,0,0.84,0],[395.716,33.353,0.433,0,0.457,2.508,0.141],[401.028,66.626,0.175,0,0,0.431,0.271],[425.289,99.054,2.822,0,0,0,0],[407.871,0.399,34.364,0,0,1.862,0],[428.338,33.511,33.771,0,0,0,0],[401.028,66.36,33.64,0,0,0.751,0.751],[413.516,99.803,34.17,0,0,0.371,0],[402.378,0.708,66.713,0,1.708,0.104,0],[406.484,32.813,66.711,0,0,0,0.891],[409.268,65.724,67.096,0,0,0.392,0.718],[414.952,99.38,66.232,0,0,0,0],[409.268,0.348,100.127,0,0,0.392,0],[402.378,33.499,99.928,0,0.104,0,0],[406.484,66.076,100.026,0,0,0.081,0.729],[406.484,99.603,99.921,0,0,0,0],[388.007,-0.44,-0.386,1.112,1.576,1.112,1.267],[393.112,33.369,-0.053,0.156,1.253,0.783,0.626],[397.031,66.468,0.062,0,0.45,0.767,1.084],[386.751,100.497,1.439,0,1.425,7.593,1.116],[406.484,0.555,33.289,0.405,0.243,0.729,0],[406.484,33.184,33.289,0.405,0,0,0],[397.031,66.895,33.958,0,0.767,2.35,0],[395.716,100.368,33.887,0,1.088,1.403,0.141],[380.593,-0.892,66.766,1.136,2.502,0,2.502],[403.737,33.093,66.536,0.74,0,0,0.257],[390.543,66.508,66.722,1.416,0.481,1.727,1.104],[405.106,100.453,67.418,0,1.381,2.027,0],[393.112,-0.267,100.802,1.41,1.096,2.35,0.783],[413.516,33.329,100.381,0,0,1.196,0],[393.112,66.043,99.946,1.096,1.096,0,2.977],[398.354,99.191,100.309,0,0,0.92,0.444],[397.031,-0.152,-0.578,1.717,0.45,0,0.45],[420.796,34.362,1.046,0,0,0,0],[397.031,66.628,0.062,0,0,0.767,0.609],[401.028,99.931,0.016,0,0,0,0.111],[406.484,1.137,33.501,0,2.026,0,0],[409.268,33.115,33.432,0,0,0,0],[414.952,66.18,32.612,1.192,0,0,0],[401.028,100.037,33.533,0,0.111,0.431,0],[406.484,0.291,65.865,1.053,0,0,0],[410.674,33.187,66.076,0.058,0,0,0],[412.09,65.794,65.742,0.871,0,0,0.707],[399.686,99.721,66.059,1.872,0,0,0.756],[409.268,0.665,99.282,0,0,0,0],[398.354,33.497,99.616,0.444,0.762,0,0],[410.674,65.97,98.912,0.876,0,0,0.385],[403.737,99.184,99.078,1.062,0,0,1.384]];
  const number = id => String(id).padStart(3,'0');
  function sprite(id,rude) {
    const classic={1:rude?'devil':'laugh',98:rude?'split':'clown',99:'win',100:'loss'};
    if(classic[id])return `<span aria-hidden="true" class="rx-art rx-${classic[id]}"></span>`;
    const [size,x,y,...insets]=boxes[id-2];
    const file=1+Math.floor((id-2)/16);
    return `<span aria-hidden="true" class="rx-art" style="background-image:url('cast/cast-${file}.webp');background-size:${size}% auto;background-position:${x}% ${y}%;clip-path:inset(${insets.map(v=>v+'%').join(' ')})"></span>`;
  }

  // Coordinates are relative to the card-to-banner vector. Always hit the same mark.
  const paths={
    blink:[0,-24,0,38],bounce:[.21,56,2,62],dash:[-.22,-13,0,8],
    deal:[.4,165,0,24],drop:[.16,58,1,124],fall:[-.33,-130,1,144],
    ghost:[-.41,10,2,29],glide:[-.46,32,0,34],hook:[-.85,-76,1,72],
    loop:[.61,315,1,89],pop:[.36,-13,2,55],pulse:[0,0,3,21],
    punch:[-.18,20,0,11],skid:[.71,107,0,15],slide:[-.77,-26,0,16],
    spin:[.4,360,0,58],spiral:[-.57,-360,2,44],split:[.54,96,0,62],
    spring:[.32,-66,3,28],swoop:[-.57,34,0,82],tick:[-.21,90,2,26],
    unroll:[.48,-220,0,42],vault:[.6,-42,0,98],wave:[.47,18,2,51]
  };
  const tau=Math.PI*2;
  function trajectory(scene,t,span,side) {
    const [arc,spin,cycle,height]=paths[scene.entry];
    const u=Math.sin(t*Math.PI), v=Math.sin(t*tau*cycle);
    const x=side*span*arc*u*(1+.28*v);
    const y=height*(u+(cycle? .58*v:0));
    const z=scene.entry==='punch'?1.2:scene.entry==='ghost'?.38:.7;
    return {x,y,angle:spin*(t-1)+v*9,scale:.14+.86*t+z*.3*u};
  }

  // Pose keyframes: horizontal and vertical travel (% of the mascot), rotation and depth.
  const beats={
    bow:[[0,-3,-3],[1,6,10,.9],[0,5,11,.9],[0,-1,-2]],
    chat:[[1,-2,-4],[0,2,3],[1,0,-5],[0,2,4]],
    cry:[[-1,2,-5],[1,5,0],[-1,3,4],[1,6,5],[0,5,-3]],
    dance:[[-4,-4,-9],[2,1,2],[4,-5,10],[0,0,3],[-4,-3,-7]],
    dizzy:[[-4,1,-18],[0,-5,2],[4,0,19],[0,4,0],[-4,0,-11]],
    droop:[[0,-3,-4],[0,3,6],[2,6,11,.93],[1,6,12,.91]],
    duet:[[0,-3,-9],[0,3,2],[0,-4,11],[0,2,-1]],
    flex:[[0,3,2,.91],[0,-2,-3,1.08],[0,-2,2,1.08],[0,-2,-1,1.06]],
    float:[[-2,-4,-5],[2,-3,2],[3,3,6],[0,4,2]],
    gag:[[-3,0,-10],[-4,1,-14],[3,2,13,1.045],[1,-1,3]],
    haunt:[[3,-4,6,.96],[-1,-5,-4,1.04],[-3,1,-8],[2,4,4,.96]],
    jab:[[-4,0,-9,.95],[3,1,8,1.08],[0,0,0],[-3,0,-6],[3,-1,8,1.08]],
    laugh:[[0,-3,-8],[0,2,2],[0,-4,-6],[0,3,4],[0,-2,7]],
    lean:[[-2,-1,-7],[2,0,8,1.04],[3,0,11,1.04],[1,0,4]],
    melt:[[0,-2,-1],[0,4,3,.94],[0,10,-2,.84],[0,13,3,.79]],
    point:[[-1,0,-2,.94],[2,-1,4,1.08],[1,-1,2,1.06],[2,-1,4,1.09]],
    pop:[[0,3,-2,.85],[0,-5,5,1.08],[1,2,-3,.96],[0,-2,0]],
    pose:[[0,0,-9],[0,-2,-10,1.05],[0,0,3],[0,0,6,1.03]],
    pulse:[[0,0,0,1.08],[0,1,-1,.98],[0,-1,2,1.05],[0,0,0]],
    rip:[[0,0,0,.92],[0,0,-8,.9],[0,0,11,1.07],[0,0,5],[0,3,-4]],
    rock:[[1,4,9],[-2,-2,-11],[2,3,9],[-1,-3,-10]],
    roll:[[-2,1,-28],[0,-2,6],[2,1,24],[0,2,-4]],
    scan:[[-4,0,-10],[-4,0,-8],[4,-1,8],[4,-1,10]],
    scratch:[[0,1,-10],[1,0,4],[-1,0,-6],[0,0,11],[0,0,-4]],
    shake:[[-2,0,-4],[2,0,5],[-2,0,-4],[2,0,3]],
    shiver:[[-1,0,1],[1,1,-1],[-1,1,2],[1,0,-1]],
    shock:[[0,-1,0,.93],[0,-4,-4,1.11],[0,2,3,.98],[0,-2,-3]],
    sing:[[-2,-2,-7],[0,-5,-3,1.03],[2,-4,1,1.05],[3,1,6]],
    sip:[[0,2,-2],[1,-2,-8],[2,-3,-12],[2,-2,-10],[1,1,3]],
    slam:[[0,-5,-2],[0,-6,3],[0,4,0,1.045],[0,-2,-1],[0,1,1]],
    slump:[[1,0,-2],[2,5,9],[0,7,11,.94],[0,6,10,.94]],
    snap:[[0,0,0,1.04],[0,1,0,.96],[0,0,0,1.04],[0,0,0]],
    taunt:[[-3,1,-8],[1,1,3],[3,1,8],[-2,0,-5]],
    tick:[[-1,0,-6],[-1,0,-6],[1,0,6],[1,0,6]],
    waltz:[[-2,0,-9],[0,-3,1],[3,1,7],[0,2,0]],
    wave:[[-1,-1,12],[1,0,-12],[-1,-1,8],[1,0,-10]]
  };
  function gesture(frame,scene,duration) {
    const el=frame.querySelector('.rx-character .rx-art');
    if(!el)return;
    const count=({shiver:6,shake:4,chat:3,rock:3,tick:3,laugh:3,dance:2,scratch:3,pulse:2})[scene.act]||1;
    const still=[0,0,0,1];
    const keys=[still,...beats[scene.act],still].map(([x,y,r,z=1])=>({
      transform:`translate3d(${x}%,${y}%,0) rotate(${r}deg) scale(${z})`,easing:'ease-in-out'
    }));
    el.animate(keys,{duration:Math.min(2000,duration*1000)/count,iterations:count});
  }

  // A small, clipped effects stage at the left of the banner. Coordinates in 200 × 200.
  const marks={
    notes:'♪♫',hearts:'♥',heart:'♥',broken:'♥',clover:'♣',spark:'✦',star:'★',stars:'★',
    numbers:'71528',chalk:'×○',cards:'♠♦♣♥',dice:'⚂⚄',cross:'×',gold:'★',bells:'✦',
    diamond:'♦',flies:'·',corn:'✿',petals:'❀',snow:'❄',feathers:'❧',lens:'✦',
    shatter:'▲',flag:'▪',bolt:'ϟ',disco:'✦',rays:'✷',pop:'✧',target:'◎'
  };
  const tint={
    fire:'#ff7232',steam:'#efefff',smoke:'#d2d5e3',drip:'#bfff00',notes:'#ff80fa',disco:'#ef82ff',bubbles:'#79fff6',
    stars:'#ffcc26',heart:'#ff477b',broken:'#ff2859',petals:'#ff75a7',tide:'#44d1ff',rain:'#56c7ff',drops:'#57cfff',
    storm:'#28baff',bolt:'#8df7ff',beacon:'#ff504d',diamond:'#9feaff',cross:'#ff5353',gold:'#ffcd1f',clover:'#33de79'
  };
  function effect(frame,scene,final) {
    const key=final?scene.finale:scene.effect;
    frame.querySelector('.rx-fx')?.remove();
    const c=document.createElement('canvas');
    c.className='rx-fx';c.setAttribute('aria-hidden','true');
    c.width=480;c.height=480;
    const g=c.getContext('2d');
    if(!g)return;
    const ink=tint[key]||getComputedStyle(frame).getPropertyValue('--tone').trim()||'#fff';
    const fall=['rain','storm','snow','paper','petals','drip','feathers','cards','numbers','flag','shatter','broken'].includes(key);
    const rise=['steam','fire','smoke','bubbles','heart','notes','gold','clover'].includes(key);
    const orbit=['stars','lens','bells','spark','halo','swirl','flies','disco','target','chalk','dice'].includes(key);
    const pulse=['ring','waves','signal','beacon','bands','tide','clock','halo','trace','rays'].includes(key);
    const start=performance.now(), life=final ? 1250 : 1850;
    const total=fall?27:rise?18:orbit?10:16;
    const seed=i=>Math.sin(i*989.19+scene.id*14.35)**2;
    g.scale(2.4,2.4);
    frame.append(c);
    function step(now){
      const t=Math.max(0,(now-start)/life);
      if(!c.isConnected || t>=1){c.remove();return}
      g.clearRect(0,0,200,200);
      const opacity=Math.min(1,t*10,(1-t)*4);
      if(pulse){
        for(let i=0;i<3;i++){
          const p=(t*1.7+i/3)%1;
          g.beginPath(); g.globalAlpha=opacity*(1-p)*.9;
          g.lineWidth=1+4*(1-p);g.strokeStyle=i%2?'#fff':ink;
          if(key==='tide' || key==='trace'){
            for(let j=0;j<201;j+=2)g.lineTo(j,168+8*Math.sin(j/16+i+8*t)-(key==='trace'?45*Math.max(0,1-Math.abs(j-200*t)/9):26*p));
          }else if(key==='clock'){
            g.arc(100,100,90,-Math.PI/2,t*tau-Math.PI/2);g.lineTo(100,100);
          }else {
            const f=key==='halo'?.29:1;
            g.ellipse(100,key==='halo'?36:100,48+75*p,(48+75*p)*f,key==='bands'?-.4:0,0,tau);
          }
          g.stroke();
        }
      }
      if(key==='bolt'||key==='storm'){
        g.strokeStyle=ink;g.lineWidth=4;g.globalAlpha=.85*opacity;
        for(const x of [15,174]){
          g.beginPath();g.moveTo(x+14,24);g.lineTo(x,67+Math.sin(t*11)*9);g.lineTo(x+16,60);g.lineTo(x-2,109+14*t);g.stroke();
        }
      }
      for(let i=0;i<total;i++){
        const s=seed(i),q=seed(i+57),a=tau*i/total;
        const p=(t*(1.2+.54*q)+i*.37)%1;
        const r=80+18*q, speed=93+64*s;
        let x,y;
        if(orbit){
          const b=a+t*(key==='swirl'?6:2.8);
          x=100+r*Math.cos(b);y=96+r*Math.sin(b);
        }else if(fall){x=203*s+(key==='rain'?-18*p:10*Math.sin(i+5*t));y=220*p-11}
        else if(rise){x=(i%2?178:22)+s*16-8+Math.sin(i+6*p)*10;y=201-218*p}
        else{
          x=100+Math.cos(a)*speed*t;
          y=96+Math.sin(a)*speed*t-67*t+138*t*t;
        }
        if(x>210 || x< -10 || y>210 || y< -10)continue;
        const fade=Math.min(1,Math.max(0,(Math.hypot(x-100,y-95)-55)/25));
        if(fade===0)continue;
        g.save();g.translate(x,y);
        g.globalAlpha=fade*opacity*(.65+.32*q);
        g.fillStyle=i%3===0?'#fff':ink;
        if(key==='rain'||key==='storm'){g.rotate(.24);g.fillRect(-.8,0,1.6,11)}
        else if(marks[key]){
          const glyph=marks[key][i%marks[key].length];
          g.rotate(.47*Math.sin(4*t+i));
          g.font='bold '+(10+11*q)+'px system-ui';g.textAlign='center';
          g.strokeStyle='#0809138f';g.lineWidth=1.9;g.strokeText(glyph,0,3);g.fillText(glyph,0,3);
        }else if(['steam','fire','smoke','bubbles','drip','drops'].includes(key)){
          g.beginPath();g.arc(0,0,2+(i%5)+p*3,0,tau);
          if(key==='bubbles'){g.strokeStyle=g.fillStyle;g.lineWidth=1.5;g.stroke()}
          else{g.globalAlpha*=.56;g.fill()}
        }else {g.rotate(i+t*9);g.fillRect(-1.7,-4,3.4,8)}
        g.restore();
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  return {roles,number,sprite,trajectory,gesture,effect};
})();
