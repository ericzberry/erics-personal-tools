// Paused sites: which pages get the pause screen, when, and for how long.
// Shared by the background worker, the pause page, the popup and the tests.
(function (root) {
  const S = root.FocusMailSchedule || (typeof require === 'function' ? require('./schedule.js') : null);

  const DEFAULT_PAUSE = Object.freeze({
    enabled: true,
    sites: Object.freeze([
      'x.com', 'twitter.com', 'linkedin.com', 'wsj.com', 'nytimes.com', 'bloomberg.com',
      'ft.com', 'cnbc.com', 'reddit.com', 'facebook.com', 'instagram.com', 'news.ycombinator.com',
    ]),
    start: '08:00',
    end: '18:00',
    days: Object.freeze([1, 2, 3, 4, 5]), // Date#getDay: 0 is Sunday
  });

  const BASE_WAIT = 20; // seconds for the first pause of an interval
  const MAX_WAIT = 180;
  const PASS_MINUTES = 5;

  function withDefaults(pause) {
    const p = { ...DEFAULT_PAUSE, ...(pause || {}) };
    p.sites = normalizeSites(p.sites);
    p.days = [...new Set((Array.isArray(p.days) ? p.days : []).map(Number).filter((d) => d >= 0 && d <= 6))].sort();
    return p;
  }

  // "https://www.NYTimes.com/section/x" → "nytimes.com". Null when it is not a hostname.
  function normalizeSite(input) {
    let s = String(input || '').trim().toLowerCase();
    if (!s) return null;
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^[^/@]*@/, '').split(/[/?#]/)[0].replace(/:\d+$/, '');
    s = s.replace(/^www\./, '').replace(/\.$/, '');
    return /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(s) ? s : null;
  }

  function normalizeSites(sites) {
    const out = [];
    for (const raw of Array.isArray(sites) ? sites : []) {
      const s = normalizeSite(raw);
      if (s && !out.includes(s)) out.push(s);
    }
    return out;
  }

  // The listed site a URL belongs to (the site itself or any subdomain), or null.
  function matchSite(url, sites) {
    let host;
    try {
      const u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      host = u.hostname.toLowerCase().replace(/\.$/, '');
    } catch {
      return null;
    }
    return normalizeSites(sites).find((s) => host === s || host.endsWith(`.${s}`)) || null;
  }

  function inWorkHours(now, pause) {
    const p = withDefaults(pause);
    const d = new Date(now);
    if (!p.days.includes(d.getDay())) return false;
    const [start] = S.normalizeTimes([p.start]);
    const [end] = S.normalizeTimes([p.end]);
    if (start == null || end == null || start === end) return false;
    const m = d.getHours() * 60 + d.getMinutes();
    return start < end ? m >= start && m < end : m >= start || m < end;
  }

  // The site to pause for this URL right now, or null: on, in work hours or a focus session, listed,
  // and no pass running.
  function shouldPause(url, now, pause, passes, session) {
    const p = withDefaults(pause);
    const inSession = Boolean(session && Number(session.start) <= now && Number(session.until) > now);
    if (!p.enabled || !(inWorkHours(now, p) || inSession)) return null;
    const site = matchSite(url, p.sites);
    if (!site) return null;
    return Number((passes || {})[site]) > now ? null : site;
  }

  // Claude in Chrome keeps the tabs it drives in a tab group of its own, titled with a status mark
  // and the task: "🔎 Averin publishing" while it works, "✅ Averin publishing" when done. A tab in
  // such a group is Claude working on the owner's behalf, not the owner drifting, so it is never
  // paused. A group the owner named "Claude" counts too. Any other group, or none, is paused.
  const STATUS_MARK = /^\s*\p{Extended_Pictographic}/u;
  function isAgentGroup(title) {
    const t = String(title || '');
    return STATUS_MARK.test(t) || /\b(claude|mcp)\b/i.test(t);
  }

  // Repeats are counted within one stretch between mail deliveries, and start again at the next
  // delivery. With no delivery times the stretch is the day.
  function intervalStart(now, times) {
    const last = S.lastScheduled(now, times);
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    return S.normalizeTimes(times).length ? last : midnight.getTime();
  }

  function repeats(state, start) {
    return state && state.start === start ? Math.max(0, Number(state.count) || 0) : 0;
  }

  function waitSeconds(count) {
    return Math.min(MAX_WAIT, BASE_WAIT * (Math.max(0, Number(count) || 0) + 1));
  }

  const api = {
    DEFAULT_PAUSE, BASE_WAIT, MAX_WAIT, PASS_MINUTES,
    withDefaults, normalizeSite, normalizeSites, matchSite, inWorkHours, shouldPause, isAgentGroup, intervalStart, repeats, waitSeconds,
  };
  root.FocusMailPause = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
