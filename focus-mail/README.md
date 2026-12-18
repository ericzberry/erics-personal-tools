# Clearing

A Chrome extension for fewer interruptions. While focus is on it does two things:

- **Holds new Gmail** and delivers it in batches at the times you choose.
- **Puts a pause in front of distracting sites.**

Focus is on during work hours (8:00–18:00, Monday to Friday by default) and during a
focus session you start from the toolbar button (30 minutes, 1 hour or 2 hours) at any
other time. Outside both, mail arrives as it comes and every site opens normally.

The folder is still called `focus-mail` (the extension was first named Focus Mail), so
the path Chrome loads it from has not changed.

## Mail delivery

In work hours, between deliveries the inbox looks exactly as it did at the last
delivery: new mail doesn't appear, the unread counts in the tab title, the left
menu and the red badge on the Mail icon are gone, and Gmail's desktop pop-ups are
silenced. At each delivery time the held mail appears all at once, with one
notification per account ("5 new emails"). When work hours end, everything still held
comes in at once and mail then arrives as usual until they start again.

In a focus session, mail is held from the moment the session starts and all of it comes
in when the session ends (or at **Deliver now**). The delivery times don't apply.

Gmail's AI Inbox is closed while mail is held: its menu entry is hidden and opening
it lands on the inbox, because it summarizes new mail in a way that can't be filtered.

Verification codes, 2FA prompts, sign-in links and password resets are never held:
their rows show as they arrive and their Gmail pop-ups come through. There is no
setting for this.

Searching, Sent, Drafts, labels and open threads are never filtered. To reply to a
particular email, search for it and answer it as usual.

## Paused sites

While focus is on, a listed site opens to a pause screen instead of the site. The screen is a landscape drawn fresh each time, in
one of six skies, with a line to read: a quotation, a question, a short note, or a
breathing circle. Neither the sky nor the line is the one shown the time before.

- **Back to work** closes the tab (the last tab in a window becomes a new tab).
- After a wait, **Continue to the site for 5 minutes** appears. The wait counts only
  while the pause screen is in view, and the sun or moon climbs as it runs down.
- The first wait is 20 seconds. Each time you continue, the next wait is 20 seconds
  longer (to 3 minutes at most), across all listed sites. The count starts over at the
  next mail delivery time (at midnight if there are none), or with each new focus session.
- When the 5 minutes end, the site's open tabs go back to the pause screen.
- A tab Claude in Chrome is driving is never paused, so Claude can use LinkedIn (or any
  listed site) for you during work hours. Claude keeps its tabs in a group titled with a
  status mark and the task ("🔎 Averin publishing", "✅ …"); a group whose name starts with
  an emoji, or names Claude, counts. Your own tabs outside such a group are paused as usual.

