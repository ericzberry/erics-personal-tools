// One notification per delivery per account, however many Gmail tabs reported it.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== 'delivered' || !(msg.count > 0)) return;
  const key = `delivered:${msg.account}:${msg.cutoff}`;
  chrome.storage.session.get(key).then((seen) => {
    if (seen[key]) return;
    chrome.storage.session.set({ [key]: sender.tab ? sender.tab.id : true });
    chrome.notifications.create(key, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
      title: `${msg.count} new email${msg.count === 1 ? '' : 's'}`,
      message: msg.account,
      priority: 0,
    });
  });
});

chrome.notifications.onClicked.addListener((id) => {
  chrome.storage.session.get(id).then((stored) => {
    const tabId = stored[id];
    if (typeof tabId === 'number') {
      chrome.tabs.update(tabId, { active: true }).then((tab) => chrome.windows.update(tab.windowId, { focused: true })).catch(() => {});
    }
    chrome.notifications.clear(id);
  });
});

// Chrome only injects content scripts into pages loaded after the extension. A Gmail tab that was
// already open at install, or across a reload, would otherwise run unfiltered until it was reloaded:
// a reload also strips the old copy's stylesheet, so its held rows reappear. Inject into those tabs now.
chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({ url: 'https://mail.google.com/*' });
  for (const tab of tabs) {
    const target = { tabId: tab.id };
    try {
      await chrome.scripting.insertCSS({ target, files: ['src/content.css'] });
      await chrome.scripting.executeScript({ target, files: ['src/urgent.js', 'src/page.js'], world: 'MAIN' });
      await chrome.scripting.executeScript({ target, files: ['src/schedule.js', 'src/pause.js', 'src/focus.js', 'src/urgent.js', 'src/content.js'] });
    } catch {
      // A discarded or still-loading tab gets the manifest's scripts when it loads.
    }
  }
});

// ── Paused sites ────────────────────────────────────────────────────────────────────────────
// During work hours a listed site opens to the pause screen. Waiting it out grants a short pass;
// each pass taken since the last mail delivery makes the next wait longer.
importScripts('schedule.js', 'pause.js', 'focus.js');
const P = self.FocusMailPause;
const S = self.FocusMailSchedule;
const PAUSE_PAGE = chrome.runtime.getURL('src/pause.html');

async function pauseState() {
  const [sync, local] = await Promise.all([
    chrome.storage.sync.get(['pause', 'settings']),
    chrome.storage.local.get(['pausePasses', 'pauseCount', 'focusSession']),
  ]);
  return {
    pause: P.withDefaults(sync.pause),
    times: { ...S.DEFAULT_SETTINGS, ...(sync.settings || {}) }.times,
    passes: local.pausePasses || {},
    count: local.pauseCount,
    session: local.focusSession || null,
  };
}

// A tab Claude is driving (see isAgentGroup). Asked only once a tab is about to be paused.
async function drivenByClaude(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!(tab.groupId >= 0)) return false;
    return P.isAgentGroup((await chrome.tabGroups.get(tab.groupId)).title);
  } catch {
    return false;
  }
}

async function pauseIfListed(tabId, url) {
  if (!url || url.startsWith(PAUSE_PAGE)) return;
  const { pause, passes, session } = await pauseState();
  if (!P.shouldPause(url, Date.now(), pause, passes, session)) return;
  if (await drivenByClaude(tabId)) return;
  chrome.tabs.update(tabId, { url: `${PAUSE_PAGE}#${encodeURIComponent(url)}` }).catch(() => {});
}

// Claude can title its group a moment after opening a tab in it. Once the group reads as Claude's,
// any of its tabs already sent to the pause screen goes on to the site it was headed for.
async function releaseAgentGroup(group) {
  if (!P.isAgentGroup(group.title)) return;
  for (const tab of await chrome.tabs.query({ groupId: group.id })) {
    if (!tab.url || !tab.url.startsWith(PAUSE_PAGE)) continue;
    try {
      const target = new URL(decodeURIComponent(new URL(tab.url).hash.slice(1)));
      if (target.protocol === 'https:' || target.protocol === 'http:') chrome.tabs.update(tab.id, { url: target.href }).catch(() => {});
    } catch {
      // No target to go on to; the pause screen stays.
    }
  }
}
chrome.tabGroups.onUpdated.addListener((group) => { releaseAgentGroup(group).catch(() => {}); });

// Before the request leaves. A prerender is Chrome guessing at what is being typed, not a visit:
// leave it, and catch the real one when the tab's address changes.
chrome.webNavigation.onBeforeNavigate.addListener((d) => {
  if (d.frameId !== 0 || d.documentLifecycle === 'prerender') return;
  pauseIfListed(d.tabId, d.url);
});
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.url) pauseIfListed(tabId, change.url);
});
// A listed site left open from before work hours, or from before its pass ran out.
chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.tabs.get(tabId).then((tab) => pauseIfListed(tabId, tab.url)).catch(() => {});
});

async function sweepTabs() {
  for (const tab of await chrome.tabs.query({})) await pauseIfListed(tab.id, tab.url);
}
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name.startsWith('pause-pass:') || alarm.name === 'focus-start') sweepTabs();
});

// Starting a session (from the popup) pauses listed sites that are already open, now.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.focusSession && changes.focusSession.newValue) sweepTabs();
  if (area === 'sync' && changes.pause) sweepTabs();
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.type !== 'pause-continue') return undefined;
  (async () => {
    const now = Date.now();
    const { pause, times, passes, count, session } = await pauseState();
    const site = P.matchSite(msg.url, pause.sites);
    if (!site) return reply({ ok: true });
    const start = self.FocusMailFocus.pauseStretch(now, times, pause, session);
    const until = now + P.PASS_MINUTES * 60 * 1000;
    const live = Object.fromEntries(Object.entries(passes).filter(([, t]) => t > now));
    await chrome.storage.local.set({
      pausePasses: { ...live, [site]: until },
      pauseCount: { start, count: P.repeats(count, start) + 1 },
    });
    chrome.alarms.create(`pause-pass:${site}`, { when: until + 1000 });
    return reply({ ok: true });
  })();
  return true; // reply is sent after the awaits
});
