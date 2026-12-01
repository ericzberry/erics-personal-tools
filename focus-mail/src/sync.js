// What Clearing keeps the same in every Chrome profile, through the owner's own Worker
// (tools-api, /v1/clearing), and how two copies of one thing are reconciled.
//
// Four things travel: the delivery times, the work hours and paused sites, a running focus
// session, and the count of pauses waited through since the last delivery. Each is one record
// on the Worker under a fixed id. Everything else stays in the profile it belongs to: a Deliver
// now is about that profile's Gmail account, and a five-minute pass is about that browser's tab.
(() => {
  const KINDS = {
    settings: { id: 'c1ea0000-0000-4000-8000-000000000001', area: 'sync', key: 'settings' },
    pause: { id: 'c1ea0000-0000-4000-8000-000000000002', area: 'sync', key: 'pause' },
    session: { id: 'c1ea0000-0000-4000-8000-000000000003', area: 'local', key: 'focusSession' },
    count: { id: 'c1ea0000-0000-4000-8000-000000000004', area: 'local', key: 'pauseCount' },
  };
  const kindOf = (area, key) => Object.keys(KINDS).find((k) => KINDS[k].area === area && KINDS[k].key === key) || null;
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

  // The pause count only ever grows within a stretch, and a later stretch replaces an earlier
  // one. Two profiles counting at once therefore agree on the larger number, not the later write.
  function mergeCount(a, b) {
    if (!a) return b ?? null;
    if (!b) return a;
    if (a.start !== b.start) return a.start > b.start ? a : b;
    return a.count >= b.count ? a : b;
  }

  // One kind, both sides. `local` is {data, changedAt, synced}: synced is false while a change
  // made here has not yet reached the Worker. `remote` is the Worker's {data, changedAt}, or null
  // when it has none. Answers what to write here (apply) and what to send (push); either may be
  // absent. For everything but the count, the later change wins.
  function resolve(kind, local, remote) {
    const mine = local ? local.data ?? null : null;
    if (kind === 'count') {
      const merged = mergeCount(mine, remote ? remote.data : null);
      const out = {};
      if (!same(merged, mine)) out.apply = merged;
      if (merged && (!remote || !same(merged, remote.data))) out.push = merged;
      return out;
    }
    if (!remote) return local && mine !== null ? { push: mine } : {};
    if (local && !local.synced && local.changedAt >= (remote.changedAt || 0)) {
      return same(mine, remote.data) ? {} : { push: mine };
    }
    return same(mine, remote.data) ? {} : { apply: remote.data ?? null };
  }

  const api = { KINDS, kindOf, mergeCount, resolve, same };
  globalThis.FocusMailSync = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
