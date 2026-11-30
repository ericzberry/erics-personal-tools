// The popup's paused-sites and work-hours sections. Kept apart from popup.js, which owns mail delivery.
(() => {
  const P = globalThis.FocusMailPause;
  const Sched = globalThis.FocusMailSchedule;
  const el = (id) => document.getElementById(id);
  const X = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2L2 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const PLUS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  let pause = P.withDefaults();

  const label = (hhmm) => {
    const [m] = Sched.normalizeTimes([hhmm]);
    return new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };

  function save() {
    pause = P.withDefaults(pause);
    chrome.storage.sync.set({ pause });
    render();
  }

  function renderSites() {
    const list = el('sites');
    list.replaceChildren();
    for (const site of pause.sites) {
      const li = document.createElement('li');
      li.className = 'chip';
      const name = document.createElement('span');
      name.className = 'label';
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
      li.append(name, remove);
      list.append(li);
    }
    const addItem = document.createElement('li');
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'add';
    add.innerHTML = PLUS;
    add.setAttribute('aria-label', 'Add site');
    add.addEventListener('click', () => {
      el('site-form').hidden = false;
      el('site-input').focus();
    });
    addItem.append(add);
    list.append(addItem);
  }

  // A time chip: the native field stays hidden under it and supplies only its picker (UI-66).
  function timeChip(key, name) {
    const li = document.createElement('li');
    li.className = 'chip plain';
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
    button.textContent = label(pause[key]);
    button.setAttribute('aria-label', `${name} ${label(pause[key])}, change`);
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
    el('hours').replaceChildren(timeChip('start', 'Start'), to, timeChip('end', 'End'));

    el('days').replaceChildren(...DAYS.map((name, d) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'day';
      b.textContent = name[0];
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
    el('pause-enabled').checked = pause.enabled;
    document.body.classList.toggle('paused-off', !pause.enabled);
    renderSites();
    renderHours();
  }

  el('pause-enabled').addEventListener('change', (e) => {
    pause.enabled = e.target.checked;
    save();
  });

  el('site-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const site = P.normalizeSite(el('site-input').value);
    el('site-error').hidden = Boolean(site);
    if (!site) return; // the typed text stays, to be corrected
    if (!pause.sites.includes(site)) pause.sites = [...pause.sites, site];
    el('site-input').value = '';
    el('site-form').hidden = true;
    save();
  });
  el('site-input').addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    el('site-input').value = '';
    el('site-error').hidden = true;
    el('site-form').hidden = true;
  });

  const ready = typeof chrome !== 'undefined' && chrome.storage
    ? chrome.storage.sync.get('pause').then(({ pause: saved }) => { pause = P.withDefaults(saved); })
    : Promise.resolve();
  ready.then(render);
})();
