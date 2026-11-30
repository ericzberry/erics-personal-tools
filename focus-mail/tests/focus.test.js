const test = require('node:test');
const assert = require('node:assert/strict');
global.FocusMailSchedule = require('../src/schedule.js');
global.FocusMailPause = require('../src/pause.js');
const F = require('../src/focus.js');

// Friday 20 Nov 2026; Saturday is the 21st.
const at = (h, mi, day = 20) => new Date(2026, 10, day, h, mi).getTime();
const settings = { times: ['08:00', '11:00', '14:00', '17:00'] };
const hours = { start: '08:00', end: '18:00', days: [1, 2, 3, 4, 5] };

test('outside work hours mail arrives as it comes', () => {
  assert.equal(F.mailCutoff(at(19, 30), settings, 0, hours, null), Infinity);
  assert.equal(F.mailCutoff(at(10, 0, 21), settings, 0, hours, null), Infinity);
  assert.deepEqual(F.state(at(19, 30), hours, null), { on: false, why: null, since: null });
});

test('inside work hours mail waits for the delivery times', () => {
  assert.equal(F.mailCutoff(at(12, 30), settings, 0, hours, null), at(11, 0));
  assert.equal(F.mailCutoff(at(12, 30), { ...settings, enabled: false }, 0, hours, null), Infinity);
});

test('a session held on a Saturday holds mail from its start until it ends', () => {
  const session = F.startSession(at(10, 0, 21), 60);
  assert.equal(session.until, at(11, 0, 21));
  assert.deepEqual(F.state(at(10, 30, 21), hours, session), { on: true, why: 'session', since: at(10, 0, 21) });
  assert.equal(F.mailCutoff(at(10, 30, 21), settings, 0, hours, session), at(10, 0, 21));
  // Deliver now during the session moves the cutoff up to that moment.
  assert.equal(F.mailCutoff(at(10, 30, 21), settings, at(10, 20, 21), hours, session), at(10, 20, 21));
  // Once it ends, everything comes in.
  assert.equal(F.mailCutoff(at(11, 0, 21), settings, 0, hours, session), Infinity);
});

test('work hours take precedence over a session that overlaps them', () => {
  const session = F.startSession(at(7, 30), 60);
  assert.equal(F.state(at(7, 45), hours, session).why, 'session');
  assert.equal(F.state(at(8, 15), hours, session).why, 'hours');
  assert.equal(F.mailCutoff(at(8, 15), settings, 0, hours, session), at(8, 0));
});

test('the pause count starts over with the session', () => {
  const session = F.startSession(at(20, 0), 120);
  assert.equal(F.pauseStretch(at(21, 0), settings.times, hours, session), at(20, 0));
  assert.equal(F.pauseStretch(at(12, 30), settings.times, hours, null), at(11, 0));
});

test('finds when work hours next begin', () => {
  assert.equal(F.nextWorkStart(at(19, 0), hours), at(8, 0, 23)); // Friday evening → Monday
  assert.equal(F.nextWorkStart(at(7, 0), hours), at(8, 0));
  assert.equal(F.nextWorkStart(at(7, 0), { ...hours, days: [] }), null);
});
