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
importScripts('schedule.js', 'pause.js', 'focus.js', 'sync.js');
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

// ── Sync across Chrome profiles ─────────────────────────────────────────────────────────────
// The delivery times, work hours and paused sites, a running focus session and the pause count
// are kept the same in every profile through the owner's Worker (tools-api, /v1/clearing). Its
// address and a Clearing-only token are read from sync.local.json beside the manifest: ignored by
// Git, and shared by every profile that loads this folder unpacked. Without it, nothing syncs.
const C = self.FocusMailSync;
let cloudConfig;
async function readCloudConfig() {
  if (cloudConfig !== undefined) return cloudConfig;
  try {
    const c = await (await fetch(chrome.runtime.getURL('sync.local.json'))).json();
    cloudConfig = c && /^https:\/\/[^/?#]+\/?$/.test(c.url) && typeof c.token === 'string' && c.token.length >= 32
      ? { url: c.url.replace(/\/$/, ''), token: c.token } : null;
  } catch {
    cloudConfig = null;
  }
  return cloudConfig;
}

// What this profile knows of each record: the revision it last saw, when it last changed here, and
// whether that change has reached the Worker yet. Kept in memory and persisted after every change.
let cloudMeta;
const loadMeta = async () => (cloudMeta ||= (await chrome.storage.local.get('cloud')).cloud || {});
const saveMeta = () => chrome.storage.local.set({ cloud: cloudMeta });
// A value just written here because it came from the Worker; its own change event is not news.
const cloudEcho = {};

async function applyFromCloud(kind, data) {
  const { area, key } = C.KINDS[kind];
  cloudEcho[kind] = JSON.stringify(data ?? null);
  if (data === null) await chrome.storage[area].remove(key);
  else await chrome.storage[area].set({ [key]: data });
}

async function syncOnce() {
  const config = await readCloudConfig();
  if (!config) return { ok: false, setup: true };
  const call = async (path, method = 'GET', body) => {
    const res = await fetch(`${config.url}/v1/clearing${path}`, {
      method,
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 409) return null;
    if (!res.ok) throw new Error(res.status === 401 ? 'The sync token was refused.' : `The Worker answered ${res.status}.`);
    return res.json();
  };
  const { records } = await call('/snapshot');
  const remoteById = new Map(records.map((r) => [r.id, r]));
  const meta = await loadMeta();
  const [sync, local] = await Promise.all([
    chrome.storage.sync.get(['settings', 'pause']),
    chrome.storage.local.get(['focusSession', 'pauseCount']),
  ]);
  const values = { sync, local };
  let again = false;
  for (const [kind, { id, area, key }] of Object.entries(C.KINDS)) {
    const mark = meta[kind];
    const r = remoteById.get(id);
    const remote = r ? { data: r.data ?? null, changedAt: r.changedAt || 0 } : null;
    const value = values[area][key];
    const mine = mark
      ? { data: value ?? null, changedAt: mark.changedAt || 0, synced: mark.synced !== false }
      : value === undefined ? null : { data: value, changedAt: 0, synced: true };
    const { apply, push } = C.resolve(kind, mine, remote);
    if (apply !== undefined) await applyFromCloud(kind, apply);
    let revision = r ? r.revision : null;
    let changedAt = remote ? remote.changedAt : 0;
    if (push !== undefined) {
      changedAt = mine && !mine.synced ? mine.changedAt : Date.now();
      const saved = await call(`/${id}`, 'PUT', { kind, data: push, changedAt, revision });
      if (!saved) { again = true; continue; } // another profile wrote first; the next pass reconciles
      revision = saved.record.revision;
    }
    if (meta[kind] !== mark) { again = true; continue; } // changed here meanwhile: still to send
    meta[kind] = { revision, changedAt, synced: true };
  }
  await saveMeta();
  return { ok: true, again };
}

let cloudChain = Promise.resolve();
function syncSoon() {
  cloudChain = cloudChain.then(async () => {
    let status;
    try {
      status = await syncOnce();
      if (status.again) status = await syncOnce();
    } catch (e) {
      status = { ok: false, error: e.message || 'Sync failed.' };
    }
    const { again, ...shown } = status;
    await chrome.storage.local.set({ cloudStatus: { ...shown, at: Date.now() } });
    return shown;
  });
  return cloudChain;
}

chrome.storage.onChanged.addListener((changes, area) => {
  let changed = false;
  for (const [key, change] of Object.entries(changes)) {
    const kind = C.kindOf(area, key);
    if (!kind) continue;
    const json = JSON.stringify(change.newValue ?? null);
    if (cloudEcho[kind] === json) { delete cloudEcho[kind]; continue; }
    changed = true;
    cloudChain = cloudChain.then(async () => {
      const meta = await loadMeta();
      meta[kind] = { ...(meta[kind] || { revision: null }), changedAt: Date.now(), synced: false };
      await saveMeta();
    });
  }
  if (changed) syncSoon();
});

chrome.alarms.get('cloud-sync').then((a) => a || chrome.alarms.create('cloud-sync', { periodInMinutes: 1 })).catch(() => {});
chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === 'cloud-sync') syncSoon(); });
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.type !== 'cloud-sync') return undefined;
  syncSoon().then(reply);
  return true;
});
syncSoon();
