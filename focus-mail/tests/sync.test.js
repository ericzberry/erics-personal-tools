const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/sync.js');

test('every synced kind has its own fixed id and storage key', () => {
  const ids = Object.values(C.KINDS).map((k) => k.id);
  assert.equal(new Set(ids).size, 4);
  for (const id of ids) assert.match(id, /^[a-f0-9-]{36}$/);
  assert.equal(C.kindOf('local', 'focusSession'), 'session');
  assert.equal(C.kindOf('sync', 'pause'), 'pause');
  assert.equal(C.kindOf('local', 'pausePasses'), null, 'a pass stays in its own browser');
  assert.equal(C.kindOf('local', 'manualCutoff'), null, 'Deliver now is about one Gmail account');
});

test('a first connection takes what the Worker has, or sends what this profile has', () => {
  const here = { data: { times: ['09:00'] }, changedAt: 0, synced: true };
  assert.deepEqual(C.resolve('settings', here, { data: { times: ['08:00'] }, changedAt: 5 }), { apply: { times: ['08:00'] } });
  assert.deepEqual(C.resolve('settings', here, null), { push: { times: ['09:00'] } });
  assert.deepEqual(C.resolve('settings', null, null), {});
  assert.deepEqual(C.resolve('session', null, { data: { start: 1, until: 2 }, changedAt: 3 }), { apply: { start: 1, until: 2 } });
});

test('a change made here and not yet sent wins over an older one, and loses to a newer one', () => {
  const ended = { data: null, changedAt: 100, synced: false };
  assert.deepEqual(C.resolve('session', ended, { data: { start: 1, until: 2 }, changedAt: 50 }), { push: null });
  assert.deepEqual(C.resolve('session', ended, { data: { start: 1, until: 2 }, changedAt: 150 }), { apply: { start: 1, until: 2 } });
  assert.deepEqual(C.resolve('pause', { data: { sites: [] }, changedAt: 9, synced: true }, { data: { sites: [] }, changedAt: 1 }), {});
});

test('two profiles counting pauses agree on the larger count, and a new stretch replaces an old one', () => {
  assert.deepEqual(C.mergeCount({ start: 10, count: 2 }, { start: 10, count: 3 }), { start: 10, count: 3 });
  assert.deepEqual(C.mergeCount({ start: 20, count: 1 }, { start: 10, count: 5 }), { start: 20, count: 1 });
  const here = { data: { start: 10, count: 4 }, changedAt: 0, synced: true };
  assert.deepEqual(C.resolve('count', here, { data: { start: 10, count: 2 }, changedAt: 0 }), { push: { start: 10, count: 4 } });
  assert.deepEqual(C.resolve('count', here, { data: { start: 10, count: 6 }, changedAt: 0 }), { apply: { start: 10, count: 6 } });
});
