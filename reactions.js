// scotchisports · Silent match reactions for Sunday Ticket and Football Ticket.
(() => {
  'use strict';
  const football = !!document.querySelector('meta[name="ct-build"]');
  const people = ['stu', 'bruce'];
  const storageKey = 'scotchisports.reactions';
  const styles = ['filthy', 'clean', 'off'];
  let mode = 'filthy';
  try {
    const saved = localStorage.getItem(storageKey);
    if (styles.includes(saved)) mode = saved;
  } catch {}

  // Retain values only. The boards refresh live game and player objects in place.
  function snapshot(model, board) {
    const games = new Map();
    for (const row of model.allRows || model.games) {
      if (!row.stuLegs.length && !row.bruLegs.length) continue;
      const g = row.game;
      const teams = football ? [g.home, g.away] : g.teams;
      const legs = [row.stuLegs, row.bruLegs].map(items => items.map(item => ({
        state: board.state(item), label: board.pick(item), index: item.leg.idx
      })));
      games.set(row.key, {
        teams: teams.map(t => t.ab), scores: teams.map(t => Number(t.score)), state: g.state, legs
      });
    }
    const players = people.map(who => ({
      name: model[who].name,
      bets: model[who].bets.map(b => ({
        type: b.bet.type.replace(/\s*\(.+\)$/, ''), only: b.bet.only,
        alive: b.aliveLines, paid: b.bankedLines, total: b.totalLines
      }))
    }));
    return { games, players, time: Date.now() };
  }

  function compare(previous, current) {
    const events = [];
    const names = current.players.map(p => p.name);
    const changes = [];
    for (const [key, game] of current.games) {
      const old = previous.games.get(key);
      if (!old || game.state === 'pre' || old.teams.join() !== game.teams.join()) continue;
      const deltas = game.scores.map((n, i) => n - old.scores[i]);
      // A correction or withdrawn goal isn't a fresh score or a reason to taunt.
      if (deltas.some(d => !Number.isFinite(d) || d < 0)) continue;
      const moves = game.legs.map((legs, i) => legs.flatMap((leg, j) => {
        const from = old.legs[i][j]?.state;
        return from && from !== leg.state && !['lost','won','push'].includes(from) ? [{...leg, from}] : [];
      }));
      const score = `${game.teams[0]} ${game.scores[0]}–${game.scores[1]} ${game.teams[1]}`;
      changes.push({ key, score, moves, game, old, deltas });
    }

    // A single-line accumulator may be dead while the smaller multiples survive.
    // Only attach it to a game when the deciding leg is unambiguous.
    const used = new Set();
    current.players.forEach((player, i) => {
      player.bets.forEach((bet, j) => {
        const old = previous.players[i].bets[j];
        if (!old || bet.total !== 1 || !/\d+\s*-?\s*fold|accumulator/i.test(bet.type)) return;
        const lost = old.alive > 0 && bet.alive === 0;
        const won = old.paid === 0 && bet.paid > 0;
        if (!lost && !won) return;
        const matches = changes.filter(c => c.moves[i].some(leg =>
          leg.state === (lost ? 'lost' : 'won') && (!bet.only || bet.only.includes(leg.index))));
        if (!matches.length) return;
        const single = matches.length === 1 ? matches[0] : null;
        if (single) used.add(single.key);
        events.push({
          kind: lost ? 'loss' : 'win', acca: true, score: single?.score || 'Ticket update',
          key: single?.key, detail: `${player.name}’s ${bet.type} ${lost ? 'is out' : 'is in'}`, priority: 5
        });
      });
    });

    for (const {key, score, moves, game, old, deltas} of changes) {
      if (used.has(key)) continue;
      const moved = state => moves.map(legs => legs.find(l => l.state === state));
      const won = moved('won'), lost = moved('lost');
      const up = moves.map(legs => legs.some(l => ['ahead','won'].includes(l.state)));
      const down = moves.map(legs => legs.some(l => l.state === 'lost' ||
        (l.state === 'behind' && ['ahead','level'].includes(l.from))));
      const scored = deltas.some(d => d > 0);
      const loser = down.findIndex((d, i) => d && !up[i] && up[1-i] && !down[1-i]);
      let event;
      if (loser >= 0 && (scored || lost[loser])) {
        const other = 1 - loser;
        event = {kind:'split', loser:names[loser], priority:4,
          detail:`${names[other]} ${won[other] ? 'won' : 'ahead'} · ${names[loser]} ${lost[loser] ? 'lost' : 'behind'}`};
      } else if (lost.some(Boolean) || won.some(Boolean)) {
        const dropping = lost.some(Boolean);
        const hits = dropping ? lost : won;
        const i = hits.findIndex(Boolean);
        const outcome = dropping ? 'lost' : 'won';
        const label = hits[i].label || '';
        event = {kind:dropping ? 'loss' : 'win', priority:3,
          detail:hits.every(Boolean) ? `Both ${outcome} a leg` :
            (label && label.length <= 18 ? `${names[i]} ${outcome} · ${label}` : `${names[i]} ${outcome} a leg`)};
      } else if (scored && old.state !== 'post' && (football || deltas.some(d => d >= 2) || up.some(Boolean) || down.some(Boolean))) {
        const side = deltas.findIndex(d => d > 0);
        const both = deltas.every(d => d > 0);
        const scorer = both ? 'Both teams' : game.teams[side] + (football ? '' : ' +' + deltas[side]);
        const standing = game.legs.map((legs, i) => legs.length === 1 && names[i] + ' ' + legs[0].state).filter(Boolean);
        const detail = up.some(Boolean) ? (up.every(Boolean) ? 'Both picks now ahead' : names[up.indexOf(true)] + ' now ahead')
          : down.some(Boolean) ? (down.every(Boolean) ? 'Both picks now behind' : names[down.indexOf(true)] + ' now behind')
          : standing.join(' · ') || 'Score update';
        event = {kind:'score', scorer, detail, priority:up.some(Boolean) || down.some(Boolean) ? 2 : 1};
      }
      if (event) events.push({...event, key, score});
    }
    return events.sort((a,b) => b.priority - a.priority);
  }

  const samples = {
    score: { kind:'score', score:football?'ARS 2–1 RMA':'CHI 20–17 LV', scorer:football?'ARS':'CHI +6', detail:'Scotchi now ahead' },
    split: { kind:'split', score:football?'CEL 2–1 RAN':'CHI 21–17 LV', loser:'Boet', detail:'Scotchi ahead · Boet behind' },
    win: { kind:'win', score:football?'LIV 3–1 FCP':'SEA 28–20 SF', detail:football?'Boet won · Over 2.5':'Boet won · SEA −3.5' },
    loss: { kind:'loss', score:football?'ARS 1–1 RMA':'LV 14–17 CHI', acca:true, detail:football?'Scotchi’s 5-fold is out':'Scotchi’s 13-fold is out' }
  };
  const labels = {score:football?'Goal':'Score', split:'Rivalry', win:'Leg won', loss:'Acca bust'};
  function headline(e) {
    const rude = mode === 'filthy';
    switch (e.kind) {
      case 'split': return [rude ? 'Get fucked,' : 'Unlucky,', e.loser + '!'];
      case 'win': return rude ? ['Fucking', 'get in!'] : ['Get in!', e.acca ? 'Acca in' : 'Leg won'];
      case 'loss':
        if (e.acca) return ['Acca’s', rude ? 'fucked!' : 'gone!'];
        return rude ? ['Oh, for', 'fuck’s sake!'] : ['Leg', 'lost!'];
      case 'score': return [football ? 'Goooal!' : (rude ? 'Holy shit!' : 'Score!'), e.scorer];
    }
  }
  const pose = kind => kind === 'split' && mode !== 'filthy' ? 'loss' : kind;
  const mascot = kind => `<span aria-hidden="true" class="rx-art rx-${pose(kind)}"></span>`;
  const closeIcon = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 5L19 19M5 19L19 5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
  const launcher = document.createElement('button');
  launcher.className = 'rx-launch';
  launcher.type = 'button';
  launcher.setAttribute('aria-haspopup','dialog');
  launcher.innerHTML = mascot('score') + 'Reactions';
  document.querySelector('.ss-inner').append(launcher);

  const panel = document.createElement('dialog');
  panel.className = 'rx-panel';
  panel.setAttribute('aria-labelledby','rx-title');
  panel.innerHTML = `
    <div class="rx-header">
      <h2 id="rx-title">Match reactions</h2>
      <button class="rx-close" aria-label="Close reactions" autofocus>${closeIcon}</button>
    </div>
    <div class="rx-stage" aria-live="polite" aria-atomic="true"></div>
    <div class="rx-choices" role="group" aria-label="Preview a reaction"></div>
    <div class="rx-controls">
      <div class="rx-settings"><b>Live reactions</b>
        <div role="group" aria-label="Live reaction style">${styles.map(style =>
          `<button data-style="${style}">${style}</button>`).join('')}</div>
      </div>
      <p></p>
    </div>
    <div class="rx-history" hidden><b>Replay this session</b><div></div></div>`;
  const alert = document.createElement('div');
  alert.className = 'rx-alert';
  alert.hidden = true;
  alert.innerHTML = `<div class="rx-stage" role="status" aria-atomic="true"></div>
    <button class="rx-close" aria-label="Dismiss reaction">${closeIcon}</button>`;
  document.body.append(panel, alert);
  const stage = panel.querySelector('.rx-stage');
  const choices = panel.querySelector('.rx-choices');
  const replay = panel.querySelector('.rx-history');
  const recent = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let selected = 'split';

  // Paper flecks follow short ballistic paths. Each animation belongs to its frame.
  function burst(frame) {
    if (reduced.matches || !frame.animate) return;
    const size = frame.clientWidth;
    for (let i = 0; i < 24; i++) {
      const fleck = document.createElement('i');
      fleck.className = 'rx-fleck';
      frame.append(fleck);
      const angle = Math.random() * Math.PI * 2;
      const speed = (.18 + Math.random() * .43) * size;
      const vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed - size * .3;
      const spin = (Math.random() - .5) * 1260;
      const keys = Array.from({length:17}, (_, j) => {
        const t = j / 16;
        return {transform:`translate(${vx*t}px,${vy*t + .52*size*t*t}px) rotate(${spin*t}deg)`,
          opacity:Math.min(1, (1-t)*3)};
      });
      fleck.animate(keys, {duration:840 + Math.random()*430,delay:100+Math.random()*110}).onfinish = () => fleck.remove();
    }
  }

  function paint(target, event, label) {
    const frame = document.createElement('div');
    frame.className = 'rx-frame';
    frame.dataset.kind = event.kind;
    frame.innerHTML = `
      <div class="rx-streaks"></div>
      <div class="rx-character">${mascot(event.kind)}</div>
      <div class="rx-copy">
        <div class="rx-match"><b></b><span></span></div>
        <div class="rx-shout"><strong></strong> <strong></strong></div>
        <div class="rx-caption"></div>
      </div>`;
    frame.querySelector('.rx-match b').textContent = label;
    frame.querySelector('.rx-match span').textContent = event.score;
    const words = headline(event);
    frame.querySelectorAll('strong').forEach((el, i) => { el.textContent = words[i]; });
    frame.querySelector('.rx-caption').textContent = event.detail;
    target.replaceChildren(frame);
    // Fallback fonts are often much wider than Barlow Condensed.
    function fit() {
      if (!frame.isConnected || !frame.clientWidth) return;
      for (const line of frame.querySelectorAll('strong')) {
        line.style.removeProperty('font-size');
        const ratio = .495 * frame.clientWidth / line.scrollWidth;
        if (ratio < 1) line.style.fontSize = (10.8 * ratio) + 'cqw';
      }
    }
    fit();
    document.fonts.ready.then(fit);
    burst(frame);
  }

  function showSample(kind) {
    selected = kind;
    for (const el of choices.children) el.setAttribute('aria-pressed', el.dataset.sample === kind);
    paint(stage, samples[kind], 'Preview');
  }

  function fillHistory() {
    replay.hidden = recent.length === 0;
    replay.querySelector('div').replaceChildren(...recent.map(event => {
      const button = document.createElement('button');
      button.innerHTML = mascot(event.kind) + '<span></span><small></small>';
      button.querySelector('span:last-of-type').textContent = event.score;
      button.querySelector('small').textContent = event.detail;
      button.onclick = () => {
        for (const el of choices.children) el.setAttribute('aria-pressed', 'false');
        paint(stage, event, 'Replay');
        panel.scrollTop = 0;
      };
      return button;
    }));
  }

  function syncSettings() {
    for (const el of panel.querySelectorAll('[data-style]')) el.setAttribute('aria-pressed', mode === el.dataset.style);
    panel.querySelector('.rx-controls p').textContent = mode === 'off'
      ? 'Live graphics are off. You can still preview them here.'
      : 'Plays on your picks across both tickets. Sound is separate.';
    choices.innerHTML = Object.keys(samples).map(kind => `<button data-sample="${kind}" aria-label="Preview ${labels[kind]}">
      ${mascot(kind)}<span>${labels[kind]}</span></button>`).join('');
    fillHistory();
    if (panel.open) showSample(selected);
  }

  let hideTimer;
  function dismiss() {
    clearTimeout(hideTimer);
    alert.hidden = true;
    alert.querySelector('.rx-stage').replaceChildren();
  }
  function setMode(style) {
    if (!styles.includes(style)) return;
    mode = style;
    dismiss();
    syncSettings();
  }
  launcher.onclick = () => {
    dismiss();
    panel.showModal();
    panel.scrollTop = 0;
    syncSettings();
  };
  panel.onclick = e => {
    const button = e.target.closest('button');
    if (e.target === panel || button?.matches('.rx-close')) panel.close();
    if (button?.dataset.sample) showSample(button.dataset.sample);
    if (button?.dataset.style) {
      setMode(button.dataset.style);
      try { localStorage.setItem(storageKey, mode); } catch {}
    }
  };
  panel.addEventListener('keydown', e => e.stopPropagation());
  panel.addEventListener('close', () => {
    const url = new URL(location.href);
    if (url.searchParams.get('reactions') !== '1') return;
    url.searchParams.delete('reactions');
    window.history.replaceState(window.history.state, '', url);
  });
  alert.querySelector('button').onclick = dismiss;
  window.addEventListener('storage', e => { if (e.key === storageKey) setMode(e.newValue || 'filthy'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) dismiss(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') dismiss(); });

  let last;
  function update(model, board) {
    const previous = last;
    last = snapshot(model, board);
    if (!previous || mode === 'off' || last.time - previous.time > 120000) return;
    const events = compare(previous, last);
    if (!events.length) return;
    recent.unshift(...events);
    recent.length = Math.min(recent.length, 5);
    if (panel.open) { fillHistory(); return; }
    if (document.hidden) return;
    // One graphic per refresh. Simultaneous scores are available for replay.
    dismiss();
    alert.hidden = false;
    paint(alert.querySelector('.rx-stage'), events[0], events[0].acca ? 'Acca' : 'Update');
    hideTimer = setTimeout(dismiss, 4800);
  }
  window.ticketReactions = {
    update(model, board) {
      // The visual layer must never change feed health or stop the next poll.
      try { update(model, board); } catch (error) { console.warn('Match reactions unavailable', error); }
    }
  };
  if (new URLSearchParams(location.search).get('reactions') === '1') launcher.click();
})();
