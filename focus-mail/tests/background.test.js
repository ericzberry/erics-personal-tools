// Runs the background worker against a stand-in for Chrome's extension API.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '../src');
const EXT = 'chrome-extension://abc/';

function boot({ now, sync = {}, local = {}, tab = {}, groups = {}, groupTabs = {}, fetch }) {
  const listeners = {};
  const on = (name) => ({ addListener: (fn) => { (listeners[name] ||= []).push(fn); } });
  const store = (data) => ({
    get: async (keys) => Object.fromEntries([].concat(keys).filter((k) => k in data).map((k) => [k, data[k]])),
    set: async (values) => { Object.assign(data, values); },
    remove: async (key) => { delete data[key]; },
  });
  const updates = [];
  const alarms = [];
  const chrome = {
    runtime: { getURL: (p) => EXT + p, onMessage: on('message'), onInstalled: on('installed') },
    notifications: { onClicked: on('notificationClicked'), create() {}, clear() {} },
    storage: { sync: store(sync), local: store(local), session: store({}), onChanged: on('storageChanged') },
    webNavigation: { onBeforeNavigate: on('beforeNavigate') },
    tabs: {
      onUpdated: on('tabUpdated'), onActivated: on('tabActivated'),
      update: (tabId, props) => { updates.push({ tabId, ...props }); return Promise.resolve({}); },
      get: async () => tab, query: async (q) => (q && 'groupId' in q ? (groupTabs[q.groupId] || []) : []),
    },
    tabGroups: { onUpdated: on('groupUpdated'), get: async (id) => { if (!(id in groups)) throw new Error('No group'); return groups[id]; } },
    alarms: { onAlarm: on('alarm'), get: async () => null, create: (name, info) => alarms.push({ name, ...info }) },
    scripting: {},
  };
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const context = vm.createContext({ chrome, Date: FixedDate, console, URL, Promise, setTimeout, fetch, AbortSignal, JSON });
  context.self = context;
  context.globalThis = context;
  context.importScripts = (...files) => files.forEach((f) => vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), context));
  vm.runInContext(fs.readFileSync(path.join(SRC, 'background.js'), 'utf8'), context);
  return { listeners, updates, alarms, local, sync, settle: () => new Promise((r) => setTimeout(r, 20)) };
}

// Objects made inside the worker's context belong to another realm; compare their plain copies.
const plain = (v) => JSON.parse(JSON.stringify(v));
const friday = (h, m) => new Date(2026, 10, 20, h, m).getTime();
const navigate = (w, url, extra = {}) => w.listeners.beforeNavigate[0]({ frameId: 0, tabId: 7, url, ...extra });

test('a listed site opens to the pause screen during work hours', async () => {
  const w = boot({ now: friday(10, 0) });
  navigate(w, 'https://www.linkedin.com/feed/');
  await w.settle();
  assert.deepEqual(w.updates, [{ tabId: 7, url: `${EXT}src/pause.html#${encodeURIComponent('https://www.linkedin.com/feed/')}` }]);
});

test('other sites, frames, prerenders, evenings and the pause page itself are left alone', async () => {
  const w = boot({ now: friday(10, 0) });
  navigate(w, 'https://docs.google.com/document/d/1');
  navigate(w, 'https://x.com/home', { frameId: 3 });
  navigate(w, 'https://x.com/home', { documentLifecycle: 'prerender' });
  navigate(w, `${EXT}src/pause.html#https%3A%2F%2Fx.com%2F`);
  await w.settle();
  assert.deepEqual(w.updates, []);

  const evening = boot({ now: friday(19, 0) });
  navigate(evening, 'https://x.com/home');
  await evening.settle();
  assert.deepEqual(evening.updates, []);
});

test('continuing grants a five-minute pass and counts one repeat for this stretch', async () => {
  const now = friday(12, 30);
  const w = boot({ now, local: { pauseCount: { start: friday(11, 0), count: 1 }, pausePasses: { 'wsj.com': now - 5 } } });
  await new Promise((done) => w.listeners.message.forEach((fn) => fn({ type: 'pause-continue', url: 'https://x.com/home' }, {}, done)));
  assert.deepEqual(plain(w.local.pausePasses), { 'x.com': now + 5 * 60 * 1000 });
  assert.deepEqual(plain(w.local.pauseCount), { start: friday(11, 0), count: 2 });
  assert.ok(w.alarms.some((a) => a.name === 'pause-pass:x.com'));

  navigate(w, 'https://x.com/notifications');
  await w.settle();
  assert.deepEqual(w.updates, [], 'the pass lets the site through');
});

test('a count from before the last delivery does not carry over', async () => {
  const now = friday(14, 5);
  const w = boot({ now, local: { pauseCount: { start: friday(11, 0), count: 4 } } });
  await new Promise((done) => w.listeners.message.forEach((fn) => fn({ type: 'pause-continue', url: 'https://x.com/' }, {}, done)));
  assert.deepEqual(plain(w.local.pauseCount), { start: friday(14, 0), count: 1 });
});

test('a focus session pauses listed sites outside work hours, and only while it runs', async () => {
  const saturday = (h, m) => new Date(2026, 10, 21, h, m).getTime();
  const session = { start: saturday(10, 0), until: saturday(11, 0) };

  const during = boot({ now: saturday(10, 30), local: { focusSession: session } });
  navigate(during, 'https://x.com/home');
  await during.settle();
  assert.equal(during.updates.length, 1);

  const after = boot({ now: saturday(11, 5), local: { focusSession: session } });
  navigate(after, 'https://x.com/home');
  await after.settle();
  assert.deepEqual(after.updates, []);
});

