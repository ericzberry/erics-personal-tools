// The settings page: work hours (which drive both mail holding and site pausing) and the site list.
(() => {
  const P = globalThis.FocusMailPause;
  const S = globalThis.FocusMailSchedule;
  const $ = (id) => document.getElementById(id);
  const ext = typeof chrome !== 'undefined' && chrome.storage ? chrome : null;
  const X = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2L2 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const PLUS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  // Offered below the list until added.
  const SUGGESTED = ['youtube.com', 'news.google.com', 'cnn.com', 'espn.com', 'theverge.com', 'techcrunch.com', 'amazon.com', 'tiktok.com', 'threads.net', 'substack.com'];

  let pause = P.withDefaults();
  let justAdded = null;

  const timeLabel = (hhmm) => {
    const [m] = S.normalizeTimes([hhmm]);
    return new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };

  function save() {
    pause = P.withDefaults(pause);
    if (ext) ext.storage.sync.set({ pause });
    render();
  }

  // Chrome's own favicon cache, which needs the `favicon` permission; a letter stands in otherwise.
  function favicon(site) {
    const letter = () => {
      const span = document.createElement('span');
      span.className = 'fav';
      span.textContent = site[0].toUpperCase();
      span.setAttribute('aria-hidden', 'true');
      return span;
    };
    if (!ext) return letter();
    const img = document.createElement('img');
    img.className = 'fav';
    img.alt = '';
    img.src = ext.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(`https://${site}/`)}&size=32`);
    img.addEventListener('error', () => img.replaceWith(letter()));
    return img;
  }

  function renderSites() {
    $('sites').replaceChildren(...pause.sites.map((site) => {
      const li = document.createElement('li');
      li.className = 'site';
      if (site === justAdded) li.classList.add('added');
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = site;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove';
      remove.innerHTML = X;
      remove.setAttribute('aria-label', `Remove ${site}`);
      remove.addEventListener('click', () => {
        pause.sites = pause.sites.filter((s) => s !== site);
        save();
      });
      li.append(favicon(site), name, remove);
      return li;
    }));

    const left = SUGGESTED.filter((s) => !pause.sites.includes(s));
    $('suggest-wrap').hidden = left.length === 0;
    $('suggest').replaceChildren(...left.map((site) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'suggest';
      b.innerHTML = PLUS;
      b.append(site);
      b.setAttribute('aria-label', `Add ${site}`);
      b.addEventListener('click', () => add(site));
      li.append(b);
      return li;
    }));
  }

  // A time chip: the native field stays hidden under it and supplies only its picker (UI-66).
  function timeChip(key, name) {
    const li = document.createElement('li');
    li.className = 'chip';
    const input = document.createElement('input');
    input.type = 'time';
    input.value = pause[key];
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    input.addEventListener('change', () => {
      if (!input.value) return;
      pause[key] = input.value;
      save();
    });
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'time';
    button.textContent = timeLabel(pause[key]);
    button.setAttribute('aria-label', `${name} ${timeLabel(pause[key])}, change`);
    button.addEventListener('click', () => {
      try { input.showPicker(); } catch { input.focus(); }
    });
    li.append(input, button);
    return li;
  }

  function renderHours() {
    const to = document.createElement('li');
    to.className = 'to';
    to.textContent = 'to';
    $('hours').replaceChildren(timeChip('start', 'Start'), to, timeChip('end', 'End'));
    $('days').replaceChildren(...DAYS.map((name, d) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'day';
      b.textContent = name.slice(0, 2);
      b.setAttribute('aria-label', name);
      b.setAttribute('aria-pressed', String(pause.days.includes(d)));
      b.addEventListener('click', () => {
        pause.days = pause.days.includes(d) ? pause.days.filter((x) => x !== d) : [...pause.days, d];
        save();
      });
      li.append(b);
      return li;
    }));
  }

  function render() {
    $('pause-enabled').checked = pause.enabled;
    document.body.classList.toggle('paused-off', !pause.enabled);
    $('wait-note').textContent = `A listed site opens to a pause. Wait ${P.BASE_WAIT} seconds to continue for ${P.PASS_MINUTES} minutes; each time you do, the next wait is ${P.BASE_WAIT} seconds longer, until your next mail delivery.`;
    renderHours();
    renderSites();
    justAdded = null;
  }

  function add(raw) {
    const site = P.normalizeSite(raw);
    if (!site) {
      $('site-error').textContent = 'That isn’t a site address. Try something like youtube.com.';
      $('site-error').hidden = false;
      return false; // the typed text stays, to be corrected
    }
    $('site-error').hidden = true;
    if (!pause.sites.includes(site)) pause.sites = [...pause.sites, site];
    justAdded = site;
    save();
    return true;
  }

  $('add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (add($('site-input').value)) $('site-input').value = '';
  });
  $('pause-enabled').addEventListener('change', (e) => {
    pause.enabled = e.target.checked;
    save();
  });

  // Another tab (or the other device in this profile) changed them: show the change here too.
  if (ext) {
    ext.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && changes.pause) {
        pause = P.withDefaults(changes.pause.newValue);
        render();
      }
    });
  }

  // Sync: one line saying what is shared and when it last was, or what stands in the way.
  function renderSync(status) {
    const note = $('sync-note');
    const ago = (t) => {
      const m = Math.round((Date.now() - t) / 60000);
      return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    };
    $('sync-now').hidden = !status || status.setup;
    note.classList.toggle('error', !!(status && !status.ok && !status.setup));
    if (!status) note.textContent = 'Checking…';
    else if (status.setup) note.textContent = 'Not set up, so these settings stay in this Chrome profile. Add sync.local.json to the Clearing folder to share them with your other profiles.';
    else if (status.ok) note.textContent = `Work hours, paused sites, delivery times and focus sessions are the same in every Chrome profile, through your tools.ezberry.net. Synced ${ago(status.at)}.`;
    else note.textContent = `Couldn’t sync ${ago(status.at)}: ${status.error} Changes here are kept and sent once it can.`;
  }
  if (ext) {
    ext.storage.local.get('cloudStatus').then(({ cloudStatus }) => renderSync(cloudStatus));
    ext.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.cloudStatus) renderSync(changes.cloudStatus.newValue);
    });
    $('sync-now').addEventListener('click', () => {
      $('sync-note').textContent = 'Syncing…';
      ext.runtime.sendMessage({ type: 'cloud-sync' }).catch(() => {});
    });
    ext.runtime.sendMessage({ type: 'cloud-sync' }).catch(() => {});
  } else {
    renderSync({ setup: true });
  }

  (ext ? ext.storage.sync.get('pause') : Promise.resolve({})).then(({ pause: saved }) => {
    pause = P.withDefaults(saved);
    render();
  });
})();
