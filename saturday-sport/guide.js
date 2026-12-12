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
    nfl: '<path d="M3 21C1 9 9 1 21 3c2 12-6 20-18 18ZM5 10l9 9M10 5l9 9m-9-5 5 5m-7-3 5 5m-4-1 6-6"/>',
    football: '<circle cx="12" cy="12" r="10"/><path d="m12 7 5 3.6-2 5.4H9l-2-5.4L12 7Zm0 0V2m5 8.6 4.4-1.8M15 16l3 4M9 16l-3 4m1-9.4L2.6 9"/>',
    rugby: '<ellipse cx="12" cy="12" rx="11.7" ry="6.8" transform="rotate(-42 12 12)"/><path d="M4 11c4-1 10 5 9 9M11 4c-1 4 5 10 9 9"/>',
    cricket: '<path d="M3 16 13 6l5 5L8 21H6l-3-3Zm12.5-7.5 6-6"/><circle cx="18.7" cy="18.7" r="2.4"/>',
    darts: '<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="m11 13 7-7m0 0V4l3-3v3h2l-3 3Z"/>',
    golf: '<path d="M8 19V2l12 4-12 4m-3 6c-5 2-2 6 6 6s13-4 6-6c-1-.4-3-1-6-1"/>',
    tennis: '<circle cx="12" cy="12" r="10"/><path d="M10 2A9 9 0 0 1 2 13m12 9a9 9 0 0 1 8-11"/>',
    snooker: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="9.5" r="2.5"/><circle cx="12" cy="14.5" r="2.5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
    external: '<path d="M6 18 18 6M6 6h12v12"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    up: '<path d="M12 21V4m-7 7 7-7 7 7"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    moon: '<path d="M20.5 14.1A9 9 0 0 1 9.9 3.5a9 9 0 1 0 10.6 10.6Z"/>',
    bookmark: '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/>',
    star: '<path fill="currentColor" d="m12 2 3 6.4 7 1-5.1 5 1.3 7-6.2-3.3-6.2 3.3 1.3-7-5.1-5 7-1Z"/>',
    tv: '<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 21h8"/>',
    off: '<path d="m2 2 20 20m-6-4H4a2 2 0 0 1-2-2V6q0-2 2-2m5 0h11q2 0 2 2v10m-14 5h8"/>',
    search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
    x: '<path d="m6 6 12 12M6 18 18 6"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><circle cx="5" cy="12" r="3"/><path d="m8 11 7-5M8 13l7 5"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h1"/>'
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

  const london = { timeZone: 'Europe/London' };
  const clock = new Intl.DateTimeFormat('en-GB', { ...london, hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
  const ukDate = new Intl.DateTimeFormat('en-GB', { ...london, dateStyle: 'full' });
  const today = () => ukDate.format(new Date()).replace(',', '');
  const panels = $$('.day-panel');
  const days = $$('.dtab').map((button, i) => {
    const panel = panels.find(p => p.dataset.day === button.dataset.day);
    const date = $('.day-t', panel).textContent.trim();
    const [day, number, month, year] = date.split(/\s+/);
    const label = day.slice(0, 3) + ' ' + number;
    button.replaceChildren(el('span', 'dayName', day.slice(0, 3)), el('span', 'dayNum', number), el('span', 'vbadge', 'Today'));
    button.id = 'tab-' + panel.dataset.day;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', button.id);
    button.onclick = () => selectDay(days[i]);
    button.onkeydown = e => {
      const last = days.length - 1;
      const target = { ArrowLeft: i === 0 ? last : i-1, ArrowRight: i === last ? 0 : i+1, Home: 0, End: last }[e.key];
      if (target === undefined) return;
      e.preventDefault();
      days[target].button.focus({ preventScroll: true });
      selectDay(days[target]);
    };
    return { button, panel, date, number, month, year, day, label, key: button.dataset.day };
  });
  const first = days[0], last = days.at(-1);
  const shortDate = d => d.number + ' ' + d.month.slice(0, 3);
  $('#week').textContent = (first.month === last.month ? first.number : shortDate(first)) +
    (first.year === last.year ? '' : ' ' + first.year) + ' – ' + shortDate(last) + ' ' + last.year;
  function tick() {
    $('#ukTime').textContent = clock.format(new Date()).replace(/GMT\+0$/, 'GMT').replace(/GMT\+1$/, 'BST');
    const date = today();
    days.forEach(d => {
      d.button.classList.toggle('today', d.date === date);
      d.button.setAttribute('aria-label', d.date + (d.date === date ? ', today' : ''));
    });
  }
  tick();
  setInterval(tick, 15000);

  const teams = $('.legend span:last-child').textContent.split('·').map(t => t.trim());
  const teamsButton = el('button', 'teams-button', 'View ' + teams.length + ' teams');
  teamsButton.setAttribute('aria-haspopup', 'dialog');
  teamsButton.append(icon('arrow'));
  teamsButton.onclick = () => $('#teams').showModal();
  $$('dialog').forEach(dialog => {
    $('.close', dialog).onclick = () => dialog.close();
    dialog.addEventListener('click', e => {
      if (e.target === dialog) {
        const b = dialog.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dialog.close();
      }
    });
  });

  // A fixture must keep the same key when tomorrow's refresh moves it to a new tab.
  const fixtures = new Map();
  const saveButtons = new Map();
  const keyFor = text => {
    let h = 2166136261;
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return (h >>> 0).toString(36);
  };
  function bookmark(item) {
    const button = el('button', 'save');
    button.append(icon('bookmark'));
    button.onclick = () => toggleSaved(item);
    saveButtons.get(item.id).push(button);
    return button;
  }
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

  days.forEach(d => {
    const nav = $('.view-nav', d.panel);
    nav.setAttribute('aria-label', 'Filter by sport');
    const all = el('a', 'vtab', 'All sports');
    all.href = '#' + d.key;
    nav.prepend(all);
    d.sections = $$('.sec', d.panel).map(section => {
      const sport = section.id.slice(d.key.length + 1);
      const title = $('.sec-h', section);
      const count = $('.cnt', title);
      const label = title.textContent.replace(count.textContent, '').trim();
      title.replaceChildren(icon(sport), label, count);
      title.setAttribute('role', 'heading');
      title.setAttribute('aria-level', '3');
      const link = $$('.vtab', nav).find(a => a.hash === '#' + section.id);
      if (link) link.replaceChildren(icon(sport), label);
      const items = $$('.t-row', section).map(row => {
        const time = $('.t-time', row).textContent.trim();
        const comp = $('.t-comp', row).textContent.trim();
        const match = $('.t-match', row);
        const star = $('.pill', match);
        const name = match.textContent.replace(star?.textContent || '', '').trim();
        const channels = $$('.tv', row).map(tv => tv.textContent.trim());
        const onTV = !$('.tv.none', row) && !row.classList.contains('off');
        const favourite = row.classList.contains('stu');
        const base = [d.date, sport, time, name].join('|');
        let id = keyFor(base);
        for (let i=1; fixtures.has(id); i++) id = keyFor(base + '|' + i);
        const searchText = [label, time, comp, name, ...channels].join(' ').toLowerCase();
        const item = { id, row, d, sport, name, comp, time, channels, onTV, favourite, searchText };
        fixtures.set(id, item);
        saveButtons.set(id, []);
        row.id = 'event-' + id;
        row.tabIndex = -1;
        teamNames(match, name);
        if (star) {
          star.title = star.textContent;
          star.setAttribute('aria-label', star.textContent);
          star.replaceChildren(icon('star'));
          match.append(star);
        }
        row.append(bookmark(item));
        return item;
      });
      return { section, count, items };
    });
    all.prepend(icon('grid'));
    $$('.vtab', nav).forEach(a => {
      a.onclick = e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        filterId = a.hash.slice(1);
        setHash(filterId);
        filter();
      };
    });
  });

  // Only match a whole side of a favourite fixture. Sale Sharks and Sharks are distinct.
  teams.forEach(name => {
    const line = el('h3', 'team', name);
    line.prepend(icon('star'));
    const matchName = name.split(' (')[0].replace(/ men's national teams$/i, '').toLowerCase();
    const games = el('div', 'team-fixtures');
    for (const f of fixtures.values()) {
      if (!f.favourite || !f.name.toLowerCase().split(' v ').includes(matchName)) continue;
      const link = el('a');
      link.href = '#' + f.row.id;
      link.append(el('time', '', f.d.label + ' · ' + f.time), el('span', '', f.name), icon('arrow'));
      link.onclick = e => {
        e.preventDefault();
        $('#teams').close();
        jump(f);
      };
      games.append(link);
    }
    if (!games.childElementCount) games.textContent = 'No fixtures in this week’s guide';
    $('#teamList').append(line, games);
  });

  // Match the cards to the real rows, including next-day links on quieter days.
  days.forEach(d => {
    const strip = $('.strip', d.panel);
    if (!strip) return;
    const heading = $('.strip-h', strip);
    const headingText = $('.next', strip) ? 'Next up for your teams' : 'Our teams';
    heading.replaceChildren(icon('star'), el('h2', '', headingText));
    $$('.hl', strip).forEach(a => {
      const section = document.getElementById(a.hash.slice(1));
      if (!section) return;
      const name = $('.hl-match', a);
      const time = $('.hl-time', a).textContent;
      const sport = section.id.split('-').slice(1).join('-');
      const targetDay = days.find(day => day.panel.contains(section));
      const items = targetDay.sections.find(s => s.section === section)?.items || [];
      const item = items.find(f => f.name === name.textContent.trim() && time.includes(f.time));
      const tile = el('article', 'tile');
      tile.dataset.sport = sport;
      a.replaceWith(tile);
      tile.append(a);
      teamNames(name, name.textContent.trim(), true);
      const tv = $('.hl-tv', a);
      tv.prepend(icon(tv.classList.contains('none') ? 'off' : 'tv'));
      if (item) {
        a.href = '#' + item.row.id;
        tile.append(bookmark(item));
      }
      a.onclick = e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (item) jump(item);
        else selectDay(targetDay, section.id, true);
      };
    });
    const notice = $('.callout', d.panel);
    if (notice) {
      const next = [...fixtures.values()].find(f => f.d !== d && f.name === $('.co-match', notice).firstChild.textContent.trim());
      if (next) {
        const go = el('button', 'notice-link', 'View fixture');
        go.append(icon('arrow'));
        go.onclick = () => jump(next);
        notice.append(go);
      }
    }
  });

  const toolbar = el('div', 'guide-bar');
  toolbar.id = 'schedule';
  toolbar.tabIndex = -1;
  toolbar.innerHTML = `
    <h2>TV schedule <span id="results" role="status"></span></h2>
    <label class="tv-only"><input type="checkbox" role="switch">On TV only</label>
    <label class="finder"><input type="search" placeholder="Team, sport or channel" aria-label="Search this day by team, sport or channel"></label>`;
  const search = $('input[type=search]', toolbar);
  const onlyTV = $('input[type=checkbox]', toolbar);
  $('.finder', toolbar).prepend(icon('search'));
  const empty = el('div', 'empty');
  const reset = el('button', 'secondary', 'Clear filters');
  empty.append(el('strong', '', 'No matching events on this day'), reset);
  let active, filterId, focused;
  search.oninput = onlyTV.onchange = filter;
  reset.onclick = () => {
    search.value = '';
    onlyTV.checked = false;
    filterId = active.key;
    setHash(filterId);
    filter();
    search.focus();
  };

  function filter() {
    const q = search.value.toLowerCase().trim().split(/\s+/);
    let total = 0;
    active.sections.forEach(({ section, items, count }) => {
      const included = filterId === active.key || section.id === filterId;
      let n = 0;
      items.forEach(item => {
        item.row.hidden = (onlyTV.checked && !item.onTV) || !q.every(word => item.searchText.includes(word));
        if (!item.row.hidden) n++;
      });
      section.hidden = !included || !n;
      count.textContent = n;
      if (included) total += n;
    });
    const notice = $('.callout', active.panel);
    if (notice) notice.hidden = !!search.value.trim() || (filterId !== active.key && !filterId.endsWith('-football'));
    $$('.vtab', active.panel).forEach(a => {
      if (filterId === a.hash.slice(1)) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    $('#results').textContent = total + (total === 1 ? ' event' : ' events');
    empty.hidden = total > 0;
  }
  function setHash(id) {
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
  }
  function selectDay(d, sectionId = d.key, scroll = false, updateHash = true) {
    if (focused) focused.classList.remove('target');
    active = d;
    filterId = sectionId;
    for (const day of days) {
      const current = d === day;
      day.panel.hidden = !current;
      day.button.classList.toggle('on', current);
      day.button.setAttribute('aria-selected', String(current));
      day.button.tabIndex = current ? 0 : -1;
    }
    const title = $('#dateHeading');
    title.replaceChildren(d.day + ' ', el('span', '', d.number + ' ' + d.month));
    const heading = $('.strip-h', d.panel);
    if (heading) heading.append(teamsButton);
    const nav = $('.view-nav', d.panel);
    nav.before(toolbar);
    nav.after(empty);
    search.value = '';
    filter();
    if (updateHash) setHash(sectionId);
    nav.scrollLeft = 0;
    if (scroll) {
      const link = $('[aria-current]', nav);
      if (link) nav.scrollLeft = link.offsetLeft - nav.offsetLeft - 8;
      toolbar.scrollIntoView();
    } else if (updateHash) window.scrollTo(0, 0);
  }
  function jump(item) {
    onlyTV.checked = false;
    selectDay(item.d, item.d.key, false, false);
    setHash(item.row.id);
    focused = item.row;
    focused.classList.add('target');
    focused.focus({ preventScroll: true });
    focused.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  // Bookmarks stay in this browser. Family links carry a snapshot of fixture IDs
  // in the fragment, and never replace anyone else's saved list.
  const list = $('#watchlist');
  const storeKey = 'ukSport:watchlist';
  let saved = new Set(), shared = null, persistent = true;
  function readSaved() {
    try {
      const ids = JSON.parse(localStorage.getItem(storeKey) || '[]');
      saved = new Set(ids.filter(id => fixtures.has(id)));
    } catch { persistent = false; }
  }
  function saveList() {
    try { localStorage.setItem(storeKey, JSON.stringify([...saved])); }
    catch { persistent = false; }
    syncButtons();
    if (list.open) renderList();
  }
  function paintBookmark(button, item) {
    const isSaved = saved.has(item.id);
    button.setAttribute('aria-pressed', String(isSaved));
    button.title = isSaved ? 'Remove from watchlist' : 'Save to watchlist';
    button.setAttribute('aria-label', button.title + ' · ' + item.name + ', ' + item.d.label + ' ' + item.time);
  }
  function syncButtons() {
    $('#listCount').textContent = saved.size;
    saveButtons.forEach((buttons, id) => buttons.forEach(b => paintBookmark(b, fixtures.get(id))));
  }
  let toastTimer;
  function toggleSaved(item) {
    const adding = !saved.has(item.id);
    if (adding) saved.add(item.id);
    else saved.delete(item.id);
    saveList();
    if (list.open) {
      const remaining = $$('.saved-row .save', list);
      (remaining.find(b => b.dataset.item === item.id) || remaining[0] || $('.close', list)).focus({ preventScroll: true });
      return;
    }
    const toast = $('#toast');
    toast.textContent = adding ? 'Saved to watchlist' : 'Removed from watchlist';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.textContent = ''; }, 2000);
  }
  const selected = () => [...fixtures.values()].filter(f => (shared || saved).has(f.id))
    .sort((a,b) => days.indexOf(a.d) - days.indexOf(b.d) || a.time.localeCompare(b.time));
  function renderList() {
    const items = selected();
    const missing = (shared?.size || 0) - items.length;
    $('#listTitle').textContent = shared ? 'Family picks' : 'My watchlist';
    $('#listHint').textContent = shared
      ? 'UK times · Bookmark a pick to save it on this device.' + (missing > 0 ? ' Some events are no longer in this week’s guide.' : '')
      : (persistent ? 'Saved on this device' : 'Saved until you close this page') + ' · All times UK';
    $('#feedback').textContent = '';
    $('#copyText').hidden = true;
    const area = $('#saved');
    area.replaceChildren();
    if (!items.length) {
      const placeholder = el('div', 'placeholder');
      placeholder.append(icon('bookmark'), el('strong', '', shared ? 'These events have left the guide' : 'Plan your week'));
      if (!shared) placeholder.append(el('p', '', 'Tap a bookmark to save a fixture, then share your picks with the family.'));
      area.append(placeholder);
    }
    let lastDay;
    for (const f of items) {
      if (f.d !== lastDay) area.append(el('h3', '', f.d.day + ' ' + shortDate(f.d)));
      lastDay = f.d;
      const row = el('div', 'saved-row');
      const link = el('a', 'saved-link');
      link.href = '#' + f.row.id;
      const details = el('span');
      details.append(el('strong', '', f.name), el('small', '', f.channels.join(' · ')));
      link.append(el('time', '', f.time), details);
      link.onclick = e => {
        e.preventDefault();
        list.close();
        jump(f);
      };
      const action = el('button', 'save');
      action.append(icon('bookmark'));
      action.dataset.item = f.id;
      paintBookmark(action, f);
      action.onclick = () => toggleSaved(f);
      row.append(link, action);
      area.append(row);
    }
    $('#addTeams').hidden = !!items.length || !!shared || !$('.t-row.stu');
    $('#copy').hidden = $('#share').hidden = !items.length;
  }
  function openList(ids = null) {
    shared = ids;
    renderList();
    list.showModal();
    $('#saved').scrollTop = 0;
  }
  $('#showList').onclick = () => openList();
  list.onclose = () => {
    if (location.hash.startsWith('#picks=')) setHash(active.key);
    shared = null;
  };
  $('#addTeams').onclick = () => {
    for (const f of fixtures.values()) if (f.favourite) saved.add(f.id);
    saveList();
    $('#share').focus();
  };
  function shareData() {
    const items = selected();
    let lastDay;
    let text = 'Family sport picks · UK times';
    for (const f of items) {
      if (lastDay !== f.d) text += '\n\n' + f.d.day + ' ' + shortDate(f.d);
      text += '\n' + f.time + '  ' + f.name + ' — ' + f.channels.join(' / ');
      lastDay = f.d;
    }
    const url = new URL(location.href);
    url.hash = 'picks=' + items.map(f => f.id).join('.');
    return { title: 'Family sport picks', text, url: url.href };
  }
  async function copyList(linkOnly = false) {
    const { text, url } = shareData();
    const content = linkOnly ? url : text + '\n\n' + url;
    try {
      await navigator.clipboard.writeText(content);
      $('#feedback').textContent = linkOnly ? 'Family link copied. Paste it in your group chat.' : 'Fixtures and link copied.';
    } catch {
      const field = $('#copyText');
      field.hidden = false;
      field.value = content;
      field.select();
      $('#feedback').textContent = 'Select Copy to share the highlighted text.';
    }
  }
  $('#copy').onclick = () => copyList();
  $('#share').onclick = async () => {
    if (!navigator.share) return copyList(true);
    try { await navigator.share(shareData()); }
    catch (error) { if (error.name !== 'AbortError') await copyList(true); }
  };
  readSaved();
  syncButtons();
  window.addEventListener('storage', e => {
    if (e.key !== storeKey) return;
    readSaved();
    syncButtons();
    if (list.open) renderList();
  });

  function route() {
    const id = location.hash.slice(1);
    if (id === 'schedule' && active) return toolbar.scrollIntoView();
    const item = id.startsWith('event-') && fixtures.get(id.slice(6));
    if (item) return jump(item);
    const day = days.find(d => d.key === id || d.sections.some(({section}) => section.id === id));
    const initial = day || days.find(d => d.date === today()) || first;
    const section = day && day.key !== id;
    selectDay(initial, section ? id : initial.key, !!section, false);
    if (id.startsWith('picks=')) {
      const ids = id.slice(6).split('.').filter(key => /^[a-z0-9]{1,7}$/.test(key));
      if (ids.length) openList(new Set(ids));
    }
  }
  window.addEventListener('hashchange', route);
  route();
  const top = $('#toTop');
  top.onclick = () => {
    active.button.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  window.addEventListener('scroll', () => { top.hidden = window.scrollY < 500; }, { passive: true });
  root.classList.add('enhanced');
})();
