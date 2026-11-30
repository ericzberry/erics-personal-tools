// When focus is on. Mail is held and listed sites are paused only while it is: during work hours,
// or during a focus session started by hand (an hour on a Saturday, an evening push).
// Outside both, mail arrives as it comes and every site opens.
(function (root) {
  const S = root.FocusMailSchedule || (typeof require === 'function' ? require('./schedule.js') : null);
  const P = root.FocusMailPause || (typeof require === 'function' ? require('./pause.js') : null);

  const SESSION_LENGTHS = Object.freeze([30, 60, 120]); // minutes offered in the popup

  function sessionRunning(now, session) {
    return Boolean(session && Number(session.until) > now && Number(session.start) <= now);
  }

  // { on, why: 'hours' | 'session' | null, since }. Work hours win when both apply.
  function state(now, pause, session) {
    if (P.inWorkHours(now, pause)) return { on: true, why: 'hours', since: null };
    if (sessionRunning(now, session)) return { on: true, why: 'session', since: Number(session.start) };
    return { on: false, why: null, since: null };
  }

  // Mail newer than this stays hidden. In work hours it is the usual delivery cutoff; in a session
  // mail is held from the moment the session began until it ends (or Deliver now); otherwise none.
  function mailCutoff(now, settings, manualCutoff, pause, session) {
    const s = { ...S.DEFAULT_SETTINGS, ...(settings || {}) };
    if (!s.enabled) return Infinity;
    const f = state(now, pause, session);
    if (!f.on) return Infinity;
    if (f.why === 'session') return Math.max(f.since, Number(manualCutoff) || 0);
    return S.cutoff(now, s, manualCutoff);
  }

  // Where the pause count starts over: the last delivery in work hours, the session's start in one.
  function pauseStretch(now, times, pause, session) {
    const f = state(now, pause, session);
    return f.why === 'session' ? f.since : P.intervalStart(now, times);
  }

  function startSession(now, minutes) {
    return { start: now, until: now + Math.max(1, Number(minutes) || 60) * 60 * 1000 };
  }

  // The next moment work hours begin, scanning a week ahead; null if no day is a work day.
  function nextWorkStart(now, pause) {
    const p = P.withDefaults(pause);
    const [start] = S.normalizeTimes([p.start]);
    if (start == null) return null;
    for (let i = 0; i <= 7; i += 1) {
      const d = new Date(now);
      d.setDate(d.getDate() + i);
      d.setHours(Math.floor(start / 60), start % 60, 0, 0);
      if (d.getTime() > now && p.days.includes(d.getDay())) return d.getTime();
    }
    return null;
  }

  const api = { SESSION_LENGTHS, sessionRunning, state, mailCutoff, pauseStretch, startSession, nextWorkStart };
  root.FocusMailFocus = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