test('in a session the pause count starts over at the session start', async () => {
  const now = new Date(2026, 10, 21, 10, 30).getTime();
  const session = { start: new Date(2026, 10, 21, 10, 0).getTime(), until: now + 3600e3 };
  const w = boot({ now, local: { focusSession: session, pauseCount: { start: 1, count: 5 } } });
  await new Promise((done) => w.listeners.message.forEach((fn) => fn({ type: 'pause-continue', url: 'https://x.com/' }, {}, done)));
  assert.deepEqual(plain(w.local.pauseCount), { start: session.start, count: 1 });
});

test('a tab in Claude\'s tab group is never paused; any other group is', async () => {
  const groups = { 4: { title: 'Claude (MCP)' }, 5: { title: 'Reading' }, 6: { title: '' }, 7: { title: '🔎 Averin publishing' }, 8: { title: '✅ Extension icon and popup' } };
  for (const [groupId, paused] of [[4, false], [7, false], [8, false], [5, true], [6, true], [-1, true], [99, true]]) {
    const w = boot({ now: friday(10, 0), tab: { groupId }, groups });
    navigate(w, 'https://www.linkedin.com/feed/');
    await w.settle();
    assert.equal(w.updates.length, paused ? 1 : 0, `group ${groupId}`);
  }
});

test('a tab paused before Claude titled its group goes on to its site once the title arrives', async () => {
  const target = 'https://www.linkedin.com/in/someone/';
  const paused = { id: 11, url: `${EXT}src/pause.html#${encodeURIComponent(target)}` };
  const other = { id: 12, url: 'https://docs.google.com/' };
  const w = boot({ now: friday(10, 0), groupTabs: { 3: [paused, other] } });
  w.listeners.groupUpdated[0]({ id: 3, title: 'Reading' });
  await w.settle();
  assert.deepEqual(w.updates, []);
  w.listeners.groupUpdated[0]({ id: 3, title: '🔎 Look up a contact' });
  await w.settle();
  assert.deepEqual(plain(w.updates), [{ tabId: 11, url: target }]);
});

// A stand-in for the owner's Worker: the snapshot, revisioned writes, and the config file.
function fakeWorker(records = {}) {
  const writes = [];
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
  const fetch = async (url, init = {}) => {
    if (url === `${EXT}sync.local.json`) return reply(200, { url: 'https://tools.example.net', token: 't'.repeat(40) });
    const u = new URL(url);
    assert.equal(init.headers.Authorization, `Bearer ${'t'.repeat(40)}`);
    if (u.pathname === '/v1/clearing/snapshot') return reply(200, { records: Object.values(records) });
    const id = u.pathname.split('/').pop();
    const body = JSON.parse(init.body);
    if ((records[id] ? records[id].revision : null) !== body.revision) return reply(409, {});
    writes.push({ id, ...body });
    records[id] = { id, kind: body.kind, data: body.data, changedAt: body.changedAt, revision: `r${writes.length}` };
    return reply(200, { record: records[id] });
  };
  return { fetch, records, writes };
}

test('sync takes another profile’s session and settings, and sends a session ended here', async () => {
  const now = friday(10, 0);
  const cloud = fakeWorker({
    'c1ea0000-0000-4000-8000-000000000003': { id: 'c1ea0000-0000-4000-8000-000000000003', kind: 'session', data: { start: now, until: now + 3600e3 }, changedAt: now, revision: 'a' },
    'c1ea0000-0000-4000-8000-000000000002': { id: 'c1ea0000-0000-4000-8000-000000000002', kind: 'pause', data: { sites: ['x.com'] }, changedAt: now, revision: 'b' },
  });
  const w = boot({ now, sync: { settings: { enabled: true, times: ['09:00'] } }, fetch: cloud.fetch });
  await w.settle();
  assert.deepEqual(plain(w.local.focusSession), { start: now, until: now + 3600e3 });
  assert.deepEqual(plain(w.sync.pause), { sites: ['x.com'] });
  assert.deepEqual(cloud.writes.map((x) => [x.kind, x.data]), [['settings', { enabled: true, times: ['09:00'] }]], 'only what the Worker lacked is sent');
  assert.equal(w.local.cloudStatus.ok, true);

  // The arrivals' own change events are not news; ending the session here is.
  const fire = (area, changes) => w.listeners.storageChanged.forEach((fn) => fn(changes, area));
  fire('local', { focusSession: { newValue: { start: now, until: now + 3600e3 } } });
  fire('sync', { pause: { newValue: { sites: ['x.com'] } } });
  await w.settle();
  assert.equal(cloud.writes.length, 1);
  delete w.local.focusSession;
  fire('local', { focusSession: { oldValue: { start: now } } });
  await w.settle();
  assert.deepEqual(cloud.writes.map((x) => [x.kind, x.data]).at(-1), ['session', null]);
});

test('without sync.local.json nothing is sent and the settings page is told to set it up', async () => {
  const w = boot({ now: friday(10, 0), fetch: async () => { throw new Error('no file'); } });
  await w.settle();
  assert.equal(w.local.cloudStatus.setup, true);
});
