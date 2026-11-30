const test = require('node:test');
const assert = require('node:assert/strict');
global.FocusMailSchedule = require('../src/schedule.js');
const P = require('../src/pause.js');

// Friday 20 Nov 2026.
const at = (h, mi, day = 20) => new Date(2026, 10, day, h, mi).getTime();
const times = ['08:00', '11:00', '14:00', '17:00'];

test('reads a site out of whatever was typed', () => {
  assert.equal(P.normalizeSite('https://www.NYTimes.com/section/world?x=1'), 'nytimes.com');
  assert.equal(P.normalizeSite('  x.com '), 'x.com');
  assert.equal(P.normalizeSite('news.ycombinator.com:443/item'), 'news.ycombinator.com');
  for (const bad of ['', 'localhost', 'not a site', 'http://', 'a..b']) assert.equal(P.normalizeSite(bad), null, bad);
  assert.deepEqual(P.normalizeSites(['X.com', 'https://x.com/home', 'junk', 'wsj.com']), ['x.com', 'wsj.com']);
});

test('matches the site and its subdomains, never a lookalike', () => {
  const sites = ['x.com', 'linkedin.com'];
  assert.equal(P.matchSite('https://x.com/home', sites), 'x.com');
  assert.equal(P.matchSite('https://www.linkedin.com/feed/', sites), 'linkedin.com');
  assert.equal(P.matchSite('https://mobile.x.com/', sites), 'x.com');
  for (const u of ['https://netflix.com/', 'https://xx.com/', 'https://x.com.evil.io/', 'chrome://newtab/', 'not a url']) {
    assert.equal(P.matchSite(u, sites), null, u);
  }
  assert.equal(P.matchSite('https://example.org/?next=https://x.com', sites), null);
});

test('work hours cover the chosen days and times only', () => {
  const p = { start: '08:00', end: '18:00', days: [1, 2, 3, 4, 5] };
  assert.equal(P.inWorkHours(at(8, 0), p), true);
  assert.equal(P.inWorkHours(at(17, 59), p), true);
  assert.equal(P.inWorkHours(at(18, 0), p), false);
  assert.equal(P.inWorkHours(at(7, 59), p), false);
  assert.equal(P.inWorkHours(at(12, 0, 21), p), false); // Saturday
  assert.equal(P.inWorkHours(at(12, 0), { ...p, days: [] }), false);
  assert.equal(P.inWorkHours(at(23, 0), { start: '22:00', end: '02:00', days: [5] }), true);
});

test('pauses a listed site in work hours unless switched off or a pass is running', () => {
  const p = { sites: ['x.com'] };
  const now = at(10, 0);
  assert.equal(P.shouldPause('https://x.com/home', now, p, {}), 'x.com');
  assert.equal(P.shouldPause('https://x.com/home', now, p, { 'x.com': now + 1000 }), null);
  assert.equal(P.shouldPause('https://x.com/home', now, p, { 'x.com': now - 1000 }), 'x.com');
  assert.equal(P.shouldPause('https://x.com/home', now, { ...p, enabled: false }, {}), null);
  assert.equal(P.shouldPause('https://x.com/home', at(20, 0), p, {}), null);
  assert.equal(P.shouldPause('https://docs.google.com/', now, p, {}), null);
});

test('each repeat lengthens the wait, and the next delivery starts it over', () => {
  assert.deepEqual([0, 1, 2, 3, 50].map(P.waitSeconds), [20, 40, 60, 80, 180]);

  const start = P.intervalStart(at(12, 30), times);
  assert.equal(start, at(11, 0));
  assert.equal(P.repeats({ start, count: 3 }, start), 3);
  // 14:00 delivers: a new stretch, so the count kept for the 11:00 one no longer applies.
  assert.equal(P.repeats({ start, count: 3 }, P.intervalStart(at(14, 5), times)), 0);
  assert.equal(P.repeats(undefined, start), 0);
});

test('with no delivery times the count runs for the day', () => {
  assert.equal(P.intervalStart(at(15, 0), []), at(0, 0));
});

test('defaults include the sites that were asked for', () => {
  for (const s of ['x.com', 'linkedin.com', 'wsj.com', 'nytimes.com']) assert.ok(P.DEFAULT_PAUSE.sites.includes(s), s);
  assert.deepEqual(P.withDefaults({ sites: ['https://www.wsj.com/'] }).sites, ['wsj.com']);
});

test('every line on the pause screen is whole, and quotations are attributed', () => {
  const { WORDS, QUOTES } = require('../src/pause-words.js');
  assert.ok(WORDS.length > 20);
  for (const w of WORDS) assert.ok(w.text && ['quote', 'question', 'note', 'breath'].includes(w.kind), JSON.stringify(w));
  for (const q of QUOTES) assert.ok(q.by, q.text);
  const texts = QUOTES.map((q) => q.text);
  assert.equal(new Set(texts).size, texts.length);
});

test('a scene is drawn from its seed, and every palette names its ink', () => {
  const Scene = require('../src/pause-scene.js');
  const a = Scene.rng(42);
  const b = Scene.rng(42);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.notEqual(Scene.rng(1)(), Scene.rng(2)());
  for (const p of Scene.PALETTES) assert.ok(['light', 'dark'].includes(p.ink) && p.sky.length >= 3, p.name);
  assert.equal(Scene.mix('#000000', '#ffffff', 0.5), '#808080');
});

test('the manifest can see navigations and ships the pause page scripts', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../manifest.json'), 'utf8'));
  for (const perm of ['tabs', 'webNavigation', 'alarms', 'storage']) assert.ok(manifest.permissions.includes(perm), perm);
  const html = fs.readFileSync(path.join(__dirname, '../src/pause.html'), 'utf8');
  for (const f of ['schedule.js', 'pause.js', 'focus.js', 'pause-words.js', 'pause-scene.js', 'pause-page.js']) {
    assert.ok(html.includes(`src="${f}"`) && fs.existsSync(path.join(__dirname, '../src', f)), f);
  }
  // UI-16: the way through is hidden until it applies, never shown disabled.
  assert.doesNotMatch(html, /\bdisabled\b/);
});

test('only a tab group Claude titled is an agent\'s', () => {
  for (const t of ['Claude', 'Claude (MCP)', 'claude', 'MCP', '✅ Extension icon and popup', '🔎 Averin publishing', '⏳ Draft a post']) {
    assert.ok(P.isAgentGroup(t), t);
  }
  for (const t of ['', undefined, 'Reading', 'Claudette', 'Work', 'Q4 ✅ done', '2026 plans']) assert.ok(!P.isAgentGroup(t), String(t));
});
