(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  // Original line icons shared across cards, filters and the guide.
  const icons = {
    down: '<path d="m6 9 6 6 6-6"/>',
    trophy: '<path d="M6.5 3h11v5c0 4-2.8 7-5.5 7s-5.5-3-5.5-7zM6 5H2v1c0 4 3 6 6 6m10-7h4v1c0 4-3 6-6 6m-4 3v4m-5 2h10m-8 0 1-2h4l1 2"/>',
    refresh: '<path d="M21 4v6h-6M3 20v-6h6M4 9a8.5 8.5 0 0 1 14-3l3 4M3 14l3 4a8.5 8.5 0 0 0 14-3"/>',
    nfl: '<path d="M3 21C1 9 9 1 21 3c2 12-6 20-18 18ZM5 10l9 9M10 5l9 9m-9-5 5 5m-7-3 5 5m-4-1 6-6"/>',
    football: '<circle cx="12" cy="12" r="10"/><path d="m12 7 5 3.6-2 5.4H9l-2-5.4L12 7Zm0 0V2m5 8.6 4.4-1.8M15 16l3 4M9 16l-3 4m1-9.4L2.6 9"/>',
    rugby: '<ellipse cx="12" cy="12" rx="11.7" ry="6.8" transform="rotate(-42 12 12)"/><path d="M4 11c4-1 10 5 9 9M11 4c-1 4 5 10 9 9"/>',
    cricket: '<path d="M3 16 13 6l5 5L8 21H6l-3-3Zm12.5-7.5 6-6"/><circle cx="18.7" cy="18.7" r="2.4"/>',
    golf: '<path d="M8 19V2l12 4-12 4m-3 6c-5 2-2 6 6 6s13-4 6-6c-1-.4-3-1-6-1"/>',
    tennis: '<circle cx="12" cy="12" r="10"/><path d="M10 2A9 9 0 0 1 2 13m12 9a9 9 0 0 1 8-11"/>',
    darts: '<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="m11 13 7-7m0 0V4l3-3v3h2l-3 3Z"/>',
    snooker: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
    motorsport: '<path d="M4 16h16M6 16l2-6h8l2 6M8 10V7h8v3"/><circle cx="7.5" cy="17.5" r="1.6"/><circle cx="16.5" cy="17.5" r="1.6"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
    external: '<path d="M6 18 18 6M6 6h12v12"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    up: '<path d="M12 21V4m-7 7 7-7 7 7"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    moon: '<path d="M20.5 14.1A9 9 0 0 1 9.9 3.5a9 9 0 1 0 10.6 10.6Z"/>',
    star: '<path fill="currentColor" d="m12 2 3 6.4 7 1-5.1 5 1.3 7-6.2-3.3-6.2 3.3 1.3-7-5.1-5 7-1Z"/>',
    tv: '<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 21h8"/>',
    off: '<path d="m2 2 20 20m-6-4H4a2 2 0 0 1-2-2V6q0-2 2-2m5 0h11q2 0 2 2v10m-14 5h8"/>',
    search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
    x: '<path d="m6 6 12 12M6 18 18 6"/>',
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('icon');
    svg.innerHTML = icons[name] || icons.grid;
    return svg;
  }
  $$('[data-icon]').forEach(span => span.replaceWith(icon(span.dataset.icon)));
  const root = document.documentElement;
  const theme = $('#themeBtn');
  function paintTheme() {
    const light = root.dataset.theme === 'light';
    theme.replaceChildren(icon(light ? 'moon' : 'sun'));
    theme.title = 'Use ' + (light ? 'dark' : 'light') + ' mode';
    theme.setAttribute('aria-label', theme.title);
    $('meta[name="theme-color"]').content = light ? '#f5f6f8' : '#0a0d11';
  }
  theme.onclick = () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('st_theme', root.dataset.theme); } catch {}
    paintTheme();
  };
  paintTheme();

  const textSize = $('#textSize');
  function setLargeText(on) {
    root.classList.toggle('large-text',on);
    textSize.setAttribute('aria-pressed',String(on));
  }
  try { setLargeText(localStorage.getItem('ukSport:largeText') === 'true'); } catch {}
  textSize.onclick = () => {
    const on = !root.classList.contains('large-text');
    setLargeText(on);
    try { localStorage.setItem('ukSport:largeText',String(on)); } catch {}
  };

  const london = { timeZone: 'Europe/London' };
  const clock = new Intl.DateTimeFormat('en-GB', { ...london, hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
  const keyFor = text => {
    let h = 2166136261;
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return (h >>> 0).toString(36);
  };
  function teamNames(node, name, card = false) {
    const parts = name.split(' v ');
    if (parts.length !== 2) return;
    const home = el('span', 'home', parts[0]);
    const away = el('span', 'away', parts[1]);
    const versus = el('span', 'versus', 'v');
    if (card) {
      away.prepend(versus, ' ');
      node.replaceChildren(home, ' ', away);
    } else {
      node.replaceChildren(home, ' ', versus, ' ', away);
    }
  }

  const sports = { football:'Football', rugby:'Rugby Union', cricket:'Cricket', darts:'Darts', nfl:'NFL', golf:'Golf', tennis:'Tennis', snooker:'Snooker', motorsport:'Motorsport' };
  const teams = [
    ['Celtic','football'], ['Manchester United','football'], ['Newcastle United','football'],
    ['Sharks','rugby','Sharks (South Africa)'], ['South Africa',null,'South Africa men’s national teams'],
    ['Chicago Bears','nfl'], ['Las Vegas Raiders','nfl'], ['Seattle Seahawks','nfl']
  ];
  $('.teams-button').firstChild.textContent = 'View ' + teams.length + ' teams ';
  const dataURL = 'https://raw.githubusercontent.com/scotchisports/0e7e-fb8c-f38a/sport-data/schedule.json';
  const storeKey = 'ukSport:schedule-v4';
  const ukDate = new Intl.DateTimeFormat('sv-SE', london);
  const today = () => ukDate.format(new Date());
  const fullDate = date => new Date(date + 'T12:00Z').toLocaleDateString('en-GB', { ...london, dateStyle:'full' }).replace(',', '');
  const shortDate = d => d.number + ' ' + d.month.slice(0, 3);
  const sportNav = $('.view-nav'), grid = $('.hl-grid'), dialog = $('#teams');
  const search = $('.finder input'), tvOnly = $('.tv-only input'), refresh = $('#refresh');
  const message = $('#message');
  let feed, days = [], items = [], active, dayStamp, updating = false, slot = '';
  let sport = '', league = '', target = '';
  const expanded = new Map();
  const priorities = ['Premier League','Scottish Premiership','UEFA Champions League','UEFA Europa League',
    'UEFA Conference League','FA Cup','Scottish Cup','Carabao Cup','Scottish League Cup'];

  function valid(data) {
    return data && Number.isFinite(Date.parse(data.updated)) && /^\d{4}-\d\d-\d\d$/.test(data.first)
      && Array.isArray(data.events) && data.events.length && data.events.every(f =>
        Object.hasOwn(sports, f.sport) && typeof f.name === 'string' && typeof f.comp === 'string'
        && /^\d{4}-\d\d-\d\d$/.test(f.date) && /^\d\d:\d\d$/.test(f.time) && typeof f.off === 'boolean'
        && Array.isArray(f.channels) && f.channels.every(c => typeof c === 'string' && c !== 'FloSports'));
  }
  function setHash(key) {
    if (location.hash !== '#' + key) history.replaceState(null, '', '#' + key);
  }
  function makeDay(first, offset) {
    const t = new Date(first + 'T12:00Z');
    t.setUTCDate(t.getUTCDate() + offset);
    const iso = t.toISOString().slice(0,10);
    const date = fullDate(iso);
    const [day,number,month,year] = date.split(' ');
    const key = day.slice(0,3).toLowerCase() + number;
    const button = el('button','dtab');
    button.append(el('span','dayName',day.slice(0,3)),el('span','dayNum',number),el('span','vbadge','Today'));
    button.id = 'tab-' + key;
    button.dataset.day = key;
    button.setAttribute('role','tab');
    button.setAttribute('aria-controls','day-panel');
    button.classList.toggle('today',iso === dayStamp);
    button.setAttribute('aria-label',date + (iso === dayStamp ? ', today' : ''));
    button.onclick = () => selectDay(days[offset]);
    button.onkeydown = e => {
      const i = { ArrowLeft:(offset+6)%7, ArrowRight:(offset+1)%7, Home:0, End:6 }[e.key];
      if (i === undefined) return;
      e.preventDefault();
      days[i].button.focus({preventScroll:true});
      selectDay(days[i]);
    };
    return {iso,date,day,number,month,year,key,button,label:day.slice(0,3)+' '+number};
  }
  function applySchedule(data) {
    feed = data;
    dayStamp = today();
    // Eight days of data allow the seven visible tabs to roll at midnight in London.
    const tomorrow = makeDay(feed.first,1).iso;
    const firstDay = dayStamp >= tomorrow ? tomorrow : feed.first;
    days = Array.from({length:7},(_,i) => makeDay(firstDay,i));
    $('.day-nav').replaceChildren(...days.map(d=>d.button));
    const first = days[0], last = days.at(-1);
    $('#week').textContent = (first.month === last.month ? first.number : shortDate(first)) +
      (first.year === last.year ? '' : ' ' + first.year) + ' – ' + shortDate(last) + ' ' + last.year;
    document.title = 'scotchisports · ' + $('#week').textContent;
    items = [];
    const ids = new Set();
    for (const f of data.events) {
      const d = days.find(day => day.iso === f.date);
      if (!d) continue;
      const sides = f.name.toLowerCase().split(' v ');
      const favourites = teams.filter(([team,kind]) => (!kind || kind === f.sport) && sides.includes(team.toLowerCase()));
      const base = [d.date, f.sport, f.linkTime || f.time, f.name].join('|');
      let id = 'event-' + keyFor(base);
      for (let n=1; ids.has(id); n++) id = 'event-' + keyFor(base+'|'+n);
      ids.add(id);
      const terms = [f.name,f.time,f.firstBall,f.comp,sports[f.sport],...f.channels].join(' ').toLowerCase();
      items.push({...f,d,id,favourites,terms,competition:f.comp.split(' · ')[0]});
    }
    items.sort((a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
    drawTeams();
    if (!active) return route();
    const d = days.find(d => d.iso === active.iso);
    if (!d) return selectDay(first);
    active = d;
    if (!items.some(f => f.id === target)) target = '';
    drawDay();
  }
  function exactLink(f, cls) {
    const link = el('a',cls);
    link.href = '#' + f.id;
    link.onclick = e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (dialog.open) dialog.close();
      jump(f);
    };
    return link;
  }
  function drawTeams() {
    const list = $('#teamList');
    list.replaceChildren();
    for (const team of teams) {
      const line = el('h3','team',team[2] || team[0]);
      line.prepend(icon('star'));
      const games = el('div','team-fixtures');
      for (const f of items.filter(x => x.favourites.includes(team))) {
        const link = exactLink(f);
        const teams = el('span','',f.name);
        if (f.firstBall) teams.append(el('small','first-ball','First ball ' + f.firstBall));
        link.append(el('time','',f.d.label + ' · ' + f.time + (f.firstBall ? ' TV' : '')),teams,icon('arrow'));
        games.append(link);
      }
      if (!games.childElementCount) games.textContent = 'No fixtures in this week’s guide';
      list.append(line,games);
    }
  }
  function drawCards() {
    const favourites = items.filter(f => f.favourites.length);
    const cards = favourites.filter(f => f.d === active);
    const next = favourites.find(f => f.date > active.iso);
    const later = !cards.length && next;
    if (later) cards.push(next);
    $('.strip-h h2').textContent = later ? 'Next up for your teams' : 'Our teams';
    grid.className = 'hl-grid n' + cards.length;
    grid.replaceChildren();
    if (!cards.length) {
      grid.append(el('div','quiet','No more fixtures for our teams in this week’s guide.'));
    }
    for (const f of cards) {
      const tile = el('article','tile');
      tile.dataset.sport = f.sport;
      if (f.sport === 'nfl' && f.favourites.length === 1) tile.dataset.team = f.favourites[0][0];
      const link = exactLink(f,'hl stu' + (later ? ' next' : ''));
      if (later) link.dataset.gotoDay = f.d.key;
      const top = el('div','hl-top');
      const label = f.comp.replace('Twenty20 International','T20I Cricket').replace('Test Match Cricket —','Test cricket ·');
      const badge = el('span','hl-time',(later ? f.d.label + ' · ' : '') + f.time + (f.firstBall ? ' TV' : ''));
      const detail = el('span','hl-comp',label);
      if (f.firstBall) detail.append(el('span','first-ball','First ball ' + f.firstBall));
      top.append(badge,detail);
      const match = el('div','hl-match',f.name);
      teamNames(match,f.name,true);
      const tv = el('div','hl-tv' + (f.off ? ' none' : ''),f.channels[0]);
      tv.prepend(icon(f.off ? 'off' : 'tv'));
      link.append(top,match,tv);
      tile.append(link);
      grid.append(tile);
    }
  }
  function selectDay(day, selectedSport = '', updateURL = true) {
    active = day;
    sport = selectedSport;
    target = league = search.value = '';
    drawDay();
    if (updateURL) {
      setHash(day.key + (sport ? '-' + sport : ''));
      window.scrollTo(0,0);
    }
  }
  function drawDay() {
    for (const d of days) {
      d.button.classList.toggle('on',d === active);
      d.button.tabIndex = d === active ? 0 : -1;
      d.button.setAttribute('aria-selected',String(d === active));
    }
    const panel = $('.day-panel');
    panel.id = 'day-panel';
    panel.dataset.day = active.key;
    panel.setAttribute('aria-labelledby',active.button.id);
    $('#dateHeading').replaceChildren(active.day+' ',el('span','',active.number+' '+active.month));
    drawCards();
    const current = items.filter(f => f.d === active);
    const kinds = Object.keys(sports).filter(k => current.some(f => f.sport === k));
    if (!kinds.includes(sport)) sport = '';
    if (!current.some(f => f.sport === 'football' && f.competition === league)) league = '';
    sportNav.replaceChildren();
    for (const k of ['',...kinds]) {
      const link = el('a','vtab',sports[k] || 'All sports');
      link.prepend(icon(k || 'grid'));
      link.href = '#' + active.key + (k ? '-' + k : '');
      link.dataset.sport = k;
      link.onclick = e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        sport = k;
        target = league = '';
        const picker = $('.competition');
        if (picker) picker.value = '';
        $('.target')?.classList.remove('target');
        setHash(link.hash.slice(1));
        filter();
      };
      sportNav.append(link);
    }
    sportNav.scrollLeft = 0;
    const listings = $('#listings');
    listings.replaceChildren();
    for (const k of kinds) {
      const section = el('section','sec');
      section.id = active.key+'-'+k;
      section.dataset.sport = k;
      const header = el('div','sec-h');
      header.append(icon(k),el('h3','',sports[k]),el('span','cnt'));
      const matches = current.filter(f => f.sport === k);
      const comps = [...new Set(matches.map(f => f.competition))];
      if (k === 'football') {
        const rank = name => priorities.includes(name) ? priorities.indexOf(name) : priorities.length;
        comps.sort((a,b) => rank(a) - rank(b) || a.localeCompare(b));
      }
      if (k === 'football' && comps.length > 1) {
        const picker = el('select','competition');
        picker.setAttribute('aria-label','Football competition');
        picker.add(new Option('All competitions',''));
        comps.forEach(c => picker.add(new Option(c,c)));
        picker.value = league;
        picker.onchange = () => { league = picker.value; filter(); };
        header.append(picker);
      }
      section.append(header);
      if (k === 'football' || k === 'rugby') {
        for (const comp of comps) {
          section.append(competitionGroup(k,comp,matches.filter(f => f.competition === comp)));
        }
      } else {
        header.classList.add('pinned');
        section.append(fixtureTable(matches));
      }
      listings.append(section);
    }
    filter();
  }
  function fixtureTable(matches, grouped = false) {
    const table = el('div','tbl');
    if (!grouped) {
      const labels = el('div','t-head');
      for (const label of ['UK time','Competition','Fixture','UK TV']) labels.append(el('span','',label));
      table.append(labels);
    }
    for (const f of matches) {
      const row = el('div','t-row'+(f.favourites.length ? ' stu' : '') + (f.id === target ? ' target' : ''));
      row.tabIndex = -1;
      row.id = f.id;
      const match = el('span','t-match',f.name);
      teamNames(match,f.name);
      if (f.favourites.length) {
        const star = el('span','pill');
        star.title = 'One of our teams';
        star.append(icon('star'));
        match.append(star);
      }
      const tv = el('span','t-tv');
      f.channels.forEach(name => tv.append(el('span',f.off ? 'tv none' : 'tv',name)));
      const kickoff = el('span','t-time',f.time);
      if (f.firstBall) {
        kickoff.append(el('small','first-ball','On TV'));
        tv.append(el('span','tv','First ball ' + f.firstBall));
      }
      row.append(kickoff);
      if (!grouped) row.append(el('span','t-comp',f.comp));
      row.append(match,tv);
      f.row = row;
      table.append(row);
    }
    return table;
  }
  function setOpen(group, open) {
    $('.group-toggle',group).setAttribute('aria-expanded',String(open));
    $('.tbl',group).hidden = !open;
  }
  function competitionGroup(kind,name,matches) {
    const group = el('div','fixture-group');
    const title = el('h4','group-title');
    const button = el('button','group-toggle');
    const id = active.key + '-' + kind + '-' + keyFor(name);
    const table = fixtureTable(matches,true);
    table.id = id;
    group.dataset.key = id;
    group.dataset.compact = String(matches.length > 6 && matches.every(f => f.off && !f.favourites.length));
    button.setAttribute('aria-controls',id);
    if (name === 'Premier League' || name === 'Scottish Premiership') {
      button.append(el('span','flag ' + (name === 'Premier League' ? 'england' : 'scotland')));
    } else {
      button.append(icon(kind === 'rugby' ? 'rugby' : 'trophy'));
    }
    const label = el('span','group-name',name);
    const stages = new Set(matches.map(f => f.comp.split(' · ')[1]));
    if (stages.size === 1 && !stages.has(undefined)) label.append(el('span','stage',[...stages][0]));
    if (stages.size > 1) {
      for (const f of matches) {
        const stage = f.comp.split(' · ')[1];
        if (stage) $('.t-match',f.row).append(el('small','stage',stage));
      }
    }
    const arrow = icon('down');
    arrow.classList.add('chevron');
    button.append(label,el('span','cnt'),arrow);
    button.onclick = () => {
      const open = table.hidden;
      const pinned = group.getBoundingClientRect().top < title.getBoundingClientRect().top;
      expanded.set(id,open);
      setOpen(group,open);
      if (pinned) group.scrollIntoView({block:'start'});
    };
    title.append(button);
    group.append(title,table);
    return group;
  }
  function filter() {
    const words = search.value.trim().toLowerCase().split(/\s+/);
    let total = 0;
    for (const link of $$('.vtab')) {
      if (sport === link.dataset.sport) link.setAttribute('aria-current','true');
      else link.removeAttribute('aria-current');
    }
    for (const section of $$('.sec')) {
      const k = section.dataset.sport;
      let n = 0;
      for (const f of items) {
        if (f.d !== active || f.sport !== k) continue;
        f.row.hidden = (f.off && tvOnly.checked) || !words.every(w => f.terms.includes(w))
          || (k === 'football' && !!league && f.competition !== league);
        if (!f.row.hidden) n++;
      }
      section.hidden = (!!sport && sport !== k) || (!n && !(k === 'football' && league));
      $('.cnt',section).textContent = n;
      if (section.hidden) continue;
      for (const group of $$('.fixture-group',section)) {
        const visible = $$('.t-row:not([hidden])',group).length;
        group.hidden = !visible;
        $('.cnt',group).textContent = visible;
        const autoOpen = !!search.value.trim() || (k === 'football' && !!league) || !!$('.target',group);
        const normal = expanded.get(group.dataset.key) ?? (group.dataset.compact !== 'true');
        setOpen(group,autoOpen || normal);
      }
      if (!section.hidden) total += n;
    }
    $('#results').textContent = total + (total === 1 ? ' event' : ' events');
    $('.empty').hidden = total > 0;
    const any = items.some(f => f.d === active);
    $('.empty strong').textContent = any ? 'No matching events on this day' : 'No listings yet for this day';
    $('.empty button').hidden = !any;
  }
  function jump(f) {
    tvOnly.checked = false;
    target = f.id;
    active = f.d;
    search.value = sport = league = '';
    drawDay();
    setHash(f.id);
    f.row.focus({preventScroll:true});
    f.row.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  function route() {
    if (!days.length) return;
    const id = location.hash.slice(1);
    const match = items.find(f => f.id === id);
    if (match) return jump(match);
    if (id === 'schedule' && active) return;
    const [key, kind] = id.split('-');
    const d = days.find(day => day.key === key) || days[0];
    selectDay(d,kind || '',false);
    if (sport || id === 'schedule') {
      const guide = $('#schedule');
      guide.scrollIntoView();
      // The cards above the guide can shrink once the condensed font loads.
      document.fonts.ready.then(() => {
        const offset = guide.getBoundingClientRect().top;
        if (location.hash === '#' + id && offset > 0 && offset < $('.day-nav').getBoundingClientRect().bottom + 6) {
          guide.scrollIntoView();
        }
      });
    }
  }
  window.addEventListener('hashchange',route);
  search.oninput = tvOnly.onchange = filter;
  $('.empty button').onclick = () => {
    search.value = sport = league = target = '';
    tvOnly.checked = false;
    setHash(active.key);
    drawDay();
    search.focus();
  };
  $('.teams-button').onclick = () => dialog.showModal();
  $('.close').onclick = () => dialog.close();
  dialog.onclick = e => {
    const b = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) dialog.close();
  };
  const top = $('#toTop');
  top.onclick = () => {
    active?.button.focus({preventScroll:true});
    window.scrollTo(0,0);
  };
  window.addEventListener('scroll',() => { top.hidden = window.scrollY < 500; },{passive:true});

  // The website and the schedule have independent releases. Cache the last valid feed
  // so readers can open the guide even when the next update is delayed.
  function status(offline = false) {
    const date = feed && new Date(feed.updated);
    const age = date ? Date.now() - date.getTime() : Infinity;
    const label = !date ? 'Try again' : (ukDate.format(date) === today() ?
      date.toLocaleTimeString('en-GB',{...london,hour:'2-digit',minute:'2-digit'}) :
      date.toLocaleDateString('en-GB',{...london,day:'numeric',month:'short'}));
    $('#freshness').textContent = (date ? 'Updated ' : '') + label;
    refresh.title = 'Check for a newer schedule · Updates at 07:00 and 19:00 UK time';
    refresh.setAttribute('aria-label', refresh.title + (date ? ' · Last updated ' + label : ''));
    message.textContent = !feed ? 'Couldn’t load the schedule. Tap Try again.' :
      offline || age > 16*3600000 ? 'Showing the last available guide from ' + date.toLocaleString('en-GB',{...london,dateStyle:'medium',timeStyle:'short'}) + ' UK time.' :
      feed.partial ? 'Some listings could not be refreshed. Earlier details are shown where available.' : '';
    message.hidden = !message.textContent;
  }
  async function readFeed(url) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(),12000);
    try {
      const response = await fetch(url,{cache:'no-store',signal:abort.signal});
      if (!response.ok) throw new Error('Schedule unavailable');
      const data = await response.json();
      if (!valid(data)) throw new Error('Invalid schedule');
      if (!feed || Date.parse(data.updated) > Date.parse(feed.updated)) {
        applySchedule(data);
        try { localStorage.setItem(storeKey,JSON.stringify(data)); } catch {}
      }
    } finally { clearTimeout(timer); }
  }
  async function update() {
    if (updating) return;
    updating = true;
    refresh.disabled = true;
    refresh.setAttribute('aria-busy','true');
    try {
      try {
        await readFeed(dataURL + '?check=' + Date.now());
      } catch {
        // A newly published branch can take a few minutes to reach an edge cache.
        await readFeed(dataURL.replace('/sport-data/', '/refs/heads/sport-data/'));
      }
      status();
    } catch {
      status(true);
    } finally {
      refresh.disabled = false;
      refresh.removeAttribute('aria-busy');
      updating = false;
    }
  }
  refresh.onclick = update;
  function tick() {
    const now = new Date();
    $('#ukTime').textContent = clock.format(now).replace(/GMT\+0$/, 'GMT').replace(/GMT\+1$/, 'BST');
    const stamp = today();
    if (feed && stamp !== dayStamp) {
      applySchedule(feed);
      status();
    }
    // Allow time for the scheduled build and the GitHub CDN. Sleeping tabs catch up on focus.
    const time = now.toLocaleTimeString('en-GB',{...london,hour:'2-digit',minute:'2-digit'});
    const current = stamp + (time >= '19:15' ? 'pm' : time >= '07:15' ? 'am' : 'night');
    if (current !== slot && !document.hidden) {
      const rollover = !!slot && current.endsWith('night');
      slot = current;
      if (!rollover) update();
    }
  }
  try {
    const cached = JSON.parse(localStorage.getItem(storeKey));
    if (valid(cached)) applySchedule(cached);
  } catch {}
  if (feed) status();
  else readFeed('./schedule.json').then(() => status()).catch(() => { if (!updating) status(!feed); });
  tick();
  document.addEventListener('visibilitychange',tick);
  setInterval(tick,15000);
})();
