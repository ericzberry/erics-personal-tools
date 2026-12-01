import {travel} from './travel.js';
// Clearing, the focus extension, keeps its settings and its running focus
// session the same in every Chrome profile through these records. There are
// four, at fixed ids the extension knows; it decides how two copies of one are
// reconciled (focus-mail/src/sync.js). The Worker only stores them, encrypted
// like every other record, and checks their shape.
const KINDS = new Set(['settings', 'pause', 'session', 'count']);
const MAX_DATA = 16 * 1024;
const fail = message => { throw {status: 400, message}; };
export function normalizeClearing(input, previous = {}) {
  const kind = input.kind ?? previous.kind;
  if (!KINDS.has(kind)) fail('Unknown Clearing record.');
  const data = input.data === undefined ? previous.data ?? null : input.data;
  if (data !== null && (typeof data !== 'object' || Array.isArray(data))) fail('Clearing data must be an object or null.');
  if (JSON.stringify(data).length > MAX_DATA) fail('Clearing data is too large.');
  const changedAt = Number(input.changedAt ?? previous.changedAt ?? 0);
  if (!Number.isFinite(changedAt) || changedAt < 0) fail('changedAt must be a time.');
  return {kind, data, changedAt};
}
export const clearing = (request, env, readValue, json) => travel(request, env, readValue, json, {
  resource: 'clearing', table: 'clearing_records', normalize: normalizeClearing,
  metadata: (row, value) => ({...value, id: row.id, revision: row.revision, updatedAt: row.updated_at})
});
