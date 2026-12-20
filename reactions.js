// scotchisports · the scoreboard, spoken call and mascot use the same event.
(() => {
  'use strict';
  const football = !!document.querySelector('meta[name="ct-build"]');
  const signal = window.sundaySession?.controller.signal;
  const audio = window.matchAudio;
  const voices = window.ticketVoice;
  const roasts=!football && typeof createMatchRoasts==='function'?createMatchRoasts(voices):null;
  let nextShared='sco';
  function voiceFor(e,preview) {
    if(e.who==='stu')return 'sco';
    if(e.who==='bruce')return 'afr';
    if(e.plan)return e.plan.language;
    const language=nextShared;
    if(!preview)nextShared=language==='sco'?'afr':'sco';
    return language;
  }
  const show = window.reactionShow;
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
      const tracked=!!(row.stuLegs.length || row.bruLegs.length);
      const g = row.game;
      const teams = football ? [g.home,g.away] : g.teams;
      const legs = [row.stuLegs,row.bruLegs].map(items => items.map(x=>({
        state:board.state(x), label:board.pick(x), index:x.leg.idx, margin:x.cushion,
        totalSide:x.leg.type==='total'?x.leg.side:null,
        position:board.position?.(x), lossTopic:board.lossTopic?.(x)
      })));
      games.set(row.key, {
        teams:teams.map(t=>t.ab), names:teams.map(t=>t.name), scores:teams.map(t=>Number(t.score)),
        win:board.winChances?.(g), clock:board.clock?.(g),
        tracked, state:g.state, legs, duel:row.duel, late:football ? g.min>=85 : g.period>4 || (g.period===4 && /^[0-2]:|^0[0-2]:/.test(g.clock)),
        plays:summaries?.[g.id]?.data?.scoringPlays || g._scoringPlays
      });
    }
    const players=people.map(who=>({
      name:model[who].name,
      bets:model[who].bets.map(b=>({
        type:b.bet.type.replace(/\s*\(.+\)$/, ''), only:b.bet.only, folds:b.bet.folds,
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
    return {action,team,points:delta,teamName:g.names[side]};
  }
  function compare(previous,current,scoreEvents) {
    const changes=[], events=[];
    const names=current.players.map(p=>p.name);
    for (const [key,game] of current.games) {
      const old=previous.games.get(key);
      if (!old || game.state==='pre' || old.teams.join()!==game.teams.join()) continue;
      const deltas=game.scores.map((n,i)=>n-old.scores[i]);
      if (deltas.some(d=>!Number.isFinite(d) || d<0)) continue;
      const base={key,score:scoreText(game),late:game.late,...scoringPlay(game,deltas)};
      // Use the directions *before* the score. A TD that kills an under
      // settles both picks, so there is no next-score hint after that play.
      if(deltas.some(d=>d>0)){
        base.duelMove=old.duel?.moves.find(x=>!x.team || x.team===base.team);
      }
      if (deltas.some(n=>n>0)) {
        if (!football && game.clock) base.report={before:old,after:game,names};
        scoreEvents.push(base);
        markScore(key,game.teams.filter((_,i)=>deltas[i]>0));
      }
      if (!game.tracked) continue;
      const moves=game.legs.map((legs,i)=>legs.flatMap((leg,j)=>{
        const from=old.legs[i][j];
        if(!from || ['won','lost','push'].includes(from.state)) return [];
        const shift=leg.margin==null || from.margin==null ? 0 : leg.margin-from.margin;
        return from.state!==leg.state || shift ? [{...leg,from:from.state,shift}] : [];
      }));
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
        const belongs=leg=>leg.state===(lost?'lost':'won') && (!bet.only || bet.only.includes(leg.index));
        const matches=changes.filter(c=>c.moves[i].some(belongs));
        if (!matches.length) return;
        const single=matches.length===1 ? matches[0].base : null;
        if (single) used.add(single.key);
        const remaining=player.bets.reduce((n,b)=>n+Math.max(0,b.alive-b.paid),0);
        events.push({...single,score:single?.score || 'Ticket update',who:people[i],remaining,
          action:single?.action || (lost?'out':'in'),kind:lost?'loss':'win',bucket:lost?'dead':'won',
          lossTopic:single && lost ? matches[0].moves[i].find(belongs)?.lossTopic : null,
          acca:true,folds:bet.folds,detail:`${player.name}’s ${bet.type} ${lost?'is out':'is in'}`,priority:5});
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
      if(base.duelMove && !lost.some(Boolean) && !won.some(Boolean) && deltas.some(n=>n>=2)){
        const i=base.duelMove.up, other=1-i;
        event={kind:'split',bucket:'rival',who:people[other],priority:4,
          totalSide:game.legs[other].find(l=>l.totalSide)?.totalSide,
          detail:names[i]+' helped · '+names[other]+' hurt'};
      } else if (loser>=0 && (scored || lost[loser])) {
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
        const changedSide=moves[people.indexOf(who)]?.find(l=>l.totalSide && l.shift);
        event={totalSide:changedSide?.totalSide,kind:split?'split':'score',bucket,who,detail,priority:split?4:bucket==='score'?1:2};
      }
      if(event) events.push({...base,...event,lossTopic:lost[people.indexOf(event.who)]?.lossTopic});
    }
    return events.sort((a,b)=>b.priority-a.priority);
  }

  // Shuffle without replacement across visits. Replaying a call never consumes a new line.
  let decks={};
  try { decks=JSON.parse(localStorage.getItem('ss.call-decks.1')) || {}; } catch {}
  function draw(slot,items,first,avoid) {
    const deck=decks[slot] ||= {left:[]};
    if (!deck.left.length) {
      deck.left=[...items];
      for(let i=deck.left.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [deck.left[i],deck.left[j]]=[deck.left[j],deck.left[i]];
      }
      if(deck.left.at(-1)===deck.last) deck.left.unshift(deck.left.pop());
    }
    if(avoid!==undefined && deck.left.length>1 && deck.left.at(-1)===avoid)deck.left.unshift(deck.left.pop());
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
  const mascot=p=>Number.isInteger(p) ? show.sprite(p,rude()) : `<span aria-hidden="true" class="rx-art rx-${safePose(p)}"></span>`;
  const special={rival:'rival',won:'won',party:'party',up:'up',dead:'dead',hurt:'hurt',both:'dead',late:'late',score:'score'};

  const groups={rival:'split',score:'score',won:'win',dead:'loss',hurt:'hurt',both:'both',party:'party',late:'late',up:'win'};
  const roster=Object.fromEntries(Object.keys(samples).map(key=>[key,show.roles.filter(r=>r.group===key).map(r=>r.id)]));
  function compose(e, fixed=false, first=false, requested=0, reserved) {
    const language=voiceFor(e,fixed);
    const voice=voices[language];
    const variant=e.late && e.team && e.bucket!=='late' && draw('late',[0,1,2])===0?'late':e.bucket;
    const bad=['rival','hurt','dead','both'].includes(e.bucket);
    const clean=bad?'cleanBad':['score','late'].includes(e.bucket)?'cleanScore':'cleanGood';
    const clip=rude() && audio.jokes && roasts?.choose(language,e,reserved?.[language]);
    if(clip && reserved)reserved[language].add(clip.id);
    const withJoke=audio.jokes && (!rude() || !roasts || !!clip);
    const bank=clip?clip.bank:rude()?variant:clean;
    const role=e.who==='bruce'?'bro':e.who;
    const exact=first && role==='bro' && bank==='rival';
    const pick=(key,items,force)=>fixed ? items[0] : draw(key,items,force);
    const greeting=role+pick('hail'+role,[0,1,2],exact?0:undefined);
    const id=clip?clip.id:pick('line'+language+bank,Object.keys(voice[bank]),exact?'0':undefined);
    const en=language==='afr' && withJoke && roasts?.translation(bank,id);
    const pack=football?'clubs':'nfl';
    const name=voice[pack][e.team]?.[0] || e.teamName || e.team;
    const finish=voice.calls[e.action][0];
    let call=[['calls',e.action]], custom;
    if(e.team) {
      if(voice[e.action]?.[e.team]) call=[[e.action,e.team]];
      else if(voice[pack][e.team]) call.unshift([pack,e.team]);
      else custom=name+', '+finish;
    }
    const group=groups[variant];
    const featured={split:1,loss:100,party:49,score:50,win:99,both:32,hurt:20,late:62};
    const pose=requested || (fixed ? featured[group] : pick('show4'+group,roster[group],exact?1:undefined));
    const plan={
      language,roastId:clip?.id,
      translation:en?[[en.bank,en.id]]:[],english:en?.text,
      intro:withJoke?[['calls',greeting]]:[],
      joke:withJoke?[[bank,id]]:[],call,custom,
      flight:pick('flight',[0,1,2,3]),finish:special[variant],pose,
      who:withJoke?voice.calls[greeting][0]:'', line:withJoke?voice[bank][id][0]:'',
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
      <button class="rx-all" aria-expanded="false" aria-controls="rx-library"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><path d="M0 0h6v6H0zm8 0h6v6H8zM0 8h6v6H0zm8 0h6v6H8z"/></svg><span>All 100</span></button>
      <button class="rx-close" aria-label="Close reactions" autofocus>${closeIcon}</button>
    </div>
    <div id="rx-library" hidden>
      <div class="rx-filters" role="group" aria-label="Filter animations"></div>
      <div class="rx-library-grid"></div>
    </div>
    <div class="rx-stage"></div>
    <div class="rx-seek">
      <span class="rx-id"></span><b></b>
      <button data-step="-1" aria-label="Previous animation"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
      <button data-step="shuffle" aria-label="Shuffle all animations"><svg viewBox="0 0 24 24"><path d="M3 6h2c7 0 6 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3"/></svg></button>
      <button data-step="1" aria-label="Next animation"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>
    </div>
    <div class="rx-console">
      <div class="rx-source"><small>Demo game</small><b></b></div>
      <button class="rx-play"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M4 2L18 10L4 18Z" fill="currentColor"/></svg><span>Play with sound</span></button>
    </div>
    <div class="rx-voices" role="group" aria-label="Preview player voices">
      <button data-listen="stu" aria-label="Play Scotchi’s Scottish English voice"><b>Scotchi</b> Scottish</button>
      <button data-listen="bruce" aria-label="Play Boet’s Afrikaans voice"><b>Boet</b> Afrikaans</button>
    </div>
    <div class="rx-choices" role="group" aria-label="Choose a preview"></div>
    <div class="rx-controls">
      <div class="rx-settings"><b>Live reactions</b>
        <div role="group" aria-label="Live reaction style">${styles.map(style=>
          `<button data-style="${style}">${style}</button>`).join('')}</div>
      </div>
      <div class="rx-mixer">
        <button id="roastTog" aria-pressed="true">Roasts</button>
        <span id="rx-audio-state"></span>
      </div>
      <p role="status"></p>
    </div>
    <div class="rx-history" hidden><b>Replay this session</b><div></div></div>`;
  const banner=document.createElement('div');
  banner.className='rx-alert';
  banner.hidden=true;
  banner.innerHTML=`<div class="rx-stage"></div><button class="rx-jump" hidden><b></b><span></span><strong>Show game ↗</strong></button><button class="rx-close" aria-label="Dismiss reaction">${closeIcon}</button>`;
  const announcer=document.createElement('div');
  announcer.className='rx-a11y';
  announcer.setAttribute('role','status');
  const resumeSound=document.createElement('button');
  resumeSound.type='button';
  resumeSound.className='rx-resume';
  resumeSound.hidden=true;
  resumeSound.setAttribute('aria-label','Resume sound for live calls and roasts');
  resumeSound.innerHTML=`<svg viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="20" fill="#101807"/>
    <path d="M8 16h5l7-6v20l-7-6H8Z" fill="#c0fa46"/>
    <path d="M24 15q5 5 0 10m4-14q9 9 0 18" fill="none" stroke="#c0fa46" stroke-width="2.5" stroke-linecap="round"/>
  </svg><span>Click for sound<small>Live calls and roasts are muted</small></span>
  <span class="rx-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>`;
  resumeSound.onclick=audio.unlock;
  document.body.append(panel,banner,announcer,resumeSound);
  const stage=panel.querySelector('.rx-stage');
  const source=panel.querySelector('.rx-source');
  const choices=panel.querySelector('.rx-choices');
  const library=panel.querySelector('#rx-library');
  const allButton=panel.querySelector('.rx-all');
  const seek=panel.querySelector('.rx-seek');
  let filter='all', galleryScroll=0;
  function showId(pose) {
    seek.querySelector('.rx-id').textContent=show.number(pose)+' / 100';
    seek.querySelector('b').textContent=show.roles[pose-1].name;
  }
  function fillLibrary(){
    library.querySelector('.rx-filters').innerHTML=Object.entries({all:'All',...labels}).map(([key,title])=>
      `<button data-group="${key}" aria-pressed="${key===filter}">${title}</button>`).join('');
    library.querySelector('.rx-library-grid').innerHTML=show.roles.filter(r=>filter==='all'||r.group===filter).map(r=>
      `<button data-pose="${r.id}" aria-pressed="${r.id===current?.plan.pose}"><small>${show.number(r.id)}</small>${mascot(r.id)}<span>${r.name}</span></button>`).join('');
  }
  function browse(open) {
    dismiss();
    if(!open)galleryScroll=panel.scrollTop;
    library.hidden=!open;
    panel.toggleAttribute('data-browse',open);
    allButton.setAttribute('aria-expanded',String(open));
    allButton.querySelector('span').textContent=open?'Back':'All 100';
    panel.scrollTop=0;
    if(open){
      fillLibrary();
      panel.scrollTop=galleryScroll;
    }else{
      library.querySelector('.rx-library-grid').replaceChildren();
      if(current)words(paint(stage,current,selected?'Preview':'Replay'),current,'still');
    }
  }
  function selectPose(id) {
    if(!library.hidden)browse(false);
    const scene=show.roles[id-1];
    choose(scene.group,id);
    playPreview(false,id);
    playButton.focus({preventScroll:true});
  }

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
  // A score can arrive off screen, during another call, or before audio loads.
  // Track the game key across board redraws, not the lifetime of a card element.
  const highlights=new Map();
  const gameCard=key=>key && document.querySelector(`[data-g="${CSS.escape(key)}"]`);
  const redraw=new MutationObserver(()=>{
    for(const [key,mark] of highlights) attachMark(key,mark);
  });
  function attachMark(key,mark){
    const card=gameCard(key);
    if(!card || mark.card===card)return;
    mark.card=card;
    card.classList.add('rx-changed');
    card.classList.toggle('rx-still',mode==='off' || !canMove());
    const names=card.querySelectorAll('.pb-ab,.hh-ab,.ft-ab,.t-ab');
    names.forEach((name,index)=>{
      if(!mark.teams.includes(name.textContent.trim()))return;
      name.closest('.pb-tm,.hh-tm,.ft-tm,.t-tm')?.classList.add('rx-scorer');
      card.querySelectorAll('.hh-sc span:not(.dash)')[index]?.classList.add('rx-scorer');
    });
  }
  function unmark(key){
    const mark=highlights.get(key);
    if(!mark)return;
    clearTimeout(mark.timer);
    mark.card?.classList.remove('rx-changed','rx-still');
    mark.card?.querySelectorAll('.rx-scorer').forEach(el=>el.classList.remove('rx-scorer'));
    highlights.delete(key);
    if(!highlights.size)redraw.disconnect();
  }
  function clearScores(){for(const key of highlights.keys())unmark(key)}
  function markScore(key,teams){
    if(!key)return;
    unmark(key);
    const mark={teams,timer:setTimeout(()=>unmark(key),9000)};
    if(!highlights.size)redraw.observe(document.getElementById('app'),{childList:true});
    highlights.set(key,mark);
    attachMark(key,mark);
  }
  const jump=banner.querySelector('.rx-jump');
  function locateGame(e,src){
    if(!e.key)return;
    const teams=e.team?[e.team]:highlights.get(e.key)?.teams || [];
    markScore(e.key,teams);
    const card=gameCard(e.key);
    const action=voices.sco.calls[e.action]?.[0]?.replace(/!$/,'') || 'Update';
    jump.querySelector('b').textContent=e.team ? e.team+' +'+e.points : action;
    jump.querySelector('span').textContent=e.score;
    jump.querySelector('strong').hidden=!card;
    jump.disabled=!card;
    jump.hidden=false;
    // Keep the animation clear of the scoreboard whenever the game is near the top.
    if(src && src.getBoundingClientRect().top<banner.offsetHeight+24)banner.classList.add('rx-low');
    jump.onclick=()=>{
      const target=gameCard(e.key);
      if(!target)return;
      if(target.hidden)document.querySelector('[data-filter="all"]')?.click();
      markScore(e.key,teams);
      target.scrollIntoView({block:'center',behavior:canMove()?'smooth':'instant'});
      target.focus({preventScroll:true});
      closeCurrent();
    };
  }
  // Fill the enlarged card from one score snapshot, even if another poll
  // arrives while two simultaneous calls are waiting to play.
  function scoreReport(copy,event) {
    const {before,after,names}=event.report;
    const make=(parent,tag,cls,text)=>{
      const node=document.createElement(tag);
      node.className=cls;
      if (text!=null) node.textContent=text;
      parent.append(node);
      return node;
    };
    copy.classList.add('rx-report');
    copy.querySelector('.tether-box')?.remove();
    copy.querySelector('.swing-summary')?.remove();
    copy.querySelector('.duel-live')?.remove();
    copy.querySelector('.extra-pick')?.remove();
    if(event.duelMove){
      const up=event.duelMove.up;
      const swing=make(copy,'div','duel-line duel-live'+(before.duel.direct?' direct':''));
      make(swing,'strong','duel-title',before.duel.direct?'HEAD-TO-HEAD':'THIS SCORE');
      const move=make(swing,'span','duel-move');
      make(move,'span','duel-up','↑ '+names[up]);
      make(move,'span','duel-down','↓ '+names[1-up]);
    }
    const mid=copy.querySelector('.pb-mid');
    if (!mid) return;
    const action={td:'Touchdown',fg:'Field goal',safety:'Safety',one:'Extra point',two:'Two points'};
    const heading=event.team ? event.team+' '+(action[event.action]||'score')+' +'+event.points : 'Score update';
    mid.replaceChildren();
    make(mid,'small','rx-time',after.clock);
    make(mid,'strong','rx-play-title',heading);
    make(mid,'span','rx-was','Was '+scoreText(before));
    const sides=copy.querySelectorAll('.pb-tm');
    sides.forEach((el,i)=>{
      el.classList.toggle('rx-scorer',after.scores[i]>before.scores[i]);
      el.querySelector('.pb-sc').textContent=after.scores[i];
    });

    const chances=make(copy,'section','rx-chances');
    const wp=after.win, old=before.win;
    const team=i=>{
      const cell=make(chances,'div','rx-chance');
      make(cell,'b','',after.teams[i]);
      make(cell,'strong','',wp[i].toFixed(1)+'%');
      if (old) make(cell,'small','', 'was '+old[i].toFixed(1)+'%');
    };
    if (wp) team(0);
    const title=make(chances,'div','rx-chance-label','ESPN');
    make(title,'span','','Game win chance');
    if (wp) {
      if (wp[2]) make(title,'small','','Tie '+wp[2]+'%');
      team(1);
      const rail=make(chances,'div','rx-rail');
      for (const i of [0,2,1]) make(rail,'i','').style.flexGrow=wp[i];
    } else {
      chances.classList.add('rx-waiting');
      make(chances,'b','',after.state==='post'?'Final score':'Awaiting latest play');
    }
    const picks=make(copy,'div','rx-positions');
    for (const i of [0,1]) {
      const cell=make(picks,'section','rx-position '+people[i]);
      const header=make(cell,'div','rx-owner');
      make(header,'b','',names[i]);
      const items=after.legs[i];
      if (!items.length) { make(cell,'strong','rx-bet','No pick'); continue; }
      // Where a game has several selections, lead with the one that changed.
      const leg=(event.duelMove && items.find(l=>l.margin!=null)) ||
        items.find(l=>before.legs[i].some(x=>x.index===l.index && x.state!==l.state)) || items[0];
      const prior=before.legs[i].find(x=>x.index===leg.index);
      const {title,value,need,status,metric}=leg.position;
      const locked=event.acca && event.who===people[i];
      const states={won:'Won',lost:'Lost',ahead:'Ahead',behind:'Behind',push:'Push',level:'Level',check:'Check',waiting:'Upcoming'};
      const tone=status==='In play'?'open':leg.state;
      const fold=event.folds?event.folds+'-fold':'Acca';
      make(header,'span','rx-result '+tone,locked?fold+(event.kind==='win'?' won':' out'):status||states[leg.state]);
      make(cell,'strong','rx-bet',title+(items.length>1?' +'+(items.length-1)+' more':''));
      const from=prior?.position?.value;
      if (value) {
        const line=make(cell,'div','rx-change');
        if (metric) make(line,'span','',metric);
        if (from && from!==value) make(line,'span','',from+' →');
        make(line,'b','',value);
      }
      if (need) make(cell,'div','rx-need',need);
      if(locked && event.remaining)make(cell,'div','rx-need',event.remaining.toLocaleString('en-GB')+
        (event.remaining===1?' line still open':' lines still open'));
    }
  }

  // The real tile stays in its grid slot throughout the broadcast. Animate a
  // non-interactive copy so a poll, scroll or re-sort cannot move its neighbours.
  let spotlight,finishZoom,zoomDone;
  function endZoom(){
    finishZoom?.();
    finishZoom=zoomDone=null;
    spotlight?.remove();
    spotlight=null;
  }
  function zoomGame(event){
    const {key}=event;
    const src=gameCard(key);
    if(!canMove() || !src?.matches('.gcard:not([hidden])') || panel.open ||
       document.hidden || document.querySelector('#mbg.open'))return;
    const start=src.getBoundingClientRect();
    if(!start.width || !start.height)return;
    endZoom();
    const layer=document.createElement('div');
    layer.className='rx-spotlight';
    layer.setAttribute('aria-hidden','true');
    const copy=src.cloneNode(true);
    copy.inert=true;
    copy.removeAttribute('data-g');
    copy.removeAttribute('tabindex');
    copy.classList.remove('rx-changed');
    copy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
    if (event.report) scoreReport(copy,event);
    else copy.style.width=start.width+'px';
    layer.append(copy);
    document.body.append(layer);
    spotlight=layer;
    zoomDone=new Promise(done=>{finishZoom=done});
    const w=layer.clientWidth,h=layer.clientHeight;
    // Keep the announcer and the ticket impact in view at the same time.
    const call=banner.getBoundingClientRect();
    const low=banner.classList.contains('rx-low');
    const side=call.width && call.width<w*.5 && h<530;
    const left=side?call.right:0;
    const top=side || low?0:call.bottom;
    const bottom=!side && low?call.top:h;
    const {width,height}=copy.getBoundingClientRect();
    const scale=Math.min((w-left-28)/(width+8),(bottom-top-32)/(height+8));
    if(scale<=0 || (!event.report && scale<.8)){endZoom();return}
    const tx=(w+left-width*scale)/2,ty=(bottom+top-height*scale)/2;
    const expanded=`translate3d(${tx}px,${ty}px,0) scale(${scale})`;
    const original=rect=>{
      const y=Math.min(h,Math.max(-rect.height,rect.top));
      return `translate3d(${rect.left}px,${y}px,0) scale(${rect.width/width},${rect.height/height})`;
    };
    const out=copy.animate([{transform:original(start)},{transform:expanded}],{
      duration:425,easing:'cubic-bezier(.19,.83,.27,1)',fill:'forwards'
    });
    layer.animate([{backgroundColor:'transparent'},{backgroundColor:'rgba(4,8,14,.92)'}],{duration:340,fill:'forwards'});
    function shrink(){
      if(spotlight!==layer)return;
      layer.onclick=null;
      const dest=gameCard(key)?.getBoundingClientRect();
      const from=getComputedStyle(copy).transform;
      out.cancel();
      layer.animate([{backgroundColor:getComputedStyle(layer).backgroundColor},{backgroundColor:'transparent'}],{duration:365,fill:'forwards'});
      const back=copy.animate([{transform:from},dest?.width?{transform:original(dest)}:{opacity:0,transform:from}],
        {duration:365,easing:'cubic-bezier(.49,0,.2,1)',fill:'forwards'});
      back.onfinish=()=>{if(spotlight===layer)endZoom()};
    }
    layer.onclick=shrink;
    out.onfinish=()=>{
      if(spotlight===layer && layer.onclick)setTimeout(()=>{if(layer.onclick)shrink()},event.report?5000:1650);
    };
  }
  window.addEventListener('resize',endZoom,{signal});
  reduced.addEventListener('change',endZoom,{signal});
  function launch(frame,e) {
    const src=origin(e);
    if (panel.open) {
      source.classList.add('rx-previewing');
    } else {
      locateGame(e,src);
      if(e.points || e.action==='scores')zoomGame(e);
    }
    if(!canMove())return;
    const dest=frame.querySelector('.rx-character').getBoundingClientRect();
    const rect=src?.getBoundingClientRect();
    const x0=rect ? rect.left+rect.width*.49 : innerWidth/2;
    const y0=rect ? Math.min(innerHeight-10,Math.max(12,rect.top+rect.height*.35)) :
      innerHeight*.82;
    const dx=dest.left+dest.width/2-x0,dy=dest.top+dest.height/2-y0;
    const side=x0>innerWidth*.5?-1:1;
    const size=dest.width;
    const scene=show.roles[e.plan.pose-1];
    const keys=Array.from({length:30},(_,i)=>{
      const t=i/29;
      const flight=show.trajectory(scene,t,Math.min(170,innerWidth*.25),side);
      const x=x0+dx*t+flight.x,y=y0+dy*t-flight.y;
      return {transform:`translate3d(${x-size/2}px,${y-size/2}px,0) rotate(${flight.angle}deg) scale(${flight.scale})`};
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
    frame.dataset.scene=e.plan.pose;
    if(target===stage)showId(e.plan.pose);
    frame.dataset.finish=e.plan.finish;
    frame.dataset.who=e.who;
    frame.dataset.voice=e.plan.language;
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
  function words(frame,e,phase,duration=1) {
    const {who,line,team,finishText,finish}=e.plan;
    const box=frame.querySelector('.rx-shout');
    box.lang=e.plan.language==='afr' && phase!=='english'?'af-ZA':'en-GB';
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
    } else if (phase==='english'){
      text('small','In English');
      text('em',e.plan.english);
    } else if (phase==='joke' || phase==='still' && line){
      text('small',who);
      text('em',line);
      if(phase==='joke' && canMove()){
        const scene=show.roles[e.plan.pose-1];
        show.gesture(frame,scene,duration);
        show.effect(frame,scene,false);
      }
    } else {
      if (team) text('strong',team);
      else if (e.acca) text('small',e.who==='bruce'?'Boet':'Scotchi');
      text('strong',finishText);
      if(phase==='call') {
        // The punchline hands over to the play, with the team on the final beat.
        const character=frame.querySelector('.rx-character');
        const scene=show.roles[e.plan.pose-1];
        if(e.team && e.plan.who && (scene.id===1 || scene.id%4===0)) character.innerHTML=mascot(ball);
        if(canMove()){
          show.effect(frame,scene,true);
          if(!e.plan.who)show.gesture(frame,scene,duration);
          if(['won','party','rival'].includes(finish))burst(frame,finish);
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
    endZoom();
    serial++;
    audio.stop();
    source.classList.remove('rx-previewing');
    banner.classList.remove('rx-low');
    jump.hidden=true;
    jump.onclick=null;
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
        const description=[e.plan.who,e.plan.line,e.plan.team,e.plan.finishText,e.plan.english,e.score,e.detail].filter(Boolean).join(' ');
        if(!preview)announcer.textContent=description;
        else frame.setAttribute('aria-label',description);
      } else {
        if(phase==='joke' && e.plan.roastId && (!preview || sound) && label!=='Replay'){
          roasts.heard(e.plan.language,e.plan.roastId);
        }
        words(frame,e,phase,duration);
      }
    });
    // Calls without a roast can end well before the five-second reading time.
    if(ticket===serial && !preview && zoomDone)await zoomDone;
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


  function choose(kind,pose=0) {
    dismiss();
    selected=kind;
    current=compose(samples[kind],true,false,pose);
    current.silentPreview=!!pose;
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
        // A hot update can replace an entire audio bank between a play and a replay.
        const plan=event.plan;
        const [bank,id]=plan.joke[0] || [];
        const sameLine=!bank || voices[plan.language][bank]?.[id]?.[0]===plan.line;
        const sameEnglish=!bank || plan.language!=='afr' || !roasts ||
          roasts.translation(bank,id)?.text===plan.english;
        current=plan.style===mode && plan.jokes===audio.jokes && sameLine && sameEnglish?event:compose(event);
        source.querySelector('small').textContent='Replay';
        source.querySelector('b').textContent=current.score;
        panel.scrollTop=0;
        words(paint(stage,current,'Replay'),current,'still');
        present(current,'Replay',true);
      };
      return button;
    }));
  }
  function audioState(){
    const off=mode==='off';
    resumeSound.hidden=off || audio.awake;
    panel.querySelector('#rx-audio-state').textContent=off?'Live sound off':
      audio.awake?'Sound on · Device volume':'Tap to resume sound';
  }
  function soundUI(){
    audioState();
    panel.querySelector('#roastTog').setAttribute('aria-pressed',String(audio.jokes));
    note.textContent=mode==='off'?'Live reactions and audio are off. Previews still work.':
      !audio.jokes?'You’ll hear the play without the roast.':
      rude() && roasts?`18+ · ${roasts.count} roasts. Scotchi in Scottish English. Boet in Afrikaans, then English.`:
      roasts?'Afrikaans jokes are followed by their English translation.':
      'Shared calls alternate between Scottish English and Afrikaans.';
  }
  function settings(style){
    if(!styles.includes(style))return;
    dismiss();
    pending=[];
    mode=style;
    if(mode!=='off' && !audio.awake)audio.unlock();
    for(const el of panel.querySelectorAll('[data-style]'))el.setAttribute('aria-pressed',String(el.dataset.style===mode));
    choices.innerHTML=Object.entries(samples).map(([id,e])=>
      `<button data-sample="${id}" aria-label="Preview ${labels[id]}">${mascot(poses[e.bucket][0])}<span>${labels[id]}</span></button>`).join('');
    soundUI();
    fillHistory();
    if(panel.open)choose(selected || 'split',selected?current?.plan.pose:0);
    if(!library.hidden)fillLibrary();
  }
  function setStyle(style){
    settings(style);
    try{localStorage.setItem(storageKey,style)}catch{}
  }
  function playPreview(sound,pose=0){
    if(selected && !(sound && current.silentPreview)){
      current=compose(samples[selected],false,firstPlay && selected==='split',pose);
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
    if(!library.hidden)browse(false);
    panel.scrollTop=0;
    settings(mode);
  };
  panel.onclick=e=>{
    const button=e.target.closest('button');
    if(e.target===panel || button?.matches('.rx-close')){closeCurrent();panel.close();return}
    if(!button)return;
    if(button===allButton){browse(library.hidden);return}
    if(button.dataset.group){
      filter=button.dataset.group;
      fillLibrary();
      library.querySelector('[aria-pressed=true]').focus({preventScroll:true});
      panel.scrollTop=0;
      return;
    }
    if(button.dataset.pose){selectPose(Number(button.dataset.pose));return}
    if(button.dataset.step){
      const id=current.plan.pose;
      const step=button.dataset.step;
      const next=step==='shuffle'?draw('shuffle100',show.roles.map(r=>r.id),undefined,id):(id-1+Number(step)+100)%100+1;
      selectPose(next);
      button.focus({preventScroll:true});return;
    }
    if(button.dataset.listen){
      const who=button.dataset.listen;
      selected=null;
      const detail=who==='stu'?'Boet ahead · Scotchi behind':samples.split.detail;
      current=compose({...samples.split,who,detail});
      for(const el of choices.children)el.setAttribute('aria-pressed','false');
      source.querySelector('small').textContent=who==='stu'?'Scottish':current.plan.english?'Afrikaans + English':'Afrikaans';
      source.querySelector('b').textContent=current.score;
      present(current,'Preview',true);
      return;
    }
    if(button.dataset.sample){
      choose(button.dataset.sample);
      playPreview(false);
    } else if(button.dataset.style)setStyle(button.dataset.style);
    else if(button.id==='roastTog'){
      audio.setJokes(!audio.jokes);choose(selected || 'split',selected?current?.plan.pose:0);
    } else if(button===playButton){
      if(running && panel.dataset.playing==='audible'){
        dismiss();words(paint(stage,current,selected?'Preview':'Replay'),current,'still');
      } else playPreview(true);
    }
  };
  panel.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape' && !library.hidden){e.preventDefault();browse(false);allButton.focus()}
    if(library.hidden && e.target.tagName!=='INPUT' && ['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();panel.querySelector(`[data-step="${e.key==='ArrowLeft'?'-1':'1'}"]`).click();
    }
  });
  // Stop the preview synchronously. The native close event is queued and can
  // otherwise cancel an unrelated score that arrived after the dialog closed.
  panel.addEventListener('cancel',closeCurrent);
  panel.addEventListener('close',()=>{
    const url=new URL(location.href);
    if(!['1','all'].includes(url.searchParams.get('reactions')))return;
    url.searchParams.delete('reactions');
    window.history.replaceState(window.history.state,'',url);
  });
  banner.querySelector('.rx-close').onclick=closeCurrent;
  document.addEventListener('audio-state',audioState,{signal});
  window.addEventListener('storage',e=>{if(e.key===storageKey)settings(e.newValue || 'filthy')},{signal});
  document.addEventListener('match-sound',soundUI,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)closeCurrent()},{signal});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeCurrent()},{signal});

  function next(){
    if(running || !pending.length || panel.open || document.hidden)return;
    const e=pending.shift();
    present(e,e.acca?'Acca':'Update',true);
  }
  function update(model,board,summaries){
    const previous=last;
    last=snapshot(model,board,summaries);
    if(!previous || last.time-previous.time>120000)return;
    const scoreEvents=[];
    const changes=compare(previous,last,scoreEvents);
    if(mode==='off')return;
    // Reserve distinct lines for simultaneous scores, but only mark them as
    // heard when their audio/caption cue is reached. Cancelled calls stay fresh.
    const reserved={sco:new Set(),afr:new Set()};
    const events=changes.map(e=>compose(e,false,false,0,reserved));
    if(!events.length){
      // An extra point or an unpicked game may have no spoken call.
      if(!running && scoreEvents.length)zoomGame(scoreEvents[0]);
      return;
    }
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
          lossTopic:l.lossTopic,totalSide:l.totalSide,action:lost?'lost':'behind',detail:snap.players[i].name+' · '+l.label,score:scoreText(g),key});
      }));
    }
    if(!options.length){launcher.click();return}
    const e=compose(options[Math.floor(Math.random()*options.length)]);
    pending=[];
    present(e,'Roast',true);
  }
  signal?.addEventListener('abort',()=>{clearScores();endZoom()},{once:true});
  window.ticketReactions={
    get busy(){return running || !!spotlight || !banner.hidden || !!pending.length},
    get history(){return {recent,nextShared}},
    restore(history,model,board,summaries){
      if (history) { recent.push(...history.recent);nextShared=history.nextShared; }
      last=snapshot(model,board,summaries);
    },
    get live(){return mode!=='off'},
    roast,reset(){closeCurrent();clearScores();last=null;recent.length=0},
    update(model,board,summaries){
      try{update(model,board,summaries)}catch(error){console.warn('Match reactions unavailable',error)}
    }
  };
  if(mode!=='off')audio.unlock();
  audioState();
  const view=new URLSearchParams(location.search).get('reactions');
  if(view==='1' || view==='all')launcher.click();
  if(view==='all')browse(true);
})();
