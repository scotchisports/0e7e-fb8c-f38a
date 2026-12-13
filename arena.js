// scotchisports · one playback clock for the announcer, stadium mix and animation.
(() => {
  'use strict';
  const ft = !!document.querySelector('meta[name="ct-build"]');
  const prefix = ft ? 'ct_' : 'st_';
  const roster = window.ticketVoice;
  const cache = new Map();
  let ctx, master, active, spoken;
  function saved(key, fallback) {
    try { return localStorage.getItem(prefix + key) ?? fallback; } catch { return fallback; }
  }
  const audio = window.matchAudio = {
    jokes: saved(ft ? 'roasts' : 'banter','on') === 'on',
    get awake() { return ctx?.state === 'running'; },
    unlock, play, stop, preload,
    setJokes(on) {
      audio.jokes = on;
      try { localStorage.setItem(prefix + (ft ? 'roasts' : 'banter'),on ? 'on' : 'off'); } catch {}
      stop();
      document.dispatchEvent(new Event('match-sound'));
    }
  };

  function unlock() {
    try {
      if (!ctx || ctx.state === 'closed') {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        ctx.onstatechange = () => document.dispatchEvent(new Event('audio-state'));
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -7;
        limiter.ratio.value = 8;
        limiter.knee.value = 5;
        limiter.attack.value = .003;
        limiter.release.value = .105;
        master.connect(limiter).connect(ctx.destination);
        preload(['arena','sco/calls','afr/calls']);
      }
      if (ctx.state !== 'running') ctx.resume().catch(()=>{});
    } catch {}
  }
  // Reloads create a fresh audio context. Try immediately, then retry on a real
  // gesture or when returning from another app. Never toggle a saved mute flag.
  function resume() {
    if (!document.hidden && !audio.awake && window.ticketReactions?.live) unlock();
  }
  for (const type of ['click','keydown','touchend']) {
    window.addEventListener(type, resume, {capture:true,passive:true});
  }
  window.addEventListener('pageshow', resume);
  document.addEventListener('visibilitychange', resume);
  async function load(bank) {
    if (!ctx) return null;
    if (cache.has(bank)) {
      const data = cache.get(bank);
      cache.delete(bank);
      cache.set(bank,data);
      return data;
    }
    const result = fetch(`calls/${bank}.mp3?v=2`,{cache:'force-cache'}).then(response=>{
      if (!response.ok) throw Error(response.status);
      return response.arrayBuffer();
    }).then(bytes=>ctx.decodeAudioData(bytes)).catch(()=>{cache.delete(bank);return null});
    cache.set(bank,result);
    if (cache.size > 6) cache.delete(cache.keys().next().value);
    return result;
  }
  function preload(banks) { return Promise.all([...new Set(banks)].map(load)); }
  function stop() {
    if (!active) return;
    const token=active;
    active=null;
    cancelAnimationFrame(token.frame);
    if (spoken) { window.speechSynthesis?.cancel(); spoken=null; }
    for (const node of token.nodes) { try { node.stop(); } catch {} }
    token.finish(false);
  }

  // Each segment uses a pre-cut start and duration. Schedule them before the launch
  // so a slow clip fetch cannot put the announcer a play behind the graphics.
  function play(plan, sound, onPhase) {
    stop();
    if (sound) unlock();
    return new Promise(resolve => {
      const token = active = {nodes:[],finish:resolve};
      async function start() {
        const groups = [plan.intro,plan.joke,plan.call].map(part => (part || []).map(pair => {
          const [bank, id] = pair;
          const [text,offset,duration] = roster[plan.language][bank][id];
          return {bank:plan.language+'/'+bank,text,offset,duration};
        }));
        const banks = [...new Set(['arena', ...groups.flat().map(c=>c.bank)])];
        let buffers = {};
        if (sound && ctx) {
          // A slow file must not discard all the recordings already downloaded.
          const ready={};
          const fetching=Promise.all(banks.map(async bank=>{ready[bank]=await load(bank)}));
          const limit=document.querySelector('.rx-panel[open]') ? 10000 : 5000;
          await Promise.race([fetching,new Promise(r=>setTimeout(r,limit))]);
          if (active !== token) return;
          if (audio.awake) buffers={...ready};
        }
        const vo = sound && audio.awake;
        const now = () => vo ? ctx.currentTime : performance.now()/1000;
        const startAt = now() + .05;
        function queue(c, t, gain) {
          if (!vo || !buffers[c.bank]) return;
          const src=ctx.createBufferSource();
          src.buffer=buffers[c.bank];
          const fader=ctx.createGain(); fader.gain.value=gain;
          src.connect(fader).connect(master);
          src.start(startAt + t, c.offset, c.duration);
          token.nodes.push(src);
        }
        function fx(k,t,gain) {
          const [,offset,duration]=roster.arena[k];
          queue({bank:'arena',offset,duration},t,gain);
        }
        fx('fly'+plan.flight,0,.6);
        const cues=[{at:0,type:'launch'}];
        let t=.54;
        groups.forEach((clips,i)=>{
          if (!clips.length) return;
          const fallback = clips.some(c=>!buffers[c.bank]) || (i===2 && plan.custom);
          const text = i===2 && plan.custom || clips.map(c=>c.text).join(' ');
          const duration = clips.reduce((sum,c)=>sum+c.duration+.045,0);
          cues.push({at:t, type:['name','joke','call'][i],duration,
            say:vo && fallback ? text : null});
          if (i===2) fx(plan.finish,t,.41);
          for (const c of clips) {
            if (!fallback) queue(c,t,1);
            t+=c.duration+.045;
          }
          if (i===2 && plan.custom) t+=.8;
          t+=i===1 ? .115 : .045;
        });
        const end=t+1.45;
        function tick() {
          if (active !== token) return;
          const elapsed=now()-startAt;
          while (cues.length && elapsed>=cues[0].at) {
            const cue=cues.shift();
            if (cue.say && window.speechSynthesis) {
              const u=spoken=new SpeechSynthesisUtterance(cue.say);
              const af=plan.language==='afr';
              const voices=window.speechSynthesis.getVoices();
              const local=voices.find(v=>af ? /^af(?:-|$)/i.test(v.lang) : /scottish|scotland|en-GB-SCT/i.test(v.name+' '+v.lang));
              u.lang=af?'af-ZA':'en-GB';
              if(local)u.voice=local;
              u.rate=1.1;
              u.onend=u.onerror=()=>{if(spoken===u)spoken=null};
              speechSynthesis.speak(u);
            }
            onPhase(cue.type, cue.duration, {vo, end, complete:groups.flat().every(c=>buffers[c.bank])});
          }
          if (elapsed>=end) {
            if (spoken) { window.speechSynthesis?.cancel(); spoken=null; }
            active=null; resolve(true);
          } else token.frame=requestAnimationFrame(tick);
        }
        token.frame=requestAnimationFrame(tick);
      }
      start().catch(error=>{if(active===token)stop();console.warn('Reaction audio',error);});
    });
  }
})();
