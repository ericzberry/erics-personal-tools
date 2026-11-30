// The pause screen: a different landscape and a different line each time, a wait that runs only
// while the page is being looked at, and two ways out — back to work, or on to the site.
(async () => {
  const S = globalThis.FocusMailSchedule;
  const P = globalThis.FocusMailPause;
  const { WORDS } = globalThis.FocusMailWords;
  const Scene = globalThis.FocusMailScene;
  const $ = (id) => document.getElementById(id);
  const ext = typeof chrome !== 'undefined' && chrome.storage ? chrome : null;
  // Opened outside the extension (the design preview): ?palette=2&word=5&count=1&wait=6&seed=9
  const demo = new URLSearchParams(location.search);
  const num = (key) => (demo.has(key) ? Number(demo.get(key)) : null);

  let target = '';
  try {
    const u = new URL(decodeURIComponent(location.hash.slice(1)));
    if (u.protocol === 'https:' || u.protocol === 'http:') target = u.href;
  } catch { /* no target: the page still stands as a pause, with nowhere to continue to */ }

  const [sync, local] = ext
    ? await Promise.all([ext.storage.sync.get(['pause', 'settings']), ext.storage.local.get(['pauseCount', 'pauseLast', 'focusSession'])])
    : [{}, {}];
  const pause = P.withDefaults(sync.pause);
  const times = { ...S.DEFAULT_SETTINGS, ...(sync.settings || {}) }.times;
  const now = Date.now();
  const session = local.focusSession || null;
  const inSession = globalThis.FocusMailFocus.state(now, pause, session).why === 'session';
  const start = globalThis.FocusMailFocus.pauseStretch(now, times, pause, session);
  const count = num('count') ?? P.repeats(local.pauseCount, start);
  const waitTotal = num('wait') ?? P.waitSeconds(count);
  const site = target ? P.matchSite(target, pause.sites) || new URL(target).hostname.replace(/^www\./, '') : '';

  // Never the palette or the line that was shown last time.
  const last = local.pauseLast || {};
  const pick = (n, avoid) => {
    let i = Math.floor(Math.random() * n);
    if (n > 1 && i === avoid) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
    return i;
  };
  const paletteIndex = num('palette') ?? pick(Scene.PALETTES.length, last.palette);
  const wordIndex = num('word') ?? pick(WORDS.length, last.word);
  if (ext) ext.storage.local.set({ pauseLast: { palette: paletteIndex, word: wordIndex } });

  const scene = Scene.draw($('scene'), num('seed') ?? Math.floor(Math.random() * 2 ** 31), paletteIndex);
  document.body.dataset.ink = scene.palette.ink;

  const word = WORDS[wordIndex];
  document.body.dataset.kind = word.kind;
  $('text').textContent = word.text;
  $('text').classList.toggle('long', word.text.length > 90);
  $('by').textContent = word.by || '';
  $('breath').hidden = word.kind !== 'breath';

  $('site').textContent = site || 'the next thing';

  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const ordinal = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'][count] || `${count + 1}th`;
  const next = S.nextScheduled(now, times);
  const hasTimes = S.normalizeTimes(times).length > 0;
  $('foot').textContent = inSession
    ? `${ordinal} pause this focus session · it ends at ${clock(session.until)}`
    : `${ordinal} pause ${hasTimes ? `since ${clock(start)}` : 'today'}`
      + (count > 0 ? ` · the wait starts over ${next && hasTimes ? `at ${clock(next)}` : 'tomorrow'}` : '');

  // The wait counts only while this page is in view, so it cannot be sat out in another tab.
  let waited = 0;
  let lastTick = performance.now();
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const render = () => {
    const left = Math.max(0, Math.ceil(waitTotal - waited));
    scene.setProgress(waitTotal ? waited / waitTotal : 1);
    $('wait-line').style.transform = `scaleX(${waitTotal ? Math.min(1, waited / waitTotal) : 1})`;
    if (left > 0 || !target) {
      $('wait-label').textContent = target ? `You can continue in ${mmss(left)}` : '';
      $('wait').hidden = !target;
      return false;
    }
    // UI-16: the way through appears when it applies; it is never shown disabled.
    $('wait').hidden = true;
    $('go').textContent = `Continue to ${site} for ${P.PASS_MINUTES} minutes`;
    $('go').hidden = false;
    return true;
  };
  render();
  const timer = setInterval(() => {
    const t = performance.now();
    if (document.visibilityState === 'visible') waited += (t - lastTick) / 1000;
    lastTick = t;
    if (render()) clearInterval(timer);
  }, 250);

  $('go').addEventListener('click', async () => {
    if (ext) await ext.runtime.sendMessage({ type: 'pause-continue', url: target }).catch(() => {});
    location.replace(target);
  });

  // Back to work closes the tab; the last tab in a window becomes a new tab instead of closing the window.
  const backToWork = async () => {
    if (!ext) return;
    const tab = await ext.tabs.getCurrent();
    if (!tab) return;
    const siblings = await ext.tabs.query({ windowId: tab.windowId });
    if (siblings.length > 1) ext.tabs.remove(tab.id);
    else ext.tabs.update(tab.id, { url: 'chrome://newtab/' });
  };
  $('back').addEventListener('click', backToWork);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') backToWork();
  });
  $('back').focus({ preventScroll: true });

  requestAnimationFrame(() => document.body.classList.add('ready'));
})();