The default list is x.com, twitter.com, linkedin.com, wsj.com, nytimes.com,
bloomberg.com, ft.com, cnbc.com, reddit.com, facebook.com, instagram.com and
news.ycombinator.com. A site covers its subdomains. The list, the work hours and the
days are edited on the settings page (the popup's "Work hours & paused sites" row, or
the extension's Options) and saved per profile; the defaults in `src/pause.js` are what
every profile starts from. The settings page also suggests common sites to add.

It is separate from Eric's Sidebar so it can run in any Chrome profile without the
sidebar.

## Install (once per Chrome profile)

1. In each profile (ezberry@gmail.com and eric@averincapital.com), open
   `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose
   `/Users/ericberry/erics-personal-tools/focus-mail`.
3. Pin it from the puzzle-piece menu, and allow notifications for Chrome in macOS
   System Settings → Notifications if you want delivery alerts.
Open Gmail tabs pick it up straight away; there's no need to reload them.

Both profiles load the same folder, so after a code change click **Reload** on the
extension in each profile.

## Sync between profiles

Delivery times, work hours, paused sites, a running focus session and the pause count
are kept the same in every Chrome profile through the owner's Worker at
tools.ezberry.net (`/v1/clearing`, stored encrypted in D1 like every other record).
Start a session in the work profile and the personal one is in it within a minute;
opening the popup asks for the latest straight away. A Deliver now and a five-minute
pass stay in the profile they were made in.

Each record is reconciled on its own: the later change wins, except the pause count,
where the larger count in the current stretch wins so two browsers add up. A profile
connecting for the first time takes what the Worker already has; if the Worker has
nothing yet, the profile sends its own.

Setup is one file, `focus-mail/sync.local.json`, ignored by Git:

```json
{ "url": "https://tools.ezberry.net", "token": "<CLEARING_TOKEN>" }
```

The token is the Worker's `CLEARING_TOKEN` secret, which opens Clearing's records and
nothing else, so the extension never holds the owner's full API token. Both profiles
load this folder, so both read the same file. Without it, Clearing works as before
and the settings page's Sync section says it isn't set up.

## Using it

The toolbar button shows an on/off switch, the next delivery time with a bar for how
far through the wait you are and **Deliver now** (shows everything up to this
moment, then holds again), and the delivery times as
chips: click one to change it, × to remove it, + to add one.
Defaults are 8:00, 11:00, 14:00 and 17:00 every day. Settings are per profile.

The top of the popup shows one of three states: work hours (the next delivery and
**Deliver now**), a focus session (when it ends, **Deliver now** and **End focus**), or
off the clock (mail arrives as it comes, and buttons to start a 30-minute, 1-hour or
2-hour session). One row at the bottom opens the settings page.

## How it works

- `src/content.js` reads each inbox row's arrival time from Gmail's date cell
  (`td.xW span[title]`) and hides rows newer than the cutoff: the latest scheduled
  time, or **Deliver now** if that was later. It also strips the `(n)` count from
  the tab title. Only the inbox list, its pages and the category tabs are filtered,
  including while a compose window or a reading-pane thread is open beside the list
  (`#inbox?compose=new`, `#inbox/<thread>`; before 0.1.5 those showed all held mail), and
  `#aiinbox` is sent to `#inbox` while holding. It re-applies inside a
  MutationObserver, before the next paint, so new rows never flash in.
- `src/content.css` hides held rows and the menu's unread counts.
- `src/page.js` runs in Gmail's own page and swallows its `Notification` and
  `showNotification` calls while holding is on.
- `src/background.js` shows one notification per delivery per account, and focuses
  the Gmail tab when it's clicked. On install or reload it injects the scripts and
  stylesheet into Gmail tabs that are already open: Chrome only injects into pages
  loaded afterwards, and a reload strips the old copy's stylesheet, so those tabs
  would otherwise show everything. The newest copy in a tab owns it; older ones stop.
  Copies from before 0.1.3 can't stop, so the row marker was renamed in 0.1.4 and theirs
  no longer hides anything.
- `src/urgent.js` decides what cannot wait (codes, 2FA, sign-in and reset mail) from a
  row's sender, subject and snippet, or a pop-up's text. It loads only in the content
  script; `src/page.js` asks it about a pop-up with a `clearing:urgent` event. Never list one
  file in two `content_scripts` entries: Chrome runs it once per page, so one of them goes
  without (that let all new mail through in freshly loaded tabs from 0.1.6 to 0.4.0). A Gmail tab open since before 0.1.6 lets the rows
  through at once but needs one reload before the pop-ups come through.
- `src/pause.js` decides which URL is paused, when, and for how long. `src/background.js`
  watches navigations (`webNavigation`, plus tab address changes and tab switches for
  pages that were already open) and sends a listed site to `src/pause.html` with the
  address it was heading for after the `#`. Continuing stores a pass for that site and
  one repeat for the current stretch, and sets an alarm that re-pauses its tabs.
- `src/pause-page.js` runs the pause screen; `src/pause-scene.js` draws the landscape
  from a random seed; `src/pause-words.js` holds the lines. Quotations are from
  public-domain works. Opened outside the extension, the page takes
  `?palette=&word=&count=&wait=&seed=` so one look can be reviewed.
- `src/focus.js` decides whether focus is on (work hours or a running session) and the
  mail cutoff that follows from it; the Gmail script, popup, background worker and
  pause screen all use it. A session is `focusSession: { start, until }` in local storage.
- `src/settings.html` + `settings.js` + `settings.css` are the settings page (work hours,
  the site list with each site's favicon from Chrome's cache, and suggestions).
- `tests/preview.html?page=popup|settings&state=hours|session|off` opens a page with a
  stand-in for Chrome's storage, for design review in an ordinary browser.
- `icons/icon.svg` is the icon's source; the PNGs beside it are rendered from it
  (headless Chrome screenshots of the SVG at 16, 32, 48 and 128 pixels).
- `src/schedule.js` holds the schedule maths and is shared by the content script,
  popup and tests.

## Limits

- A five-minute pass is per profile, and other browsers and the phone are not paused
  at all. A change reaches the other profile within a minute, not instantly.
- It only affects Gmail in Chrome. The Gmail phone app, Apple Mail and other clients
  still show mail as it arrives.
- A delivery notification needs a Gmail tab open in that profile at delivery time.
- If Gmail changes its page markup, rows it can't date are left visible rather than
  hidden. Check that the tests' selectors still match.
- If you turned on Gmail's "Unread message icon" (Settings → Advanced), turn it off;
  the extension doesn't touch the tab icon.

## Tests

```bash
node --test focus-mail/tests/*.test.js
```

The DOM tests borrow `linkedom` from `chrome-sidebar/node_modules`, so run
`npm --prefix chrome-sidebar install` first on a fresh checkout.
