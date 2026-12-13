// Keep the document, fullscreen element and unlocked AudioContext for the whole match.
// Each release gets its own listeners, timers and requests, retired together on success.
(() => {
  'use strict';
  const tag = document.querySelector('meta[name="st-build"]');
  const session = previous => ({controller:new AbortController(), previous});
  window.sundaySession = session(null);
  if (!tag || location.protocol === 'file:' || new URLSearchParams(location.search).has('demo')) return;

  const root = new URL('.',location.href);
  const localStyles = 'style[data-board],link[data-board]';
  let checking = false;
  async function download(url,headers) {
    const response = await fetch(url,{headers,cache:'no-store',mode:'same-origin',
      redirect:'error',signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('Update unavailable ('+response.status+')');
    return response;
  }
  async function asset(node,version) {
    const path = node.getAttribute('src') || node.getAttribute('href');
    if (!path) return node.textContent;
    const url = new URL(path,root);
    if (new URL('.',url).href!==root.href || !/\.(css|js)$/.test(url.pathname)) throw Error('Unexpected asset');
    url.searchParams.set('_b',version);
    const text = await (await download(url)).text();
    if (!text.trim() || /^\s*</.test(text)) throw Error('Incomplete asset');
    return text;
  }

  async function stage(html,version) {
    const doc = new DOMParser().parseFromString(html,'text/html');
    if (doc.querySelector('meta[name="st-build"]')?.content!==version ||
        !doc.querySelector('body.nfl #app') || !doc.querySelector('script[data-updater]')) throw Error('Incomplete release');
    // Compile only the site's own scripts, in the same order as an ordinary visit.
    // The private scope lets each weekly config declare its constants afresh.
    const parts = [...doc.querySelectorAll('script:not([data-updater])')];
    const sheets = [...doc.head.querySelectorAll(localStyles)];
    const [js,css] = await Promise.all([parts,sheets].map(nodes=>Promise.all(nodes.map(n=>asset(n,version)))));
    const script = document.createElement('script');
    script.textContent = 'window.sundaySession.mount = function(){\n'+js.join('\n;\n')+'\n};';
    document.head.append(script);
    script.remove();
    const mount = window.sundaySession.mount;
    delete window.sundaySession.mount;
    if (!mount || !css.length) throw Error('Cannot start release');
    doc.body.querySelectorAll('script').forEach(n=>n.remove());
    return {body:doc.body, mount, css, version};
  }

  function install({body,mount,css,version}) {
    const old = window.sundaySession;
    const globals = {sundaySession:old,matchAudio:window.matchAudio,ticketVoice:window.ticketVoice,
      reactionShow:window.reactionShow,ticketReactions:window.ticketReactions};
    const previous = old.capture();
    const next = session(previous);
    const original = document.body;
    const oldStyles = [...document.head.querySelectorAll(localStyles)];
    const styles = css.map(text=>{
      const node = document.createElement('style');
      node.dataset.board='';
      node.textContent=text;
      return node;
    });
    const y = scrollY;
    try {
      window.sundaySession = next;
      document.head.append(...styles);
      original.replaceWith(body);
      mount();
      if (!next.capture || !body.querySelector('#app .hdr') || window.ticketReactions===globals.ticketReactions)
        throw Error('Board did not start');
    } catch (error) {
      next.controller.abort();
      styles.forEach(n=>n.remove());
      body.replaceWith(original);
      Object.assign(window,globals);
      scrollTo(0,y);
      throw error;
    }
    old.controller.abort();
    oldStyles.forEach(n=>n.remove());
    tag.content = version;
    next.previous = null;
    scrollTo({top:y,behavior:'instant'});
  }

  async function check() {
    if (checking || document.hidden || !window.sundaySession.capture) return;
    checking = true;
    try {
      // GitHub Pages supports byte ranges. Only fetch the build tag on normal ticks.
      const url = new URL('index.html?_='+Date.now(),root);
      const res = await download(url,{Range:'bytes=0-511'});
      const head = await res.text();
      const version = head.match(/<meta\s+name=["']st-build["']\s+content=["'](\d{8}-\d{4})["']/i)?.[1];
      if (!version || version<=tag.content) return;
      const html = res.status===206 ? await (await download(new URL('index.html?_b='+version,root))).text() : head;
      const release = await stage(html,version);
      // Never cut off a call or close a slip while someone is reading it.
      const deadline = Date.now()+12000;
      while (document.hidden || window.ticketReactions?.busy ||
             (window.sundaySession.pollInFlight && Date.now()<deadline) || document.querySelector('#mbg.open,dialog[open],input:focus,textarea:focus'))
        await new Promise(resolve=>setTimeout(resolve,500));
      install(release);
    } catch (error) {
      console.warn('Keeping the current board until the next update check',error);
    } finally { checking=false; }
  }
  setInterval(check,30000);
  document.addEventListener('visibilitychange',check);
  window.addEventListener('online',check);
})();
