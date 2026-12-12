// scotchisports · the scoreboard, spoken call and mascot use the same event.
(() => {
  'use strict';
  const football = !!document.querySelector('meta[name="ct-build"]');
  const audio = window.matchAudio;
  const voice = window.ticketVoice;
  const people = ['stu','bruce'];
  const storageKey = 'scotchisports.reactions';
  const styles = ['filthy','clean','off'];
  let mode = 'filthy';
  try {
    const saved = localStorage.getItem(storageKey);
    if (styles.includes(saved)) mode = saved;
  } catch {}

  // Store values rather than references. The score feeds mutate games in place.
  function snapshot(model, board, summaries) {
    const games = new Map();
    for (const row of model.allRows || model.games) {
      if (!row.stuLegs.length && !row.bruLegs.length) continue;
      const g = row.game;
      const teams = football ? [g.home,g.away] : g.teams;
      const legs = [row.stuLegs,row.bruLegs].map(items => items.map(x=>({
        state:board.state(x), label:board.pick(x), index:x.leg.idx, margin:x.cushion
      })));
      games.set(row.key, {
        teams:teams.map(t=>t.ab), names:teams.map(t=>t.name), scores:teams.map(t=>Number(t.score)),
        state:g.state, legs, late:football ? g.min>=85 : g.period>4 || (g.period===4 && /^[0-2]:|^0[0-2]:/.test(g.clock)),
        plays:summaries?.[g.id]?.data?.scoringPlays || g._scoringPlays
      });
    }
    const players=people.map(who=>({
      name:model[who].name,
      bets:model[who].bets.map(b=>({
        type:b.bet.type.replace(/\s*\(.+\)$/, ''), only:b.bet.only,
        alive:b.aliveLines, paid:b.bankedLines, total:b.totalLines
      }))
    }));
    return {games,players,time:Date.now()};
  }

  const scoreText = g => `${g.teams[0]} ${g.scores[0]}–${g.scores[1]} ${g.teams[1]}`;
  function scoringPlay(g,deltas) {
    if (deltas.every(d=>d>0)) return {action:'scores'};
    const side=deltas.findIndex(d=>d>0);
    if (side<0) return {};
    const delta=deltas[side], team=g.teams[side];
    let action='goal';
    if (!football) {
      // Prefer the play that produced this exact score. Avoid calling a safety
      // a conversion or inventing multiple touchdowns after a delayed update.
      const play=g.plays?.findLast(p=>p.awayScore===g.scores[0] && p.homeScore===g.scores[1] &&
        p.team?.abbreviation===team);
      const code=play?.type?.abbreviation;
      action=({TD:'td',FG:'fg',SF:'safety',SAF:'safety'})[code] ||
        ({1:'one',2:'two',3:'fg',6:'td',7:'td',8:'td'})[delta] || 'score';
    }
    return {action,team,teamName:g.names[side]};
  }
  function compare(previous,current) {
    const changes=[], events=[];
    const names=current.players.map(p=>p.name);
    for (const [key,game] of current.games) {
      const old=previous.games.get(key);
      if (!old || game.state==='pre' || old.teams.join()!==game.teams.join()) continue;
      const deltas=game.scores.map((n,i)=>n-old.scores[i]);
      if (deltas.some(d=>!Number.isFinite(d) || d<0)) continue;
      const moves=game.legs.map((legs,i)=>legs.flatMap((leg,j)=>{
        const from=old.legs[i][j];
        if(!from || ['won','lost','push'].includes(from.state)) return [];
        const shift=leg.margin==null || from.margin==null ? 0 : leg.margin-from.margin;
        return from.state!==leg.state || shift ? [{...leg,from:from.state,shift}] : [];
      }));
      const base={key,score:scoreText(game),late:game.late,...scoringPlay(game,deltas)};
      changes.push({base,game,moves,deltas,old});
    }

    // A single-line accumulator can die while the smaller multiples survive.
    const used=new Set();
    current.players.forEach((player,i)=>{
      player.bets.forEach((bet,j)=>{
        const old=previous.players[i].bets[j];
        if (!old || bet.total!==1 || !/\d+\s*-?\s*fold|accumulator/i.test(bet.type)) return;
        const lost=old.alive>0 && bet.alive===0;
        const won=old.paid===0 && bet.paid>0;
        if (!lost && !won) return;
        const matches=changes.filter(c=>c.moves[i].some(leg=>
          leg.state===(lost?'lost':'won') && (!bet.only || bet.only.includes(leg.index))));
        if (!matches.length) return;
        const single=matches.length===1 ? matches[0].base : null;
        if (single) used.add(single.key);
        events.push({...single,score:single?.score || 'Ticket update',who:people[i],
          action:single?.action || (lost?'out':'in'),kind:lost?'loss':'win',bucket:lost?'dead':'won',
          acca:true,detail:`${player.name}’s ${bet.type} ${lost?'is out':'is in'}`,priority:5});
      });
    });
    for (const {base,game,moves,deltas,old} of changes) {
      if (used.has(base.key)) continue;
      const changed=state=>moves.map(legs=>legs.find(l=>l.state===state && l.from!==state));
      const won=changed('won'), lost=changed('lost');
      const up=moves.map(legs=>legs.some(l=>['ahead','won'].includes(l.state) && l.from!==l.state));
      const down=moves.map(legs=>legs.some(l=>l.state==='lost' ||
        (l.state==='behind' && ['ahead','level'].includes(l.from))));
      const scored=deltas.some(d=>d>0);
      const loser=down.findIndex((d,i)=>d && !up[i] && up[1-i] && !down[1-i]);
      let event;
      if (loser>=0 && (scored || lost[loser])) {
        const other=1-loser;
        event={kind:'split',bucket:'rival',who:people[loser],priority:4,action:base.action || 'lost',
          detail:`${names[other]} ${won[other]?'won':'ahead'} · ${names[loser]} ${lost[loser]?'lost':'behind'}`};
      } else if (lost.some(Boolean) || won.some(Boolean)) {
        const dropping=lost.some(Boolean);
        const hits=dropping?lost:won;
        const i=hits.findIndex(Boolean);
        const outcome=dropping?'lost':'won';
        const label=hits[i].label || '';
        const both=hits.every(Boolean);
        event={kind:dropping?'loss':'win',bucket:dropping?(both?'both':'dead'):(both?'party':'won'),
          who:both?'both':people[i],priority:3,action:base.action || outcome,
          detail:both ? `Both ${outcome} a leg` :
            (label && label.length<=18 ? `${names[i]} ${outcome} · ${label}` : `${names[i]} ${outcome} a leg`)};
      } else if (scored && old.state!=='post' && (football || deltas.some(d=>d>=2) || up.some(Boolean) || down.some(Boolean))) {
        const hurts=moves.map((ls,i)=>down[i] || ls.some(l=>l.shift<0 && l.from!=='waiting'));
        const helps=moves.map((ls,i)=>up[i] || ls.some(l=>l.shift>0 && l.from!=='waiting'));
        const hurt=hurts.findIndex((h,i)=>h && !helps[i]);
        const benefit=helps.findIndex((h,i)=>h && !hurts[i]);
        const split=hurt>=0 && benefit>=0;
        const bucket=split?'rival':hurts.every(Boolean)?'both':hurt>=0?'hurt':
          helps.every(Boolean)?'party':benefit>=0?'up':'score';
        const who=['both','party','score'].includes(bucket)?'both':people[hurt>=0?hurt:benefit];
        const detail=split ? `${names[benefit]} helped · ${names[hurt]} hit` :
          bucket==='both' ? 'Both picks hit' : bucket==='party' ? 'Both picks helped' :
          hurt>=0 ? names[hurt]+(down[hurt]?' now behind':' under pressure') :
          benefit>=0 ? names[benefit]+(up[benefit]?' now ahead':' gains ground') : 'Score update';
        event={kind:split?'split':'score',bucket,who,detail,priority:split?4:bucket==='score'?1:2};
      }
      if(event) events.push({...base,...event});
    }
    return events.sort((a,b)=>b.priority-a.priority);
  }

  // Shuffle without replacement across visits. Replaying a call never consumes a new line.
  let decks={};
  try { decks=JSON.parse(localStorage.getItem('ss.call-decks.1')) || {}; } catch {}
  function draw(slot,items,first) {
    const deck=decks[slot] ||= {left:[]};
    if (!deck.left.length) {
      deck.left=[...items];
      for(let i=deck.left.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [deck.left[i],deck.left[j]]=[deck.left[j],deck.left[i]];
      }
      if(deck.left.at(-1)===deck.last) deck.left.unshift(deck.left.pop());
    }
    if(first!==undefined) {
      deck.left=deck.left.filter(item=>item!==first);
      deck.left.push(first);
    }
    deck.last=deck.left.pop();
    try { localStorage.setItem('ss.call-decks.1',JSON.stringify(decks)); } catch {}
    return deck.last;
  }
  const sample=(kind,bucket,who,detail,nfl,soccer,extras={})=>{
    const [score,team,action]=football?soccer:nfl;
    return {kind,bucket,who,detail,score,team,action,...extras};
  };
  const samples={
    split:sample('split','rival','bruce','Scotchi ahead · Boet behind',['CHI 20–17 LV','CHI','td'],['CEL 2–1 RAN','CEL','goal']),
    score:sample('score','score','both','Score update',['SEA 17–14 SF','SEA','fg'],['ARS 2–1 RMA','ARS','goal']),
    win:sample('win','won','bruce','Boet won a leg',['SEA 28–20 SF',null,'won'],['LIV 3–1 FCP',null,'won']),
    loss:sample('loss','dead','stu',football?'Scotchi’s 5-fold is out':'Scotchi’s 13-fold is out',['LV 14–17 CHI',null,'out'],['ARS 1–1 RMA',null,'out'],{acca:true}),
    hurt:sample('score','hurt','stu','Scotchi now behind',['LV 17–20 DEN','DEN','fg'],['DOR 1–2 INT','INT','goal']),
    party:sample('score','party','both','Both picks helped',['LV 21–17 KC','LV','td'],['RMA 2–0 MNC','RMA','goal']),
    both:sample('loss','both','both','Both lost a leg',['SEA 14–21 CHI',null,'lost'],['LIV 1–1 ARS',null,'lost']),
    late:sample('split','late','stu','Boet ahead · Scotchi behind',['LV 28–27 SEA','LV','td'],['LIV 3–2 PSG','LIV','goal'],{late:true})
  };
  const labels={split:'Rivalry',score:football?'Goal':'Field goal',win:'Leg won',loss:'Acca bust',hurt:'Setback',party:'Both up',both:'Both out',late:football?'Last gasp':'Late TD'};
  const ball=football?'ball':'helmet';
  const poses={
    rival:['devil','split','laugh','clown','cool'], score:[ball,'score','cool'],
    won:['win','cool',ball,'laugh'], dead:['loss','cry','clown','card'], hurt:[football?'card':'drop','clown','cry','loss'],
    party:['cool','win','laugh',ball], both:['cry','loss','clown','card'],
    late:[ball,'score','card','laugh'],up:[ball,'cool','win','score']
  };
  const rude=()=>mode==='filthy';
  const safePose=p=>!rude() && ['split','devil'].includes(p)?'laugh':p;
  const mascot=p=>`<span aria-hidden="true" class="rx-art rx-${safePose(p)}"></span>`;
  const special={rival:'rival',won:'won',party:'party',up:'up',dead:'dead',hurt:'hurt',both:'dead',late:'late',score:'score'};

  function compose(e, fixed=false, first=false) {
    const variant=e.late && e.team && e.bucket!=='late' && draw('late',[0,1,2])===0?'late':e.bucket;
    const bad=['rival','hurt','dead','both'].includes(e.bucket);
    const clean=bad?'cleanBad':['score','late'].includes(e.bucket)?'cleanScore':'cleanGood';
    const bank=rude()?variant:clean;
    const role=e.who==='bruce'?'bro':e.who;
    const exact=first && role==='bro' && bank==='rival';
    const pick=(key,items,force)=>fixed ? items[0] : draw(key,items,force);
    const greeting=role+pick('hail'+role,[0,1,2],exact?0:undefined);
    const id=pick('line'+bank,Object.keys(voice[bank]),exact?'0':undefined);
    const pack=football?'clubs':'nfl';
    const name=voice[pack][e.team]?.[0] || e.teamName || e.team;
    const finish=voice.calls[e.action][0];
    let call=[['calls',e.action]], custom;
    if(e.team) {
      if(voice[e.action]?.[e.team]) call=[[e.action,e.team]];
      else if(voice[pack][e.team]) call.unshift([pack,e.team]);
      else custom=name+', '+finish;
    }
    const plan={
      intro:audio.jokes?[['calls',greeting]]:[],
      joke:audio.jokes?[[bank,id]]:[],call,custom,
      flight:pick('flight',[0,1,2,3]),finish:special[variant],
      pose:pick('pose'+variant,poses[variant],exact?'devil':undefined),move:pick('move',['vault','spin','bounce','swoop','spiral','dash','drop','loop']),
      who:audio.jokes?voice.calls[greeting][0]:'', line:audio.jokes?voice[bank][id][0]:'',
      team:name,finishText:finish,style:mode,jokes:audio.jokes
    };
    return {...e,plan};
  }
  const closeIcon='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 5L19 19M5 19L19 5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
  const launcher=document.createElement('button');
  launcher.className='rx-launch';
  launcher.type='button';
  launcher.setAttribute('aria-haspopup','dialog');
  launcher.innerHTML=mascot('score')+'Reactions';
  document.querySelector('.ss-inner').append(launcher);

  const panel=document.createElement('dialog');
  panel.className='rx-panel';
  panel.setAttribute('aria-labelledby','rx-title');
  panel.innerHTML=`
    <div class="rx-header">
      <h2 id="rx-title">Match reactions</h2>
      <button class="rx-close" aria-label="Close reactions" autofocus>${closeIcon}</button>
    </div>
    <div class="rx-stage"></div>
    <div class="rx-console">
      <div class="rx-source"><small>Demo game</small><b></b></div>
      <button class="rx-play"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M4 2L18 10L4 18Z" fill="currentColor"/></svg><span>Play with sound</span></button>
    </div>
    <div class="rx-choices" role="group" aria-label="Choose a preview"></div>
    <div class="rx-controls">
      <div class="rx-settings"><b>Live reactions</b>
        <div role="group" aria-label="Live reaction style">${styles.map(style=>
          `<button data-style="${style}">${style}</button>`).join('')}</div>
      </div>
      <div class="rx-mixer">
        <button id="sndTog" aria-pressed="false">Live sound</button>
        <button id="roastTog" aria-pressed="true">Roasts</button>
        <label>Volume<input type="range" id="sndVol" min="0" max="1" step=".05"></label>
      </div>
      <p role="status"></p>
    </div>
    <div class="rx-history" hidden><b>Replay this session</b><div></div></div>`;
  const banner=document.createElement('div');
  banner.className='rx-alert';
  banner.hidden=true;
  banner.innerHTML=`<div class="rx-stage"></div><button class="rx-close" aria-label="Dismiss reaction">${closeIcon}</button>`;
  const announcer=document.createElement('div');
  announcer.className='rx-a11y';
  announcer.setAttribute('role','status');
  document.body.append(panel,banner,announcer);
  const stage=panel.querySelector('.rx-stage');
  const source=panel.querySelector('.rx-source');
  const choices=panel.querySelector('.rx-choices');
  const replay=panel.querySelector('.rx-history');
  const playButton=panel.querySelector('.rx-play');
  const note=panel.querySelector('.rx-controls p');
  const recent=[];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let selected='split', firstPlay=true, current, serial=0, running=false, last, pending=[];
  const canMove=()=>!reduced.matches && !!document.body.animate;


  const visible = el => {
    const b=el.getBoundingClientRect();
    return b.width && b.height && b.top<innerHeight && b.bottom>0;
  };
  function origin(e) {
    if (panel.open) return source;
    return Array.from(document.querySelectorAll('[data-g]')).find(el=>el.dataset.g===e.key && visible(el));
  }
  function ping(el) {
    if(!el || !canMove()) return;
    el.animate([{boxShadow:'inset 0 0 0 3px #d9ff51,0 0 18px #b2ff4588',filter:'brightness(1.42)'},
      {boxShadow:'inset 0 0 0 1px #d9ff5100',filter:'brightness(1)'}],{duration:820,easing:'ease-out'});
  }
  function launch(frame,e) {
    const src=origin(e);
    ping(src);
    if(!canMove())return;
    const dest=frame.querySelector('.rx-character').getBoundingClientRect();
    const rect=src?.getBoundingClientRect();
    const x0=rect ? rect.left+rect.width*.49 : innerWidth/2;
    const y0=rect ? Math.min(innerHeight-10,Math.max(12,rect.top+rect.height*.35)) :
      innerHeight*.82;
    const dx=dest.left+dest.width/2-x0,dy=dest.top+dest.height/2-y0;
    const side=x0>innerWidth*.5?-1:1;
    const size=dest.width;
    const styles={
      vault:[.6,-42,0],spin:[.36,360,0],bounce:[.2,24,1],swoop:[-.57,34,0],
      spiral:[.48,-360,2],dash:[-.17,-12,0],drop:[.63,72,3],loop:[-.46,310,2]
    };
    const [arc,roll,hop]=styles[e.plan.move];
    const keys=Array.from({length:26},(_,i)=>{
      const t=i/25,u=Math.sin(t*Math.PI);
      const x=x0+dx*t+side*Math.min(170,innerWidth*.25)*arc*u;
      const y=y0+dy*t-(hop===1?Math.abs(Math.sin(t*Math.PI*2))*45:hop===3?114*u:hop===2?Math.sin(t*Math.PI*2)*35:62*u);
      return {transform:`translate3d(${x-size/2}px,${y-size/2}px,0) rotate(${roll*(t-1)}deg) scale(${.14+.86*t+.16*u})`};
    });
    for(let i=3;i>=0;i--){
      const el=document.createElement('div');
      el.className='rx-flight';
      el.style.width=size+'px';
      el.style.opacity=i?.23/i:1;
      el.innerHTML=mascot(e.plan.pose);
      (panel.open?panel:document.body).append(el);
      const animation=el.animate(keys,{delay:i*19,duration:418,easing:'cubic-bezier(.29,.13,.39,1)',fill:'backwards'});
      animation.onfinish=()=>el.remove();
    }
  }
  function burst(frame,finish) {
    if(!canMove()) return;
    const size=frame.clientWidth;
    const falling=['dead','hurt'].includes(finish);
    const count=finish==='won'||finish==='party'?41:23;
    for (let i=0;i<count;i++){
      const piece=document.createElement('i');
      piece.className='rx-fleck';
      frame.append(piece);
      const a=Math.random()*Math.PI*2;
      const velocity=(.17+Math.random()*.43)*size;
      const vx=Math.cos(a)*velocity,vy=Math.sin(a)*velocity-size*(falling?.12:.32);
      const spin=(Math.random()-.5)*1180;
      const keys=Array.from({length:17},(_,j)=>{
        const t=j/16;
        return {transform:`translate(${vx*t}px,${vy*t+.55*size*t*t}px) rotate(${spin*t}deg)`,
          opacity:Math.min(1,(1-t)*3)};
      });
      piece.animate(keys,{duration:770+Math.random()*460,delay:Math.random()*100}).onfinish=()=>piece.remove();
    }
  }

  function paint(target,e,label) {
    const frame=document.createElement('div');
    frame.className='rx-frame';
    frame.dataset.kind=e.kind;
    frame.dataset.finish=e.plan.finish;
    frame.dataset.who=e.who;
    frame.innerHTML=`<div class="rx-streaks"></div>
      <div class="rx-character">${mascot(e.plan.pose)}</div>
      <div class="rx-copy">
        <div class="rx-match"><b></b><span></span></div>
        <div class="rx-shout"></div><div class="rx-caption"></div>
      </div><div class="rx-meter">${'<i></i>'.repeat(18)}</div>`;
    frame.querySelector('.rx-match b').textContent=label;
    frame.querySelector('.rx-match span').textContent=e.score;
    frame.querySelector('.rx-caption').textContent=e.detail;
    target.replaceChildren(frame);
    return frame;
  }
  function words(frame,e,phase) {
    const {who,line,team,finishText,finish}=e.plan;
    const box=frame.querySelector('.rx-shout');
    frame.dataset.phase=phase;
    box.replaceChildren();
    const text=(tag,content)=>{
      const el=document.createElement(tag);
      el.textContent=content;box.append(el);return el;
    };
    if(phase==='name'){
      text('strong',who);
      text('small',e.who==='both'?'Both tickets': e.who==='bruce'?'Boet’s ticket':'Scotchi’s ticket');
      if(!panel.open) document.querySelectorAll('.ticket-side').forEach(el=>{
        if(e.who==='both' || el.dataset.p===e.who) ping(el);
      });
    } else if (phase==='joke' || phase==='still' && line){
      text('small',who);
      text('em',line);
    } else {
      if (team) text('strong',team);
      else if (e.acca) text('small',e.who==='bruce'?'Boet':'Scotchi');
      text('strong',finishText);
      if(phase==='call') {
        // The punchline hands over to the play, with the team on the final beat.
        const character=frame.querySelector('.rx-character');
        const finalPose=e.team ? ball : e.kind==='win'?'win':e.kind==='loss'?'loss':'score';
        character.innerHTML=mascot(finalPose);
        burst(frame,finish);
        if(canMove()){
          const rotations={dead:14,won:-14,rival:10,party:-12,hurt:15,late:-8,score:6,up:-6};
          const swing=rotations[finish];
          frame.querySelector('.rx-character').animate([
            {transform:'none'},{transform:`translateY(-5%) rotate(${swing}deg) scale(1.08)`},
            {transform:`rotate(${-swing*.44}deg)`},{transform:'none'}
          ],{duration:540,easing:'ease-out'});
        }
      }
    }
    // Fit both a short name and a full roast, including offline font fallbacks.
    const fit=()=>{
      if(!frame.isConnected || !frame.clientWidth)return;
      for(const el of box.querySelectorAll('strong')){
        el.style.removeProperty('font-size');
        const ratio=.483*frame.clientWidth/el.scrollWidth;
        if(ratio<1)el.style.fontSize=10.8*ratio+'cqw';
      }
      const joke=box.querySelector('em');
      if(joke){
        let size=6.85;
        do {joke.style.fontSize=size+'cqw'; size-=.22;}
        while((joke.offsetHeight>frame.clientWidth*.22 || joke.scrollWidth>joke.clientWidth+1) && size>3.2);
      }
    };
    fit();
    document.fonts.ready.then(fit);
  }
  function dismiss() {
    serial++;
    audio.stop();
    running=false;
    banner.hidden=true;
    banner.querySelector('.rx-stage').replaceChildren();
    document.querySelectorAll('.rx-flight').forEach(el=>el.remove());
    panel.removeAttribute('data-playing');
    playButton.querySelector('span').textContent='Play with sound';
  }
  async function present(e,label,sound) {
    dismiss();
    const ticket=serial;
    const preview=panel.open;
    if(preview) {
      playButton.querySelector('span').textContent=sound?'Loading…':'Play with sound';
      panel.dataset.playing=sound?'audible':'silent';
    }
    running=true;
    let frame;
    const ok=await audio.play(e.plan,sound,(phase,duration,info)=>{
      if(ticket!==serial)return;
      if(phase==='launch'){
        if(!preview)banner.hidden=false;
        frame=paint(preview?stage:banner.querySelector('.rx-stage'),e,label);
        frame.dataset.phase='launch';
        frame.classList.add('rx-live');
        frame.style.setProperty('--duration',info.end+'s');
        if(preview){
          playButton.querySelector('span').textContent='Stop';
          if(!sound) playButton.querySelector('span').textContent='Play with sound';
          if(sound && !info.vo) note.textContent='Audio is blocked on this device. Tap Play again to retry.';
          else if(sound && !info.complete) note.textContent='Using device speech where recordings are unavailable.';
        }
        launch(frame,e);
        const description=[e.plan.who,e.plan.line,e.plan.team,e.plan.finishText,e.score,e.detail].filter(Boolean).join(' ');
        if(!preview)announcer.textContent=description;
        else frame.setAttribute('aria-label',description);
      } else {
        words(frame,e,phase);
      }
    });
    if(ticket!==serial)return;
    running=false;
    if(preview){
      panel.removeAttribute('data-playing');
      playButton.querySelector('span').textContent=sound?'Play again':'Play with sound';
      if(!ok) note.textContent='Couldn’t start the sound. Try playing again.';
    }else{
      if(ok && canMove())await banner.animate([{opacity:1},{opacity:0,transform:'translateY(-12px)'}],{duration:190}).finished;
      if(ticket===serial){dismiss();next();}
    }
  }


  function choose(kind) {
    dismiss();
    selected=kind;
    current=compose(samples[kind],true);
    for(const el of choices.children)el.setAttribute('aria-pressed',String(el.dataset.sample===kind));
    source.querySelector('small').textContent='Demo game';
    source.querySelector('b').textContent=current.score;
    words(paint(stage,current,'Preview'),current,'still');
    playButton.querySelector('span').textContent='Play with sound';
  }
  function fillHistory(){
    replay.hidden=!recent.length;
    replay.querySelector('div').replaceChildren(...recent.map(event=>{
      const button=document.createElement('button');
      button.innerHTML=mascot(event.plan.pose)+'<span></span><small></small>';
      button.querySelector('span:last-of-type').textContent=event.score;
      button.querySelector('small').textContent=event.detail;
      button.onclick=()=>{
        dismiss();
        for(const el of choices.children)el.setAttribute('aria-pressed','false');
        selected=null;
        current=event.plan.style===mode && event.plan.jokes===audio.jokes?event:compose(event);
        source.querySelector('small').textContent='Replay';
        source.querySelector('b').textContent=current.score;
        panel.scrollTop=0;
        words(paint(stage,current,'Replay'),current,'still');
        present(current,'Replay',audio.enabled);
      };
      return button;
    }));
  }
  function soundUI(){
    const enabled=audio.enabled && mode!=='off';
    const snd=document.getElementById('sndBtn');
    if(snd){
      snd.classList.toggle('on',enabled);
      snd.setAttribute('aria-pressed',String(enabled));
      snd.textContent=(enabled?'🔊':'🔇')+' Sound';
    }
    panel.querySelector('#sndTog').setAttribute('aria-pressed',String(enabled));
    panel.querySelector('#roastTog').setAttribute('aria-pressed',String(audio.jokes));
    panel.querySelector('#sndVol').value=audio.volume;
    note.textContent=mode==='off'?'Live reactions and audio are off. Previews still work.':
      !audio.volume?'Volume is at zero. Raise it to hear the call.':
      !audio.jokes?'You’ll hear the play without the roast.':
      'Tap a scene to preview it. Playing a sample won’t change live sound.';
  }
  function settings(style){
    if(!styles.includes(style))return;
    dismiss();
    pending=[];
    mode=style;
    for(const el of panel.querySelectorAll('[data-style]'))el.setAttribute('aria-pressed',String(el.dataset.style===mode));
    choices.innerHTML=Object.entries(samples).map(([id,e])=>
      `<button data-sample="${id}" aria-label="Preview ${labels[id]}">${mascot(poses[e.bucket][0])}<span>${labels[id]}</span></button>`).join('');
    soundUI();
    fillHistory();
    if(panel.open)choose(selected || 'split');
  }
  function setStyle(style){
    settings(style);
    try{localStorage.setItem(storageKey,style)}catch{}
  }
  function toggleSound(){
    dismiss();
    const enabled=mode==='off' || !audio.enabled;
    if(mode==='off')setStyle('clean');
    audio.configure({enabled});
    if(panel.open)choose(selected || 'split');
  }
  function playPreview(sound){
    if(selected && !(sound && current.silentPreview)){
      current=compose(samples[selected],false,firstPlay && selected==='split');
    }
    current.silentPreview=!sound;
    if(selected==='split' && rude() && audio.jokes)firstPlay=false;
    present(current,selected?'Preview':'Replay',sound);
  }
  function closeCurrent(){
    dismiss();
    pending=[];
  }
  launcher.onclick=()=>{
    closeCurrent();
    panel.showModal();
    panel.scrollTop=0;
    settings(mode);
  };
  panel.onclick=e=>{
    const button=e.target.closest('button');
    if(e.target===panel || button?.matches('.rx-close')){panel.close();return}
    if(!button)return;
    if(button.dataset.sample){
      choose(button.dataset.sample);
      playPreview(false);
    } else if(button.dataset.style)setStyle(button.dataset.style);
    else if(button.id==='sndTog')toggleSound();
    else if(button.id==='roastTog'){
      audio.configure({jokes:!audio.jokes});choose(selected || 'split');
    } else if(button===playButton){
      if(running && panel.dataset.playing==='audible'){
        dismiss();words(paint(stage,current,selected?'Preview':'Replay'),current,'still');
      } else playPreview(true);
    }
  };
  panel.querySelector('#sndVol').oninput=e=>audio.configure({volume:Number(e.target.value)});
  panel.addEventListener('keydown',e=>e.stopPropagation());
  panel.addEventListener('close',()=>{
    closeCurrent();
    const url=new URL(location.href);
    if(url.searchParams.get('reactions')!=='1')return;
    url.searchParams.delete('reactions');
    window.history.replaceState(window.history.state,'',url);
  });
  banner.querySelector('button').onclick=closeCurrent;
  window.addEventListener('storage',e=>{if(e.key===storageKey)settings(e.newValue || 'filthy')});
  document.addEventListener('match-sound',soundUI);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)closeCurrent()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeCurrent()});

  function next(){
    if(running || !pending.length || panel.open || document.hidden)return;
    const e=pending.shift();
    present(e,e.acca?'Acca':'Update',audio.enabled);
  }
  function update(model,board,summaries){
    const previous=last;
    last=snapshot(model,board,summaries);
    if(!previous || mode==='off' || last.time-previous.time>120000)return;
    const events=compare(previous,last).map(e=>compose(e));
    if(!events.length)return;
    recent.unshift(...events);
    recent.length=Math.min(recent.length,10);
    if(panel.open){fillHistory();return}
    if(document.hidden)return;
    // Play the two most important calls in order, retaining simultaneous results for replay.
    pending=events.slice(0,2);
    next();
  }
  function roast(model,board){
    if(mode==='off'){launcher.click();return}
    const snap=snapshot(model,board);
    const options=[];
    for(const [key,g] of snap.games){
      g.legs.forEach((legs,i)=>legs.forEach(l=>{
        const lost=l.state==='lost';
        if(!lost && l.state!=='behind')return;
        options.push({who:people[i],kind:lost?'loss':'score',bucket:lost?'dead':'hurt',
          action:lost?'lost':'behind',detail:snap.players[i].name+' · '+l.label,score:scoreText(g),key});
      }));
    }
    if(!options.length){launcher.click();return}
    const e=compose(options[Math.floor(Math.random()*options.length)]);
    pending=[];
    present(e,'Roast',audio.enabled);
  }
  window.ticketReactions={
    get live(){return mode!=='off'},
    toggleSound,roast,reset(){closeCurrent();last=null;recent.length=0},
    update(model,board,summaries){
      try{update(model,board,summaries)}catch(error){console.warn('Match reactions unavailable',error)}
    }
  };
  if(new URLSearchParams(location.search).get('reactions')==='1')launcher.click();
})();
