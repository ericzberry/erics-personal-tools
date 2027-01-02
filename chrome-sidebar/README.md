## Navigation release 0.6.295

Today, Money, Travel, Info, Health and More replace the flat tool list.
Finance is Net worth. Info searches existing records together and holds loyalty
memberships; Travel keeps planning and documents. Quick add also reads people
and subscriptions. See [navigation](../docs/NAVIGATION.md).

# Eric's Chrome sidebar

A standalone Chrome extension within `erics-personal-tools`. Its first tool is ESPN fantasy football: saved league settings and draft-pick tracking.

## Install

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode**, then choose **Load unpacked**.
3. Select `/Users/ericberry/erics-personal-tools/chrome-sidebar/dist`.
4. Pin **Eric's Sidebar** and click its toolbar icon.
5. Open or reload an ESPN football draft room after installation.
6. To test, visit ESPN's mock draft lobby and choose **Practice Draft** beside Old Timer's League. Select that practice session in the sidebar's **Draft session** menu.

The prepared build is in `dist/`. Run `npm run build` to regenerate it (Node.js required; no installed dependencies needed). After changes, rebuild, reload the extension on Chrome's extensions page, and reload the draft tab.

## Included

- A read-only ESPN draft reader capturing player, position, NFL team, fantasy team, round, pick within round, and overall pick.
- Separate real-league and practice sessions; team/player filters; local persistence and JSON export.
- Duplicate suppression, missing-pick reporting, rollback handling, and a disconnected indicator after 15 seconds without a heartbeat.
- Real league capture restricted to league 182527585, season 2026. Practice drafts retain their own league IDs.

The reader watches rendered pick messages and the roster team selector. Changes trigger a read after 300 ms, with a 5-second heartbeat. Actual latency depends on ESPN and Chrome scheduling. Keep the draft tab open. Background throttling or an ESPN layout change can delay or break capture. Existing history can only be recovered if ESPN renders it; missing picks are flagged. Commissioner rollback handling is tested with fixtures, not a live league undo.

The extension does not submit picks, modify ESPN, read cookies, or access private application state. It requests `sidePanel`, `contextMenus`, `storage`, and `<all_urls>` host access, as requested for future personal tools. Content scripts run only on ESPN football draft rooms and `https://mail.google.com/*`. Chrome still restricts protected browser pages and requires separate user enablement for file URLs or incognito access. It can refresh the public ESPN catalog and, when configured, manage AI connection settings through the owner’s Cloudflare Worker. The UI uses Chrome's [Side Panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel).

## Validation

On September 8, 2026, an ESPN practice draft using the league settings was observed through multiple rounds. The actual reader extracted **160 picks, 10 teams, and 16 Bedford Bridges picks** from the completed draft, with **0 rejected entries**. Slot 7 was specific to that practice session and is not a prediction or configuration for the real draft.

The real draft position is unknown until ESPN reveals the actual order near draft time. No draft slot is hardcoded. The reader associates each announced pick with ESPN's team ID and reads the round and pick number from that pick's message. Bedford Bridges has team ID 8; this identifies the team, not its draft position. Any future turn countdown or draft-position display must use the actual draft's order and remain unknown until that order is available.

Run `npm install` for the development-only DOM parser, then `npm run build && npm test`. Ten tests cover real ESPN markup, round boundaries, defense picks, duplicates, partial feeds, missing-pick recovery, rollback/reset, practice isolation, message validation, storage, and build exclusions. Fantasy team names in the fixture are anonymized.

The initial sidebar and rules search were checked in Chrome. Installation and end-to-end extension messaging in the user's Chrome profile still need validation after loading. Browser automation cannot open `chrome://extensions` because of its URL policy.

For a visual preview, run `npm run preview` and open `http://127.0.0.1:8765/sidepanel.html`. Preview mode does not capture picks.

## Layout and future sync

This sub-project has its own manifest, source, config, tests, and build. Rules live in `config/espn-league-2026.json`. Local captures in `data/` are ignored and excluded from builds, as are tests and dependencies. The full practice verification is saved locally as `data/practice-validation.json`.

The Cloudflare settings API lives in `../tools-api`. Its Worker is `erics-tools-api`, bound as `DB` to D1 database `erics-personal-tools`. It stores AI connections; ESPN data is not uploaded.

## Health (0.6.280)

A private notebook of personal and family history behind the shared passkey
gate, in the side panel and on `health.html`. One field saves a record; a
sentence such as "My dad had Parkinson’s" files itself under Dad. Summary,
History and Family tabs, medication history and review, plain-text search, and
a visit summary exported as a PDF written on the device. Every object is sealed
before it leaves the device. See [docs/HEALTH.md](../docs/HEALTH.md).

## Personal settings page (0.6.17)

Reload the unpacked extension, then type `ericberry` in Chrome’s address bar, press Tab, then Enter. This keyword opens the extension’s `settings.html` page; it is not a domain, and it only works while the extension is installed and enabled. You can also right-click the extension icon → Options, use Chrome’s Extension options button, or click Settings in the sidebar header.

The page supports fourteen named AI providers plus custom compatible services, optional default model/API URL, and encrypted API keys. See `../tools-api/PROVIDERS.md` for the full list. On first use, expand Cloud connection and enter the existing extension access token (not an AI provider key). If previously connected, the saved token is reused. The page communicates only through a restricted extension service-worker message handler, which sends authenticated requests to the fixed Cloudflare host. No external website or content script can use this handler.

Connection keys are encrypted in D1 with AES-GCM using a separate Worker secret. List/save responses contain only a `hasApiKey` indicator. A blank key on edit keeps the existing key; an explicit toggle removes it. Changing provider or API URL clears the old key unless a new key is entered. Saves/deletes use revisions to reject stale edits. Settings persist across devices after connecting each extension with the same access token. Reload connections to fetch changes made elsewhere.

After saving a connection, use Fetch models, Test connection, or the prompt playground. Tests send a small generation request and can use provider credit. Choose a text model from the suggestions or enter its ID; Z.AI/GLM and Perplexity use manual IDs. The playground sends text through the extension and Worker using the encrypted saved key. It shows text output, usage where available, and timeout/limit errors without automatic retries. This does not change Gmail’s on-device AI behavior. The earlier ESPN cloud backup controls and endpoints have been removed. Existing local drafts remain local.

## Recommendation engine

The advisor in `src/recommendations.js` recomputes locally on each draft update. It displays one or two recommended picks, the last pick considered, and reasons for moving above the highest available player on your board. No model service, API key, server, or outgoing data is required. This is a transparent deterministic decision engine, not an LLM or a calibrated outcome predictor.

The imported workbook is in `config/rankings-2026.json`. The 177-entry first tab is authoritative; its ADP values are market context. The 196 QB/RB/WR/TE positional comparisons from the second tab are retained for future discussion, not used to override the first tab. Yellow highlights have no scoring effect because their meaning has not been specified. The original workbook is unchanged. `scripts/import-rankings.py` regenerates the JSON from the workbook using Python/openpyxl.

### How it decides

1. Match ESPN selections to the board using name, position and NFL team, with suffix, punctuation, team-abbreviation and known Kenny/Kenneth Gainwell aliases. Remove selected players and count your roster, including unranked players' positions.
2. Respect position maximums and reserve enough remaining roster spots to fill mandatory starters. Evaluate FLEX across RB, WR and TE.
3. Use candidates within 15 overall ranks of the highest eligible available player. This limits deviations from your board. Filling mandatory starters can override the global board because ineligible backups are removed first.
4. Convert Combined Ranks into a linear value proxy: `highestRank + 1 − playerRank`. One rank slot is one proxy unit, not a fantasy-point forecast.
5. Allocate the league’s starters (10 QBs, 20 RBs, 20 WRs, 10 TEs), then assign 10 FLEX slots to the best-ranked remaining RB/WR/TE players. The next player at each position is its starter-replacement benchmark. This is not a waiver-wire prediction.
6. Measure rank-slot advantage over replacement and marginal improvement to your best starting lineup, including FLEX. Existing better starters reduce the value of a backup. Unranked owned players receive replacement proxy value, without inventing rankings.
7. Infer your snake slot from actual picks or displayed upcoming picks. Use ADP to compare waiting until your following turn with picking now. ADP is a heuristic, not a survival probability.
8. Preserve your board as the primary priority: bounded bonuses for lineup improvement (up to 10 ranks), discounted bench value (up to 2) and waiting cost (up to 4). If a shorter custom board lacks replacement coverage, roster-fit and ADP heuristics still work without manufacturing missing benchmarks. D/ST and K use rank and roster fit.

Stale, incomplete, disconnected and completed drafts suppress live recommendations. Projection files are neither requested nor read; previously saved projection data cannot affect advice.

### Static board and turn outlook

The supplied spreadsheet’s Combined Ranks are bundled as static JSON. No upload or board-update control is shown. Previously saved custom boards and projection files are ignored; live picks never modify the source ranking.

For each update, remove taken players, sort the remaining market queue by ADP (falling back to Combined Rank), and count picks before your next turn and the turn after it. A band of ±max(1, ceil(opponent picks × 0.2)) around the expected cutoff marks uncertain availability. Players expected to be gone before the next turn are excluded when plausible eligible choices remain. The rank-based shortlist and roster/replacement scoring are then applied to that pool. The following-turn forecast discounts one intervening selection as yours and identifies a possible later alternative at the same position.

These are transparent heuristic estimates, not calibrated probabilities or individual opponent predictions. A player can be available now and still unlikely to reach your next turn. When draft position is unknown, the UI says so and does not guess a slot. Each recommendation includes visible roster/rank reasoning and availability outlook; details remain expandable.

Shared upload components remain available for future tools, but the draft feature does not use them or bundle an Excel parser.

## Private release

Version 0.6.11 requests all-site host access. Google’s [permissions policy](https://developer.chrome.com/docs/webstore/program-policies/permissions/) prohibits requesting permissions solely for features not yet implemented; this is an unresolved store-review issue. The private tester release is prepared locally, not published. See `release/LISTING.md` for submission status.

## Shared design and future tools

The sidebar uses the [Eric’s Personal Tools design system](../docs/DESIGN.md). The compact header names the current function, selected automatically from the active tab. Gmail reads the latest expanded message and offers on-device summaries and editable reply drafts. See [Gmail behavior and requirements](../docs/GMAIL.md).

### Manual draft fallback

In **Settings**, turn **ESPN is capturing picks** off to enable **Me** or **Someone else** directly on the tier board. Turn it on to resume live capture and hide all manual controls. The choice is saved per draft. **Undo** restores captured ownership or removes a manual addition. Switching capture off starts a manual board from captured picks (or resumes saved manual corrections). Settings shows current pick and assigned draft position only in manual mode. Its optional search only returns players outside the spreadsheet after you type, so the ranked list is never duplicated. Update current pick as the manual draft progresses. Practice and real draft corrections remain separate; the visible draft is selected automatically.

All 177 Combined Ranks players are reconciled to ESPN IDs, with canonical names, positions and NFL teams displayed. The bundled public ESPN catalog includes 4,552 entries at this league's positions, including free agents and historical records. **Sync ESPN players** refreshes it without cookies or league data. Ambiguous identities are disabled; unmatched captured picks block advice. Manual corrections and catalogs stay in local extension storage.

### Tiers and early roster targets

Combined Ranks' dark horizontal borders define 11 tiers: 1–8, 9–16, 17–24, 25–41, 42–59, 60–79, 80–98, 99–124, 125–141, 142–154, and 155–177. The importer reads top/bottom borders without counting the same divider twice. Recommendations prioritize the highest plausible available tier, then adjust within that tier for overall rank, roster fit and ADP waiting cost. The existing ordinal replacement calculation remains a rank proxy, not projected points.

Early preferences target one RB by round 2, two RBs by round 4, and one TE by round 4 when possible. RB deadlines take precedence over ordinary tier ordering; round 3 reserves remaining choices for missing RB/TE targets. TE urgency can reach at most one tier below the best available tier. Explanations name the active target. Targets use the next own pick's round when known, otherwise the current round (or roster count when progress is unknown); they never assign a draft slot. Deadline bonuses stop after round 4 or when targets are satisfied. Taken players and position limits still apply in both live and manual mode.

### Tier board and on-page highlights

Recommendations appear as numbered highlights on the tier board and background colors on ESPN; the separate recommendation panel has been removed. The tier board replaces Pick history and the session dropdown. Available, Yours, and Taken have stronger, labeled colors. Recommended players also have a contrasting border and numbered NEXT PICK badge. Fully taken tiers collapse automatically and remain expandable. Expansion choices survive unchanged feed updates; a newly exhausted tier collapses. Disconnected/incomplete feeds mark uncaptured availability Unconfirmed.

The background returns recommendations directly in the response to each validated ESPN draft snapshot. The sidebar also sends immediate updates for manual corrections. A reusable content component outlines visible draftable player rows and adds a numbered label, matching ESPN IDs or exact normalized name/position/team. It never selects or drafts players. Highlights clear on draft change, stale/blocked advice, session changes, or within 15 seconds after capture updates stop. Refreshing ESPN is required after reloading the extension. Unit tests cover matching, expiry, wrong-session protection and clock changes. Live ESPN verification remains pending.

### ESPN tier colors and roster counts

Recommended visible ESPN player rows receive a blue background. Other available players in the highest remaining spreadsheet tier receive an amber background. ESPN highlights change only background colors: no badges, borders, added text, or layout changes. Blue takes precedence when both apply. Current tier means the lowest tier number with an untaken verified player, not the tier of a lower-ranked recommendation. Both highlight groups share draft/identity validation and expiry, and clear when advice is blocked. The highlight component leaves ESPN's Draft button state unchanged, including between your turns.

A prominent sticky roster strip directly beneath Bedford Bridges shows RB, WR, QB, TE, D/ST and K totals from the effective live or manual board, including players outside the spreadsheet. Counts stay visible when a captured session disconnects; unknown sessions show dashes.

Version 0.6.10 expands ESPN matching to ordinary player links and ARIA rows, without requiring pick-feed name classes or a native Draft button. The page acknowledges matching counts; the sidebar reports disconnected scripts, changed draft clocks, and no visible matching rows instead of silently swallowing failures. Live DOM verification remains pending because the user's ESPN tab is not exposed to the connected browser.

### Sticky roster and completed tiers

Bedford Bridges and Your roster share a sticky component at the top of the viewport while you scroll through later tiers. All exhausted tiers are grouped inside a single collapsed **All taken** disclosure; individual tiers remain expandable within it. Undoing a pick returns its tier to the active board. Archive expansion state survives normal feed updates. Recommendation calculations and ESPN/board highlights remain active without a duplicate recommendation panel.

Version 0.6.10 adds capture-response highlight delivery, so the page can update without an open sidebar. The component owns and installs its CSS, supports virtual div rows and reports whether matched rows have the expected painted background. The first capture runs after the highlighter is initialized. Background tests verify recommendations in capture acknowledgments; browser verification uses a standalone player-list fixture. Live ESPN validation is still pending access to the user’s draft tab.

Version 0.6.10 removes on-page badges and borders, including obsolete injected styles. Browser fixture checks confirm identical row dimensions and text before and after highlighting.

Version 0.6.11 paints row and cell backgrounds directly through CSSOM, so highlighting does not depend on ESPN accepting an injected stylesheet. Clearing advice restores previous inline background colors. A browser fixture with restrictive style CSP verifies blue/amber colors and unchanged row dimensions; the live ESPN tab remains unavailable to the connected browser.

Version 0.6.12 adds Settings → Download ESPN diagnostics and persistent highlight counts. The locally downloaded JSON includes extension versions, draft URL, advice, and bounded player-row DOM descriptions with computed colors and dimensions. This diagnostic release does not claim to resolve the live-page highlighting failure.

Version 0.6.13 supports ESPN’s nested fixedDataTable row and cell layers, identified in a user-provided diagnostic. Both frozen and scrolling cells receive background-only colors. The painted count checks the visible surface at the player name, rather than a wrapper background. Browser fixtures verify nested cell colors and unchanged row heights. The private diagnostic itself is not bundled.

Version 0.6.14 uses native data-player-id identities observed in a live practice draft, updates recycled rows on DOM changes, and preserves unchanged background colors between refreshes. Draft capture is isolated from rendering failures. Regression tests include three actual ESPN row fragments and recycled player IDs. Live verification of the installed update requires reloading the extension in Chrome; automated access to extension management is blocked.

Version 0.6.15 collapses players taken by others within tiers 5 and higher into an expandable disclosure. Available players and your picks remain outside it, including your picks in otherwise exhausted late tiers.


### RB and WR tier scarcity (0.6.17)

Scarcity is a selective cue, not a warning for every empty starting slot. No alerts appear on your first pick. RB targets follow the existing plan (one by round 2, two by round 4); WR targets allow one by round 3 and two by round 5. Only an overdue quality-starter need with one or two eligible options left in the current tier can trigger a warning. Each option must have ADP and be forecast unlikely to survive until your next pick or the turn after it. Broad tiers, uncertain forecasts, and already-exhausted positions stay quiet.

Quality means a verified ranked player above the existing starter-replacement benchmark, even if you drafted that player from a later tier. Short boards without a benchmark use current-or-better tiers. FLEX and bench depth do not increase starter targets; ownership counts still include all players.

Only the most urgent position gets a short roster note and small muted badges. Player rows keep their ownership colors and recommendations keep their blue ESPN backgrounds. Other affected ESPN players receive a soft amber highlight. Hover over a note or badge for context. Alerts recalculate with live/manual changes and clear for unknown order or blocked/stale feeds. ADP availability remains an estimate.

Regression checks cover the empty first-pick screenshot, normal early roster building, depleted tiers, missing ADP, uncertainty, recommendation colors and one-warning limits.


Version 0.6.18 collapses every fully taken tier into All taken, including late tiers containing your picks. Expand the archive to review your players; undoing a pick returns the tier to the active board.


Version 0.6.19 adds a live picks-until-your-turn count beside the next overall pick. It includes the opponent currently on the clock, follows snake-round reversals, and shows Your pick now at zero. Unknown or blocked draft progress suppresses the countdown. Manual boards update when you change the current pick.


Version 0.6.20 also shows the number of intervening picks until your following turn while you are on the clock. It excludes your current selection, labels consecutive picks as You pick again immediately, and omits the following-turn wait when no further pick is known.


Version 0.6.21 removes the highlight-status line, connection card and links, draft totals, Draft board heading, status legend, and capture-source note. The roster, pick countdown, settings and tiered player list remain; page highlights continue updating in the background.


Version 0.6.22 keeps draft progress and both pick countdowns in the sticky roster section. Players taken by other teams now fold into Taken by others starting in Tier 4; your players remain visible until the whole tier is exhausted.


Version 0.6.23 reserves the final available selections for a missing starting defense and kicker. It uses the smaller of open roster slots and known remaining snake-draft turns, so advancing a manual board cannot spend those final picks on depth. Once a defense or kicker starting slot is filled, the advisor excludes backups at that position. Earlier picks still follow the board and existing roster priorities. Required last-pick choices explain the defense/kicker need.


Version 0.6.24 adds Reset draft data at the very bottom. Reset this draft creates an empty manual board for the current session, clears its corrections, draft position and progress, and switches live capture off so ESPN history cannot immediately refill it. Other drafts, rankings and settings are preserved. Re-enabling capture uses ESPN history again; this is a board reset, not deletion of ESPN’s draft.

### Open on any computer

After installing or updating the extension, right-click a webpage and choose **Open Eric’s Personal Tools**. This native menu is created on each installation and does not depend on a saved keyboard shortcut or extension URL. The toolbar icon also opens the sidebar. Uses Chrome’s [documented context-menu side-panel launcher](https://developer.chrome.com/docs/extensions/reference/api/sidePanel#programmatically_open_the_side_panel_on_user_interaction).

Version 0.6.25 adds the native right-click launcher.

Version 0.6.26 adds a gear in the sidebar header that opens in-sidebar Settings. Credentials and Draft are subsections; draft capture and reset controls live there. Credentials support named local secrets, replacement, and deletion. Secret inputs are masked and saved values are never rendered back into the UI. Storage access is restricted to trusted extension contexts before saving; values are not encrypted by this extension or synced. Saving credentials does not yet configure provider integrations.

Version 0.6.27 replaces free-text service names with a dropdown for OpenAI, Anthropic, and Google Gemini. Existing saved service names remain selectable so older credentials can still be replaced.

Version 0.6.28 unifies page and section titles through the shared Title component, using Bedford Bridges’ 20px Georgia typography. Settings, Credentials, Draft, Gmail, and other headings use the same type styling.

Version 0.6.29 shares PageHeader and PageBody across Settings, Fantasy, Gmail, and Home. Page insets and section spacing come from shared tokens, including header actions such as Back.

Version 0.6.30 combines the current sidebar controls with the Cloudflare AI provider gateway. Open the separate AI providers & playground page from sidebar Settings or the extension’s Options menu. Local sidebar credentials remain separate from encrypted cloud connections.

Version 0.6.31 polishes shared form spacing, shortens credential copy, and styles dropdown controls and their Chrome picker menus.

Version 0.6.32 connects sidebar Credentials to the Worker and encrypted D1 connections. Enter the Worker API_TOKEN once per browser if not already connected. Save, replace, delete and refresh use the cloud API. Supported legacy local credentials migrate after connection, and local copies are removed only after acknowledgement. Failures or conflicts retain local keys.

Version 0.6.33 distinguishes Worker authentication from saved provider keys. Sidebar save success requires a fresh cloud read confirming the provider record has a key; empty connections show No API key saved.

Version 0.6.34 connects Gmail Summarize to the existing Worker generate endpoint and a saved OpenAI D1 connection. It uses the most recently updated OpenAI connection with a key, its configured model or gpt-4.1-mini, and at most three bullets. Reading email alone never sends it. Reply generation remains on-device. No Worker redeploy or schema change is needed.
Default summary model reference: [OpenAI GPT-4.1 mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini).

Version 0.6.35 organizes Credentials into Cloud connection, Saved credentials, and Add or replace a key. Maintenance actions use adjacent bordered buttons, destructive actions have a distinct style, and shared sections keep related controls together. Repository agent guidance now defines UI/UX standards for grouping, hierarchy, spacing, accessibility, responsive layouts, and visual review.

Version 0.6.36 reconnects already-open Gmail tabs after extension updates. The sidebar injects its reader only on Gmail when the connection is missing; retries are bounded and existing listeners are replaced. Adds scripting permission for this recovery.

Version 0.6.37 makes the email subject the single page title and fixes provider requests for Cloudflare Workers: manual redirects are rejected explicitly. Requires redeploying tools-api. Runtime regression tests now exercise the actual Workers Request implementation.

Version 0.6.37 starts Credentials collapsed and reduces section padding, group gaps, and label spacing while preserving button and input sizes.

Version 0.6.38 uses a flat settings list with subtle dividers, compact section labels, and trailing chevrons. Credentials and Draft remain collapsed by default; the AI settings link uses the same row structure.

Version 0.6.39 promotes Summarize to the primary action, grows editable results to fit all text, and fixes email summaries to lightweight GPT-4.1 mini regardless of other connection model settings.


Version 0.6.39 adds a Rewards button available from every sidebar context. It opens a persistent rewards hub for manually entered points, miles, credits, discounts, eligibility notes, official source links, and use-by dates. Next actions highlights deadlines within 30 days (including passed deadlines to verify), activation requirements, and balances last updated at least 30 days ago. Search, edit, mark used, and confirmed deletion are supported. Back returns to the active tab's tool. Entries remain in local Chrome storage; there is no automatic account sync, offer discovery, cross-device sync, or background notification. Recurring benefits require a separate entry for each period. No card numbers or login credentials are needed.

Rewards validation: existing architecture and behavior suite plus deadline, validation, and navigation tests pass. Browser preview checked at 380px and 280px with a synthetic long benefit name; saving, marking used, and persistence after reload verified. Installed extension verification remains pending reload.

Version 0.6.40 removes connection default models. Gmail summaries, restaurant research, and booking-page interpretation use central task policies, reviewed model costs, capability levels, and provider model availability. Playground model selection applies only to that request. Deploy the updated Worker before using this extension release. See `../tools-api/MODEL_ROUTING.md`.


Version 0.6.41 replaces the standalone Rewards button with a shared Capabilities navigation. Current tab follows Gmail and ESPN; choosing Rewards, Gmail, or Fantasy football keeps that capability open until another is selected. Restaurants and Settings are also available from the same navigation. New destinations belong in `src/capabilities.js`, not in separate header buttons.

Rewards now sync through the existing Worker connection into an encrypted D1 wallet. Each save uses a revision to reject stale updates. Refresh runs on opening Rewards and every minute while visible and the editor is closed; explicit Refresh keeps form text intact. On conflict, refresh and review before saving again. Existing device-local records migrate with stable IDs and are removed locally only after cloud acknowledgement. Cloud failure preserves local migration data and form input. Connect each browser in Settings → Credentials. Preview mode remains local and is explicitly labeled. This syncs saved account and benefit records; balances are still manually entered. The D1 table and Worker were deployed with this update; reloading the installed extension is required for migration.

Navigation and rewards validation: narrow 280px and standard 380px browser previews, Settings return, and Escape dismissal checked; API encryption/revision and migration-recovery tests pass.

Version 0.6.41 checks the public Worker release endpoint against D1 at most hourly while the sidebar is open, persisting checks across reopenings. A compact banner announces newer builds. After packaging each release, run `node tools-api/scripts/publish-release.js` from the repository root to publish its manifest version to D1. This does not reload Chrome automatically.


Version 0.6.42 renames the navigation label to Tools and replaces the text chevron with a centered CSS chevron in a dedicated grid column. Long destination names wrap without displacing the indicator.

Version 0.6.43 adds the Restaurants workspace: source-backed name/category discovery, city and neighborhood filters, UWS travel defaults, exact and flexible party sizes, live booking-page checks, explicit name clarification, evidence links, cancellation, and manual page rechecks. Open Restaurants from the capability menu. The Worker research endpoint is deployed. See [reservation usage and validation](RESTAURANTS.md).
## Data capabilities (0.6.43)

Use the **Tools** dropdown to open Travel wallet, Rewards & benefits, Best card, Restaurants, or the **Misc** section holding Player rankings and Fantasy football. Gmail is not listed: it opens by itself when the active tab is Gmail. AI connections lives in Settings, and League rules was removed. Travel is an ordinary capability; there are no separate travel callouts on the home or settings screens. The mobile app uses the same catalog and sections.

Connect Travel wallet once with your private access token to download all records, including masked numbers and notes, into encrypted IndexedDB storage. Downloaded records can be searched, copied, added, edited, and marked for deletion offline. Changes persist before network requests and sync on refresh, reconnect, or foregrounding. Per-record revisions reject stale edits. Conflicts retain the device's changes until you choose the cloud version or explicitly keep the device's version. A lost successful response is reconciled before a retry.

Cloud and device copies are encrypted with AES-GCM. Device encryption is unlocked by the device's saved access token. Disconnect clears the local copy and token but leaves cloud records; pending changes must first be synced or resolved. Browser storage is not a permanent backup. The phone includes bundled player rankings, plus encrypted offline AI connection metadata reachable from Settings; provider keys remain on the server and provider requests require internet. Live draft capture remains an extension action.

## Travel wallet in the sidebar (0.6.46)

Travel wallet opens directly from Tools in the extension sidebar. Show number reveals a selected record inline; Hide number masks it again, and Copy number remains available. Records come first, editing and record maintenance use disclosures, and Connection settings stay collapsed after connecting. Shared mobile UI (0.1.7) has the same controls. Sync messages no longer emphasize device storage.

Validation: 133 extension tests (including component architecture, reveal/hide, edit failure preservation, deletion confirmation, and sidebar selection), 19 mobile tests, and 31 API tests pass. Synthetic browser checks covered 280px sidebar and 390px phone layouts, inline reveal, offline reopening, queued edits surviving reload and syncing on reconnect, long record names, and connected settings. Native Chrome installation and real iPhone biometric/clipboard behavior were not directly tested.

Archive: `release/erics-sidebar-0.6.192.zip`.

## Separate travel record editor (0.6.47)

Travel wallet keeps the compact searchable record list in the sidebar. Add record and Edit open a dedicated extension tab; saved changes refresh the viewing list. The editor reloads the selected record by ID, preserves failed edits, and keeps numbers masked. Done closes the editor after changes are saved or canceled. Mobile keeps its inline editor and shares the compact rows.

Archive: `release/erics-sidebar-0.6.192.zip`.

## Compact wallet controls (0.6.48)

Makes Add record, search, and entry text smaller. Search uses only the visible placeholder “find record” with an accessible hidden label. Copy uses a small icon shown on row hover or keyboard focus; touch users can reveal it by expanding the row. Routine up-to-date messages are omitted. Wallet connection controls live in sidebar Settings and are absent from browse and editor pages; mobile retains its header Settings.

Validation: 138 extension tests and 19 mobile tests pass. Synthetic 30-record UI reviewed at 280px sidebar and 390px mobile, including hover icons, keyboard access, and Settings navigation. Native iPhone and installed Chrome behavior were not directly tested. Archive: `release/erics-sidebar-0.6.192.zip`.

## Shared control style guide (0.6.49)

Defines control roles, sizes, typography, spacing, focus, and touch behavior in `docs/DESIGN.md`, linked from repository instructions. Shared Button supports an explicit compact size. Wallet Edit, Copy notes, and Delete use matching compact subtle actions; form and confirmation actions retain the appropriate stronger treatment. Replaces accumulated wallet overrides with one token-based stylesheet shared with mobile 0.1.11.

Validation: 138 extension and 19 mobile tests pass; synthetic expanded/collapsed records reviewed at 280px and 390px. Native installed Chrome and iPhone behavior remain unverified. Archive: `release/erics-sidebar-0.6.192.zip`.

### Live wallet updates (included in 0.6.49)

Saved records, deletions, and conflict resolutions notify open extension wallets through a private-data-free extension storage marker. Refresh requests received during another operation are coalesced and applied when it finishes; unsaved editor input remains protected. Browser previews retain BroadcastChannel support.

Validation: 141 extension tests, 19 mobile tests, and 31 API tests passed. Synthetic two-window browser checks verified creation and rename propagation without reopening the wallet; compact Add record layout reviewed at 280px and 390px. Installed Chrome side-panel delivery was not directly exercised; extension storage delivery and busy-refresh behavior have regression coverage.


The combined 0.6.49 / mobile 0.1.11 release also shows mobile numbers directly beside Copy, invokes saved passkeys without an extra app Unlock prompt, and removes routine up-to-date messages from shared data views. Final validation: 144 extension, 19 mobile, and 31 API tests pass. This includes the simplified record form and live sidebar propagation verified in the related tasks.

Version 0.6.50 merges restaurant reservations, rewards and central model routing with the latest mobile/offline and travel-wallet updates. One Tools menu includes all extension destinations; travel remains in the sidebar and restaurants opens its workspace. This supersedes the local reservation-only 0.6.43 package.

## Mobile home screen, hamburger menu, and a version check (0.6.73 / mobile 0.1.32)

The mobile home screen now holds nothing but the tool icons. Home is not one of
them — it is already home — so it appears only inside the menu, as the way back.
Opening a tool collapses the grid behind a hamburger naming the open screen.

Settings stopped being both a header button and an icon. The header button is
gone; Settings is a screen reached from the same grid, so the hamburger stays
available to leave it. Device settings (offline access, version) moved below the
tools frame so the whole Settings screen reads in one order: cloud connection,
AI connections, offline access, version. Its **Check for a new version** button
asks D1 directly, skipping the hourly throttle that paces automatic checks, and
reports up to date, the newer version, or that the check failed.

Explanatory prose was cut further, continuing 0.6.72: Best card's editor notes,
the Restaurants criteria and party-size hints, the reference libraries' empty
and disconnected states, the passkey recovery paragraph, and the
protected-section gate. Labels, statuses, and error messages stayed; paragraphs
describing what a feature does did not. The mobile footer went too, since
Settings now shows the version.

Validation: 218 extension, 28 mobile, and 48 API tests pass, including new
coverage for the home screen holding no Home tile, the hamburger, Settings as a
screen, and the forced release check. The mobile home screen, an open tool with
its collapsed and expanded menu, and the full Settings screen were reviewed in
the unlocked mobile shell at 375px and 320px; the sidebar Tools menu was
reviewed in the synthetic harness at 420px. Native iPhone and installed Chrome
behavior were not directly tested. Archive: `release/erics-sidebar-0.6.192.zip`.

## Tools menu sections and a mobile home screen (0.6.65 / mobile 0.1.24)

Both hosts read one grouped registry. Registry entries carry an optional `section`, and a **Misc** section now holds Fantasy football and Player rankings; everything else stays in the main, unlabelled group. Gmail left the Tools menu — it opens by itself when the active tab is Gmail, which is what Current tab always did. AI connections is reached from Settings in both hosts rather than as a tool of its own, and League rules is gone: its capability, its data page, its Settings rulebook, and its bundled mobile dataset. The draft engine still reads `config/espn-league-2026.json` for scoring and roster logic.

Mobile opens on a home screen that is the icon grid itself. Choosing a tool collapses that grid behind a **Tools** dropdown holding the same icons plus Home, so a tool keeps the screen; the home screen no longer competes with it for vertical space, and no tool selection is restored across launches.

Validation: 182 extension, 26 mobile tests pass. The sidebar Tools menu and Settings were reviewed in the synthetic harness at 400px and 320px; the mobile home screen, an open tool with its collapsed and expanded dropdown, and AI connections inside Settings were reviewed in the unlocked mobile shell at 375px. Native iPhone and installed Chrome behavior were not directly tested. Archive: `release/erics-sidebar-0.6.192.zip`.

## Travel wallet record list (0.6.61 / mobile 0.1.20)

Rebuilds the wallet list against the revised record layout in `docs/DESIGN.md`. Disclosure markers move out of the record names into a fixed right-hand column and rotate when a record opens, so they align regardless of name length. An open record becomes one contained surface block holding its number, metadata, actions, and delete confirmation instead of loose text between two rules. The find-record field returns to its intended compact filter size — the shared `.form-field` control rules had been out-specifying it, rendering a 40px/16px control — and the list's opening hairline is dropped when there are no records. The page heading is 22px with its primary action aligned to the list's right edge.

Validation: 180 extension, 26 mobile, and 44 API tests pass. Synthetic 13-record wallet reviewed at 390px and 280px in the standalone page, the sidebar, and the installed mobile shell, covering collapsed rows, an open record, delete confirmation, filtered-empty, disconnected-empty, and the editor page. Native iPhone and installed Chrome behavior were not directly tested. Archive: `release/erics-sidebar-0.6.192.zip`.

## Wallet records grouped by type (0.6.62 / mobile 0.1.21)

The wallet list is organized by category instead of one long alphabetical run. Records group under a Georgia category label in the registry's own order — Airline, Hotel, Rental car, Trusted traveler, Passport, Visa, Other — alphabetically within each group, with empty groups omitted and search filtering within the structure so only groups holding matches remain. Grouping lives in `groupTravelRecords` in `travel-data.js`, shared by the extension and mobile; a record saved under a retired category keeps its own group ahead of Other rather than dropping out of the list.

An open record is tidier for it. The category line is gone, since the group label already states it, so the block is the number, that record's own detail (expiration, and the traveler where the collapsed row does not show it), a quiet rule, then the actions. The rule separates what the record is from what you can do with it and keeps a delete confirmation visibly attached; a metadata line with nothing to say is removed rather than left as a gap.

Validation: 182 extension, 26 mobile, and 44 API tests pass, including new coverage for group order, retired categories, filtered groups, and the filtered-empty message. Synthetic 14-record wallet reviewed at 390px and 280px in the standalone page and the unlocked mobile shell, covering all seven groups, an open record with and without metadata, delete confirmation, and search filtering to one group. Native iPhone and installed Chrome behavior were not directly tested. Archive: `release/erics-sidebar-0.6.192.zip`.

## One passkey, named directly (0.6.76 / mobile 0.1.36)

Opening Finance, Personal information, or a card number asks the passkey by
name once one has answered, so the routine unlock is a plain biometric prompt
instead of a browser chooser. Enrollment on the phone now renews the one
passkey rather than adding another: an authenticator files a resident
credential under `rp.id` and `user.id` together, and a random handle made every
repeated setup — and every recovery — leave a second entry behind under the
same name, each deriving a different key. A fixed handle replaces the passkey
it renews.

Two passkeys already in a provider still derive two different keys, and an
assertion succeeds under either, so the remembered one has to be able to be
wrong. Every protected section reads its values through `vault.open()`: a
sealed value that will not open drops the remembered ID, and the next check
offers the choice again. Falling back to the recovery code drops it too.
Entries created before this release stay in the provider until they are deleted
there — the app cannot remove a credential it created, and only one of them
holds the key to existing values.

Validation: 235 extension and 24 mobile tests pass, including new coverage for
naming the remembered credential, forgetting the twin that cannot open a value,
and enrolling twice under one user handle. The native Touch ID and Face ID
sheets were not directly tested.

## Store account snapshots from a signed-in account page (0.6.85 / mobile 0.1.46)

The sidebar recognizes an account site in the tab beside it — E*TRADE to start —
and asks that page three things: its path, whether a password field is on
screen, and whether a sign-out control is. That is enough to tell a signed-in
session from a log-on form, and no page text crosses back to answer it. On a
signed-in site the panel opens Finance and offers one action, **Store account
snapshots**.

Pressing it takes the same single snapshot of the visible page that **Read the
open page** always did, and reads it as a live page: one figure per account,
each account's own total rather than a holding inside it or a sum across them,
and a balance shown without a date of its own is today's rather than dropped for
want of a printed date. What comes back is one row per account, showing what it
would update or create, with **Edit** to correct any amount and **Save** to
write them all through the same validator and offline queue as a typed edit.
Nothing is saved by reading, and **Discard** throws the whole reading away.

It still never navigates, never signs in, and never opens a tab; the sidebar
only ever reads a page the owner already has in front of them, and only when
they ask.

Validation: 259 extension, 32 mobile and 58 API tests pass, including new
coverage for host matching, the sign-in probe, the once-per-throttle page ask,
the snapshot rows and the date they carry, editing an amount before saving, and
a bad amount that stops the save without losing the rest. The panel was reviewed
at 380px and 280px against synthetic readings. The detection was not exercised
against a live E*TRADE session.

## Name a card you hold and its benefits arrive with it (0.6.88 / mobile 0.1.49)

Rewards & benefits gains the intake Best card already had, aimed at the part of a
card nobody finishes typing. Say which card you have however you name it — `amex
platinum`, `blue cash`, `jp morgan reserve` — and **Find card benefits** reads the
issuer's current pages and brings back the card and every benefit it carries: the
amount, how often it resets, whether it needs enrolling, any fixed end date, and
what the issuer says to check. A name that fits more than one real card returns
the products it could be and researches nothing until one is chosen; `blue cash`
is two cards with two different annual fees.

Nothing is saved by looking. The card and its benefits are listed the way they
will be stored, and one action saves them — the card first, so each benefit can
name it. A save that stops part way keeps what is left on screen to finish.

Two things the wallet needed to hold them. A card you hold is now an entry kind
of its own, so its benefits are filed under it and the wallet shows one card with
its benefits inside rather than forty loose rows; its number seals on the device
the way any other did, entered once on the card instead of on every benefit.
And an entry says how often it **resets** — monthly, quarterly, twice a year,
yearly — because a card credit is not a one-time offer and the unused part does
not carry over. Next actions raises a recurring credit as its period closes,
sooner for a shorter period, so a monthly credit surfaces in its last week
instead of sitting on the list all month. A credit that follows an account
anniversary rather than the calendar keeps an explicit date, because only the
owner knows the anniversary.

Only the card name typed in is sent; nothing already in the wallet leaves the
device for it. See [docs/REWARDS.md](../docs/REWARDS.md).

Validation: 283 extension, 32 mobile and 65 API tests pass, including new
coverage for the reset calendar and how near a reset each period is raised, a
benefit's link to its card, the fields the sync layer must carry, research that
must cite an issuer page it opened, a loose name answered with alternatives, and
a save that fails part way and is finished by saving again. Reviewed in the
shared wallet preview at 380px and 280px against synthetic research, populated,
offline and empty states. Live issuer research was not exercised against a real
OpenAI connection.


## A reward program's offers arrive on their own (0.6.88 / mobile 0.1.49)

Morgan Stanley Reserved Living & Giving is a membership with no balance: its
value is the catalogue of offers behind it, and that catalogue moves. It is now
read from the program's own pages instead of typed in, and refreshed whenever
you visit `msreserved.com`. The offers appear under **Program offers** in
Rewards & benefits, below your own wallet, with the wallet's search filtering
both lists and a category picker narrowing the offers further. There is no
button to press: the catalogue updates by itself, and the status line says how
many offers there are and when the whole list was last seen.

The reading follows the rule Finance already follows for an account page. The
extension never signs in, never navigates, and never opens a tab of its own; it
reads a page you already have open, in the page, and takes only the published
offer list — name, category, one-line summary, badge, dates, and the offer's own
address. Nothing about your account is read, and no session, cookie or
credential leaves the browser. None is needed: every member sees the same list.

`/offers/all_offers` carries all 136 of today's offers and every other page
carries a subset, so a reading taken elsewhere on the site asks that page for
itself from inside the tab. A reading that could not see the whole list may add
and update offers but never retire one; only a complete reading drops an offer
the program has stopped listing. `background.js` does the watching, so a visit
counts whether or not the side panel is open — always on the full listing, and
at most once every 30 minutes anywhere else.

An offer's first sighting survives every later reading, so offers that are new
to you sort to the top. That fold happens in the Worker rather than on the
device, because it is the one copy every browser writes. See
[docs/REWARD_PROGRAMS.md](../docs/REWARD_PROGRAMS.md).

Validation: 283 extension, 32 mobile and 65 API tests pass, including new
coverage for host matching, the card reader against both heading shapes, the
listing fetch and its three failure modes, partial versus complete merges,
search and category filtering, the once-per-throttle rule, and a catalogue past
the 64 KB an ordinary record is held to. `tests/draft.test.js` is included again:
its `chrome` stub now carries the tab and storage-change APIs `background.js`
uses, which is what had been hanging it. Reviewed in a new shared rewards
preview at 380px and 280px against synthetic offers. The reader itself was run
against the live `msreserved.com` from an offer page, reading all 136 offers;
the end-to-end save was not exercised against a signed-in session.

## Finding a table uses the whole page (0.6.92 / mobile 0.1.51)

Every search with an exact party size used to fail with a party-size complaint
that had nothing to do with what was typed. The app sends the Worker its
normalized search, and a fixed size travels in that as `minParty`/`maxParty`
with no `partySize` field — which the Worker's own copy of the same validator
then rejected. `searchInput` now reads a fixed size from either field and
returns `partySize` alongside the range, so its output survives the round trip
and the Worker already running in production accepts it — this release fixes
the error without waiting on a deploy, and a client still on the old shape
stays acceptable once the Worker does update. Both the API and extension suites
hold it there.

The workspace is one page instead of a narrow form beside a results column.
`WorkspaceFlow` runs the search across the full width — the two field groups sit
side by side while there is room for them — and the shortlist follows
underneath as a row of cards, appearing only once a search has returned
something. **Search for** is two choices, so it is now the new shared
`SegmentedField` rather than a dropdown holding two options. **Research
settings** is one row: shortlist size, connection, and **Reload** beside the
connection, with nothing to read when research can run.

A named restaurant can be checked across a run of dates. **Flexible dates**
takes a first and last date up to seven days apart; each date is its own page
check, confirmed against that date's own controls, and each gets its own booking
link on the phone. A category search is one evening out, so it keeps a single
date and is not offered the option. The 120-check cap now counts dates along
with party sizes and time anchors.

Validation: 289 extension, 32 mobile and 66 API tests pass, including the
normalized search surviving the Worker's validation for fixed, flexible-party
and flexible-date searches, the seven-day limit, a category search keeping one
date, per-date booking links, and the segmented control replacing the mode
dropdown. The workspace was reviewed in the restaurant preview harness at
1440px, 420px and 280px — with a synthetic three-card shortlist for the grid and
no horizontal overflow at 280px — and in the unlocked mobile shell at 390px,
where a two-date search produced a booking link for each date. Live OpenAI
research and live provider pages were not exercised.

## An unlock lasts an hour (0.6.91 / mobile 0.1.50)

The inactivity window is an hour rather than fifteen minutes. One passkey now
covers a working session instead of expiring in the middle of one.

There is one window, not several: `idle-session.js` holds it, and the phone's
lock, the sidebar's protected sections, and the wallet's card numbers all read
it from there, so they still open and close together. Nothing else about the
lock changed — a full restart starts locked, activity extends the window, a
clock that moves backwards is treated as expiry rather than extra time, a
restored session still expires when it was always going to, and **Lock now** is
still immediate.

Validation: 288 extension, 32 mobile and 65 API tests pass, including a new
check that pins the window to an hour; the existing idle tests read the same
constant and cover the longer window as they always did. Both builds pass. No
interface changed: the window is never displayed or counted down anywhere, so
there was nothing new to review on screen.

## Morgan Stanley accounts read into the snapshot (0.6.90)

Morgan Stanley joins the sites the sidebar recognizes beside it. Signed in to
Morgan Stanley Online, Finance opens with **Store account snapshots**, and one
press reads the wealth-management accounts on screen — brokerage, retirement and
the rest — into one row each, each account's own total rather than a holding
inside it or a sum across them. An account the reading cannot place is filed as a
brokerage, and a page that names no institution is filed under Morgan Stanley,
while an account the page names for itself keeps that name. Self-directed
accounts at E*TRADE from Morgan Stanley sign in separately and stay their own
entry.

The site is one site under two names — the log-on form is served from
`login.morganstanleyclientserv.com` and the signed-in application from `www.` —
so the registrable domain covers both and the log-on path falls outside the
application's own. What needed saying in the registry is which paths are the
application's: Morgan Stanley Online keeps its public pages under the same `/cs/`
prefix, marked by a `free` segment. `/cs/freecontent/logout.aspx` is exactly
where signing out lands, and none of those pages carries a password field to say
so, so they are held out of the paths the site is recognized by. A deep link
followed with no session at all is refused in place, on the application's own
path; that one page cannot be told apart, and reading it simply finds no figures.

Nothing else changed. The page still hands back a path, a loading state and two
yes/no answers and no page text, and the extension still never navigates, never
signs in, never opens a tab, and reads only the page already in front of the
owner, only when asked.

Validation: 287 extension, 32 mobile and 65 API tests pass, including new
coverage for Morgan Stanley host matching across both subdomains, the firm's
public site not being mistaken for the client one, and the site's own public
pages — the page signing out lands on, the same prefix capitalized differently,
and username enrollment — being held out of its application paths. Detection was
checked against the live signed-out `login.morganstanleyclientserv.com` log-on
form, its enrollment page, and `/cs/freecontent/logout.aspx`: the real module
calls all three the site and none of them signed in. It was not exercised against
a signed-in Morgan Stanley session. The snapshot panel was reviewed at 380px and
280px in the passkey-gate harness, which shows one open state per registered
site, and the Morgan Stanley reading was driven through Store, Edit and Save
against synthetic figures.

## Chase joins the account pages that can be read (0.6.89)

Chase is now one of the sites the sidebar recognizes beside it, on the same
terms as E*TRADE: signed in to chase.com, Finance opens with **Store account
snapshots**, and one press reads the accounts on screen into one row each.
jpmorganonline.com signs in through the same host, so J.P. Morgan accounts
arrive with the banking and card ones. An account the reading cannot place is
filed as a bank account rather than a brokerage, and a page that names no
institution is filed under Chase — while an account the page names for itself,
such as a J.P. Morgan brokerage, keeps that name.

Recognizing it took two corrections to how a signed-in page is told from a
log-on form. Chase serves both from the same `/web/auth/` path and puts its
log-on form inside a frame, so the question is now put to every frame of the
page rather than the top one alone: a password field in a frame is still a
password field. And because that frame arrives partway through the load, a
matching path only counts once the page has finished loading — a half-built
shell would otherwise read as the application it is about to refuse to become.
A rendered sign-out control still counts the moment it appears, since no log-on
page carries one. Only the top frame's path and loading state describe the tab;
a frame's own path never stands for it.

What the page hands back is unchanged — a path, a loading state and two yes/no
answers, no page text — and so is everything after it: the extension still
never navigates, never signs in, never opens a tab, and reads only the page
already in front of the owner, only when asked.

Validation: 286 extension, 32 mobile and 65 API tests pass, including new
coverage for Chase host matching, a still-loading page that must not be read as
signed in by its path, a log-on frame under the application's own path, the top
frame being found by its id rather than its position, and a second site carrying
its own label, institution and default kind through a save. The snapshot panel
was reviewed at 380px and 280px in the passkey-gate harness, which now shows one
open state per registered site; the Chase reading was driven through Store,
Edit and Save against synthetic figures. Detection was verified against the real
signed-out chase.com and secure.chase.com — including the frame timing that
motivated the loading rule — but not against a signed-in Chase session.

## Schwab accounts read into the snapshot (0.6.97)

Schwab joins the sites the sidebar recognizes beside it, on the same terms as
E*TRADE, Chase and Morgan Stanley: signed in to Schwab, Finance opens with
**Store account snapshots**, and one press reads the accounts on screen into one
row each. An account the reading cannot place is filed as a brokerage, and a page
that names no institution is filed under Charles Schwab.

It is the first site to be given a subdomain rather than a registrable domain.
The balances are only ever on client.schwab.com — www.schwab.com is the marketing
site, and schwaballiance.com now redirects there — so an ordinary visit to
schwab.com is never asked anything at all. The signed-in application is
everything under `/app/`, where signing on lands, and nothing signed out sits on
that prefix: a deep link followed with no session comes back as
`/Areas/Access/Login` carrying the path it wanted in a ReturnUrl, which is also
where the older `/Login/SignOn/` form and `/Areas/Access/SignOut` end up, and the
host's own public pages are under `/Public/`. A signed-in page outside `/app/` is
still recognized the way any other is, by its sign-out control.

Schwab serves its log-on form from a frame on a different host,
sws-gateway-nr.schwab.com. That is the rule Chase already established doing its
work again on a harder case: the top frame of that page has no password field at
all, and only a probe that asks every frame finds the one that does.

Nothing else changed. What the page hands back is still a path, a loading state
and two yes/no answers and no page text, and the extension still never
navigates, never signs in, never opens a tab, and reads only the page already in
front of the owner, only when asked.

Validation: 303 extension, 33 mobile and 75 API tests pass. `account-sites.js` is
the sidebar's alone, so mobile and the Worker are untouched by this release. New
coverage: Schwab host matching — the client subdomain recognized, the marketing
site and Schwab Alliance left alone, look-alike hosts refused — the `/app/`
application against the log-on, legacy log-on and public paths on the same host,
and the gateway frame answering for a page whose top frame carries no password
field. The snapshot panel was reviewed at 380px and 280px in the passkey-gate
harness, which shows one open state per registered site, and the Schwab reading
was driven through Store, Edit and Save against synthetic figures. Detection was
checked against the live signed-out client.schwab.com — its log-on page, the
redirect a signed-out `/app/` deep link produces, the legacy log-on path and the
sign-out path — but not against a signed-in Schwab session.

## The page in front of you says what these tools can do with it (0.6.101 / mobile 0.1.60)

The sidebar has always recognized a handful of pages, but recognizing one meant
being moved: Automatic mode follows the tab, and a tool chosen by hand never
heard about the tab at all. Now every page is looked at, and whatever these tools
can do with it appears as one row of destinations under the header — present only
when there is something, and changing nothing until it is pressed.

What a page can offer today: a gift idea saved from this exact page — including
**Bought for Celeste**, which is the half of it that stops a present being bought
twice — the snapshot beside a signed-in account site, a reward program's offers
on the program's own site, the email tools in Gmail, and draft advice on ESPN.
Pressing one goes exactly where the Tools menu goes: a capability with a page of
its own opens in a tab, a tool that lives in the panel is selected there, and the
tools that follow the tab hand the panel back to the tab. Adding another source
is one entry in `page-offers.js`.

It never offers the tool already on screen, because that would be a label for a
visible state, and it never moves the owner on its own: Automatic mode still
follows the tab, and a tool chosen by hand stays chosen.

Recognizing a page costs nothing. No page is read to answer the question — the
strip is handed the tab's URL and the sign-in answer the account-site probe had
already given — and the saved gift ideas it matches against are read from this
device's own encrypted copy through a new `saved()` on the offline adapter, which
returns what is on the device with no request and no sync. A browser that has
never been connected has no records to recognize a page with, and everything else
in the strip still works.

Validation: 316 extension, 33 mobile and 75 API tests pass, including new
coverage for a page nothing knows, a saved link matched across tracking
parameters and a trailing slash but not across a different path or host, bought
and several-ideas labels, the signed-in site's offer and its absence on the same
site's log-on page, suppression of the tool already on screen, source order, the
strip's links and buttons and where each goes, and the shell mounting the strip
under its header. The states were reviewed at 380px and 280px in the new
`tests/page-strip-preview.html` harness, which renders the real header and strip
against synthetic pages. Mobile has no tab beside it and so has no strip; it
takes this version because it ships the two shared modules this change touched.

## The draft board follows the draft, not the whole of ESPN (0.6.102)

Draft advice is worth nothing between one draft and the next, so it is offered
only inside a draft room — the same `/football/draft` pages the capture content
script already runs on. The strip stops offering it the day a draft ends and
offers it again next August with no date anywhere in the code, and Automatic
mode no longer swaps the panel to a draft board for every other page of a
fantasy season.

Validation: 316 extension tests pass, including a draft room that offers advice
and three ordinary fantasy pages that do not.

## Needs attention and subscriptions

Tools now includes **Needs attention** and **Subscriptions & renewals**. Review
upcoming dates, unused benefits, stale balances and recurring charges together.
Read bank / card statements into review candidates, confirm terms, and research
cheaper plans for a chosen country with dated sources. Saved charges and comparison
results remain available offline. See [behavior and limits](../docs/ATTENTION.md).

## Ask for the passkey where Chrome will show it (0.6.106 / mobile 0.1.64)

A locked section in the side panel — Needs attention, Finance, Subscriptions, a
card number in Rewards — sat on "Waiting for your passkey…" and no sheet ever
appeared. The gate was asking: Chrome received the request from the side panel
and never presented it, so the section waited on a prompt nobody could answer
until the request timed out a minute later.

The panel now hands the check to a small window of the extension's own
(`unlock.html`), centred over the browser window. It asks as soon as it opens,
stores the unlocked session the way any extension tab does, and closes; the
panel adopts that session and opens the section, or shows the reason and
**Unlock** when the sheet is dismissed or the window is closed. Extension tabs
and the mobile app still ask on their own page, and the recovery code is still
entered in the panel.

Validation: new coverage for a vault that delegates its check (dismissed, stored
nothing, two sections sharing one window, a session read back without a change
notification) and for the window itself (placement, another panel's answer
ignored, a failure's reason kept, a window closed by hand, a window that never
answers). The side-panel shell was driven in a browser with Chrome's window,
message and storage APIs stubbed: arriving at Needs attention opened one window
and no in-panel request, a dismissed check left **Unlock**, and a completed one
opened the section. The native Touch ID sheet inside that window, in installed
Chrome, was not directly tested.

## Every tool in the panel, and no lock row above it (0.6.107 / mobile 0.1.65)

Gift ideas, Reminders, Best card and Personal information used to open in a tab
of their own. They now mount in the side panel like the rest, beside the page the
work comes from: `PANEL_CAPABILITIES` in `capabilities.js` names the ten tools
that live there, and only Player rankings and Restaurants are still links.

An unlocked section no longer carries **Lock now** and **Recovery code** above
its heading. A row of lock maintenance over every protected tool is a label for a
state the reader can already see; the session still closes on its own idle
window, and the recovery code moved to Settings, where the rest of this device's
maintenance lives. The locked state is unchanged — **Unlock** and **Use recovery
code**.

Properties has been removed: the capability, its records, its store, the listing
reader, the listing sites it recognized, and `/v1/properties`. A note typed into
quick add is now a reminder or a gift idea. `property_records` is left in D1 and
is no longer read or written.

Taxes lists a saved AI connection by its name alone, without the provider.

Validation: 332 extension, 33 mobile and 79 API tests pass, including new
coverage that every panel capability has a section to mount into, opens in the
panel, and has its stylesheet loaded there, that only rankings and restaurants
remain links, and that an unlocked gate renders no actions at all. The panel was
driven at 400px: Gift ideas, Reminders, Best card and Personal information each
mounted in place, the locked gate showed Unlock and Use recovery code with no
other row, the unlocked gate in the vault preview showed the tool's own heading
and nothing else, and Settings listed Recovery code with one action.

## Taxes is the document in front of you, not the account behind it (0.6.108 / mobile 0.1.66)

A connected Google Drive is named nowhere in Taxes: no heading, no
`ezberry@gmail.com`, no maintenance row. That group appears only while the tool
is not connected, where **Connect Google Drive** is the whole point of it.
Filing says **File it**, and the steps say *Checking the year folder…*,
*Filing…* and *Replacing…* rather than repeating where they are going.

The **AI connection** picker is gone. The tool uses the saved connection whose
key was changed most recently and keeps it while it exists; with none saved, a
single line under the drop zone says where to save one.

A status line with nothing to say no longer draws a blank highlighted bar —
under **Files as**, under the title and wherever else one sits — and **File it**
and **Clear** are a proper action group with a gap between them rather than two
buttons touching.

**Already filed** (was *In Drive*) reads as a list instead of a column of large
underlined links: the name in the body weight, ruled rows, the date and size
quiet beneath it, and an underline only on hover.

Validation: 334 extension, 33 mobile and 79 API tests pass, including new
coverage that a connected tool renders nothing naming Drive or the account and
no connection picker, that a dropped document is read through the connection the
Worker lists first, that a sure reading leaves the status line empty, and that an
unconnected tool still offers **Connect Google Drive** and says where to save an
AI connection. The synthetic states were driven at 400px with the panel's own
stylesheet loaded: the empty notices collapse, the action group gaps, and the
filed list rules. Archive: `release/erics-sidebar-0.6.192.zip`.

## The email screen asks what to say, and the reply comes back in Eric's voice (0.6.109 / mobile 0.1.67)

The panel no longer repeats the email back at you. The message is open in the
tab beside it, so **Email text** is gone and what stands in its place is the one
thing you have to type: **What the reply should say** — *say yes, ask him to
send the form, mention I can speak to Blockthrough*. **Generate reply** is the
primary action now, with **Summarize** beside it, and both run on the model
Eric chose for his mail: Chrome's on-device `LanguageModel` and `email-ai.js`
are gone, because a draft in someone's own voice is not a job for it.

**Writing voice**, at the bottom of the screen, is where that voice comes from.
**Study my sent mail** reads up to a thousand messages Eric sent — a page of
twenty-five per request, so it can be watched, stopped and resumed — keeps only
the part he typed, and comes back with the voices it found, each named by who he
uses it with, and the instructions his replies are written from. Those
instructions are editable and saved; **Forget** deletes them. Reading sent mail
is a read-only Gmail scope on the same Google account Taxes files with, so it
needs approving once, and until then the section offers **Connect Google** and
nothing else.

Message text never reaches the browser: the Worker reads Gmail itself and the
panel is told only how far it has got. What the reading sees is what Eric wrote
— the quoted thread, forward headers and signature are cut before anything
leaves — and nothing behind the profile is kept once it is built.

Validation: 347 extension, 33 mobile and 86 API tests pass, including new
coverage that only Eric's own writing survives a reply, a forward, a signature
and a quote; that a study reads page by page, resumes where it stopped, and
never returns a quoted thread; that consent asks for Gmail as well as Drive and
a study without that scope is refused before Gmail is touched; and that a reply
carries his instruction and his learned voice while the email stays untrusted
data. The synthetic states in `tests/email-preview.html` were driven at 380px
and 280px: the field, the one action row, the progress line and the voices fit
with no horizontal overflow. Archive: `release/erics-sidebar-0.6.192.zip`.

## Writing voice reads as a section, not a button in a box (0.6.110)

The section's state and its actions share one line — *1,000 sent messages ·
Sep 18, 2026* with **Study again** and **Forget** at the end of it — and a
state with nothing to say leaves the action a line of its own instead of an
empty paragraph above it. The card keeps its bottom edge off the last thing in
it.

Its actions are quiet now. Studying, resuming, stopping and connecting are
secondary, so the one dark button on an email screen is the one that writes the
reply; **Save** turns primary only when there is an edit to keep, and **Forget**
is marked as destructive.

The page Google's consent lands on says what it actually granted — *can file
tax documents into your Drive folder and read your sent mail* — rather than
naming only the half it was opened from.

Validation: 347 extension, 33 mobile and 86 API tests pass, including that the
section's actions stay quiet except Save and Forget, and that a consent granting
Drive alone does not claim to read mail. The synthetic states were driven at
380px and 280px with no horizontal overflow. Archive:
`release/erics-sidebar-0.6.110.zip`.

## The first protected section of a session stops dead-ending (0.6.111 / mobile 0.1.68)

Opening **Needs attention** showed Chrome's *No passkeys available* while
opening **Finance** right after it went straight to Touch ID. Both sections
share one vault and one passkey, so what differed was only which came first:
the check names the credential that answered last, Chrome cannot match that ID
against a passkey held in Apple Passwords, and the failed check dropped the ID
so that the next section asked the way the very first one had.

A refused name now marks the ID as a suspect instead of dropping it, because a
passkey refused by name and a prompt dismissed by hand are the same
`NotAllowedError`. The next check names nothing, and its answer says which
happened: a different passkey means the remembered one is gone and is replaced,
and the very same passkey means this browser cannot find it by ID at all, so
naming stops there for good.

Validation: 349 extension and 33 mobile tests pass, including a browser that
answers a discoverable check with the passkey it refuses by name. The native
Touch ID sheet and Chrome's own dialog were not directly tested. Packaged with
the next release: `release/erics-sidebar-0.6.113.zip`.

## The email screen stops treating a summary and a reply as one thing (0.6.113 / mobile 0.1.69)

Summarizing a message and answering it sat under one box as two buttons, which
said they were two settings of one action. They are not: one takes a click and
nothing else, the other takes a line of instruction and the voice it is written
in. Each is now its own section — its name, its action, its status and its own
editable result with a Copy — so a summary stays put while a reply is drafted
under it, and *Writing voice* sits inside the reply, which is the only thing it
changes. The screen no longer names the model or the provider that wrote either.

Studying sent mail also stopped offering the wrong repair. Google refuses in
three ways and they are now told apart: reading too fast, which holds its place
and says to resume in a minute; a Gmail API never switched on in the Cloud
project, which says so and passes on Google's own sentence with the project in
it; and a grant that will not read mail, which the Worker records against the
connection so the panel offers **Approve reading mail** instead of a *Resume*
that would fail the same way. A single 401 is none of them — one stale access
token is worth one fresh one and one retry.

The connection itself turned out to be intact: a live page of sent mail read
without complaint after the change, so the refusal on screen had been a passing
one wearing a permission's clothes.

Validation: 349 extension, 33 mobile and 88 API tests pass, including the three
refusals told apart at the Worker, the retry after a stale token, and the repair
replacing Resume in the panel. The synthetic states — a summary, a draft, both
at once, and a refused study — were driven at 380px and 280px with no horizontal
overflow. Archive: `release/erics-sidebar-0.6.192.zip`.

## Clothing sizes, said rather than filled in (0.6.115 / mobile 0.1.70)

A new tool answers one question: what size am I here. `{brand, item, size, fit}`
is the whole record, and it holds both halves of the question, because they are
the same fact at different removes — "Lululemon · ABC joggers · M" and "Waist ·
33 in" differ only in whether a brand decided the number. An empty brand is
meaningful rather than missing: that record is a measurement, and it is filed
under **General**, which is shown first because it is the answer that holds
wherever the owner is standing. Brands follow alphabetically, matched by which
brand they are rather than by how the name was typed, so a note captured as
"lululemon" joins Lululemon instead of starting a second list beside it.

`fit` is the one optional field and it earns its place: a bare `M` is unusable a
year later without "runs slim through the thigh". Nothing else is a field — no
date, no category, no size system — and nothing converts between size systems or
compares one brand to another. A saved size is what the label said.

Quick add reads a size out of a typed line, which is the way in that matches the
subject: a size is usually said — *"Lululemon joggers are a medium"* — and the
form below the list is what that falls back to. The note goes where it belongs,
so the same field still files a gift idea or a reminder.

The tool is in the panel and on the phone like the rest, offline through the
same store, and its records are encrypted in D1 by the generic record route over
the new `size_records` table.

Validation: 355 extension, 33 mobile and 89 API tests pass, including the
grouping, the delete confirmation, an edit saving over the record it came from,
and a said size landing in sizes rather than in whichever tool was open. The
synthetic states — populated, whole-feature empty, filtered empty, disconnected —
were driven at 380px and 280px with no horizontal overflow, the panel mounted the
tool from the Tools menu, and the phone at 390×844 showed the same list and
accepted a said size from the home screen. Archive:
`release/erics-sidebar-0.6.115.zip`.

## A control never sits against the edge of the panel it is in (0.6.116)

*Resume* in **Writing voice** touched the bottom border of its panel, which
reads as clipped. The floor under it had been given to whichever child came
last, and in a panel whose voice editor is hidden that is nothing visible at
all. The space now belongs to the open panel itself, so every disclosure in the
extension keeps a floor — except the ones whose last child already carries its
own, a form stack and a list of rows, and the ones that are not boxes at all,
the Tools menu's branch and a draft card's reasoning.

Validation: 355 extension tests pass. The email screen's voice panel was driven
at 380px in its refused, stopped and learned states with the same 15px under the
last visible thing in it; the draft tiers, the Tools menu and the gift forms
were checked for the spacing they already had. Archive:
`release/erics-sidebar-0.6.116.zip`.

## Reading an account page gives back the accounts (0.6.117 / mobile 0.1.71)

Finance read the page in front of the owner by copying all of it into the intake
box and then asking, in a second press, for that copy to be read. On a Schwab
summary that copy was four thousand characters of index quotes, a
generative-AI explainer, nine article links and three screens of disclosure
around three balances — and the owner's own accounts were the part hardest to
find in it. Now one press does the whole errand, and what comes back is the
accounts.

**The snapshot is narrowed before it is sent.** `finance-page-read.js` keeps the
lines that state a figure, the short line above one that names it, and the lines
that say which account or which date a figure belongs to. Legal furniture, chart
axis labels and market data are left behind — a bare index quote is recognized
by the index named in the lines above it — and the Schwab summary above comes
down from 4,388 characters to 442, every one of them an account, a number or a
date. A page whose balances this filter cannot see is sent whole rather than
sent gutted.

**A row that already said it is not said again.** Where the accounts are laid
out in a table, the rows carry each one with its label and its columns beside
it, and the page then prints every one of those figures a second time as a bare
line in the text around them. A wealth manager's dashboard sets three money
columns against every account — what it holds, the cash inside it, and the
day's move — so twenty-eight accounts reached the reading as eighty-four
figures, each under a repeat of the account's name and none of them saying
which column it came from. A bare figure a kept row already states is dropped,
and so is one printed directly above its own percentage, which is a move rather
than money the owner has.

**One press, one errand.** Reading the open page no longer fills the intake box
with a transcript to be read again: the page is open beside the panel, where the
owner can see it better than any copy of it, and the drafts are the readout
worth looking at. Every page read is sent as a live reading now, and the
instructions were tightened to match what was asked for: one update per account
the page names, and not the portfolio-wide total at the top of it, the day's
change, a market quote, or a figure out of whatever the site is promoting.

**The action beside a signed-in site says what it will do.** *Store account
snapshots* sat as a bare button on a rule with nothing under it. It is now a
group of its own — the site's name, one sentence saying the accounts on the page
will be read and that nothing is saved until the figures have been checked, and
one action named for the site: **Read my Schwab accounts**. What it gives back
is the confirmation it always should have been tied to, one row per account,
with **Edit** before **Save**. While a recognized site is beside
the panel it is the one place the page is read from; the general action steps
aside, because two buttons for one errand is the confusion. The row under the
header offers it by the same name.

**The AI connection picker is gone.** Connections are managed in Settings, and
Finance now uses whichever saved connection can answer — the same rule quick add
has always followed. The screen says something only when there is no connection
at all.

Validation: 350 of 351 extension, 33 mobile and 88 API tests pass; the one
failure is `cupsfilter`, a macOS-only tool absent from this Linux container, and
is unrelated to this change. New coverage: a dashboard narrowed to its accounts
with the index quotes, marketing and axis labels dropped, a page whose figures
the filter cannot see sent whole, the open page going straight to drafts as a
live reading with no connection chosen first, and the new refusals in the live
prompt. The panel was reviewed at 380px and 280px in the passkey-gate harness —
which now also shows the panel beside an ordinary page, the state where the
general action appears — through the reading, Edit and Save. A build in a
checkout without `vendor/`, which is not in Git, failed outright in both apps
despite the comment saying it would carry on; both builds now do what that
comment promised. Not verified against a live signed-in Schwab session.

## The wallet counts your miles and reads them off the page (0.6.118 / mobile 0.1.72)

A points balance was a line you typed and then forgot to retype. Two things
change that. The wallet now opens with what its balances come to — one figure
per unit, miles and points counted separately because they are not the same
thing — and beside a program's own page it offers to read the balance instead
of asking you to copy it.

**Totals, from the entries already there.** `balance-data.js` reads the figure
and the unit back out of an entry's own value, so "82,431 miles" is miles and
"82,431" under MileagePlus is miles too, and every balance saved before today
counts without being touched. No field was added and no stored record changed
shape. A balance whose value states no number — "Globalist status" — is counted
in neither line rather than read as zero, and the note under the totals says how
many balances have gone a month without an update, because a total is only as
current as its oldest figure.

**One press beside the program's page.** `loyalty-sites.js` recognizes the
airlines, hotel groups and issuer currencies — MileagePlus, Bonvoy, Membership
Rewards, twenty-five in all — by one URL comparison and nothing else. On one of
their pages Rewards shows the program's name and a single action: it takes one
text snapshot of the page you are already looking at, sends it to
`/v1/ai-connections/:id/balance-intake`, and lists what came back. Nothing is
saved by reading. A balance for a program already in the wallet says so —
*Updates MileagePlus* — and saving it keeps everything else about that entry.
The reading never signs in, never navigates, never opens a tab, and nothing of
the wallet is sent with the page. Elite-qualifying points are not a balance and
are left in the note beside one. Which saved connection does the work is not a
question the owner is asked.

Validation: 373 extension tests, 33 mobile tests and 93 API tests pass. The panel was driven at
380px and at 280px in each of its states through
`tests/balances-preview.html` — beside a program page before a reading and
after one, on a page whose balance could not be found, and on an ordinary page
and a full tab, where no panel appears at all. Archive:
`release/erics-sidebar-0.6.118.zip`.

## Finance follows you to the bank, and says nothing until you ask (0.6.118 / mobile 0.1.72)

The sidebar knew four account sites, and only while you were signed in to one.
`FINANCE_SITES` in `account-sites.js` now recognizes about thirty institutions by
host — those four plus UBS, Fidelity, Vanguard, Merrill, the big banks, the card
issuers, the retirement and private-holding sites a figure actually comes from —
and recognizing one costs a single URL comparison, so every tab can be asked.
Land on any of them and the panel is already Finance, beside the page the
figures would come off. `ACCOUNT_SITES` is now derived from that registry: the
five whose signed-in pages have been checked against their log-on and public
pages, which is the only work that separates the two groups. UBS joined them on
2026-09-20: Online Services splits one host down its first path segment, so
`/wma/` is the whole of the application and `/cauth/` is the log-on form, the
page a refused deep link is sent to, and every public page on it.

**Whose a UBS account is never rests on the reading.** UBS prints the title over
a group and only a number on each account ("Y1 12345"). So each account
takes the title of the table row above it on the page
(`underHeadings`), and a number that cannot be placed is reported, not saved. The
numbers themselves are never written into this repository.

**Read K-1s** goes through the connected tax folder and reads what each form says
was paid in and paid out that year. `k1-files.js` fetches the files, `k1.js` reads
section L on the device and refuses a form whose lines do not come to its own
closing figure, and `k1-funds.js` files it only where the partnership and the
partner name one investment between them. Estimates are skipped. What could not
be placed or read is listed, and nothing is saved until Save.

**At UBS, Read goes and looks.** `ubs-walk.js` opens the balances page in a tab
of its own, then one holdings page for each trust listed there, and closes the
tab. `ubs-funds.js` files each private fund by name, under its trust, at the
"A/O" date UBS prints on it; everything that trades is one Liquid securities
figure; and the class totals UBS was filed under before go to zero the same day,
so a fund is not counted in its old lump as well. No model reads these pages.

It is look-only by construction. `ubs-page.js`, the one function run inside UBS,
takes no instructions and presses nothing, and `allowed` in the walk names the
only two kinds of address it may open. A page whose parts do not add up to
UBS's own total is refused rather than saved.

**Arriving that way answers no question.** Being on a bank's website is not the
same as asking what you are worth, and a net worth that appears because of which
tab is open is a net worth on whatever screen you happen to be sharing. So an
arrival the sidebar made on its own is **quiet**: the totals, the breakdown, the
value over time and the record list are not hidden but unbuilt — no balance is
anywhere in the page — and no passkey sheet is raised either, because visiting a
bank is not a request to open a protected section. `vault-gate.js` grew
`automatic(on)` for exactly that, and the lock screen's own **Unlock** is
untouched for anyone who does want in.

**What is ready is everything that puts a figure in.** The site's own reading
where the page can be read, the statement drop zone, **Read the accounts on the
open page**, and a record typed by hand. One action sits beside the title —
**Show everything you hold**, named for the section it opens, because "Show
position" named neither what it would show nor how much of it, and a position
here is one investment's capital account — and one press makes it the ledger it
always was. That press
is remembered for the sitting and forgotten when the section locks, so the next
institution's page does not cover everything up and ask again. Choosing Finance
from Tools is itself the asking and opens it whole; the row under the header now
offers any institution's page, **Store Schwab figures** where the page cannot be
read and **Read my Schwab accounts** where it can, and pressing it hands the
panel back to the tab, which is the quiet arrival.

Validation: 373 extension, 33 mobile and 89 API tests pass, and both apps build.
New coverage: the registry recognizing a marketing page, a log-on page and an
institution with no reader while refusing look-alike and unencrypted hosts, one
entry per institution and per host, the readable four still derived from it; the
quiet surface built with no figure anywhere in the page and every intake path
live, **Show everything you hold** revealing the ledger, and a second arrival not covering
it up again; and the gate raising no sheet for a section the sidebar opened on
its own, then asking once when the owner does. Reviewed at 380px and 280px in
the passkey-gate harness, which gained a quiet state with a readable site and
one without, and the reveal was driven in the browser at 280px with no
horizontal overflow. Mobile shares `finance.js` and the gate but has no tab
beside it, so the arrival there is the deliberate one it always was.

## Four things a status can say, and each one looks like itself (0.6.119 / mobile 0.1.74)

Every status line in the panel used to wear the same amber, whatever it had to
report. A sync conflict, a failed save, a reading in flight and a record saved
were one colour and one shape, so the colour said nothing and the sentence had
to carry all of it. Worse, work in progress was often just a sentence: *Reading
the accounts on the open page…* appeared once and then sat perfectly still,
which is indistinguishable from a screen that has stopped.

There are four things an operation can say, so there are four tones, and
`components/status.css` owns all of them:

- **alert** — something to decide or act on: changes waiting to sync, a
  connection to make, a low-confidence reading to check. Amber, `!` in a
  rounded square.
- **error** — what was asked for did not happen. Red, `×` in a circle.
- **progress** — work is running right now. Muted forest, and a spinner that
  turns for exactly as long as the work lasts. The only tone that moves.
- **success** — it worked. Green, `✓` in a circle.

A tone is never chosen for its colour. A controller says
`setStatus(node, text, 'error')` and the look follows, which is why amber can
mean alert everywhere: nothing else is allowed to wear it, and a status line
with no tone at all — *4 offers · read 2026-09-18* — goes back to the quiet
informational note it always should have been. Clearing the text clears the
tone, so a finished operation never keeps the colour of the last one, and a new
tone replaces the previous rather than stacking on it. No tone is carried by
colour alone: the marks differ in shape as well as glyph, an error or an alert
is announced assertively while progress and success wait for a pause, and
reduced motion holds the spinner still and pulses it instead.

`Spinner` and `ProgressBar` are the same rule for an indicator that belongs
beside the thing being worked on rather than in a status line; the bar runs
indeterminate until something knows a fraction to give it. The upload zone's
private `data-state` colours are gone — an upload's result is said in the same
four tones as everything else.

Validation: 382 extension, 33 mobile and 93 API tests pass, and both apps
build. New coverage in `tests/status-tones.test.js`: one tone at a time, an
emptied line losing its colour, an unknown tone throwing, the live region and
`aria-busy` following the tone, the indeterminate-to-measured bar, every tone
having a mark of its own, and a check that no feature writes a status line
directly. Reviewed in the browser at 380px and 280px through
`tests/status-tones-preview.html` and the passkey-gate and points-and-miles
harnesses, where a reading in flight now spins and its outcome lands green or
amber on the same line.

## A tone is for what just happened, not for what the screen already shows (0.6.120 / mobile 0.1.75)

The first cut of the tones made two mistakes at once, and the locked Finance
panel showed both: a filled amber block announcing **Locked**, above its own
**Unlock** button and the sentence explaining what sealed means. Locked is not
an alert — it is the state the reader is plainly looking at — and a filled
colour block is far too much weight for a status line, so a screen with a few
of them reads as though everything is urgent.

So the rule gained two halves it should have had from the start. **A tone
reports what just happened or what is happening now**; a standing condition —
locked, disconnected, offline, a capability waiting for a saved connection —
takes no tone at all and reads as quietly as a caption. And **weight follows
meaning**: the mark and the words carry the tone, on the page's own
background. Only an error keeps a surface and a rule of its own, because only
an error has to stop the reading. An untoned status line is now a line of
muted text rather than a bordered card.

Twelve standing conditions across the panel lost their amber, starting with
the passkey gate and the wallet's sealed numbers; a failed attempt and the
wait for the sheet still speak up, in red and with a spinner.

Validation: the extension suite passes apart from the finance data work in
flight beside this change, and the tones were re-reviewed at 380px through
`tests/status-tones-preview.html`, which grew a *no tone* group, and in the
wallet, where a reading spins and lands as a green check with no block behind
it.

## Keep the amount in each asset class, not a record per CD (0.6.121 / mobile 0.1.76)

Reading an E*TRADE page produced eight records. Three of them were individual
brokered CDs, each spelling out `WSTRN ALLIANCE PHOENIX AZ CD 4.05% 10/30/2026`
to hold a hundred dollars, beside three `Net Account Value` rows and a
`Potential Benefit Value` that is not a balance at all. Every one of those
records carried a type, an institution, an owner, a currency, a liquidity, an
ownership share, a rate, commitments, tags, notes and a JSON array of every
figure ever filed for it — so the ledger grew in sentences, and D1 is not free.

The question worth answering is how much is in stocks, in bonds and in cash, in
the Eric and Ariana Berry Estate and in the IRA.

**A stored figure is now four numbers.** `finance_marks` holds portfolio, an
asset-class code, the date as `20260919`, and the amount in whole cents, keyed
by the three that identify it and stored `WITHOUT ROWID`. The words live in two
registries in `finance-data.js` and are written once, not copied onto every
entry: `ASSET_CLASSES` and `REGISTRATIONS`. The three figures that replaced the
old ledger occupy about fourteen bytes each; the records they came from were
527 bytes apiece.

**A portfolio is where value is held**, and there are a handful. Its name is the
only text in the ledger and is encrypted at rest like every other stored value.
Eight accounts held in one estate are one portfolio — that consolidation is what
the shape is for, so a checking account is not its own portfolio and a taxable
account at an institution with no title of its own joins the one taxable
portfolio rather than starting a second. `ACCOUNT_TITLES` now overrides a title
by registration, because law does: an IRA is registered to one person and cannot
sit inside a joint estate.

**AI labels; the device adds up.** The reading returns one entry per figure the
page states, saying whether it is an account's own total, a holding inside one,
or a figure across several accounts — and `foldReadings` turns that into the few
numbers the ledger keeps. A total across accounts is left out. An account
stating two totals states one. Holdings replace an account total only when they
add up to it, so three CDs beside a $1.6M net account value no longer claim the
account holds $300: the total is kept whole as **Unclassified**, which counts in
full and whose name asks to be corrected. The panel says which of these it did.

**A line that names an account is kept for its own sake.** E*TRADE's IRA card
names the account in one column and prints its balance in another, with a
contribution banner, three rows of links and a table of holdings between the two
in reading order — so the name cannot reach the figure as the label above it,
however many links are skipped. A short line that names a kind of account and
states no figure is kept where it stands, which gives every figure under a card
the account it belongs to. The account's own name then settles its registration
when the reading left that blank: an IRA is one person's by law, and it must not
take a joint estate's titling for want of a field being filled in.

**The market being shut is not an index quote.** Both were caught by one
pattern, so "Market Closed Sep 18, 2026, 4:00 PM ET" — stamped across the foot
of every E*TRADE card — made the balances near it read as market data and threw
them away. An index name still vetoes the figures under it; a market-status line
is simply dropped and takes nothing with it.

**A stock plan's potential benefit is the account's, not a position in it.**
Read as a holding it was compared against the vested balance, could not
reconcile with it — being the other half of the same account — and $248,422 was
dropped. The wording says which it is, so the device says it.

**A card's own links are not the name of the account.** The snapshot keeps the
two lines above a figure as what names it. E*TRADE prints "Show number" between
an account's name and its balances, so those two lines were "Net Account Value"
and "Show number", the account's name never travelled with its balance, and the
reading had nothing saying which figure was the IRA — which is how a retirement
account, one person's by law, was folded into a joint taxable estate. The site's
own controls are skipped, five candidates are considered for the two places, and
a line that names a figure is never deduplicated: every card says "Net Account
Value" over its balance, and dropping the second left a number under an account
with nothing saying what kind of number it was.

**Positions no account claimed are counted alone and refused beside a balance.**
A statement listing only holdings is a list of positions. The same list beside an
account's stated balance is not — those are positions inside one of the accounts,
nothing says which, and counting them adds a figure the page already counted. A
broker's top-movers table arrives exactly that way, and a last price is no more a
holding's value than a day's gain is.

**A reading that found something says so by showing it.** The status under the
panel used to read "19 figures read, folded into 3" over the three figures it
had just drawn — the count of what was thrown away, dressed as news. It is empty
on a reading that found figures now, and keeps only what a reading cannot show:
that nothing was found, that the page was longer than the limit, or that
something in it could not be turned into a figure. The review states the date
once at the top and nothing else about itself, and the actions sit a clear gap
below the last amount rather than reading as one more row of it.

**A reading is read the way the ledger is:** a heading per holder, and under it
a line per asset class with its amount. It was a flat run of figures, each
carrying a line that named the portfolio again and listed the labels it had been
read off, so an IRA beside a taxable brokerage looked like two figures in one
place rather than two holders. Nothing explains itself in the panel now — the
figures are the review, and the status line under them already says how many
were read and how many were kept.

**Read in the order it is read back:** whose money it is, then what it is in.
Sorting by portfolio number put the figures in whatever order the portfolios
happened to be created in.

**Two balances that differ are two balances.** A page printing the same number
under two names — a current value and a net value — has stated one balance
twice, and the number is what says so. Deciding it by name instead, and keeping
whichever figure said "net" or "total", is how a $122,667 IRA listed beside a
$1.6M brokerage disappeared. A figure that names no account joins the one group
of unnamed figures rather than starting an account per label, so a total and the
holdings under it are still compared, and the balances inside it are told apart
by what they state.

**One name is not one account.** A reading that names the institution rather
than the account — "E*TRADE" against the brokerage and the IRA both — used to
lose the smaller balance to the rule that an account states one balance. Before
that rule runs, a group is separated into the accounts it actually holds, on the
two things a page says that are never true of one account: a registration one
figure states and another does not share, and a different account number. A
figure equal to the rest added up is the institution's own total over them and
is left out, but only where the parts can be told apart — where nothing
separates them, the covering figure is still the one kept, because guessing that
two figures are two accounts would count a balance twice. A separated group
drops its holdings: nothing is left saying which account a position sits in.

**Liquid against illiquid is the question the classes answer together.** Every
asset class names its group, and the Breakdown leads with the two of them: cash,
crypto, vested stock and marketable securities are liquid;
fund investments, real estate, other and unvested stock are not.

**A reading does not split marketable securities.** Stocks and bonds both file
as Liquid securities, because the question the ledger asks is how much could be
sold this week and an equity sleeve answers it the same way the municipal ladder
beside it does. A trust holding both read back as two numbers that had to be
added to answer the one question the line is there for. Both classes remain for
a figure entered by hand; it is the reading that stopped splitting them.

**Everything held through a fund is one class.** It was three — private equity,
venture capital, hedge funds — and the split asked a question the owner does not
ask, while costing a decision on every figure that arrived. `Fund investments`
keeps code 4, because every figure already stored under it was private equity,
which is a fund investment: the name widens and nothing already written becomes
untrue. Codes 5 and 6 are retired rather than reused, and still resolve to the
merged class, so a figure written before the merge reads as what it always was
instead of as "Class 5". Only Unclassified belongs to neither, because value nobody has
placed cannot be called either one — that is the whole of what the name means, and the
review row now says so in four words rather than leaving it to be guessed.

**Reading a reading twice must not change it.** The Worker reads the model's
JSON into figures on its way through, and the device reads the response again.
A class arrives as an id the first time and as a code the second, and taking
only the id turned every class the model had placed back into Unclassified —
which is why a page of stocks, cash and a stock plan arrived as one Unclassified
total, and why the only classes that ever reached the ledger were the ones the
device filled in afterwards. Both forms are accepted now.

**Only a stock plan states a current value and a potential one side by side**,
and E*TRADE calls the vested half "Current Account Value" — a name with nothing
in it about vesting — so the account settles the class rather than the reading.
What has vested is marketable stock that could be sold this week, so it is
Liquid securities like any other; only the schedule beside it needs a class of
its own. Code 11 was a Vested stock class for part of a day and is retired
rather than reused.

**A securities total is not unplaced value.** A brokerage, IRA or 401(k) total
that the page never split is marketable securities whether or not it says so, so
it is filed as **Liquid securities** rather than Unclassified. Unclassified is
left for a figure whose kind of account is genuinely unstated. A stock plan is
the one account holding two different things at once, and both count: what the
page calls a current or vested value is marketable stock and joins **Liquid
securities**, and what it calls a potential, projected or unvested benefit is
**Unvested stock**. Figures saved before this stay Unclassified; nothing
rewrites a figure already filed.

**Coin is its own class.** It used to be Other, which is where a car and a
piece of furniture go, so the one thing worth knowing about it — how much of the
pile is in coin — was the thing the ledger could not say. **Crypto** is liquid:
it sells in a day like a listed share, and neither a coin nor cash is a security
but both answer what the heading asks. A page read at Coinbase or Kraken files
its figures there when the page does not place them itself, and the reading is
told what belongs in the class. Figures already saved under Other stay where
they are, and the migration from the old record-per-account ledger still files a
legacy crypto account under Other: it is re-runnable only while it writes the
same portfolio, class and date twice, and moving one would count the coin again
beside the row already there.

**A change is not a value.** A day's gain, a return, a cost basis and an
unrealized figure are printed in the same column shape as a balance, and the
reading is told to leave them out. It does not always: a top-movers table states
gains and last prices and no market value at all. Those never reconciled with an
account total, so nothing was ever counted wrongly — but an account whose only
figure came back as "Day's Gain" would have been filed at $7,036 against a $1.6M
balance, so the fold refuses a figure that names itself a change and says how
many it left out.

Unclassified is an ordinary class that sums like any other. Letting a split
supersede it would have quietly dropped a brokerage total out of a portfolio
that also held a checking balance.

`/v1/finance/backfill` retrofits the old table — every dated figure, not only
the newest; an ownership share applied once on the way across — and previews
until `--confirm`. Gone with the account record: institution, liquidity,
ownership share, rate, commitments, tags, notes, and the account number sealed
with the passkey, since there is no account entity left to hang one on. Finance
is still passkey-gated. Reviewed at 380px and 280px in the passkey-gate harness,
where a liability now states its own sign.

## A fund is not a line in the private equity total (0.6.125 / mobile 0.1.79)

Four numbers per figure is right for a brokerage account and wrong for one kind
of holding. A direct investment in a fund, a company or an SPV is a named thing
with a history of its own: what was committed, how much of that has been called,
how much has come back, and what the last capital account statement says it is
worth. Those four travel together or they say nothing — a value with no called
capital beside it cannot tell you whether it is a win — and none of them
survives being folded into a private equity total. Commitments were one of the
things the previous release gave up; they come back here as a position's own
rows rather than as fields on every account that never had one.

**A position is two rows.** `finance_holdings` is the investment: the portfolio
that holds it, its name, the kind of vehicle it is, the kind its paperwork
claims it is, and the asset class its value counts under. `VEHICLES` names the
four kinds — **Direct Fund Investment**, **Direct Equity Investment**, **SPV
Investment**, **SAFE or Convertible Note**. `finance_capital` is one statement: the ending capital account
value, contributions to date, distributions to date, the commitment, and the
date they were struck — four integers in cents, keyed by investment and date,
so re-filing a quarter replaces its own row exactly as a figure does. Its
revision is its own content, so no revision column is stored.

**What a document calls itself is kept apart from what the ledger files it as**,
because the two disagree. A vehicle sold as a fund is frequently a
single-company SPV in a fund's paperwork, so `vehicle` is the settled answer and
`stated` is the claim. A position whose two differ says so on its own line, and
saving a statement never reclassifies the investment: which one is true is the
owner's call.

**Reading a capital account statement is the same errand as reading anything
else.** Drop the file without saying what it is; the reading fills `capital`
instead of `readings` and `foldCapital` does the arithmetic on the device. The
model is told to report each figure under the heading the statement prints it
under and never to add a period figure to a cumulative one, derive unfunded
commitment, or compute a multiple. Cumulative figures are what is stored, so the
newest row answers on its own; a statement showing only the period's movement is
added to the last filed figure here, and the review row says that it was.

**A statement is tied to its investment by the name it prints, and to its
portfolio by the partner it is addressed to** — exact name first, then only if
it is the single candidate that fits. "Berry" is inside the Berry Family Trust,
the Berry 2020 Descendants' Irrevocable Trust, Eric Berry and the Eric and
Ariana Berry Estate; anything short of a unique answer proposes instead and says
so on the row, because a capital account filed into the wrong trust is invisible
from then on while a duplicate in the review is not.

Positions count in their portfolio and asset class on the same step function as
every other figure, so the totals, breakdowns, value over time and stale check
needed no second set of any of it. **Unfunded** sits beside the totals when
there is any — it is not a liability, nobody can demand all of it today — and
Committed, Funded, Returned, Unfunded and Value sit under **Private
investments** in the breakdown. Only the parts that have happened are shown: a
direct purchase has no commitment, and an investment signed last week has none
of it. **Private investment** is its own form under **Enter by hand** because it is its
own job, and an investment with no
statement behind it is a whole record — that is how a
commitment signed this morning is registered, counting as nothing until a figure
says otherwise.

Reviewed at 380px and 280px in the passkey-gate harness, which now carries a
trust holding a fund, an SPV whose paperwork disagrees with it, and an
investment with no statement yet. An amount no longer breaks across lines, and a
record row carries more than one note without the last reading as the next
record's first. Archive: `release/erics-sidebar-0.6.192.zip`.

## Read the statement the bank actually sent (0.6.126 / mobile 0.1.80)

A Chase statement dropped into **Subscriptions** came back as "This PDF has no
text layer — it is probably a scan", in green, on a file that is nothing but
text. Two things were wrong and both are fixed.

The file was not a scan. Banks lock a statement with an owner password and an
empty user password — anyone may open it, nobody may copy from it — and every
stream in it is encrypted. `pdf-crypt.js` is the standard security handler for
exactly that case: RC4 and AES-128, the empty user password only, checked
against the file's own `/U` rather than assumed. A PDF that genuinely wants a
password says so, and is not guessed at.

Underneath, the extractor is no longer a scan for text operators. It follows
the page tree, draws each page's content, steps into the form XObjects the text
is actually inside — inheriting the page's fonts, which is where a statement's
date column lives — decodes subset fonts through their own ToUnicode tables,
and puts the runs back into rows by where they were painted. A transaction
arrives as `08/18  PELOTON CREDIT $10/MONTH  -10.00`, not as three separate
lines or as nothing at all. Object streams are unpacked, so modern producers
read too, and inline images no longer derail the parse.

The green was the second bug. A file that did not read is an error, a file that
half read is an alert, and only a file that read is a success: a reader now
returns its own tone with its message, and Subscriptions throws when nothing
readable came out rather than reporting the failure as a result.

**The AI connection picker is gone from the whole app.** Subscriptions, Best
card, the rewards wallet's card lookup and Restaurants — on the phone as well as
the sidebar — no longer ask which saved connection should do the work. A new
`ai-connection.js` picks one that can answer, filtered by provider where a
feature needs a particular one, and says something only when there is none.
Connections are still set up once in Settings. The intake lost its explanatory
paragraph with it: the heading, the fields and the live status say what is
happening.

Reviewed at 380px and 280px in a new `tests/subscriptions-preview.html`, which
carries the intake with a connection and without one, a wallet of saved
services, and what a dropped file leaves behind: read, half read, and not read
at all. The phone's own shell was not driven for this; the view is the shared
component reviewed in the sidebar harness, and the mobile suite covers the
capability. Archive: `release/erics-sidebar-0.6.192.zip`.

## A statement carrying more of a name than the portfolio is somebody else (0.6.127 / mobile 0.1.81)

Reviewing the ledger at sidebar width caught a capital account statement
addressed to *Maisie Synthetic Berry 2021 Irrevocable Trust* matching a
portfolio called *Synthetic Berry* — a child's trust filed into an IRA, and the
one mistake in this feature nobody would ever see afterwards. The names shared a
stem and "Synthetic Berry" was the only portfolio that fitted, so the
only-candidate rule accepted it.

Containment now runs one way. A name on a statement may be a **shorter** form of
what the ledger calls the same thing — "Berry Family Trust" against "The Berry
Family Trust u/a 2019" — and never a longer one, because a holder carrying more
identity than the portfolio name is a different party however much of the name
they share. The same asymmetry does the same work for the fund: a statement for
"Acme Fund III" no longer lands on a holding called "Acme Fund", while a
statement for "Acme Fund" may land on "Acme Fund III, L.P." if that is the one
candidate. Anything short of that proposes instead and says so on the row.

A first statement showing only the period's contributions now says nothing was
filed before it rather than reporting that the figure was added to nothing.
Archive: `release/erics-sidebar-0.6.192.zip`.

## Report a saved statement where it was reviewed (0.6.128 / mobile 0.1.82)

A capital account read off the open page is reviewed in the page's own block,
but saving it reported into the intake block below — a confirmation under a
heading about something else, which is the alternating scope the Finance layout
exists to stop. The save now reports where its review is. Archive:
`release/erics-sidebar-0.6.128.zip`.

## A size list you can read down (0.6.132 / mobile 0.1.86)

Clothing sizes read upside down: the garment heading was a small grey label and
every size under it was heavier and darker than the heading that filed it, so a
list of answers had no question over it. The heading now carries the rows' own
size and ink, uppercase and ruled across the run, and a row is set in two
columns — who says so on the left, the size itself down the right, where an eye
running the list finds every answer in the same place.

Edit and Delete left the row beneath each size. A word-wide row of actions under
every record doubled the list's length and made **Delete** the loudest thing on
the screen. They are now the row's own, at the end of its line, as quiet glyphs
that appear when the row is hovered or reached by keyboard and stay put where
there is no pointer to hover with. Each is labelled with the size it would act
on — "Edit Banana Republic · M" — so a screen reader hears the record rather
than one word repeated twelve times, and the delete question names the row as
the list reads it instead of the word it happens to be stored under.

Knitwear left the shirts. The same shop cuts a sweater to a different size, and
a list that answers "what am I in a shirt here" with a jumper's number is worse
than no answer, so sweaters, hoodies, fleeces and cardigans head a run of their
own.

A said size keeps an unfamiliar brand. "Isaia shirt is M" was saving as a plain
shirt, the maker dropped on the way in — which loses exactly the sizes worth
writing down, since the brands worth recording are the ones whose sizing is not
obvious. The reading is now told that a name in front of a garment is a brand
whether or not it recognises the shop, and that an empty brand means the note
named no maker at all.

Validation: 401 extension and 33 mobile tests pass. The synthetic size list was
reviewed in the sidebar harness at 820px, 380px and the 280px minimum, and in
the unlocked mobile shell at 390px, covering the populated list with a long fit
note and a wrapped name, hover and keyboard reveal of the row actions, the
delete question and its two answers, and the connected-empty and not-connected
states. Native iPhone and installed Chrome behavior were not directly tested.
Archive: `release/erics-sidebar-0.6.192.zip`.

## The returns and the estimates, and a document that arrives locked (0.6.143 / mobile 0.1.97)

Taxes filed what arrived. What the household files and pays had nowhere to go:
five returns a year, four instalments each to two governments, and the receipts
proving they were paid. A **Filed return**, an **Estimated payment** and a
**Proof of payment** are now named from their own facts rather than from an
issuer they do not have — who filed it, which government, which quarter:
`Estimated payment - Q3 Federal - Berry 2020 Irrevocable Family Trust.pdf`.

Every document now names a taxpayer: Eric & Ariana Berry, or one of the four
trusts. From tax year 2026 that is the subfolder inside the year it lands in, so
five entities' documents no longer pile into one folder. 2025 and earlier stay
exactly as they are, and a subfolder made by hand is filed into rather than
duplicated. The reading proposes the taxpayer, the government and the quarter
along with the form and the year, and every one of them is a field to correct.

A locked document is now filed unlocked. Tax documents often arrive encrypted,
and a return that needs a password is a file that opens to a prompt nobody
remembers the answer to five years from now. The lock is read on the device: one
that only forbids editing — a bank's — opens unasked, and one that genuinely
needs a password asks for it, uses it here and saves it nowhere. An unlocked
copy is then written on the device, read back to prove it is still the same
document, and that copy is what reaches Drive. RC4, AES-128 and AES-256 are all
opened, by either the user or the owner password; when there is no password to
be had, **File it locked** files the document as it arrived and says so.

**Already filed** is a run of one-line rows. The date and the size sat under
every name, doubling the length of a list read to answer one question — is this
one already in there? — and a year's documents now sit under the taxpayer they
belong to.

Fixed along the way: a reading the model was not sure of threw instead of
warning, because the tool was asking for a status colour that no longer exists.

Validation: 430 extension, 108 Worker and 33 mobile tests pass, including locked PDFs built
at RC4 and AES-256 and unlocked end to end, and the unlocked copy opening in
Apple's own PDF engine. The synthetic Taxes states were reviewed in the sidebar
harness at 380px and the 280px minimum: a return named from its taxpayer and
government, a locked document before and after its password, and a year divided
by taxpayer. Native iPhone and installed Chrome behavior were not directly
tested. Archive: `release/erics-sidebar-0.6.192.zip`.

## An update is not the end of a session (0.6.146 / mobile 0.1.101)

Updating the extension, or pressing **Reload** on it, asked for the passkey
again. Nothing about the session had ended: `chrome.storage.session` is memory
the extension holds, so Chrome empties it whenever the extension is unloaded,
and the unlocked vault went with it.

The unlock is now kept a second time, where a reload cannot reach it and where
nobody can read it: sealed with a key that is generated non-extractable and left
in IndexedDB, with the sealed record in local storage beside it. The extension
can seal and open with that key and no code can read it back out, so neither
half opens anything on its own. A reloaded extension unseals what it had and
carries on inside the window it was already in.

Nothing about that window changed. The carried record holds the same stamp as
every other copy, so it expires on the one idle hour, **Lock now** clears it, and
a browser that has just started throws it away along with its sealing key and
asks for the passkey. The phone is unaffected — it already carries its unlock
across the one reload it has.

Validation: 431 extension and 33 mobile tests pass, including a reloaded
extension adopting the carried unlock and expiring on the original window, a
lock in one page closing the others afterwards, and the carried record holding
no readable key. The sealing and unsealing were also run against a real browser's
IndexedDB and WebCrypto, confirming that two pages sealing at once agree on one
key and that the key refuses to be exported. Reloading the installed extension
in the owner's own Chrome was not directly tested. Archive:
`release/erics-sidebar-0.6.146.zip`, which carries the two releases committed
alongside this one.

## A taxpayer's year, divided by what a document is for (0.6.151 / mobile 0.1.105)

A taxpayer's 2026 folder was a single pile again as soon as it filled: a return,
four instalments, their receipts and every K-1 behind them, all side by side.
From 2026 each taxpayer's year now divides once more, into **Filings** for what
went to a tax authority, **Payments** for the instalments and the receipts
proving they were paid, and **Supporting Documents** for everything that
arrived:

```
2026 / Berry EA 2024 Family Trust / Filings / Return - Federal - Berry EA 2024 Family Trust.pdf
```

The document type settles which of the three it is, so choosing the type answers
it. It stays a field — *Filed under* — because the cases the type cannot settle
are real ones: an extension request, a notice, anything filed as "Other
document". It decides where a document lands and never what it is called, and
2025 and earlier are untouched.

**Already filed** nests to match, each taxpayer's rows gathered under what they
are for. Reading a year is now its folder and one request per level below it,
whatever it holds, because each level asks Drive for all of its parents at once
instead of one folder at a time — a year with five taxpayers costs four
requests rather than twenty.

*Tax authority* is what the Federal-or-New-York field is called now. Beside
*Filed under* it had been *Filed with*, and two labels that near each other are
one label read twice.

Validation: 452 extension, 120 Worker and 33 mobile tests pass. The synthetic Taxes states
were reviewed in the sidebar harness at 380px and the 280px minimum: a return
with its taxpayer, category and authority answered and the whole path shown
before it moves, and a year divided twice. Native iPhone and installed Chrome
behavior were not directly tested. Archive:
`release/erics-sidebar-0.6.151.zip`.

## Whose birthday it is, before anybody opens a tool (0.6.154 / mobile 0.1.108)

The home screen both hosts open on used to say only *Ready when you are.* It now
leads with the birthdays inside the next fortnight, read from the reminders
already saved on the device.

**Today is set apart from the rest**, because it is the only day anything can be
done about it: its own sage block with a forest edge, above the run that follows.
That run says how long there is and which day it lands on — *In 4 days · Thu,
Sep 24* — because a week out there are two Thursdays. Where somebody recorded the
year, the row says the age; a birthday with no year still has none.

The window is a fixed fourteen days rather than each record's own notice, which
is what Needs attention reads. A passport renewal wants ninety days of warning,
and a birthday given ninety would sit on the home screen for three months.
Anniversaries are left out. A run with nobody in it is hidden rather than headed,
so a quiet fortnight leaves the home screen exactly as it was.

**It reads and writes nothing** — no action, no status line, no error. A device
that cannot reach the records shows the home screen it always showed, and
Reminders is where a connection problem is said out loud. The records are the
device's own copies, so a phone with no signal still knows whose day it is. On
the phone the birthdays sit above quick add, and a note typed there that turns
out to be a birthday appears in them without leaving the screen.

New coverage: the fortnight split today from what is coming and taking only
birthdays; a birthday queued for deletion left ungreeted; an empty run hidden
rather than headed; no connection and no records leaving the screen untouched;
and a refresh picking up a birthday written after the screen was built. Reviewed
in the new `/tests/home-preview.html` harness at 380px and the 280px minimum —
one today with three behind it, two today and nothing after, nobody today,
nothing at all, and not connected — and on the mobile home screen at 375px.
Native iPhone and installed Chrome behavior were not directly tested. Archive:
`release/erics-sidebar-0.6.154.zip`.

## Coinbase reads like any other account page (0.6.161 / mobile 0.1.114)

Coinbase was recognized but never readable: standing on it, Finance offered
**Read the accounts on this page** — the offer any page gets — so the reading
went out with no institution behind it and no idea what kind of money it was
looking at. It is now the fifth site the snapshot can be read from, on the same
terms as E*TRADE, Chase, Morgan Stanley and Schwab: signed in, the block is
headed **Coinbase**, one press reads the balances on screen, and what the page
does not classify is filed as **Crypto** rather than left unplaced.

The sign-in lives on a host of its own. Asking for `www.coinbase.com/home` with
no session lands on `login.coinbase.com/signin`, so reading names the www host
alone. That split matters more here than elsewhere: the form asks for an email
first and shows no password field until the step after it, so the one signal
that settles every other site — a password field on screen — would not fire on
Coinbase's log-on page at all. Leaving the log-on host out is what answers it
instead. The marketing site shares the application's host, so the application is
named by its own areas rather than by a prefix: `/home`, `/assets`,
`/accounts`, `/portfolio`, `/transactions`, `/statements`, `/settings`,
`/notifications`, `/advanced-trade`. Everything else there — `/explore`,
`/price/…`, `/learn`, the product pages — is public, has no balance on it, and
stays recognized without being read.

**A move printed under a total is not a balance.** Coinbase sets
"↘ $185.01 (1.17%) 24H" directly beneath the portfolio value, and the arrow and
the colour that say it is a change are exactly what `innerText` throws away.
Read as a figure it is $185 of somebody's money. A line that is only an amount,
a percentage in brackets and the window it was measured over is now dropped
whichever way it points — including a broker's own "-$7,036.71 (-0.42%)", which
says the same thing under a label the reading was already told to ignore.
Dropping the figure leaves its caption behind, so a caption naming a change no
longer stands in as the name of the next balance down the page: "Day's Gain"
was one line above the IRA's value.

Which forced a second rule out into the open. The two places a figure's name can
come from were being asked the same question, and they are not the same
question. The nearest line says what the figure *is* — "Net Account Value" is
printed over every card on a broker page — so it travels with each one and is
dropped only when it is already the line directly above. The line above that
says *who holds it*, and a holder repeated down the accounts grouped under it is
one heading said four times, so that place keeps the wider test. Counting a
fixed number of lines back instead made the answer depend on how much sat
between two balances: dropping one card's change line was enough to lose the
second account's "Net Account Value".

The order ticket beside the balances is furniture like any other: Quick buy,
Max, Convert and Review order each sat directly above a figure, where the reader
looks for the name of the account it belongs to.

New coverage: the pages Coinbase is read on and the public ones it is not; its
log-on host refused while staying a recognized Coinbase page; a home page read
down to the two balances with the move and the order ticket left out; a change's
caption not becoming the next balance's label; and an end-to-end read filing an
exchange's total as Crypto under its own name. Detection was checked against the
real signed-out `www.coinbase.com/home`, which is what named the log-on host;
neither the path list nor the page filter has been run against a signed-in
Coinbase session. Archive: `release/erics-sidebar-0.6.192.zip`.

## A watchlist is a list of prices, not a list of holdings (0.6.162 / mobile 0.1.115)

Read at Coinbase, the ledger came back holding $18,161 of coin against a page
saying $15,584.96. The cash was right to the cent; the crypto had something
else added to it. What the page prints under the two balances is a watchlist —
ten coins, each with a name, a ticker, a price and a move — and it is printed in
exactly the shape the owner's own money is printed in. The one line that tells
the two apart is the heading over them, and a heading states no figure, so it
was the first thing the page filter threw away. What reached the reading was a
run of coin names with money under them, which is indistinguishable from a list
of holdings — and a price is read as an amount of money held.

A market list is now recognized and dropped where it is read, before anything
leaves the browser. A heading naming one — **Watchlist**, **Trending**, **Top
movers**, **Top gainers**, **Most traded**, **Prices**, **News** — opens a run,
and the run ends where the page hands itself back to the owner: a line naming
what is held or what it comes to, a line naming or dating an account, or the
furniture a card stamps under its own table, such as the market's hours or a
link to the full portfolio. A run that only a heading could close would carry on
past a broker's movers table and take the account's balance below it with it,
which is how E*TRADE prints one. The names inside a run go with the figures: a
coin's name is no more the label of the next balance than its price is a
balance.

**A line that is only a percentage is not a figure.** "+1.42%" carries two
decimals, which is the same shape as $1.42, so every coin's 24-hour move arrived
as an amount of money under the coin's name. Those are dropped now wherever they
appear, market list or not.

Both of these are the device's own reading of the page: the figures never reach
a model, so nothing depends on a model recognizing a watchlist for what it is.
The last price in a broker's Top Movers table goes the same way, which the
ledger had been defending against downstream.

New coverage: a watchlist's prices, names and moves kept out of a reading that
still carries the balances above them; a movers table dropped while the account
printed under it keeps its name, its label and its balance; and a market word in
a site's navigation not swallowing the balances below it. Validation: 482
extension tests pass. The fix was proved against a reconstruction of the page in
the screenshot rather than a live signed-in session, which is not reachable from
here. Archive: `release/erics-sidebar-0.6.192.zip`.

## One password, eight holders, and none of them called Bank accounts (0.6.165 / mobile 0.1.118)

Chase is one sign-on over a whole family structure: a joint estate, four
irrevocable trusts, an LLC, two children's custodial accounts, and a company
that is not the owner's money at all. Read, it came back as three portfolios —
**Bank accounts**, **Credit cards**, **Investment accounts** — holding every one
of those added together. Nothing in that ledger belongs to anybody, and a trust
inside a joint estate is the mistake nobody sees once it is saved.

**A kind of account is not an account.** The heading a bank sorts its accounts
under is now taken off the front of the name it precedes, so "Investment
accounts · BERRY 2020 IRREV FAM TR (...5007)" stays one trust's account and
never names a portfolio. Where nothing but the heading names the figure, the
figure is every account under it added up: it is refused the way a dashboard's
headline total already was, and if the page states nothing else, the reading
says to open the list of accounts instead — that is the page carrying the names
and the last four digits the titling matches on.

**Two 2020 trusts, told apart.** `berry2020` matched the family trust and filed
it as the descendants' trust; neither fragment names a bare year now. The joint
accounts titled with both names written out are recognized as well, by fragments
long enough that a child's UTMA — titled to a parent as custodian — cannot be
carried into the parents' estate by the parent's name inside it.

**Money behind the password that is not counted.** A roster holder can be marked
`ignore`, and Bedford Bridge Capital is. Silence would not have left it out: an
account no title claims starts a portfolio of its own, so the way to leave
something out is to name it.

**Two figures that look like balances and are not.** A card's available credit,
which is the larger of the two and would have filed the whole limit as debt; and
the available balance a bank prints beside the present one, which is the same
money less what has not cleared and was being added to it. A card's balance is
filed as credit whatever class the reading gave it, because a debt read as cash
moves net worth by twice the figure.

**What the fold refused now reaches the screen.** Its notes were built and
thrown away — neither review rendered them — so the single line under the
figures says what was left out, which is the only evidence there is of a figure
that is not there.

New coverage: the whole Chase structure folded into one figure per class per
holder, with the two 2020 trusts apart and Bedford Bridge absent; a page that
states only its kinds filing nothing and saying where to go; a card's balance as
debt and its available credit refused; the roster's fragments pinned one account
title at a time; and Chase's two account tables read with every name and number
against its own figure. Validation: 488 extension, 33 mobile and 124 API tests
pass. The snapshot panel was reviewed against a synthetic reading of the same
structure at 380px and 280px, with no horizontal overflow. The fix was proved
against the account lists in the owner's screenshots rather than a live
signed-in session, which is not reachable from here.

## Two Amex cards, two currencies, and a button missing its bottom (0.6.166 / mobile 0.1.119)

An issuer is not one reward program. Hold an Amex Platinum and a Blue Cash and
the rewards page states two balances — 13,674 Membership Rewards points across
the points cards, and $125.49 of Reward Dollars the Blue Cash earns in money —
and the panel beside it named only the first, told the reading that everything
on the page was Membership Rewards counted in points, and had one place to put
whatever came back.

**A site answers with every currency printed on it.** `loyaltySitePrograms`
returns the programs sharing a host, the panel heads itself with all of them
("American Express Membership Rewards and Reward Dollars"), one press reads
them together, and the page offer names the issuer rather than promising one of
its programs.

**Cash back is kept as money.** `dollars` joins miles, points and Avios: a
figure a program keeps in money is stored as `$125.49`, totalled on a line of
its own — `$125.49 · cash back` — and never added to a points line. A program
the registry recognizes is counted in the currency the registry says it keeps,
so a reading that calls Reward Dollars points still stores money; 125 points
would have been a number that is wrong rather than one that is missing. The
reading is told, in the same words, that money is only ever a rewards balance
and never a statement balance, an amount due, or available credit.

**Neither balance can be saved over the other.** Matching on the provider alone
is what lets "Mileage Plus" land on the MileagePlus entry; it also let cash back
land on the points balance printed beside it. Where a reading finds more than
one figure for one provider, the program's own name decides or nothing does, and
what nothing decides is saved as a new balance. The directory offers an issuer's
second currency for the same reason: holding the provider answers for its
program only where the provider runs one.

**The last button of a section got its frame back.** The rule that strips the
separator under the last record in a run followed `:last-child` down to the last
button of the last action row and took its bottom border with it, so **Add a
reward** — the last control in the wallet — read as clipped. A control's border
is its own outline, not a rule between records, and is no longer stripped.

New coverage: a site answering with both Amex currencies; a reading that calls
reward dollars points stored as money and totalled apart from points; cash back
refusing to match the points entry while the points figure still updates it; the
directory still owing an issuer its second currency; and the API told both
currencies by name while a device that sends one is read the way it always was.
Validation: 492 extension, 33 mobile and 126 API tests pass. The panel and the
totals were reviewed against a synthetic reading of the Amex page at 420px and
280px with no horizontal overflow, and the button's restored border measured in
the rendered sidebar rather than judged by eye.

## A class line is a figure, not a document (0.6.167 / mobile 0.1.120)

In Net worth, a class inside a portfolio repeated its own date whenever it was
behind the rest of that portfolio. Cash read a day before the securities beside
it carried "2026-09-19" next to 54 cents — a qualification the reader cannot
act on, sitting in the widest part of the line. A marked balance is a figure,
not a document: its date is on the form that edits it and in the history behind
the row, both one click away.

The date still cascades where it says something. Once above the totals, for the
ledger as a whole. Under a portfolio, when that portfolio is behind the rest of
the ledger. And on a position or a property, where the date is the statement's
or the valuation's own rather than a fact about when somebody typed. The word
`liability` and a row still waiting to sync keep their place beside the figure.

Validation: 492 extension and 33 mobile tests pass, including a class line that
no longer repeats a date and a portfolio that still states one. The synthetic
ledger was reviewed at 380px and 280px in the local fixture — the half-filled
estate from the owner's screenshot, and a settled ledger with a stale custodial
account, a fund position and two properties — with no horizontal page overflow.
Installed Chrome and iPhone behavior were not directly tested.
Archive: `release/erics-sidebar-0.6.192.zip`.

## The wallet loads wherever the panel arrives on it (0.6.168)

Beside marriott.com the strip under the header offers **Read your Bonvoy
balance**. Pressing it landed on Rewards & benefits with **Read my balance**
disabled and the wallet saying it was waiting to be connected — so the reading
that had just been offered did nothing when it was pressed, and said nothing
about why. The wallet loaded only when its own row in the Tools menu was
pressed, and the strip is not that row: it selects the capability, as Needs
attention does when it opens a record.

The wallet now loads when the panel arrives on it, by whichever route brought it
there. Only the arrival loads it — the panel renders again on every poll of the
tab beside it, and loading on each of those would be a request a second.

Validation: 493 extension tests pass, including a new one that walks the strip's
own offer to the wallet and watches it reach for its records, counts a run of
renders as one arrival, and counts leaving and coming back as another. The test
fails against the previous build. Nothing rendered changed: the panel's markup
and styles are untouched, and the visible difference is a control that is live
instead of dim, which needs a connected device to see.
Archive: `release/erics-sidebar-0.6.192.zip`.

## The store listing names the tools that are there (0.6.169)

The manifest description still advertised restaurant searches, the travel
wallet, AI settings, ESPN draft advice and Gmail — the extension as it was
several dozen releases ago. Rewards, Best card, Finance, Taxes, Reminders,
Subscriptions & renewals, Gift ideas, Clothing sizes, Personal information and
Needs attention had all arrived since, and AI settings is a settings screen
rather than a tool. The description now reads off the capability registry, inside
Chrome's 132-character limit: travel wallet, rewards and cards, finance, taxes, reminders,
subscriptions, gifts, sizes, restaurants, fantasy football and Gmail.

Validation: 493 extension tests pass. Nothing rendered changed — the
description appears on the extensions page and a store listing, not in the
panel. Archive: `release/erics-sidebar-0.6.192.zip`.

## A debt reads as a debt before it is filed (0.6.170 / mobile 0.1.121)

A card's balance is stored positive and its class carries the sign, which is how
the ledger holds every liability and why the saved rows already print a mortgage
as `-$642,000 · liability`. The review panel — the screen where a reading is
checked before anything is written — printed the stored figure instead. So a
Chase read showed `Credit $15,835` in the same column, in the same shape, one
line under `Cash $2,101,804`: a debt reading as $15,835 more rather than
$15,835 less, at the one moment the figure is there to be judged.

The review now shows a liability as what it does to the total, and says the word
beside it as the ledger does, because a minus sign is a shape and some readers
will not see it. The field that corrects it is unchanged: an amount is typed as
what is owed, under the class that carries the sign, because a negative amount
is not a figure this ledger can hold.

New coverage: a card's balance reviewed as a negative figure under `Credit ·
liability`, and still typed and filed as a positive amount under the credit
class. Validation: 494 extension and 33 mobile tests pass; the review was
inspected at 380px and 280px, where the label and the figure stay on one line.

## A description that outlives the next tool (0.6.172)

0.6.169 replaced a description that had fallen several dozen releases behind
with a list of the eleven tools that are here now — which is a description that
goes stale the day a twelfth arrives, and 0.6.169 had just finished
demonstrating how far behind one gets. It now says what the extension is rather
than what is currently inside it: personal records and reminders in the
sidebar, and help with the page in front of you. Adding a capability no longer
makes it wrong.

Validation: 496 extension tests pass. Nothing rendered changed — the
description appears on the extensions page and in a store listing, never in the
panel. Archive: `release/erics-sidebar-0.6.192.zip`.

## The word over a sum is not the name of an account (0.6.173 / mobile 0.1.123)

A bank's dashboard states one figure per kind of account and no accounts at all.
Those are refused — each is every account under its heading added up — and when
nothing else is on the page the reading says so and points at the list of
accounts. A second read of the same dashboard got past both of those.

The card sum was labelled the way the page labels it, **Outstanding**. The
heading came off the front as it should, and the word left behind was taken for
the name of an account: a portfolio called OUTSTANDING holding every card added
together, offered for saving. Worse, something had been filed, so the sentence
saying the page could not answer went away with it — leaving one card balance,
`Left out: a total across accounts`, and no sign that twenty accounts were a
page away. Outstanding, owed and due are column words now, like balance and
value before them.

**The sentence follows the evidence rather than the emptiness.** It is said when
a kind's total was refused and nothing on the page named an account — not when
nothing happened to be filed. A broker's headline total printed over accounts
the page also states is a different thing and takes no such sentence: those
accounts are right there, and sending the owner elsewhere would send him away
from the page that has what he came for.

New coverage: the dashboard's three kind totals refused with the card's own word
among them, and a headline total over stated accounts leaving the guidance
unsaid. Validation: 498 extension and 33 mobile tests pass.

## The accounts are on the overview, and the note stops guessing where (0.6.176 / mobile 0.1.126)

Chase lists what one password reaches on a hash route of its own,
`#/dashboard/overview`. The link under **Open an account page** pointed at the
dashboard without it, which lands on a view stating one figure per kind of
account and no accounts at all — the page that produced a ledger of three piles
called Bank accounts, Credit cards and Investment accounts. It points at the
overview now.

The sentence said when nothing on a page named an account said to open the list
of accounts and read that instead. That is advice this code cannot give: the
accounts may be on another page, or on this one inside a group that is shut,
because a closed group prints the sum of its kind on its own heading — so a page
can hold every account and state none of them. Being told to go elsewhere would
have sent the owner off the page he wanted. It now says what is missing and
leaves where to it: *Only one total per kind of account reached the reading.
Show the accounts themselves on the page, then read again.*

Validation: 61 finance and account-site tests pass; the whole extension and
mobile suites pass from an archive of HEAD.

## The tracker says what is left; research never could (0.6.176 / mobile 0.1.126)

A card's benefits are already in the wallet — **Add a card you hold** brings back
what the card gives, how often each credit resets and what has to be enrolled in.
What no research can know is how much of one is left this month, and that is the
part that decides whether the owner does anything today. The issuer prints it:
`$200 Airline Fee Credit · $0 Earned · $200 To Go`, a tracker per credit, beside
the points balance the panel already reads.

**One press, both halves.** The same snapshot of the page in front of the owner
now comes back as balances and credits together, reviewed in one list and saved
by one press. Nothing about the errand changed: no session, cookie or credential
leaves the browser, none of the wallet is sent, and nothing is written by reading.

**What is stored is what is left.** `$0 Earned / $200 To Go` has $200 left, and
reading it the other way round would say a credit had been spent that has not
been touched — so the reading is told, in those words, which of the two figures
it is being asked for. The figure sits beside the card's own terms rather than
replacing them, because "$25 per month" and "$25 left this month" are different
facts and only one of them changes. A credit with nothing left is marked used,
which takes it off Next actions until the period turns over and the next reading
gives it back.

**Filed under the card it belongs to.** The page names the card; the wallet holds
whatever research called it. They are matched on the words that tell one card
from another — every Amex is an American Express card, so those words name
none of them — and a name that fits two equally is filed under neither, because
a Platinum's credits under a Blue Cash is worse than credits under no card.

**`remaining` is a field of its own.** Folded into `value` it would overwrite
what the card actually gives; every entry saved before a tracker was ever read
simply has none, and the row says the figure once where the terms and what is
left are the same number.

New coverage: a tracker read for what is left and not what was earned; a credit
with no such figure left out; money read as money; the same credit stated twice
kept once; a card matched on what distinguishes it and a tie filed under none; a
read credit updating the saved benefit while its notes, link and terms stay the
owner's; a spent credit going used and coming back; a card-less credit still
saying where it came from; and the API returning both halves of one reading.
Validation: 505 extension, 33 mobile and 128 API tests pass. The panel and the
saved rows were reviewed against a synthetic reading of the Amex benefits page
at 420px and 280px with no horizontal overflow.

## A heading over accounts says "accounts" (0.6.180 / mobile 0.1.130)

Naming the kinds one at a time does not end. The rule knew bank, credit and
investment; the page answered **Outstanding**, and then **External accounts**,
and each new word arrived as a portfolio holding a sum nobody holds — while the
sentence saying the page had named no account stayed quiet, because something
had been filed.

What those headings share is not the word in front but the word at the end. A
heading over a group of accounts says *accounts*, or *cards*; an account of
one's own almost never does. So the shape is the rule now — up to two words and
then the plural — and the next bank to invent a kind needs no new word here. A
heading with a real account behind it still comes off the front and leaves the
account: `External accounts · Fidelity Cash Management (...4410)` is that
account, at that balance.

New coverage: nine spellings of a group heading refused, and a heading stripped
off an account that survives it. Validation: 509 extension and 33 mobile tests
pass.

## A table is not always a `<table>` (0.6.182 / mobile 0.1.132)

Four readings of the same Chase overview came back with the same thing: the
totals in its summary panel, and not one of the twenty accounts listed below
them. The accounts were on the page the whole time. The reader could not see
them as accounts, because it looked for `<table>` and Chase builds its account
list out of divs carrying the roles that say what they are — `role="table"` over
`role="row"` over `role="cell"`, which is what a design system builds and what a
screen reader is owed.

To `innerText` a grid like that is one line per cell. An account's name, its
type, its day's change and its balance arrive as four unrelated lines, and the
rule that reassembles a figure with the line above it then crosses them: a
balance under a repeat of the name above it, a name under the wrong column,
`Joint checking (...0823)` labelled Savings. What reached the reading was a heap
of half-attached figures and one clean summary panel — so the summary panel is
what came back, every time.

A grid that declares itself a table is now read the way the element would be,
row by row, with the header saying which column each figure fell out of. Nothing
widens for it: the same figure and account tests decide which rows are worth
keeping, and the same limits bound how many.

New coverage: two ARIA grids read as tables, every account travelling with its
own number and balance, beside a summary panel of totals by kind. Validation:
511 extension and 33 mobile tests pass.

## The cards you hold are not a list to type twice (0.6.192 / mobile 0.1.142)

**Best card knew nothing about the cards the rest of the app had already seen.**
The wallet holds the cards the owner has — added there by name, or named by an
issuer's own benefits page when a credit was read off it, down to the account
the page prints beside them — and Best card, the one screen whose whole job is
to compare those cards, opened on *No cards saved* and a box to type a name
into.

**In your wallet.** The cards the wallet knows are listed under the saved ones,
each with the account it was seen under — `Card ending 1007` — and one press
researches what that card earns and opens it here, filled in and ready to save.
Only the product name is sent: `Platinum Card® (-61007)` is asked about as `The
Platinum Card®`, because the digits say whose card it is and research is about a
card anyone can look up. No card number is read, asked for or stored here.

**A card is offered only while its rates are missing.** Saved, it becomes this
tool's card and leaves that list. Which card a name is now lives in
`card-data.js` with the cards themselves, and asks for more than the credit
filing does: every word that tells a card apart has to be in the saved card's
name too, because `Chase Sapphire Reserve` shares all but one word with `Chase
Sapphire Preferred`, and a card mistaken for one already here is a card the
owner never gets offered. A name that fits two saved cards is left alone.

**And the comparison says what it could not compare.** While a card the owner
holds has no rates, the result says so — *2 cards in your wallet have no rates
yet, so they were not compared* — because a recommendation made without a card
in the owner's pocket is the one thing this screen can get wrong while looking
right.

The wallet is read and never written: this tool takes the device's own encrypted
copy with no request and no sync, downloads it once on a device that has never
opened Rewards, and a wallet it cannot read leaves the saved cards exactly as
they are.

New coverage: the wallet's cards read out of card entries and out of the cards an
issuer's page named, a program and a balance counted as neither, the account
digits kept out of the product name and shown as the card's own, one card named
twice kept once, a near-miss family name left unlinked while the card itself
links, and the tool mounted over a synthetic wallet — listing the card,
researching the product name, and dropping the row once it is saved. Validation:
535 extension, 33 mobile and 131 API tests pass from an archive of HEAD. The
standalone card view was reviewed against the synthetic wallet at 380px, 280px
and 390px: populated, nothing saved yet, the comparison caveat, and the research
that one press starts. Archive: `release/erics-sidebar-0.6.192.zip`.

## A wallet of programs, not one number over them (0.6.190 / mobile 0.1.140)

**Two figures sat at the head of the wallet: every mile added together, every
point added together, each under the count of programs it covered.** Neither is
something anybody holds. 608,082 miles is United's and Delta's in one number,
and no seat is ever booked out of it; 160,131 points is a hotel night added to
an airline award. The wallet is opened to see what a program holds, and the sum
stood between the reader and the rows that answer that.

**The rows are the answer.** The totals are gone, and so is the note beneath
them that counted balances as stale or unread — a balance that has gone out of
date is already raised by name in Next actions, which is where something to do
about it belongs, and a program awaiting its first reading says as much in its
own row. `balanceTotals`, `readBalance`, `formatTotal` and `unitLabel` go with
them; a unit is still read out of a value where a reading needs one, and cash
back is still money rather than points rounded to the dollar.

**And what is left reads as a column.** The rows are set close — 4px above and
below, the glyphs drawn to the line rather than the line to them — and a step
smaller than the wallet's body text, so a run of programs is read down one
column of names and one of figures. A finger still gets the target the touch
rule gives it; only a pointer sees the smaller glyph. A wallet of six programs
that ran 290px now runs 200px.

New coverage: the tests that asserted the sums are gone with them, and cash
back keeps its own check — `$125.49` as the wallet's own value, never 125
points. Validation: 533 extension and 33 mobile tests pass. The synthetic
wallet was reviewed at 380px in the standalone harness: no totals block, the
rows at 33px each, and the two-line and metadata rows still legible. Archive:
`release/erics-sidebar-0.6.190.zip`.

## Money the quarter takes back, under the birthdays (0.6.187 / mobile 0.1.137)

**A card credit stops being spendable when its period closes, and nobody opens
the wallet to find that out.** The home screen both hosts open on led with
birthdays and nothing else. A third run now follows the fortnight: every benefit
with real money left whose deadline — its own date, or the close of the period it
repeats on — lands inside the quarter you are in now, largest first.
`creditsThisQuarter` in `rewards-data.js` decides it, beside the Next actions
rule it is not.

**A $50 floor is what earns a place here.** A $15 ride credit resetting on
Tuesday is true and not worth interrupting anybody for, and Next actions in the
wallet still lists every one of them. What the issuer's own tracker says is
*left* wins over what the card gives, so a credit half spent reads `$62.50 left ·
Synthetic Gold · In 10 days`; one already used, one worth something that is not
money — four lounge visits — and one whose period closes next quarter are all
left off. Six rows is what a glance holds, and the rest are counted under them
with what they come to: `3 more · $405`.

**Today's birthdays keep the top of the screen**, on the surface they always
had. The two stores are read independently, so a wallet that will not open
leaves the birthdays exactly where they were, and neither run reports a
connection problem — Reminders and Rewards are where that is said out loud. The
records are the device's own copies, so a phone with no signal still knows what
is about to reset.

New coverage: the quarter's run ordered by money with a small credit, a used
one, a balance, a card and a period closing next quarter all left off; a tracker
figure winning over the card's terms and nothing left counting as nothing; a
deadline already past belonging to the wallet; the floor itself; six rows and
the rest counted; and a wallet that cannot be read leaving the birthdays alone.
Validation: 536 extension, 33 mobile and 130 API tests pass from an archive of
HEAD. Reviewed in `/tests/home-preview.html` at 380px and the 280px minimum —
one birthday today with three behind it and three credits before the quarter
closes, nobody today with money about to reset, more credits than a glance
holds, and nothing in either — and on the mobile home screen at 375px, where the
tracker figure reads back off the phone's own copy. Native iPhone and installed
Chrome behavior were not directly tested. Archive:
`release/erics-sidebar-0.6.187.zip`.

## The heading rule, back, and a credit score is not money (0.6.194 / mobile 0.1.144)

Two things came out of one Chase reading. The panel offered a portfolio called
**Chase accounts** holding $2,101,804 — a heading over a group, read as the name
of an account — and another called **Credit Journey** holding $737 of cash,
which is a credit score.

The heading rule had been generalized in 0.6.180 so that a new kind of heading
needed no new word: up to two words and then the plural, because what those
headings share is the end of the phrase and not the front. That change was
reverted by accident in `7b61d45`, along with its test, and the enumerated list
came back — which is why a fourth spelling walked straight through. It is
restored, with Chase accounts among the spellings it is now tested against.

A credit score is the other kind of thing that is not a balance. It is three
digits in the range of a small balance, the bank files it beside the money under
a product name of its own, and nothing about its shape says what it is. Only its
name does, so the name is what refuses it — on the figure or on the account,
because the bank is as likely to put it on one as the other. The reading is told
the same.

Validation: 537 extension and 33 mobile tests pass.

## United, not United Airlines MileagePlus (0.6.195 / mobile 0.1.145)

**Every row in the wallet printed a currency's full name.** "United Airlines
MileagePlus", "Delta Air Lines SkyMiles", "IHG One Rewards" — three and four
words each, wrapping to two lines at sidebar width, in a list whose point is
the figure on the other side of them. Nobody holds two United currencies, so
every word after the brand was a word the owner already knew.

**The brand names the row.** United, Delta, Marriott, IHG, Amex. It is a field
on the program in `loyalty-sites.js` — `short` — so what a wallet prints is a
fact about the program rather than a rule a screen applies to a string. A
program no registry knows says its source, which is the shortest true thing
about it. An issuer running two currencies keeps them apart by name: **Amex**
for Membership Rewards, **Amex cash** for Reward Dollars. And the full name is
still there where naming it is the point — the panel that offers to read a
program's page, and the question asked before a row is deleted.

**The rows are read in runs.** Airlines, Hotels, Rail, Card points, the Cards
you hold, then Other. Each is one alphabetical column under its heading, a run
with nothing in it draws no heading, and which run a program belongs to is its
`kind` in the same registry. A wallet is now scanned by what a thing is instead
of by the day it was saved.

Four tools each kept a private copy of the one line that heads a run of
records; this run takes a shared `RecordGroup` in `ui.js` instead, which is
where the next one should come from too.

New coverage: the brand for a known program, for an issuer's two currencies,
for one nothing recognizes and for a card and a credit, which keep their own
names; every program in the catalogue carrying a brand and a run, with no two
brands the same; and the mounted wallet drawing Airlines, Rail, Card points,
Cards and Other in that order, each column alphabetical. Validation: 541
extension and 33 mobile tests pass from an archive of this release. The
synthetic wallet was reviewed at 380px and at 300px: four runs, their headings
set above rows they are larger than, and no horizontal overflow. Archive:
`release/erics-sidebar-0.6.195.zip`.

## The section you opened says so (0.6.196 / mobile 0.1.146)

**Nothing on the screen said which section was open.** Breakdown in the Finance
ledger is a panel you press; under it, By liquidity, By asset class, By
portfolio and By account type head the runs of figures inside it. All five are
set in the same 13px uppercase, and an opened panel added no boundary of its
own — so Breakdown read as one more heading in a run of headings, the figures
under it belonged to nothing the eye could find, and where the section ended
was wherever the next rule happened to fall.

**An open panel is a region now.** Its summary takes the `--open-band` tint at
the head of a bounded block on the page's surface, so the label that was
pressed and everything that came out from under it read as one thing, and where
the block ends is where the section ends. Closed, it stays what it was: a rule
and a label in a run of them. The band is a step firmer than the sage a row
takes under the pointer, so hovering a closed panel never looks like the open
one — the settings list, where hover has always been sage, was the case that
set the tone.

The marking belongs to the disclosure rather than to a feature. `travel.css`
gives the wallet's panels the block they have no box for, which reaches Finance,
the travel wallet, gifts, sizes, reminders, taxes, cards, subscriptions and the
phone; `styles.css` puts the band on every other disclosure, whose box is
already there. Two keep the marking they already have: a record that opens into
a block of its own is marked the way the compact rows around it are, by its
chevron and the rail down its contents, and a panel whose summary is hidden has
no label to head a block with. The quiet inline toggles take no band.

The research settings panel on the restaurant page had its fields against the
panel's own border — `.workspace-shell .form-field` zeroes every field's margin
on that page and out-specified the inset meant for them. The band drew a line
where that showed, so the inset now out-specifies it back.

New coverage: the open band is a shared token, distinct from the sage a row
takes under the pointer; a wallet panel takes a surface and a box when opened,
with the band on its summary; the two disclosures that keep their own marking
stay excluded; and the pages outside the wallet band their open summaries too.
Validation: 551 extension and 33 mobile tests pass from this release's tree.
Reviewed in `/tests/finance-ledger-preview.html` at 380px and the 280px
minimum, in `/tests/gifts-preview.html` (a closed panel, then two open ones),
in `/tests/settings-layout.html` (an open item beside a hovered closed one),
in `/tests/restaurant-preview.html`, and on the phone at 390px and 320px, where
no horizontal overflow appears. Native iPhone and installed Chrome behavior were
not directly tested. Archive: `release/erics-sidebar-0.6.196.zip`.

## The half of the rates feature that never came back (0.6.197 / mobile 0.1.147)

**A bad revert took most of "Read the card's own page for what it earns", and
the repairs that followed put back everything except the half that shows it.**
`rate-data.js`, its tests, the Worker's reading and the model budget that pays
for the extra list were restored a release ago; the wallet never asked for any
of it. Every data test passed the whole time, because no test mounted the tool
and looked at the panel. The feature was invisible and nothing said so.

**Restored: the wiring.** `rewards-tool.js` imports `parseRateReading`,
`matchRates`, `rateCards` and `rateCardRecord` again and carries `rates` and
`benefits` beside `balances` and `credits`; one press reads the page for all
four; `components/rewards.js` renders a rate in the page's own wording with the
rule it would become and where it would land — *8× · Travel · Issuer portal ·
New rate on J.P. Morgan Reserve* — and a rate that matches no saved card says
so and is not saved. Saving sends the wallet's three kinds to the wallet and
the rates to the card's terms in Best card, one card record at a time.
`rewards.js` hands the wallet the Best card store again, which is what a rate
lands on.

**Restored: the snapshot's rate test.** `finance-page-read.js` narrows a page
to lines that state a figure, and a multiplier is not money — "8x on Chase
Travel" was dropped before the reading saw it. The named `RATE` test is back,
held to the same short-and-few-words bound the account names are held to, so a
broker's "Up to 10x more research than the last platform you used" is still
prose and a finance page sends exactly what it sent before. Its three tests
came back with it, onto the current reader, so the grid reading released since
stays.

**And the test that would have caught it.** One mounted-tool test now reads a
synthetic card page and asserts all four lists reach the panel and that saving
puts each where it belongs — the wallet's three in the wallet, the rates in the
card's rules. The mobile offline shell was missing `rate-data.js`, which that
new import surfaced immediately: a module the shell does not precache is a
tool that breaks offline, and the shell test named it.

New coverage: the four-list reading through the mounted wallet, the three
page-reader tests for an earning rate, a percent back, and a finance page that
must not widen. Validation: 558 extension, 33 mobile and 133 API tests pass
from an archive of this release. The synthetic preview was reviewed at 380px:
five rates and three benefits under one reading, each saying where it lands,
including the one with no saved card to land on. Archive:
`release/erics-sidebar-0.6.197.zip`.

## A card's own page is not a page of figures (0.6.199 / mobile 0.1.149)

**Rewards read an issuer's page the way it reads a broker's.** One snapshot,
narrowed to the lines that carry a figure and the lines that name one — which is
right for a bank, where everything else is furniture, and wrong for the page a
card states itself on. Amex prints `5X Membership Rewards® Points` over the
thing it applies to, `Centurion® Lounge Access` with nothing to count at all,
and `Enroll` beside every benefit waiting to be turned on. None of it carries a
figure, so none of it reached the reading: what came back was the credits with
trackers and a single rate that happened to sit over a dollar amount.

**An issuer's page is now read whole.** The legal furniture goes and nothing
else does, so the rates arrive with the lines that qualify them, the base rate
at the end of the run arrives, `Benefits you can enroll in` arrives as a section
with its benefits under it, and `Enroll` and `Enrolled` arrive beside them —
which is how the reading now tells a benefit still to be activated from one
already on. An airline's or a hotel's page is still a balance page and is still
read for its figures; the site's own kind decides, and nothing else about the
errand changed.

New coverage: a card's page read whole against a synthetic Amex benefits page —
every rate including the one with no figure near it, the enrollable benefits
that count nothing, the words that say which are on, the tracker still in order
and the legal furniture still gone — and the same page read for figures, losing
exactly those, with a missing option still meaning the balance reading.
Validation: 560 extension, 33 mobile and 134 API tests pass from an archive of
HEAD. Archive: `release/erics-sidebar-0.6.199.zip`.

## A card does not make a debt of everything beside it (0.6.200 / mobile 0.1.150)

The Chase overview was offered for saving as a single figure: **-$18,537,244**,
filed as credit. That is $16.4M of assets and a $15,834 card balance added
together and called a debt — the worst thing this ledger has put on a screen,
and it came out of a guard written to protect it.

A card's balance is forced to the Credit class so that a bank site's default of
cash cannot file a debt as money held; getting that wrong moves net worth by
twice the figure. But the test was put to everything the group said rather than
to the figure's own name. On a page whose accounts cannot be told apart, the
whole overview arrives as one group, the words "credit cards" are somewhere in
it, and every figure in the group turns into a liability. It asks the figure's
own name now.

Underneath it was a second mistake of the same kind. A summary panel's labels —
**Total investments**, **Total cash**, **Liabilities** — name what a figure
covers, not whose it is. Read as account names under a group heading they made a
portfolio called Liabilities holding $16.4M: three of the page's own totals
added together, which is the one thing this ledger exists never to do. They are
column words like Present balance and Net Account Value, and are read as such.
A product whose name contains one of them is still an account: Chase sells one
called Total Checking, and it files at its own balance.

That page now files nothing and says why, which is the honest answer to a panel
that states five totals and names no account.

Validation: 560 extension and 33 mobile tests pass.

## Rules for the interface, and something that keeps them (0.6.201 / mobile 0.1.151)

**The guidance was all prose.** `DESIGN.md` says what the interface looks like
and `AGENTS.md` says what a change owes the person using it, both at length and
both well — but nothing said which of it a build actually holds. So drift
accumulated in the places prose cannot reach: 166 raw hexes in sheets that have
a palette to draw from, 13 different corner radii where the guide names one,
type at 7, 8 and 9px under a guide that says metadata is 10–11px, and nineteen
inlined copies of the system font stack, two of which had already lost
`"Segoe UI"` — so two textareas fell back to a generic sans on Windows and
nobody could have noticed.

**`docs/UI_RULES.md` is the register.** Fifteen numbered rules, each with a
status that says what breaking it costs. Five are **enforced**: a test fails,
and the build is broken. Four are **ratcheting**: a test holds a budget of the
violations already on the screen, per stylesheet, and the budget may go down
and never up — which is how a rule arrives while the drift it names is still
shipping. Nothing new lands, and the number falls as the old cases are cleaned
up. Six are **by eye**, each naming the screen to look at. Three are **Open**:
questions about the canon that have to be answered before anything can be
enforced, including which spacing scale is real, because the guide says 4px
increments and the compact density the owner asked for uses 2, 3 and 5px
throughout.

The register holds no reasoning and no procedure. `DESIGN.md` stays the canon —
when a rule and the guide disagree, the guide is right until it is changed
deliberately — and `VISUAL_QA.md` stays the way to look at the result.

**`chrome-sidebar/tests/ui-rules.test.js` is the enforcement.** It holds UI-1,
that only the shared `Select` ever builds a `<select>` — twenty-five screens
ask for a dropdown and one component answers — and the four budgets, and it
prints which budgets now have slack so the next pass knows where to go. A sheet
with no entry has a budget of zero, so a new stylesheet starts clean whether or
not anyone remembers to list it, and a budget left behind by a deleted file is
an error rather than a silent exemption. Budgets are measured against the
committed file: several sessions edit these sheets at once, and a number taken
from someone else's half-finished cleanup fails the suite for everyone at HEAD.

**`.claude/agents/ui-consistency.md` is what keeps it.** A reviewer that reads
the register, takes one rule or one tool at a time, finds what breaks it, fixes
it in the shared design system rather than in three features, verifies it in
the real harnesses at 380px, 280px, 390px and 320px, and proposes the next rule
from whatever it could not check. It carries the three things that waste a
session's time here: that `preview_start` refuses when other sessions hold the
dev-server slots, that a stylesheet reached through `@import` is served stale
until its cache is reloaded, and what the mobile harness wants before it
unlocks. Every sweep leaves the register different — a budget lowered, a
by-eye rule promoted to a check, a rule added, or a question answered.

**And the first pass is in this release.** UI-8 is down from 19 to 7: the stack
lives in `--sans` in `tokens.css`, and `styles.css`, `select.css`, `tabs.css`,
`finance.css`, `home.css` and `workspace.css` take it from there. Computed
family, size and weight are unchanged everywhere it was applied, and the two
textareas that had lost `"Segoe UI"` have it back. The seven left are
`travel.css`, which another session was editing, and `capabilities.css`, which
needs the palette imported first — `data.html` loads that sheet with no tokens
at all and leans on its `var(--ink, #173e37)` fallbacks, so that page belongs
to UI-6's next pass.

Validation: 564 extension and 33 mobile tests pass from an archive of this
release, built with the vendored reader it ships. The new checks were exercised
both ways — a budget lowered by one fails with the rule, the file, both counts
and what to do about it. The rendered result was checked in
`/tests/finance-ledger-preview.html` and `/tests/settings-layout.html` against
computed styles, since a change that should look like nothing is verified by
reading the values rather than by looking at a screenshot. Native iPhone and
installed Chrome behavior were not directly tested. Archive:
`release/erics-sidebar-0.6.201.zip`.

## The number you opened, and the verbs beside it (0.6.203 / mobile 0.1.153)

**What an opened record looked like.** Three bands. The name and its traveler on
the first, the number under it at a size nothing else on the screen came near,
and under that a rule with the words Edit, Copy notes and Delete in a strip of
its own. A wallet of hotel programs read as a run of cards with a headline in
each, and the loudest thing on the screen was a number nobody had asked to read
yet. Every other list in these two apps had already stopped doing this: a
record's verbs are glyphs at the end of a line, named for the record they act
on, and words are kept for what the record is asking to have decided.

**What it is now.** One block. The name line, then a line holding the number at
the record's own size and the record's verbs at the end of it — Edit, Copy,
Copy notes where there are notes, then Delete in danger ink. Copy is beside the
value it copies rather than a line above it. The rule and the strip are gone,
and so is the headline weight.

**What moved with it.** A closed row in the sidebar now carries nothing but its
name, its traveler and its marker, so the markers keep one column however many
verbs a record has and nothing is copied out of a row nobody looked at; copying
a number is the press that opens the record and the glyph beside it. On the
phone, where the number is always shown, the verbs ride on that same line — and
the delete confirmation comes out under it, which is where it was always meant
to be: it used to open inside the disclosure, so pressing Delete on a closed
row on the phone appeared to do nothing at all.

Validation: 560 extension, 33 mobile and 134 API tests pass. The synthetic
wallet was reviewed at 390px, at the 280px sidebar minimum and at a desktop
width — populated with three categories, a name long enough to wrap, a record
with notes and one without — and in the phone shell: open and closed rows,
hover, keyboard focus and tab order, the delete confirmation, and the touch
size of every glyph. Archive: `release/erics-sidebar-0.6.203.zip`.

## A reading that finds nothing says what it was given (0.6.204 / mobile 0.1.154)

`No account figures were found on secure.chase.com` is true and useless. From
the panel, a page that states its accounts in a grid the reader cannot parse and
a page holding those accounts behind a closed disclosure look exactly alike —
and they are not the same problem. One is a reader to fix; the other is a
section to open, which only the owner can do and only if something tells them
so.

So the line that says nothing was found now says what arrived: how many account
tables the page gave, and how many lines. Zero tables and a handful of lines is
a page whose accounts are not rendered yet. Several tables and nothing filed is
a reading to fix. It is said only on that failure — a reading that worked has
the figures on screen to speak for it, and this ledger does not narrate its
successes.

Validation: 565 extension tests pass.

## Reading past the shadow boundary, and showing its work (0.6.207 / mobile 0.1.157)

`The page gave 0 account tables and 32 lines` — said on a Chase page holding two
tables and twenty accounts, with the owner looking straight at them. That number
was the answer.

A custom element renders its content in a shadow root, and **both** of the ways
this reader looks at a page stop at that boundary: `querySelectorAll` never
crosses one, and `innerText` does not include what is inside one. A bank that
builds its account list out of components hands back its summary panel and
nothing else. Every fix before this one was spent on what the fold did with
those summary figures, which was never where the accounts went.

The reader now opens every root the page draws through, bounded, and asks each
for its grids and its text. Against a reconstruction of that page the trusts
come back as rows — name, number and balance together, under the header that
says which column each figure fell out of.

**And a reading keeps its evidence.** From the panel, a page whose accounts are
in a shadow root and a page whose accounts the reader cannot parse look exactly
alike; telling them apart cost a round trip through the owner's browser every
time. A closed **What was read** disclosure now holds what the page was built
out of — elements, roots, grids, frames — and the text that was sent. It is
rendered before the reading is attempted, because a reading that fails outright
is the case it exists for.

Validation: 566 extension and 33 mobile tests pass.
## A number is not a headline (0.6.206 / mobile 0.1.156)

The record's number came out one step *over* the program it belongs to — 14px
600 against the name's 13px 500 — so an opened Alaska row read as a small label
with a big bold figure hanging under it. The wallet is read down its programs'
names; the number is what one of them was opened for, not the thing the list is
scanned by.

It is 12px 500 now, the same weight as the name and one size under it, keeping
the .01em spacing and tabular figures that let it be read back a digit at a
time. On the phone, where every number is shown at once, the name stays the
muted label it already was and the number keeps full ink, so the pair is told
apart by colour rather than by size.

Validation: 560 extension, 33 mobile and 134 API tests pass. Reviewed in the
sidebar harness and the phone shell: the name leads its record in both, and the
computed sizes were read off the rendered rows rather than the stylesheet.
Archive: `release/erics-sidebar-0.6.206.zip`.

## Four corrections to a reading that finally worked (0.6.209 / mobile 0.1.159)

The Chase structure came back whole, and four things about it were wrong.

**Bonds are Liquid securities.** The ledger asks how much could be sold this
week, not what it is invested in, and a municipal ladder in a trust answers that
the same way the equities beside it do. A Bonds row of its own split one trust
across two lines read back as one number. That trust is one line now.

**A title the roster settles is not re-registered by a guess.** The reading's
own `registration` used to outrank the roster's. One trust's managed account
read as a trust and its brokerage as taxable, so the same name was proposed
twice and the panel offered two portfolios called Berry AE 21 Irrevocable Trust,
one of them holding nothing. The roster is the owner's standing answer about his
own structure; a reading is a guess from a page. Law still outranks both — an
IRA is one person's whatever else holds the account.

**A proposed portfolio says what it is.** A reading offers half a dozen at once
— trusts, a couple's estate, a company, two children — and they arrived as a
list of names with nothing telling them apart, while the saved ledger has
carried that tag on every heading all along.

**Cards are titled together.** A card names a product and never a holder, so
every card behind one sign-on started its own portfolio under the name on the
plastic — a closed card, a Freedom and a Reserve holding one household's
liabilities between them. An institution now says once where its cards are
titled, and a business card is still matched by its company's name first.

Validation: 568 extension and 33 mobile tests pass.

## A word that is on every heading is on none of them (0.6.210 / mobile 0.1.160)

**`new` is said where it separates.** It marks figures landing in a portfolio
that does not exist yet, which is worth a word beside figures joining one that
does. The first reading of an institution makes every portfolio in it new, and
the word then sat on every heading saying the same thing about all of them — a
dozen times down one panel, next to the kind badge, wrapping the headings onto
three lines. It is shown now only when some headings have it and others do not.

**A card is recognized by being owed, not by the page printing the word.** The
rule before this waited for "credit cards", which is what a dashboard says once
when it groups them under a heading. A page that lists them by product says no
such thing, and `PRIME VISA`, `ERIC FREEDOM CARD`, `J.P. MORGAN RESERVE` and a
closed card each took a portfolio of their own, holding one household's
liabilities between four headings. A debt read at an institution that says where
its cards are titled is one of its cards, whatever the page calls it — and a
business card is still matched to its company by the roster first.

Validation: 571 extension and 33 mobile tests pass.

## The offers an issuer picked for your cards (0.6.212 / mobile 0.1.162)

**Amex Offers is a catalogue this tool had no way to read.** Morgan Stanley
Reserved publishes one: every member sees the same list, it needs no sign-in,
and its markup says which part of the page is an offer, so the watcher reads it
on a visit and it costs nothing. An issuer's offers are the other kind — chosen
for the cards you hold, behind your sign-in, on a page that is an application
rather than a listing — and reading them off the markup of a page like that
would break the first time somebody shipped a new component.

**So they are read the way the rest of an issuer's page is read.** With the
offers open beside the panel, one press sends the text of that page and it comes
back as offers: the merchant, what to spend and what comes back, the category,
the date it runs out, and whether the page says it is already on a card. They
land under **Offers** beside the published catalogue, labelled with the program
they came from, and each one links to the list it lives on, because an Amex
offer has no page of its own.

**They save themselves, and they retire nothing.** A hundred merchants reviewed
one at a time is not a thing to ask of anyone, and a catalogue is not the wallet
— so the reading writes them where the other catalogue is written, through the
same fold in the Worker that keeps "new to you" meaning what it says. The page
loads more offers as it is scrolled, so every reading of it is partial: scroll,
press again, and what was further down joins what is already there.

Visiting americanexpress.com still reads nothing on its own. The offers are
yours, so they are held to the rule the rest of your wallet is: read only when
you press, stored encrypted, and nothing about the account sent anywhere but to
the model that reads the page.

New coverage: an issuer's offers recognized as a program read from text rather
than markup, a visit to that site injecting no reader and writing nothing, a
page reading turned into catalogue offers once each with the shouted category
read as a name, the key that makes a merchant's new offer a new offer, and a
partial reading folding in beside what was already saved. Validation: 577
extension, 33 mobile and 134 API tests pass from an archive of HEAD. The Offers
tab was reviewed at 380px against a synthetic wallet holding both catalogues.
Archive: `release/erics-sidebar-0.6.212.zip`.

## An issuer's offers belong to the card they are on (0.6.213 / mobile 0.1.163)

**One list was never going to be right.** American Express runs a different set
of offers on each card and keeps each set on a page of its own —
`/offers/eligible?account_key=…`, one key per account. Read into a single
catalogue with nothing saying which card an offer came from, the Blue Cash's
offers and the Platinum's sat in one list, and the same merchant's offer on both
cards was one row that kept whichever page was read last.

**So an offer carries its card.** The reading is asked which card the page says
it is showing — "Blue Cash Preferred® ····72005" — and that name goes on every
offer read off it, into the row and into the offer's identity, so the same offer
on two cards is two offers and neither takes the other's place. The card is
searched along with the merchant, which is how you ask the tab for one card's
list without another control to set.

**And each offer links to the list it is on.** The page's own address goes with
the offers the device read off it, so opening one lands on that card's offers
rather than on whichever card the issuer shows first. An address on any other
origin is not the program's and is dropped rather than stored.

Reading them all is a press on each card's list. They land in the one catalogue,
told apart by the card on every row.

New coverage: two cards' offers read off their own pages, keyed apart, each
linking to the page it came from; both cards folded into one catalogue by a
partial reading that leaves the other card's offers alone; a card's name
narrowing the tab to its own offers; and a page of another origin's dropped.
Validation: 578 extension, 33 mobile and 134 API tests pass from an archive of
HEAD. The Offers tab was reviewed at 380px against a synthetic catalogue holding
two cards' offers beside a published one. Archive: `release/erics-sidebar-0.6.213.zip`.

## Five complaints, five rules, and the ledger they came from (0.6.215 / mobile 0.1.165)

**"Every time I make comments that something's ugly, extract a rule out of it
and enforce it generally."** The screen he points at is the example; the rule is
the task. That loop is now written into `AGENTS.md`, and the five standing
preferences that had been carried in a session's private notes for eleven days
— one action row per state, nothing on screen explains itself, never announce a
state the screen is showing, never ask for detail that changes nothing,
describe it rather than filling it in — are UI-16 to UI-20 in the register,
each recorded with the complaint that produced it. Two of them now fail a
build: a component may not draw two action groups as siblings, and a capability
entry carries a name, a way in and an icon and no prose.

**Then he looked at the ledger.** Five more, and each one is general.

*"I like this concept, you should use that inset everywhere there's an
expandable thing."* Everything that expands now opens into the same block with
the same banded head — a panel of figures, a card and its benefits, a program
and its offers, a travel record and its number. The rail down a card's benefits
and the half-rounded surface on an expanded row were two more idioms for one
thing; both are gone, and no sheet carries a list of disclosures exempt from
the rule. UI-22, and the old UI-Q3 is answered.

*"The graphs are ok but make them a little lighter."* The proportion behind a
breakdown line is `--share-bar` — sage carried most of the way back to paper —
so the bar stays behind the figure instead of competing with it. UI-23.

*"For Value over Time — just have quarterly."* The Quarterly/Daily switch is
gone and the grain is fixed. Daily answered nothing a quarter did not: the same
figures, one row per reading. When there is enough history to be worth a shape
it gets a chart, not a second list. UI-24: no control whose other answer
answers nothing.

*"The names of the trusts are too long in this listing and they don't need to
be all caps."* Uppercase with tracking is what makes a short label this product
wrote read as a label — By liquidity, Airlines, Today. A heading carrying
something the owner named is sentence case, because five words of "BERRY 2020
DESCENDANTS' IRREVOCABLE TRUST" is a wall a reader spells out. The portfolio
headings, the holders in a reading and the people in Gift ideas all changed.
UI-25. The heading also became two columns, so a long name wraps inside its own
column and every portfolio's total stays in one place to read down — it used to
push its own total onto a row of its own.

*"Use parens not minus sign for all liabilities. Make it a shade of red."* A
negative amount is `($15,835)` in the danger ink, everywhere. A minus sign in
front of a currency symbol is a hyphen the eye skips and the figure passes for
an asset. Three modules formatted currency with three different rounding rules;
there is one now, `money()` in `src/money.js`, which holds no DOM so the data
modules the Worker imports can use it without dragging the component library in
behind them. UI-26.

**And the sweep underneath.** A reviewer ran UI-7 and UI-9 to zero: no type
below 10px anywhere — the 8px "Taxable" tag beside a portfolio's name is 10px
now, and it bought the width back from its own tracking and padding, so seven
heading rows measure byte-identical at 380px and at 280px — and thirteen corner
radii became the set. UI-8 reached zero too. All three move from ratcheting to
enforced. `capabilities.css` went from 37 raw colours to one: its `var(--x,
#hex)` fallbacks were vestigial, since the sheet has imported `tokens.css` all
along. It also drew its own 3px yellow-green focus ring while the launcher
tiles three rules below drew the product's 2px forest one; the extension's
global ring was brass and the phone carried three superseded rings of its own.
There is one ring now, and UI-21 holds it in every sheet either host loads.

New coverage: the two action groups, the registry entry's shape, the focus
ring, the currency formatter and its parentheses, and the absence of any
exemption from the open block. Validation: 583 extension and 33 mobile tests
pass from an archive of this release, built with the vendored reader it ships.
The ledger was reviewed at 380px and the 280px minimum against the synthetic
states — the mortgage line reads ($1,359,800) in red, the bars sit behind the
figures, and the trust names read as names. Native iPhone and installed Chrome
behavior were not directly tested. Archive:
`release/erics-sidebar-0.6.215.zip`.

## Carta states positions, not balances (0.6.216 / mobile 0.1.166)

Read as a brokerage page, Carta offered **$191,519,164** under the name of the
entity the owner signs in as, and $142,412,829 beside it. Neither is his. What
he actually put into a fund — $150,000 into C2V Tributary Fund II, LP — arrived
as nothing at all.

**A cap-table site states no account balance.** Every figure on one is either a
private position's own — committed, called, distributed, what it is worth — or a
number belonging to a company or a fund rather than to the reader: a portfolio
company's valuation, what it has raised, a fund's own assets and liabilities. To
a reading hunting for money on a page those are indistinguishable from a
balance, and several digits larger. So `holdsPositionsOnly` names the sites where
nothing read is a balance, and a figure from one is refused rather than
reclassified — the figures are real, they are simply the fund's, and no asset
class can make them his. The refusal is said in the same line every other one is:
*Left out: 2 figures this page states about a company or a fund rather than
about you.*

What he holds there reaches the ledger the way every other private investment
does — as a capital account, carrying the commitment and the called capital
beside the value — which is the shape Carta was already printing it in. The
intake now recognizes that table: one row per investment, the investor named
once above it or in the entity switcher, Committed and Contributed and
Distributed as the columns they are. Every such row is a capital account and
belongs under `capital`, never as a reading, because a committed or called
figure is not a balance.

**A fund you manage is not a fund you hold.** Carta puts both behind one sign-on
and in one table: Averin's management company and the general partner of the
fund it manages sit directly above a fund he is simply an investor in, each with
a commitment and called capital beside it, and nothing on the page says which
kind it is. What is his inside a general partner is a share of that partner's
own commitment, and no page states the share — so filing the GP's figures as his
puts the fund investors' money in his net worth, and leaving them out silently
loses a position. `MANAGED_VEHICLES` names the firm he runs, a statement for one
of its vehicles is refused by name — *Left out: Averin Capital, which you manage
rather than hold* — and what he holds of it is entered deliberately.

**Whose position it is, when the page says only “Eric Berry”.** The investor
account is in his own name and what he buys through it is the couple's, so the
Carta roster titles it to the Eric and Ariana Berry Estate. The portfolio
literally called *Eric Berry* is his IRA, which is the one place that
distinction is worth money: a partnership interest bought personally cannot sit
inside one. The institution now reaches the capital fold, so a statement read
off a page is titled the way a balance read off the same page already was, and a
statement dropped as a file — naming no site — is placed exactly as before.

Carta joins the readable sites with this. The application is the whole of
app.carta.com, named by the handful of log-on paths it is not, because the site
routes between an investor's portfolio, a firm's funds and a company's cap table
without ever changing the path.

Validation: 582 extension, 33 mobile and 134 API tests pass, and both apps
build. New coverage: two fund-sized figures refused at Carta and the same figure
kept at a broker, the C2V row titled to the estate rather than to the IRA of the
same name, that titling applying only where the institution is known, the
management company and the general partner left out by name with nothing
proposed for them, and Carta read on every application path and on none of the
way in. Not directly checked: the live Carta page, which is behind a sign-on —
the figures above came off the owner's own reading of it.
Archive: `release/erics-sidebar-0.6.216.zip`.

## One tag, drawn once, in the sheet both hosts load (0.6.218 / mobile 0.1.168)

**The phone was drawing a shared component as a bare span.** `Badge` lives in
`ui.js`, which both hosts ship, but its `.pill` was defined in `styles.css`,
which only the extension loads. Inside a wallet or a vault gate the phone was
saved by a second copy of the rule, `.travel-wallet .pill`; outside one it got
nothing. Measured in the live phone document, a tag in the restaurant
workspace came out as a 14px inline span with no border, no radius and no
muted ink — that is the status on every reservation result and every
available-time chip under it.

`.pill` now lives in `travel.css`, which both hosts load, beside the note that
already explains why a rule has to be there rather than in `styles.css`. The
wallet's own override turned out to be the same seven declarations written
under the wallet token names — `--wallet-line` and `--wallet-muted` resolve to
`--line` and `--muted` — so it was one tag drawn twice, and it is deleted. The
narrow-width rule that buys a tag's width back from its padding moved with it,
so the phone gets that at 320px too. Outside the wallet the tag's ink moves
from a hex of its own to `--muted`, which is what it already was inside one.

**The rule behind it is still open, deliberately.** A static scan says 67 of
the 129 classes `ui.js` emits are styled only in the extension's sheet, but
`ui.js` ships whole to the phone, so that number cannot tell a component the
phone renders from one it merely carries — `ranked-player` and
`connection-card` will never appear there. Answering UI-Q4 properly means
walking the phone's screens and scanning the rendered DOM for classes no
loaded sheet matches. Until that is done, a component both hosts render is
styled in a sheet both hosts load by precedent rather than by rule.

Validation: 585 extension and 33 mobile tests pass from an archive of this
release. Verified in the running phone at 390px, inside
`/app/unlocked.html`'s workspace shell: with the shared rule neutralised the
tag measures 14px / 0px border / 0px radius / inline, and with it 10px / 1px /
4px / inline-block. The extension's own tag is unchanged — "Taxable" beside a
portfolio name still measures 50.2 × 19px with the same border, radius,
padding and ink. UI-6's budget for `styles.css` drops 92 → 91. Native iPhone
and installed Chrome behavior were not directly tested. Archive:
`release/erics-sidebar-0.6.218.zip`.

## Every card you hold, looked up in one press (0.6.220 / mobile 0.1.170)

**Research knew one card at a time.** Naming a card brought back everything it
carries — the credits, what resets when, what has to be enrolled in — and that
is work nobody finishes by hand. But it only ever answered about the card just
typed, so a wallet holding six of them was six names to type, six waits, and six
reviews, and the cards that were already saved were the ones it could not be
asked about at all.

**Look up my saved cards** asks about every one of them. It appears beside the
intake once there is a card to look up, names each card as it goes, and comes
back with one review: a block per card, the benefits under it, and one **Save N
benefits across N cards** that files each under the card it came from.

**It proposes only what is missing.** A card filled in by hand, or one whose
benefits were read off the issuer's own page, already carries some of what
research finds — so a benefit the wallet holds under that card is not offered
again under another wording of the same name. Where a card never said what it
earns, the issuer's own line for it fills that blank, and nothing else about the
card is touched.

**And it does not stop to ask.** A name that fits more than one real product is
the one thing a sweep cannot settle, because settling it means asking, and a
sweep that stopped six times is the six presses it replaced. Those cards are
named when it finishes and left to the intake above, where choosing between
products belongs.

New coverage: a sweep looking up every saved card by the name the wallet holds,
proposing nothing the wallet already has under that card, leaving an ambiguous
name to the intake and saying which, filling in what a card earns only where it
said nothing, and one save filing each benefit under its own card. Validation:
587 extension, 33 mobile and 134 API tests pass from an archive of HEAD. The
sweep was reviewed at 380px against a synthetic wallet of two cards: the press
beside the intake, the progress it names, the review a block per card, and the
one action across them. Archive: `release/erics-sidebar-0.6.220.zip`.

## Nine accounts, three trusts (0.6.221 / mobile 0.1.171)

Morgan Stanley Online was read with the trusts in it, and every one of them
arrived as somebody new: nine accounts, nine proposed portfolios, an account
number in each name — *BERRY 2020 DES IRR TR -0607*, *-0639*, *-0640* — standing
beside the three trusts the ledger has held all along.

**The page abbreviates a title, and abbreviates it differently on the next row.**
The family trust is "BERRY 2020 IRR FAMILY TR" on two accounts and "BERRY 2020
IRRV FAMILY TR" on the third; the 2021 trust answers to both "IRR" and "IRREV";
the descendants' trust is "BERRY 2020 DES IRR TR" and is written out in full
everywhere else. None of those is what the trust is called on its own paperwork,
and none carries a fragment Chase or UBS are recognized by — which is the same
sentence UBS earned a roster with, and the same nine-portfolio result. So
`ACCOUNT_TITLES` gains a Morgan Stanley roster, and its fragments stop before the
abbreviated word, because that word is the one that varies: `berry2020irr` is the
family trust under either spelling and cannot be the descendants' trust, whose
name puts "des" exactly where "irr" would have to be.

**Two accounts name a product rather than a holder.** The Platinum CashPlus and
the Active Assets Account say nothing about who holds them, and both are the
estate's — so they are named in the roster rather than left to fall into it,
because a place holding several titles starts a portfolio of its own for an
account it does not recognize, and that is the right answer for a title nobody
has confirmed and the wrong one for these two. The fragments are short, and short
is safe only because the longest match wins: a trust's own Active Assets Account
says both "aaa" and the trust's name, and the trust's name is four times the
length.

**The second money column is inside the first.** Morgan Stanley prints Total
Assets and Available Cash against every account, and the cash is a part of the
total rather than a second statement of it — so counted as its own figure it put
**$21,200** of the estate's cash on top of the estate's own balance. Worse, at a
broker "available" is not even cash: the column is cash plus what could be
borrowed against the securities, which is money the account does not hold at all.
The rule that already refused a bank's available balance looked for the word the
account's own total used — "present", which is what the one bank looked at
happened to print, and what no broker prints. It now asks the question the other
way round: an available figure standing beside any other figure of the same
account is a part of that one, and an available figure standing alone is all the
account said.

Nothing about the reading changed, and no class was invented. The nine accounts
fold into the three trusts and the estate as one Liquid securities figure each,
which is what the ledger asks for — per class, per holder, per date, never per
account.

Validation: 588 extension, 33 mobile and 134 API tests pass from an archive of
HEAD, and both apps build. New coverage: the page's twelve accounts folded into
four portfolios with nothing proposed, each abbreviation resolved to its trust,
the two product accounts titled to the estate, a trust's own "AAA" account going
to the trust rather than the estate on the longer match, the cash column refused
and named in the line under the figures, the parts adding to the page's own
headline total of $31,732,021.04 after that headline is refused, and an available
figure standing alone still counted. Not directly checked: the live Morgan
Stanley page, which is behind a sign-on — the figures above came off the owner's
own reading of it.

## One column of money, and the heading back out of it (0.6.222 / mobile 0.1.172)

**A regression, and it was mine.** 0.6.215 gave the portfolio heading two
columns of its own — a name column and a total column — to stop a long trust
name pushing its own total onto a row underneath. It did stop that, and it
broke two things that matter more.

The heading's total no longer lined up with the figures it totals. Every class
figure in the ledger reserves the slot its row actions ride in, so they all end
on one edge; the heading was given its own layout and reserved nothing, so its
total sat 104px to the right of the column it heads. Measured at 374px: the
class figures ended at x=200, the heading total at x=304.

And the name column was whatever the total left. At 374px the amount and the
verb slot take 200 of a 275px row, so "Berry 2020 Descendants' Irrevocable
Trust" was handed 75px, broke into three lines, and the total sat across them.

**The heading is a name on its own line again, with the total underneath it,
in the same column as everything else.** Both lines now reserve the verbs' slot
from one shared declaration, so neither can drift from the other. Measured
after: every right edge in a group is identical — 233px at 374px, 147px at the
280px minimum — heading total and class figures alike, with no horizontal
overflow at either width.

That costs the heading a line, which is what the two columns were trying to buy
back. There is no room to buy: at sidebar width the amount plus the slot leave
under 80px, and 80px is not a name. Recovering it means taking the row actions
out of the flow, which is a change to how every row in the product is built,
not a change to this heading.

UI-27 in the register holds it: one column of money, every figure in a list
ending on the same right edge with a group's own total among them, and the slot
reserved in one declaration rather than two.

Validation: 589 extension and 33 mobile tests pass from an archive of this
release. The synthetic ledger was measured at 374px and at 280px with the
owner's own longest trust name and its real total substituted in, confirming
one right edge and no overflow. Native iPhone and installed Chrome behavior
were not directly tested. Archive: `release/erics-sidebar-0.6.222.zip`.

## A general partner is rarely one person’s (0.6.223 / mobile 0.1.173)

A position was all of its vehicle or it was nothing, and the funds the owner
runs are neither. He holds part of the general partner of each of his two
funds, one or more trusts hold the rest, and Carta prints the GP's whole
capital account — $2,119,150 committed, $850,000 called — under his own
investor account, beside a fund he simply bought into. Filed whole it is the
fund investors' money in his net worth; refused, as the last release refused
it, a real position disappears.

**An investment now records what share of its vehicle this portfolio holds.**
`WHOLE_SHARE` is 10,000 basis points, because 12.5% is a real answer and a
percentage with a decimal point is not an integer, and a position with no
share is the whole of its vehicle — which is what every investment filed
before this field existed is. One number, on the investment rather than on
each statement: changing it restates every figure the position has reported,
which is right for a correction and is the whole of what it can say. A share
that changed on a date would be a column on the statement, and nothing yet
asks for one.

`positionsOn` scales the statement figure by figure, rounded to cents, so the
capital account keeps saying what the vehicle reported while the ledger counts
what is this portfolio's: a GP at 35% carries $741,702.50 committed and
$297,500 called into Fund investments, and the row says **35% of the vehicle**
in front of them so no figure after it can be misread. A multiple is a ratio
and a share cannot move it. Nothing else in the ledger had to learn anything —
a position still reaches every total as a named class figure.

**Which means the same vehicle can be held twice.** `foldCapital` now matches a
statement to a holding *within the portfolio it resolved*, because his 35% and
a trust's 65% are two positions under one name; matched across the whole
ledger the trust's statement landed on his position and overwrote it at his
share. And a vehicle named in `MANAGED_VEHICLES` arrives at the share recorded
beside it — 35% for Averin — rather than being left out: *Averin Health
Opportunities GP I LLC at 35% — a vehicle you manage, so the statement states
the whole of it and this is your share. Change the share on the row if that is
wrong.* On a page of balances a managed vehicle is still refused outright,
because a GP's balance read as an account total has no called capital beside it
for a share to be a share of.

The share is editable in both places it can be met: **Share held here (%)** on
the investment form, between the asset class and the figures it scales, and on
the capital account review row, where the preview shows the position rather
than the statement so a general partner's whole account is never on the screen
as the owner's.

**And Edit now takes you to the form.** The records are read under Net worth
and the forms live under Figures, so pressing Edit on a position filled a form
on a tab nobody was looking at and the screen did not change at all — the share
this release adds would have been unreachable by the one path anybody would
take to it. `showEntry` selects the tab it opens the drawer on.

Validation: 591 extension, 33 mobile and 134 API tests pass from an archive of
this release, and both apps build. New coverage: the share stored, defaulted and refused outside 0.01–100%;
a GP at 35% and a trust at 65% summing to the vehicle with the statement
untouched behind them; a multiple unmoved by a share; a statement landing on
the portfolio's own position rather than the other holder's; and Averin filed
at its share with the row saying so. Reviewed in the ledger harness at 380px
and 280px, where a part-held GP sits directly above a position that is the
whole of its fund and says nothing: no page overflow at 280px, and the edit
form was driven in the browser to confirm it opens on the tab it lives on with
the share filled in.
Archive: `release/erics-sidebar-0.6.223.zip`.

## The fund that states its capital account in thousands (0.6.224 / mobile 0.1.174)

The Vista position is administered on iCapital, and pressing Read on its
reporting page found nothing. Not a wrong figure — no figure at all: a private
fund prints **USD 500K** committed, **341K** called, **392K** of net asset
value, and none of those is a currency symbol against a digit, an amount with
cents, or a grouped thousand, which is everything the page reader had ever been
told money looks like. Finding none, it fell back to sending the page whole,
and the six numbers the owner came for went off buried in chart axes,
navigation and three screens of disclosure.

**An amount abbreviated to a scale is an amount.** The reader now sees one, and
the model is told to write it out — 341K is 341000 — which is reading a figure
rather than computing one. A retirement plan is the one place those digits and
that letter are a name instead of a scale, so "401K" is taken out of the line
before the test and the balance beside it still counts. A chart's axis is
abbreviated the same way and was already held out.

**A capital account has to say which fund it is.** Nothing else on that page
does: a position has no account number, no kind of account and no institution
standing in for it, so *Eric Berry - iCapital-Vista Equity Partners Fund VIII
U.S. Access Fund, L.P.* is the whole of what ties this quarter's reading to the
one filed last quarter — and at 76 characters and eleven words it was far too
long to pass for the name of an account. A line that names a fund is kept for
its own sake now, the way a line naming an account already was. The date under
each tile comes with it: the letter ending an abbreviated amount is a scale and
not a word, so **392K** is as bare as 392,000, and the line under a bare figure
is its name or its date.

**Total Value is not what the position is worth.** It is the net asset value
plus the distributions already taken, and those are reported on their own, so
reporting it as the value counts them twice. The intake takes the NAV where a
source states both, and it now recognizes the shape this page states a capital
account in: a row of tiles for one investment rather than a table of rows, with
the investor and the account named in the selectors above them.

**iCapital joins the readable sites, and states positions rather than
balances.** One application per manager, each on that manager's own subdomain,
so the registrable domain covers every one of them and a second manager needs
no new entry. Nothing the server does separates signed in from signed out —
every path answers 200 with the same single-page shell, which then routes a
visitor with no session to `/login` — and the log-on form asks for an email
address and shows no password field, so the signal that settles Chase and
Schwab never fires. The application is named by the area the figures are on,
the way Coinbase's is. Like Carta, it states one investment's committed, called
and distributed capital beside the fund's own net asset value, and a figure
read there is refused as a balance and filed as a capital account instead; the
investor and the account both say "Eric Berry", which is also the name of the
portfolio holding the owner's IRA, so the roster titles the position to the
estate rather than putting a buyout feeder inside a retirement account.

Validation: 594 extension, 33 mobile and 134 API tests pass from an archive of
this release, and both apps build. New coverage: the Vista page read down to
473 characters with every figure, its label, its date and the fund's own name,
and the IRR and the chart axis left out; a plan name refused as an amount and a
plan's balance in thousands kept; iCapital read on the reporting page, on a
second manager's subdomain, refused on the way in and refused while the shell
is still loading. Not directly checked: the live page, which is behind a
sign-on — the reading above is of the page as the owner sees it, and the
signed-out shell was checked for its paths and its log-on form.
Archive: `release/erics-sidebar-0.6.224.zip`.

## An entity is a name and a number until it is asked for (0.6.225 / mobile 0.1.175)

**Seven trusts with five classes each is forty lines to scroll past before the
second name.** The ledger drew every class of every portfolio at once, so the
thing it is read for — what each entity is worth — was buried in the thing it
is read *with*.

**A portfolio is a disclosure now.** Closed, it is a chevron, its name, what
kind of account it is, and its own total. Opened, the classes, positions and
properties inside it appear in the block the heading opens, and one entity
opens without closing another. The ledger goes from forty-odd lines to one per
entity, and a total that was three screens down is on the first.

The closed heading carries everything the block would otherwise hide, which is
the part that is easy to get wrong: a portfolio whose newest figure is behind
the rest of the ledger says so on the line you can see, and so does one still
waiting to reach the cloud. A heading that hid the reason to open it would be
worse than the long list.

Which entities are open survives a redraw. The ledger refreshes itself while it
is visible, and a list that shut every minute would be unusable.

The heading's own verbs stop the press there rather than passing it to the
disclosure, so renaming a portfolio does not also open it.

**And the column of money holds.** An entity sits at the same inset open or
shut — closed it carries the open block's 1px border in nothing at all — so
opening one does not step the totals 8px sideways. Measured at 374px with the
settled ledger: every entity total and every class figure inside the open one
ends at x=224, with no horizontal overflow, and the same holds at the 280px
minimum.

The chevron leads the heading rather than closing it, because the right-hand
column of a ledger line is money and the two panels this list sits under —
Breakdown, Value over time — already open from a marker on the left.

New coverage: a portfolio renders closed with its own total on the summary and
its class lines inside the block rather than beside it; opening one leaves the
rest closed; and a press on a heading verb is spent on the verb. UI-28 in the
register states the general form — a list of groups opens one group at a time,
and a closed heading carries its own number and anything a reader needs before
deciding to open it. Validation: 596 extension and 33 mobile tests pass from an
archive of this release. Native iPhone and installed Chrome behavior were not
directly tested. Archive: `release/erics-sidebar-0.6.225.zip`.

## Each firm, quarter by quarter (0.6.226 / mobile 0.1.176)

The ledger has always answered what the owner is worth and nothing at all
about where it is held. A figure is filed under whose money it is, so the
estate's securities at Chase and the estate's securities at UBS are one
portfolio and one asset class, and the firm a reading was taken at was spent
on choosing that portfolio and then dropped. **How is UBS doing, as against
Morgan Stanley** had no answer in the stored rows — not a hard one, none.

**A firm is a code, and the code is what is stored.** `FIRMS` in
`finance-data.js` is one permanent number per institution, keyed by the site's
own id, so nothing new has to be maintained beside the registry that already
recognizes these places. A code rather than a name for the reason every
categorization in this ledger is one, and for a second that matters more here:
a portfolio's name is encrypted precisely so the database cannot say who banks
where, and an institution spelled out beside it would hand that back.
`account-sites.js` turns a code into the words on screen, where the one label
per place already lives.

**Institutions over time** is a closed disclosure under the ledger's own tab,
beside Value over time, and it reads like it because it is that question asked
of a narrower thing: a firm, its quarters, and what each is against the one
before. The series is computed off the figures rather than stored a second
time. A quarter is what the firm held at the end of it — the ledger's own step
function asked about one firm's rows — so an account read in March and not
since still counts in December at its March figure, which is exactly how it
counts towards net worth. A quarter nobody read is not a row at all, because a
flat line drawn through it would claim an observation nobody made. A quarter
covering less of the firm than the newest one draws no change against it and
says how much of it it covered. A figure carrying no firm — typed into the
form, or folded out of a dropped file that named no site — belongs to none of
them and is left out rather than gathered under a heading naming nowhere. The
day a quarter's figure was struck rides beside the quarter when it was not
struck in its closing month, because the heading claims a quarter that had not
finished when the figure was taken.

**UI-27 was broken in both lists, and in opposite directions.** A change with
nothing to compare against is an empty footnote, and the shared rule that hides
an empty one took its slot away with it — so the first quarter of a series
ended its amount 88px right of every quarter under it. A longer note did the
reverse, dragging its own amount left of the ones above. The slot is a fixed
width now and an empty one keeps it, so every amount in the panel ends on one
edge, Value over time included. The struck date is its own word rather than a
third thing in that slot, and wraps under the quarter at 320px instead of
holding the whole ledger 38px wider than the sidebar.

The panel shows nothing until the figures themselves start carrying a firm,
which is the change on the `firm-on-the-figure` branch — the fix for the
undercount where Chase and UBS overwrote one another — and that one needs a
deliberate rebuild of the figures table before it can be deployed.

Validation: 605 extension, 33 mobile and 134 API tests pass from an archive of
this release, and both apps build. New coverage: a firm's quarter as the step
function sees it, with an account read one quarter and carried the next; a
quarter nobody read left out; two firms in one portfolio and one asset class on
one day kept apart; a figure with no firm belonging to none; currencies kept
side by side; a partial quarter drawing no change; and the panel's headings,
struck date and one column of money. Checked in the ledger preview at 420px
and 320px. Archive: `release/erics-sidebar-0.6.226.zip`.

## A rule closes its heading, and money owns the right edge (0.6.228 / mobile 0.1.178)

**Two things a reading got wrong, and both were about a hairline.** The rule
under a holder's name was drawn on the name itself. A border on inline text
underlines the words and stops where they stop, so the rule ran half the width
of the list — and when a tag would not fit beside a long name it wrapped
*below* the rule meant to close the heading: "Berry 2020 Descendants'
Irrevocable Trust" with "Trust" hanging underneath its own line. The figures
then started on the rule rather than clear of it.

The rule belongs to whatever holds the whole heading. It now runs the width of
the list with the name, the tag and the date above it, and the figures begin
4px below it. UI-29 and UI-30 in the register: a rule closes the whole heading,
and nothing sits on a rule.

**And the entity list stopped hanging its totals in mid-air.** Every row held a
96px slot open for verbs that wait at opacity 0 until the row is pointed at, so
once a portfolio was closed to a single line there was nothing in that slot but
emptiness, and seven totals floated a third of the way in from the edge with a
void beside them.

A portfolio's own verbs now live in the block it opens, ruled off at its foot,
which is what this guide has always said a record that opens into a block
should do with them. The heading is a name, what kind of account it is, and its
total. Inside the block a class row's verbs float on a pointer, just left of
the figure they act on and on the row's own ground, so nothing reflows when
they appear; a finger has no hover and sees them always, so on touch they stay
in the flow and keep the slot that holds the column.

The result is one column: measured at 374px, every entity total and every class
figure inside an open one ends at the row's right edge, x=328. The entities
themselves are rows in a list rather than cards in a stack — a hairline between
two names and no eighteen-pixel gap on top of it.

New coverage: a heading title carries no border of its own and the heading does,
with air under it; a portfolio heading holds nothing to press but the heading,
and its rename and delete are in the block with the right accessible names.
Validation: 612 extension and 33 mobile tests pass from an archive of this
release. The reading was measured across eight synthetic holder headings — rule
on the heading, full width, every tag above it, 4px under it — and the ledger
at 374px with a pointer. Native iPhone and installed Chrome behavior were not
directly tested. Archive: `release/erics-sidebar-0.6.228.zip`.

## Two firms, two observations (0.6.227 / mobile 0.1.177)

$16,369,841 at Chase plus $26,925,389 at UBS was reported as $34,326,097, and
nothing on the screen said which nine million had gone. A figure was keyed by
portfolio, asset class and date; the roster deliberately folds Chase and UBS
into the same four family entities; both places state marketable securities;
and both were read the same afternoon. Three identical keys, so the second
reading wrote over the first — silently, because the device had just written
the first and therefore held exactly the revision the Worker expected of it.

**The firm is part of the key now.** `markRef` appends it only when there is
one, so a figure typed by hand keeps the address it has always had and a
reading off a page carries the site it came from. `heldOn` takes the newest
figure per portfolio, class **and** firm, so a trust holding securities at two
places is two live figures that add up rather than one that survives. The fold
stamps the firm the page was read at, and the ledger prints it beside a class
only where a portfolio holds that class at more than one place — a firm named
on every line would be a word repeated down a column that is read for its
money. Institutions over time, which shipped inert in 0.6.226, has figures to
read at last.

**The stored figures could not be migrated, so they were not.** A row cannot
say which firm it came from — that is the defect — so every one of them would
have had to land at firm 0, and each was already the survivor of an overwrite.
The owner asked to empty the ledger and re-read it. Every finance table was
exported to `~/erics-tools-backups/finance-before-reset-2026-09-20.sql` first,
then `finance_marks` was rebuilt on the new key and the portfolios, the
property, its valuation and the three rows left in the pre-ledger table were
deleted: 32 rows in total, none of them recoverable except from that file.
`finance-marks-rebuild.sql` is deliberately not part of `finance-schema.sql`,
which is applied routinely and is `CREATE TABLE IF NOT EXISTS` throughout — a
`DROP` inside it would empty the ledger on some later, unrelated deployment.

Validation: 611 extension, 33 mobile and 135 API tests pass from an archive of
this release, and both apps build. New coverage in `finance-sources.test.js`:
two firms in one portfolio and one class on one day kept apart, a figure with
no firm keeping its three-part address, the fold stamping the site it read, and
the ledger naming a firm only where a portfolio holds that class at two. The
deployed service was confirmed up and routing; an authenticated round trip
against it was not possible from here, so the first real proof is a page read
in the extension. Archive: `release/erics-sidebar-0.6.227.zip`.

## The card an issuer publishes nothing about (0.6.229 / mobile 0.1.179)

**Research reads the issuer's own pages, and some cards have none.** The
J.P. Morgan Reserve is invitation-only: Chase keeps no public page of its terms,
so the one press that looks up every card in the wallet had nothing to find for
it — and worse, the error it came back with ended the sweep, taking the cards
behind it with one card's silence.

**A card research cannot answer is now one card.** The sweep names it when it
finishes, carries on to the rest, and says the thing that does answer a card
like that: open its own page and read it there, where its credits, its benefits
and what it earns are all stated for the account that holds it.

**And where there is a published version of the same card, research uses it.**
A card offered only by invitation, only to a private bank's clients, or only as
an upgrade is usually a version of a product the issuer does publish. Research
may now answer from that product's pages — keeping the name of the card the
owner holds, citing the published product's page, and saying in the notes which
product the terms came from and that the issuer publishes none of its own.
Borrowed terms are never presented as the card's confirmed ones, and nothing is
borrowed from a product the card is not a version of.

New coverage: a card whose lookup fails named at the end while the card after it
is still looked up and still proposed, and nothing saved by the review that
holds it. Validation: 613 extension, 33 mobile and 135 API tests pass from an
archive of HEAD. Archive: `release/erics-sidebar-0.6.229.zip`.

## An override out-specifies, and a harness loads what its host loads (0.6.230 / mobile 0.1.180)

**The stray rule under every trust's name was a tie.** 0.6.228 took the border
off an inline heading title with `.group-name>.record-group-title`. That weighs
exactly what `.travel-wallet .record-group-title` weighs, so the winner was
whichever sheet came last — and a sheet cannot know where it comes. `gifts.css`,
`sizes.css` and `reminders.css` each import `travel.css`, and the side panel
loads all three *after* `finance.css`, so the shared rule is re-inserted last
and the border came back: a short line under each name, stopping wherever the
words stopped.

The override now carries the host class and wins on weight rather than on luck.
Proved both ways in the running panel: with the scoped rule in place every
heading title measures `border-bottom: 0px`, and with it removed they all
measure 1px, which is the defect exactly.

**The preview never had a chance of catching it.** It linked three of the side
panel's eleven stylesheets, so it showed a cascade the owner never sees, and an
override that was only winning on source order looked correct in it. The ledger
harness now links the side panel's sheets in the side panel's order, and a
check compares the two lists rather than trusting them — if the panel gains a
sheet and the harness does not, the suite says so.

Two rules out of one screenshot. UI-31: an override of a shared rule
out-specifies it and never relies on sheet order. UI-32: a harness loads what
its host loads, and a harness that needs fewer sheets needs a reason written
beside it.

Validation: 614 extension and 33 mobile tests pass from an archive of this
release, including the two new checks. The ledger was read at 374px with all
eleven sheets loaded — no rule under any name, one hairline between entities,
and the totals still ending on the row's right edge. Native iPhone and
installed Chrome behavior were not directly tested. Archive:
`release/erics-sidebar-0.6.230.zip`.

## The number is the only thing that says whose (0.6.231 / mobile 0.1.181)

Half of Morgan Stanley's accounts name no holder at all. The list calls them
Platinum CashPlus, AAA and Select UMA; the title is on each account's own page,
two lines under the number — *ERIC BERRY TTEE / BERRY AE 2021 IRREVOCABLE FAMILY
TR*. Three Active Assets Accounts on that list belong to two different titles and
read identically, so the fragment that filed **AAA -1785** to the estate last
release was a guess, and a wrong one: -1785 is the 2021 trust's, and the estate
was carrying its money.

**A holder can carry account numbers now, and a number outranks every fragment.**
The owner read the title off each account's page once; it is written down rather
than guessed from the list again, and an account number never changes. A fragment
is a resemblance and a number is evidence, so "aaa" can no longer take all three
Active Assets Accounts into whichever title happens to contain it. Nothing new is
stored anywhere: D1 still holds the portfolio a figure lands in, and nothing about
the account it came from.

The list's own rows are untouched by this — *BERRY 2020 DES IRR TR -0607* carries
its title in the name and the fragments still read it — and a number nobody has
looked up still names nobody, so its account proposes a portfolio of its own
rather than joining somebody else's. The account pages also spell the couple
*ERIC BERRY & ARIANA BERRY JT TEN*, which contains neither fragment the other
sites are known by, because the surname sits between the two names.

Validation: 613 extension, 33 mobile and 135 API tests pass from an extraction of
this commit's index, and both apps build. New coverage: all eight accounts placed
by number, two of them Active Assets Accounts of different titles; the account
pages' own wording for the couple and for both Cooper-trusteed trusts; a row
saying both "aaa" and a trust's name filed by its number rather than by either;
an unmapped number naming nobody; and the folded figure for the 2021 trust
carrying the $558.94 the estate used to hold.
Archive: `release/erics-sidebar-0.6.231.zip`.

## What is left to call is the fund's figure, not our subtraction (0.6.232 / mobile 0.1.182)

The Vista page states 500K committed, 341K contributed, 4K distributed, 392K of
net asset value — and **167K left to call**. The ledger worked that last one out
for itself, commitment less contributions, and got 159K.

Both are honest arithmetic and only one is right. A fund can **recall** a
distribution, which puts it straight back onto the unfunded commitment, and it
can call money **outside** the commitment altogether — an equalisation payment
from a late close, an organisational expense — which never came off it. Vista
does both: 341K contributed but 337K of it against the commitment, and all 4K
of the distributions recallable. Which dollar is which is knowledge only the
fund has, and no subtraction here can recover it.

So a capital account now carries what the statement says is left to call, and
that figure wins. It is NULL when nothing states one, which is almost always,
and the subtraction answers exactly as before — including for every row already
filed. Zero is an answer rather than an absence: a fund saying nothing is left
is not a fund that did not say. The intake asks for the figure only where the
source prints one of its own and is told never to derive it, because a derived
one would overwrite the one the device derives better. It is never carried
forward from last quarter either — a commitment is the same number until it is
not, and what is left to call is a different number by definition.

The reading review and the investment form both show it, with the subtraction
as the box's placeholder so leaving it empty says what it will be.

**The other two derived figures were already right.** The multiple has always
been (value + distributions) ÷ contributions — 1.16× here, exactly what the
page prints as Net MOIC — and the position's worth is still the net asset
value, because the distributions are cash that arrived in an account the ledger
counts on its own.

`finance_capital` gains a nullable `unfunded` column: additive, applied with
`tools-api/finance-capital-unfunded.sql`, and every row written before it reads
as "work it out". The revision string grows a fifth segment only for a row that
states the figure, so an older extension's queued save is never refused for a
field it has never heard of.

Validation: 613 extension, 33 mobile and 135 API tests pass from an archive of
this release, and both apps build. New coverage: the stated figure stored,
returned, revisioned and cleared through the API; zero kept as an answer and a
negative refused; the position taking the statement's 167K and falling back to
159K without one; and the multiple unchanged at 1.16×. Not directly checked:
the live page, which is behind a sign-on — the figures above are from the
owner's own view of it, and the reading itself was run against the deployed
intake, which returned the commitment, the contributions, the distributions and
the NAV as one capital account.
Archive: `release/erics-sidebar-0.6.232.zip`.

## One vehicle, one capital account, several holders (0.6.233 / mobile 0.1.183)

The share that arrived with 0.6.223 could say a general partner was 35% his. It
could not say who held the other 65%, and entering the trust that does meant a
second investment with a second copy of the same capital account — two sets of
figures for one vehicle, kept in step by hand, drifting the first time Carta
stated a new one and only one of them was updated.

**An investment can now be mapped onto a vehicle already held.** `follows` is a
holding number on the position: the position it points at is where the
vehicle's statements are filed, and a follower reads them and scales them by
its own share. Carta states $850,000 called against the GP, it is filed once,
and his 35% reads $297,500 while the trust's 65% reads $552,500 — with nothing
typed against the trust at all. The next figure off the page moves both. The
link is resolved rather than trusted: a source that has been deleted, or
dropped by an older client that never knew the field, leaves the position
reading its own statements rather than reading nothing, and a cycle stops where
it started.

**Same vehicle as** is the field, on the investment form between the share and
the figures, listing every position that holds its own statements. Choosing one
takes the figure boxes away, because they are the vehicle's and are already
filed: the second copy this exists to prevent cannot be typed. The field is not
there at all until the ledger holds something to point at.

A reading does the same by itself. A vehicle the owner manages is one capital
account however many portfolios hold a piece of it, so reading a second
holder's Carta entity proposes that holder's position and points it at the one
already held rather than starting a second statement stream. A fund he merely
invested in is not shared — two holders of an LP interest each have a capital
account of their own, and linking those would report one investor's balance as
the other's.

Two edges are now stated rather than discovered. Deleting the position that
holds a vehicle says how many others read its figures and will have none. And a
follower's form holds no claim on the statement on screen, so saving it can
neither move nor delete a statement another portfolio owns.

Validation: 616 extension, 135 API and 33 mobile tests pass from an archive of
this release, and both apps build. New coverage: the link stored, defaulted,
and refused when it points at itself or out of range; a trust reading the same
statement at its own share and moving when the next one is filed; a statement
filed against a follower by an older client ignored; a broken link and a cycle
both resolving; a managed vehicle's second holder proposed as a follower while
an LP fund's is not; and the form writing a holding and no capital account, the
figure boxes gone, the list showing 65% of a statement nobody typed. Reviewed
in the ledger harness at 380px and 280px, which gained a trust holding the rest
of that general partner: no page overflow at 280px, and both delete
confirmations read as they should.
Archive: `release/erics-sidebar-0.6.233.zip`.

## A portfolio's verbs ride on its heading (0.6.234 / mobile 0.1.184)

*"Looks weird when I expand an entity."* Opening a trust drew its two figures,
then a hairline, then twelve pixels of nothing, then a pencil and a bin sitting
alone at the foot of the block. The verbs belong to the name three lines above
them; at the foot they read as something the last figure was asking to have
done, and the rule over them was one more boundary in a list that already draws
one per row.

**They ride at the end of the heading line**, which is where a class figure's
verbs ride at the end of its own — the same component, the same reserved slot,
the same behaviour: floating just left of the total under a pointer, appearing
on hover, costing no width; taking room in the flow under a finger, which has
no hover. The heading is also the press that opens the group, so a verb on it
prevents that press rather than moving off it: pressing Rename opens the form
and leaves the group exactly as open as it was.

**On touch the heading wraps.** Three verb widths beside a name and a total
leave 43px for the name at 280px, which is one word per line. There the name
takes the line and the total follows underneath, in the same column the class
figures land in — what UI-27 has said about a heading since the ledger had one.
On a pointer the verbs cost nothing and the heading stays a single line.

**UI-33** names the general case: a record's verbs ride on its own line and a
group's on its heading line, never in a row of their own at the foot of the
block it opens. `tests/finance-ledger.test.js` holds it on the rendered ledger —
the verbs are in the heading, no row survives at the foot, and a press on one is
prevented from toggling the group. DESIGN.md stated both arrangements in two
paragraphs, which is how the second one got written; the paragraph that
permitted a row at the foot is the one that went.

Validation: 616 extension, 33 mobile and 135 API tests pass from an archive of
this release, and both apps build. Checked in the ledger preview with an entity
open at 1024px with a pointer and at 304px emulating touch: every figure in the
block ends on one edge, the heading is one line on a pointer and two on touch,
and no row of verbs is left at the foot. Archive:
`release/erics-sidebar-0.6.234.zip`.

## Look for the card where it is actually written down (0.6.235 / mobile 0.1.185)

**Research only ever read the issuer's own pages.** That is the right first
answer and the wrong last one: a card offered by invitation, to a private bank's
clients, or only as an upgrade has no page of the issuer's to read, and the
release before this one had research fall back to the published product the card
is a version of. Which is a good answer, and not the first one — because a card
like that is usually written down somewhere, just not by the bank that issues
it.

**So research searches for the card itself first.** A page about that card which
is not the issuer's — a card review, a reference site, a press piece — is
preferred to the sibling product's official terms, and the sibling is the second
answer rather than the only one. Either way the name stays the card the owner
holds, the citation is the page the terms were actually read on, and the notes
say that the issuer publishes none of its own and where these came from. Terms
from anywhere but the issuer are never presented as the card's confirmed ones,
and only a page the model actually opened may be cited — which was always the
check, and is what the check's own words now say.

Validation: 616 extension, 33 mobile and 135 API tests pass from an archive of
HEAD. Archive: `release/erics-sidebar-0.6.235.zip`.

## One cascade for every harness, and a quieter kind (0.6.236 / mobile 0.1.186)

**The stray-rule bug could have hidden in nineteen more places.** 0.6.230 fixed
the ledger harness to link the side panel's eleven stylesheets, because a
preview that links three of them shows a cascade the owner never sees. Every
other harness still linked one to four. So the fix went one level up: a single
`tests/panel-cascade.css` holds the panel's sheets in the panel's order, and
the seventeen harnesses that preview a panel screen link that one file. The
check compares the file to `sidepanel.html` and then requires every harness to
use it, so a sheet added to the panel and forgotten in a preview fails the
suite. The three that preview another host — the settings site, the restaurant
workspace — name that host in the check and are compared against it instead.
One of them, the draft preview, turned out to be linking a path that does not
resolve from `tests/` at all, so it had been previewing with no styles.

**And the same tie bit once more, in the same hour.** Setting the account type
as quiet text needed `.portfolio-kind`, which weighs exactly what `.pill`
weighs — and the element carries both classes, with `.pill` living in
`travel.css`, which three later sheets import again. Co-occurring classes tie
as surely as the same class does. The rule is scoped now, and the check names
this case too.

**What the account type looks like.** It qualifies the name, so it is set like
a qualifier: 11px muted text following the name rather than a bordered tag. A
box around two words on every row is a second thing to read on every row, and
at sidebar width it pushed half the trusts' names onto a line of their own with
the box stranded underneath. The three panels above the list — Breakdown, Value
over time, Institutions over time — sit closer together as well.

Validation: 616 extension and 33 mobile tests pass from an archive of this
release. The entity list was read at 374px, and the tones, gifts and reading
harnesses were opened under the panel cascade to confirm they render as the
panel renders them. Native iPhone and installed Chrome behavior were not
directly tested. Archive: `release/erics-sidebar-0.6.236.zip`.

## A private fund is Fund investments, not a liquid security (0.6.237 / mobile 0.1.187)

Read off a statement rather than off iCapital, the Vista position landed in
**Liquid securities** — money that could be sold this week. It is a ten-year
partnership interest.

Nothing in the reading was careless. The intake's own list of classes never
mentioned `funds` at all, and it said "an ETF or an equity fund is stocks"; a
model shown *Vista Equity Partners Fund VIII* under Alternative Investments and
asked whether that is equity answers yes, correctly. The device then folds
stocks into Liquid securities — rightly, for stocks — and a capital commitment
came out the other end as cash-like.

**Two fixes, because one of them is a prompt.** The intake is now told what the
class is for: a position in or a commitment to a private fund is `funds` —
private equity, buyout, growth, venture, private credit, a feeder or access
fund into one, an SPV, a co-investment, anything filed under Alternative
Investments — however much stock the fund itself owns. And the device no longer
depends on being told: a figure whose own line names a private fund is filed as
fund investments whatever class the reading gave it, the way a stock plan and a
UBS alternatives account already were.

**Recognized by what only a private fund says, never by the word "fund".** A
mutual fund and an ETF have "fund" in the name and are marketable securities,
which is the distinction the class exists to draw. So either the words that
mean private markets and nothing else, or a fund or partnership named with a
series number — *Fund VIII*, *Partners III*, *Ventures 2* — which is how a
private fund is named and a public one is not. *Vanguard Total Stock Market
Index Fund* says neither and stays liquid.

It reads the figure's own line and not the account around it, for the reason
the stock-plan rule does: one fund among twenty holdings must not make the
other nineteen illiquid, and an entity's ordinary brokerage account is titled
to an LLC without holding a partnership interest at all.

Validation: 617 extension, 33 mobile and 135 API tests pass from an archive of
this release, and both apps build. New coverage: seven private-fund names filed
as fund investments against a reading that called them stocks, three public
funds left as liquid securities, and an account named after a partnership
keeping its own total liquid.
Archive: `release/erics-sidebar-0.6.237.zip`.

## Joint is a couple, and a credit line is theirs (0.6.238 / mobile 0.1.188)

Morgan Stanley's list names the couple's own accounts *Joint -0615*, *-0616*,
*-0617* and nothing else, so three of them proposed three new portfolios holding
**$15,389,853** between them, standing beside the estate that already holds the
rest of the couple's money. A fourth proposed one to hold nothing at all: *LAL
-3340*, a Liquidity Access Line, which names a lending product rather than a
borrower and reads $0.00 while it is undrawn.

Joint is the couple, here: every other title behind this sign-on is a trust, and
a trust is never held jointly. So the estate answers to "joint" as well as to
"ericberryariana", which is how each account's own page writes them, and the four
numbers join its list — the line included, because it is secured against those
accounts and the debt is theirs. It files under the estate as a liability rather
than as a portfolio named after a lending product.

Validation: 617 extension, 33 mobile and 135 API tests pass from an extraction of
this commit's index, and both apps build. New coverage: the three Joint accounts
and the credit line titled to the estate with nothing proposed, and their three
balances folded into one figure.
Archive: `release/erics-sidebar-0.6.238.zip`.

## A fund is one investment, and the page that states it is a table (0.6.239 / mobile 0.1.189)

Pressed on the real iCapital page, Read answered *No account figures were
found* — on a page showing six of them. The reconstruction it was built
against was a list of lines; the page itself lays the row of tiles out as a
**table**. So the figures arrived as one row, `341K | 4K | 392K | 395K | 1.16x
| 7.92%`, under a header row the page never shows — and the loose lines that
carried *Contributions*, *NAV* and the date were then dropped as duplicates of
those cells. The reading said what it saw: a row of numbers naming neither a
column nor a fund.

**A cell only silences the line that says the same thing when its row has said
it.** A row without a single non-figure cell has named nothing, so it no
longer suppresses anything — and a table whose rows and header are all figures
is not sent at all, because it tells a reader nothing it could act on. A table
that does name its columns is read exactly as before, loose copies dropped and
header attached.

**And a named fund is now a position, not a line in a class total.** The
ledger keeps one amount per portfolio, asset class and date, so two funds
folded into Fund investments are one number: Vista and KKR Health add up,
neither can be seen, and the next reading that shows only one of them writes
its figure over both. A fund with a name of its own — a series number or a
partnership suffix — is filed as the investment it is, with its own row, its
own commitment and its own capital account, and so is any holding inside an
account the page files under private markets. Only the page's own heading over
several of them stays a class figure, because it names none of them.

A broker page states what a position is worth and never what was committed to
it, so a fund read that way carries its value and leaves the rest of the
capital account to the fund's own statement rather than zeroing it. An account
merely titled to a partnership is still an account: the test is the figure's
own line, so one fund among twenty holdings does not make the other nineteen
illiquid. And a portfolio that does not exist yet keeps the old behaviour,
because two folds proposing the same new portfolio would offer it twice.

Validation: 619 extension, 33 mobile and 135 API tests pass from an archive of
this release, and both apps build. New coverage: the tile table dropped with
every label, figure, date and the fund's name surviving beside it; a named
table still read as one; two funds filed as two positions under the estate
with nothing added together; and the bucket heading left as a class figure.
Archive: `release/erics-sidebar-0.6.239.zip`.

## One account in three holds the funds (0.6.240 / mobile 0.1.190)

Morgan Stanley gives each trust's accounts the same name and a Total Assets
figure each, and says nowhere that one of the three holds that trust's private
funds. Read faithfully off the page, **$4,404,037** of fund commitments counted
as marketable securities — money that cannot be sold this week sitting in the
half of the ledger that can.

The owner is the only source for what is inside an account a page declines to
describe, so the three are named by number — one per trust, beside the UBS
accounts already named that way — and what is left under each title is the
managed money beside them. Each trust now reads as two lines, Fund investments
and Liquid securities, which is the question the classes exist to answer.
Nothing else moved: the same accounts are titled to the same trusts, and the
page's own headline still equals the sum of its parts.

Validation: 619 extension, 33 mobile and 135 API tests pass from an extraction
of this commit's index, and both apps build. New coverage: the fund account and
the managed accounts of all three trusts folded apart, and no class forced on
the estate, whose accounts nobody has described that way.
Archive: `release/erics-sidebar-0.6.240.zip`.

## A capital account addressed to Eric Berry is the estate's (0.6.241 / mobile 0.1.191)

Carta and iCapital each said so in their own roster entry, and away from those
two the rule did not exist. A capital account statement dropped as a file
names no site at all, so the site's roster answered nothing and the name was
matched against the portfolios directly — where the portfolio literally called
*Eric Berry* is his IRA. A partnership interest bought personally cannot sit
inside one, and that is exactly where it went.

The answer does not depend on which administrator sent the statement, so it is
no longer written per site: `STANDING_TITLES` is the owner's own answer about
his structure, read whenever the institution's roster says nothing. *Eric
Berry*, *Eric Z. Berry*, *Eric and Ariana* and *Ariana Cooper Berry* are the
Eric and Ariana Berry Estate; *Celsie* is Celsie LLC. The longest fragment that
appears wins, exactly as it does for an institution's own roster, so a name
contained in another name cannot take its statements. A holder the standing
roster does not know still matches a portfolio by name and still proposes one
when it matches none.

It is read for a capital account and nothing else. A balance at a broker is a
different question — an account titled *Eric Berry* there may well be his IRA,
and the registration printed on it says so — but a capital account is a
partnership interest, and one of those is the couple's however the paperwork
addresses him.

Validation: 621 extension, 33 mobile and 135 API tests pass from an archive of
this release, and both apps build. New coverage: the same statement filed to
the estate with no institution, at one whose roster does not name him, and at
one that has no roster at all; a trust still matching its own portfolio; and
the longest-fragment rule.
Archive: `release/erics-sidebar-0.6.241.zip`.

## The couple hold funds too (0.6.242 / mobile 0.1.192)

Joint -0615 is the couple's fund account, and the list says so no more than it
did for the trusts: all three Joint accounts carry the same name and a Total
Assets figure each. It joins the three named last release, so **$5,093,706**
moves out of the estate's liquid line and into Fund investments beside it.

The estate now reads the way the trusts do — what is in funds, what is managed
beside it, the cash, and the credit line — which is the whole question the two
class groups exist to answer.

Validation: 619 extension, 33 mobile and 135 API tests pass from an extraction
of this commit's index, and both apps build. New coverage: the couple's three
Joint accounts folded into a fund line and a liquid one, with the undrawn line
still filed as their liability.
Archive: `release/erics-sidebar-0.6.242.zip`.

## A card is good at shops, not only at categories (0.6.243 / mobile 0.1.193)

**Best card compared categories, and a card's best rewards are often not one.**
A rebate at one named shop, a partner discount, a rate that only applies through
the issuer's own programme: research reported them as prose in the notes, where
nothing could compare them, and the comparison went on answering with the
category rate — so a card handing back 10% at Saks lost to one earning 3x on
department stores.

**A bonus rule may now name the merchant it is good at.** Named, the merchant is
what makes the rule apply — whatever category the reading chose for the purchase
— and it applies nowhere else: at Saks the rebate; at the shop next door, the
base rate. A rule naming no merchant is matched on the category exactly as
before. Research is asked for these by name, and the merchant is an ordinary
field of the rule, so one can be added or corrected by hand and survives every
later save.

**And what a card gives beyond a rate is now said beside it.** The wallet knows
the credits, discounts and memberships filed under each card; buying at Uber,
the card carrying an Uber credit says so under its own result, with what is left
of it this period and whether it still needs activating. None of it moves the
money — a monthly credit is not a rate on this purchase, and spending twice does
not earn it twice — so the arithmetic stays what it was and the thing the
arithmetic cannot see is on the screen beside it.

**Research was asked for all of it.** Both lookups now want everything a card
gives rather than its headline: every rebate at a named merchant, every partner
discount, every fee waived, every included programme — and a merchant discount
names its merchant, so it can be found again when the owner is buying there.

New coverage: a rebate at a named merchant compared where that merchant is and
nowhere else, a category rule still matched on its category, a merchant
surviving a card's save, one name inside another read as the same shop, and the
wallet's perks at a merchant found by a word of its name while a used one,
another card's and an unmentioned merchant's are not. Validation: 621 extension,
33 mobile and 135 API tests pass from an archive of HEAD. Archive:
`release/erics-sidebar-0.6.243.zip`.

## Entities is a section, and a total is read with its pair (0.6.244 / mobile 0.1.194)

The Net worth tab had grown three disclosures — Breakdown, Value over time,
Institutions over time — and then ran the entities underneath them as a bare
stack of rows with no head and no bounds. Four things at one level of the
screen, three of them boxes that open and one of them loose: the loose one read
as the page's remainder rather than as the section it is, and there was no way
to put it away to reach the three above it. It is a disclosure now, with the
same banded head and inset block as its neighbours, and it is the one that
starts open, because the ledger is what the tab is opened to read.

The totals above it are read in pairs, and there are two of them. **Net** and
**As of** share the first line; **Assets** and the **Liabilities** standing
against them share the second, the liability in parentheses and in the danger
ink, so what is held and what is owed are one glance apart instead of two rows.
The block is a grid rather than a wrapped row, which is what keeps the second
pair in the first pair's columns at every width down to 280px.

**Unfunded** is gone from that block. It was never a total of the ledger —
nobody can demand all of a commitment today, and the money is neither held nor
owed — so as a fifth figure among four it was a number the eye had to discount
every time it read the top of the tab. It is still there where it answers
something: on the Private investments breakdown, beside the commitment it is
unfunded against, and on the position itself.

And an amount is now one word wherever either host draws it. A total printed
"$7,496," on one line and "850" on the next in a 374px sidebar, which reads as
seven thousand; a currency figure has no break point a reader recovers from,
because the comma that takes the break is the comma that carries the magnitude.
`.record-line > .record-figure` had said as much since the wallet was written,
but only in the sheet the extension alone loads and only for a record line. It
is on `.amount` now, in the sheet both hosts load.

Two rules were extracted from this and added to the register: UI-34, an amount
is one word, with a check that holds the list of classes rendering money and
requires each to declare it; and UI-35, sections at one level of a screen all
open the same way, checked on the rendered ledger. A third thing was measured
and left open as UI-Q5 — `overflow-wrap:anywhere` is set 32 times across the
two hosts, right for a masked account number and wrong for a trust's name, and
sorting them is a pass of its own.

Validation: 623 extension, 33 mobile and 135 API tests pass from an archive of
this commit's base plus these hunks, and both apps build. Reviewed in the
finance ledger harness against the panel's own cascade at 374px and at the
280px minimum: the totals hold two columns with nothing wrapped and no
horizontal scroll, and an entity opens into the shared inset block with its
figures on the one money column. Archive:
`release/erics-sidebar-0.6.244.zip`.

## Connection settings only when something is wrong (0.6.246 / mobile 0.1.196)

Needs attention drew Refresh and Connection settings side by side on every
visit, so a clean "6 of 6 sources checked" still sat under a button asking to
reconnect. Every other tool already swapped one for the other. Needs attention
does the same now: Refresh while it can reach its records, Connection settings
in its place only when the device has no token or not one source answered. A
partial failure keeps Refresh, since retrying is what fixes it. Recorded as
UI-37 and checked in `tests/attention-tools.test.js`. Archive:
`release/erics-sidebar-0.6.246.zip`.

## Research works out what a point is worth (0.6.247 / mobile 0.1.197)

Researching a points card left its value at 0¢, opened every field of Card
terms, and refused to save until the owner typed a cents-per-point figure.
Research now fills it in from the program's own published redemption value for
that card — cash or travel portal, whichever is higher, never transfer
partners — and falls back to 1¢ with a note when it finds none. Card terms
stays shut after research, and the notes are facts rather than offers to do
more. Recorded as UI-38 and checked in `tools-api/tests/cards.test.js`.
Archive: `release/erics-sidebar-0.6.247.zip`.

## Value over time starts at the first full picture (0.6.248 / mobile 0.1.198)

A private fund's capital account arrives a quarter late, so the Vista fund's
30 June statement stood alone as "2026 Q2, $392,000, 1 of 38 figures" above an
$82 million Q3. That row was not a smaller net worth, only an emptier ledger.
Value over time now begins at the first quarter that holds every figure, and a
quarter before it is left out rather than explained. The capital account itself
is untouched and still counts in every quarter after its date. Checked in
`tests/finance-ledger.test.js`. Archive: `release/erics-sidebar-0.6.248.zip`.

## A pinned grid column rejoins its row, and What was read is a Copy button (0.6.249 / mobile 0.1.199)

iCapital's Investment Summary pins Year and CCY to the left in a container of
its own, so each row on the screen is two row elements. Read element by
element, "Year | CCY" stood as the whole header, the grouped column headers
were dropped, and four rows of figures arrived with no year or column, which
the reading rightly refused. Grid rows are now joined by `aria-rowindex`,
cells ordered by `aria-colindex`, and a two-row grouped header is said as one
row ("Contributions Cumulative"). What was read is now a single "Copy what was
read" button beside the Read button, shown only when a reading found nothing.
Checked in `tests/statement-intake.test.js` and `tests/finance-snapshot.test.js`.
Archive: `release/erics-sidebar-0.6.249.zip`.

## Nothing before 2026 Q3 (0.6.250 / mobile 0.1.200)

The ledger's history starts in 2026 Q3, when it was first filled in.
`HISTORY_START` in `src/finance-data.js` floors every dated history — Value over
time and each firm's quarters — at 1 July 2026, so a figure dated earlier, like
the Vista fund's 30 June capital account, is read as part of Q3 rather than as
a quarter of its own, and its June date is not printed against Q3. The figure
itself keeps the date its statement states. Checked in
`tests/firm-history.test.js` and `tests/finance-data.test.js`. Archive:
`release/erics-sidebar-0.6.250.zip`.

## A capital account survives being read twice (0.6.254 / mobile 0.1.204)

The Worker parses the model's answer and the device parses the Worker's again.
The first pass renames a capital account's `fund` to `name` and `vehicle` to
`stated`, and the second read only the model's words, so every capital account
came back with no fund name and was dropped. That is why the iCapital page,
with all six figures in front of it, still said "No account figures were
found". The device now accepts either spelling, and grid cells whose text wraps
("Remaining / Commitment") are read as one value. Checked in
`tests/finance-data.test.js` and `tests/statement-intake.test.js`.
Archive: `release/erics-sidebar-0.6.254.zip`.

## Card research finds every benefit (0.6.256 / mobile 0.1.206)

Researching the J.P. Morgan Reserve returned two benefits, because the one page
read was the rewards programme agreement, which names only the credits that
touch points. Benefit research now reads the benefits page and guide to
benefits as well, checks every kind of benefit a card carries — credits,
lounges, Global Entry, elite status, memberships, travel, purchase and phone
protections — and has the time and output budget for twenty or more. Card
notes are facts, never commentary on the document read. The review lost its
box inside the editor, sets each benefit's fine print smaller under its amount,
and puts the issuer link with the card. Recorded as UI-39. Archive:
`release/erics-sidebar-0.6.256.zip`.

## Finance details open on a page of their own (0.6.260 / mobile 0.1.210)

The side panel answers what it all comes to and takes figures in; the ledger is
read on its own page. Finance in the panel now shows the net figure and its
date, what is owed against it, how much could be sold this week (one bar,
liquid in forest and illiquid in brass), each entity's total, and **Open
details**, which brings `finance.html` to the front — or opens it — without a
second copy. Statements, page readings and entries by hand stay in the panel.

The page leads with the figure beside the line its quarters draw (once two
quarters hold the whole ledger), then where the money is — every class under
one bar, liquid and illiquid in two columns, account types in a third — then
the entities beside the quarterly table, the private positions as one table
(committed, funded, returned, unfunded, value and multiple, with how much of
each commitment has been called), the houses with what is owed and what is
left, and each institution's quarters side by side. Every row keeps its verbs.
The phone shows the same page as its Finance tool. A save in the panel reaches
an open page at once, and the reverse. Shared: `components/charts.js` (a line
and a bar of parts, positioned through the CSSOM because the phone forbids
inline style attributes — which also restores the share bars behind breakdown
lines there) and `components/finance-overview.js`. Recorded as UI-45. Checked
in `tests/finance-overview.test.js` and `tests/finance-ledger.test.js`;
previews at `tests/finance-page-preview.html` and
`tests/finance-ledger-preview.html`. Archive: `release/erics-sidebar-0.6.260.zip`.

## Each institution's return, net of the cash moved (0.6.261 / mobile 0.1.211)

Institutions on the ledger's page is now one card per firm, side by side: what
is there, the return since the firm was first read in full, how much of the
change it earned and how much it was handed, a small line of that return over
every reading, each quarter's value, cash, earnings and return, and the cash
itself. The return is time-weighted: periods run between full readings, cash
is weighted by how long it was there (Modified Dietz), and the periods are
chained, so a firm handed $500,000 is not read as having earned it.

Cash is recorded under **Enter by hand → Cash in or out** in either the panel
or the page — an institution, Added or Taken out, an amount (typed as
"$500,000" if you like) and a date — or from **Record cash in or out** on a
firm's card, which opens the same form with that firm chosen (UI-46). It is
a new ledger row, `f<firm>-<date>` in the new `finance_flows` table, one net
amount per firm and day: a second movement on the same day joins the first.
It moves no balance; the next reading does. Cash moved before a firm's first
full reading is before the record starts, and cash moved since its latest
reading counts from the next one — each card says which. `components/firms.js`
and `firmQuarters` are gone; their rules — the step function, a quarter
nobody read is not a row, a partial reading is not an observation, currencies
are never mixed — carry over to `firmPerformance` in `firm-history.js`, checked
in `tests/firm-history.test.js`. Apply `finance-schema.sql` before deploying.
Archive: `release/erics-sidebar-0.6.261.zip`.

## Recording cash on a firm's card says so (0.6.262 / mobile 0.1.212)

The **+** on each institution's card is now the words **Record cash in or
out**. Beside the balance the + read as the balance's sign, and it did not say
what it would add. It still appears when the card is pointed at, and a phone
shows it before the balance. There is no longer a glyph for adding in
`ui.js`: a glyph with no words carries only a verb on the record it sits on
(UI-46).
Archive: `release/erics-sidebar-0.6.262.zip`.

## The Tools menu stays in view (0.6.264)

The header is pinned to the top of the panel. As a tool scrolls, the Eric's
tools brand row scrolls away and the band holding the **Tools** toggle stays,
so switching tools never needs a scroll back up. Opened while pinned, the menu
scrolls within the panel instead of running past its foot, and the draft
view's roster block now pins under the Tools row rather than behind it. The
offsets are the `--app-bar-*` properties in `styles.css`; the extension alone
is affected, since the phone draws its own menu.
Archive: `release/erics-sidebar-0.6.264.zip`.

## Subscriptions reads a statement without asking anything first (0.6.265 / mobile 0.1.214)

Reading a statement no longer asks for an account nickname or shows the text
pulled out of the file. The dropped file appears as the shared file card and is
read as soon as it arrives; the card it was charged to comes off the statement
itself ("Amex Platinum"), with anything that could be part of an account number
removed, and a service found on another card's statement joins the record
already saved (UI-38, UI-42). **Read** appears only for a file that could not be
read then. Finance, Taxes and Subscriptions now share one `AttachmentCard` in
`ui.js`, with Remove on the file's name line (UI-47).

Each subscription is one line with its price in the column, then its cycle,
card and next date — an unknown cycle or price is left off rather than spelled
out, and Active is not said (UI-48). A possible subscription offers **Confirm**
and **Not recurring**. Charges and cheaper alternatives share one drawer per
record, and **Find cheaper alternatives** is offered only for an active service,
searching the market the browser's locale names instead of a country field.
The Worker's reading returns the statement's card and writes notes only for a
real ambiguity; deploy `tools-api` with this release.
Archive: `release/erics-sidebar-0.6.265.zip`.

## Today's weather on the home screen (0.6.266 / mobile 0.1.215)

Both home screens now open on the day where the owner is: **Today in
Manhattan**, what to wear (*Bring a heavy jacket*, *Bring a light jacket*,
*Wear a sweater, no jacket*, or *No jacket or sweater*) over the day's range,
and — when rain is more likely than not — **Bring an umbrella** with the hours
it is likely in. The layer is set by the coldest the waking hours will feel,
about five degrees warmer than a general chart, because the owner runs a
little cold. It is worked out once a day per device, on the first look, from
the device's own location (the extension now holds the `geolocation`
permission) or, failing that, the city the connection comes from, and read
back from the encrypted store for the rest of the day. The Worker's new
`/v1/weather` route answers it from Open-Meteo and Nominatim and stores
nothing; deploy `tools-api` with this release. See
[WEATHER.md](../docs/WEATHER.md).
Archive: `release/erics-sidebar-0.6.266.zip`.

## The weather reads as the day, not as a list (0.6.267 / mobile 0.1.216)

The home screen's weather was set like the birthday runs under it — a heading
in capitals, the range as grey fine print, the umbrella ruled off as a second
record. It is now one reading: a glyph of the sky (the sun in brass, every
other sky in forest), the range in Georgia at the panel's lead-figure size,
*Partly cloudy · Manhattan* small beside it, and what to wear underneath, with
the umbrella's hours on its own line. No heading and no rules (UI-49). The sky
is the commonest over the waking hours from each hour's weather code, or rain,
storms or snow when one is likely; the Worker now asks Open-Meteo for those
codes, so deploy `tools-api` with this release. A day already worked out in
0.6.266 is worked out once more, to pick up its sky.
Archive: `release/erics-sidebar-0.6.267.zip`.

## Disconnect clears clothing sizes, and every store comes from one registry (0.6.268 / mobile 0.1.217)

The extension's disconnect named its stores by hand and had left Sizes out: an
unsynced size edit did not stop a disconnect or a token change, and the
encrypted sizes copy stayed on the device afterwards. Both hosts now build
their stores from `src/private-resources.js` and walk it to disconnect — every
copy or none, and nothing while a change is waiting. The Travel wallet's
disconnect and token change ask every store before clearing their own, not
only Best card's. `tests/private-resources.test.js` reads `src/` for any store
a tool opens and fails if the registry leaves it out; the phone's own test
holds `capabilities.js` to building its stores from the registry.
Archive: `release/erics-sidebar-0.6.268.zip`.

## The replacement drawer (0.6.274 / mobile 0.1.223)

A new tool for things liked enough to buy again: the paint colour, the pillow,
the cable, the cartridge, the running shoe. Each is what it is, the exact
variant — the answer, at reading size under the name — and where it was
bought, a shop's name or the page, which the row opens from its own glyph.
Copy takes the variant for a shop's search box. Quick add files a favourite
said in a line. Offline and on the phone like every record tool; the Worker's
`/v1/replacements` needs `replacements-schema.sql` applied before it deploys.
See [REPLACEMENTS.md](../docs/REPLACEMENTS.md).
Archive: `release/erics-sidebar-0.6.274.zip`.

## Purchase advisor: one purchase, one answer (0.6.275 / mobile 0.1.224)

Three tools each knew one thing about a purchase — Best card the rate, the
wallet the credit and what was left of it, the reward programs the offer — and
answering "what do I pay with" meant reading all three. **Purchase advisor**,
a new tool in both hosts, takes one description (*I'm buying a laptop from
Dell for $2,000*), reads it the way Best card does, and answers in one block:
**Pay with** the card, the figure it comes to, one line per thing that makes
it up with its money down the right edge — the rate, each credit filed under
that card at this merchant with what is left of it, each offer on that card in
the program's own words — and **Conditions** under it: an offer still to be
added, a credit still to activate, a minimum spend and whether the purchase
meets it, the rule's own requirement, its date. The next card is named with
how far behind it is; **Other cards** opens to the rest. A program's offer that
names no card is listed **With any card**, and an issuer's offer on a card with
no rates here is named rather than ranked. What an offer is worth is read from
its own sentence (`Spend $599 or more, get $100 back`, `10% off`, `up to
$50`), and a sentence with no figure is listed and added to nothing.
`purchase-data.js` does the arithmetic and ships to mobile; AI reads the
description and chooses nothing. The tool writes to no store: it reads the
cards, the wallet and the catalogues as this device keeps them, and a refresh
that finds them changed works the answer out again. See
[PURCHASE_ADVISOR.md](../docs/PURCHASE_ADVISOR.md). Archive:
`release/erics-sidebar-0.6.275.zip`.

## Home in the Tools menu (0.6.276 / mobile 0.1.225)

The home screen was reachable only in Current tab mode on a page no tool
claims, so on Gmail, a finance site or a draft room there was no way back to
it. **Home** now leads the sidebar's Tools menu, above the tools, and choosing
it keeps the home screen open as tabs change, like any selected tool. It is
`HOME_CAPABILITY` in `capabilities.js`, the same entry the mobile launcher's
Home tile draws from. Archive: `release/erics-sidebar-0.6.276.zip`.

## No UX cues (0.6.277 / mobile 0.1.226)

The Gmail panel said *Open a message, then expand it.* under its heading, and
the owner asked for that and every line like it to go: the app is his alone, and
a screen that tells him how to use it is clutter. Gone are the notes under
fields saying what to type or that a key is stored encrypted, the sentences
under a recommendation saying what it rests on, the settings-page keyboard
shortcut, the draft board's "keep ESPN open", the toggle's on/off legend, the
reminder calendar's "checked once a month", the wallet's masking and disconnect
explanations, and the finance card's "a return starts with the next reading".
Empty states keep their first sentence and lose the instruction after it. The
rule is UI-17 in [UI_RULES.md](../docs/UI_RULES.md), now checked for every
static note in a component: `tests/ui-rules.test.js` holds the allowlist of
the three that remain. Archive: `release/erics-sidebar-0.6.277.zip`.

## Restaurant search, rebuilt (0.6.278 / mobile 0.1.227)

"I don't think the restaurant search works well." It did four things wrong at
once, and this release is the first phase of the redesign in
[docs/RESTAURANT_SEARCH_SPEC.md](../docs/RESTAURANT_SEARCH_SPEC.md): it
called a citation a verification, it took a time-of-day selector for a table,
it researched everything again when the date moved, and it showed each
restaurant twice — once in a shortlist and once under Availability.

The form is one field — a name, a misspelt name, or a dinner in words — a
city, and a Date · People · Time · Window row, with more dates and more sizes
behind a toggle and the preferences behind a disclosure. The words are read
deterministically: "exactly", "under", "no" and an allergy require; "prefer"
and "near" lean; a short phrase that describes nothing is a name. After
submitting, the form folds to a line of chips saying what was understood, and
the standing Upper West Side preference and the four excluded areas carry over
unless the request names one of them.

Research now returns claims, not links: discovery quotes the sentence each
fact was read in, and the Worker reads up to eight of those pages itself and
marks a claim **read from the source** only where the passage, with its
figure, is on the page. A requirement passes only on such a claim, in the
publication's own units; everything else folds under **Could not verify** with
the missing fact named, and nothing is padded to five. Ranking is
deterministic and explained: only the dimensions asked for take part, an
unknown scores nothing, and each result says its reason and its one
compromise.

One block per restaurant carries its own availability. A time counts only
inside the page's reservation region, enabled, under the selected date and
exact party; "no tables" needs the provider's own message for that party.
Checks run two at a time and one per site, twelve pages and a minute per
pass, the first three choices automatically and the rest on **Check remaining
restaurants**. Changing the date, party or time rechecks; nothing is
researched again. Reopening restores the last search with its observations
and their ages and starts nothing. The phone shows one **Check on Resy** per
provider with the date filled in, rebuilt as the date changes.

New shared modules: `restaurants.js` (the controller both hosts mount),
`restaurant-data.js`, `restaurant-ranking.js`, `restaurant-history.js` (the
`restaurants` store in `private-resources.js`, which replaces the phone's
`restaurant-cache.js`); the Worker gains `source-fetch.js` and the
`restaurant.discovery` task. Phases B–D — persisted venues and staged routes,
recovery offers and live adapter acceptance, saved restaurants and feedback —
are listed with their state in [RESTAURANTS.md](RESTAURANTS.md).

Validation: the extension, mobile and API suites pass on a clean export of
the commit, with 31 restaurant tests across R01–R11, R14–R20, R24, R25 and
R27 of the spec's regression table. Reviewed in `tests/restaurant-preview.html`
at 1440px, 390px and 280px and in the phone shell at 375px; live OpenAI
discovery and live provider pages were not exercised.
Archive: `release/erics-sidebar-0.6.278.zip`.

## Say it in one sentence (0.6.284 / mobile 0.1.233)

Restaurants takes the whole request in one box: *Sushi for 3 in the LES within
15 minutes of 12:15 this Saturday*. A new `restaurant.intent` reading
(`POST /v1/ai-connections/:id/restaurant-intent`) takes the day, the hour, the
window either side, the party and any city out of the words and into the
controls, now behind **Details**; the rest of the words are what the research
looks for and are still read deterministically, so no model decides a
requirement. A hand-set control stands over the words until the words about it
change, and the summary says when it did. Saying Sunday instead of Saturday is
read again and rechecks the same restaurants without new research. Time takes
any quarter hour and Window runs from exactly to ± 3 hours, plus any other
value the words named; discovery is told the hour, so a lunch search favours
places that serve lunch that day. What was understood shows as soon as it is
read, above the research. Also: times outside the window read in 12-hour
time, cuisines are capitalised, a quiet action on the phone no longer draws
as the loudest button, a clock time is never read as a budget, and a text area
shows the placeholder it is given (the purchase advisor's was dropped too).

## Fields side by side are one family (0.6.285 / mobile 0.1.234)

*"These dropdowns are ugly — make sure they're fixed … and make sure nothing
like this is ugly in the app."* While a search ran, Restaurants' Time, Window
and Menu dropdowns turned into grey slabs of faded text beside boxes that had
not changed at all. A dropdown now takes a text box's weight, inset and height
(its trigger is a button element and had taken a button's), a date box stands
level with its row, and disabled is one look for every field of every kind:
dimmed to half on its own fill with the ordinary cursor. Recorded as UI-55 in
[docs/UI_RULES.md](../docs/UI_RULES.md) and held by `tests/ui-rules.test.js`.
`Button` no longer drops its variant when it is given a class as well, which
had left Restaurants' time slots and location choices as the browser's own bare
buttons.

The same rule, swept across both hosts: focus is the ring alone for every
field; a hovered dropdown firms its edge and keeps its fill; a touch screen
gives every field in a form the same 44px and 16px, not the dropdowns alone;
Rewards' Notes, the Best card and Pay purchase boxes, the Settings playground
and Email's drafted reply lose their own faces for the family's; Draft capture's
fields are built as fields; Quick add's button stands level with its box on the
phone; the find field on the full-tab pages keeps its Filter density; and the
shared `Toggle` is the same switch on the phone as in the extension, where it
had been a bare checkbox.

## Find fields are filters, and a paused verb is half (0.6.286 / mobile 0.1.235)

What the UI-55 sweep reported and did not fix. DESIGN.md holds the field
above a record list to the Filter density, and only Travel and Taxes drew it
that way, from a copy of their own in `travel.css` that tied with the field
rule and still set 13px under a finger, so iOS Safari zoomed the page into
it. Gifts, Sizes, Replacements, Rewards, Health, Personal information, the
saved-data library and Draft capture's player search drew theirs at the size
of the fields they filter. `FindField` in `ui.js` now draws every one, and
`select.css` sizes it once by setting the family's own tokens: 34px, 13px and
the quiet line under a pointer, 44px and 16px under a finger and on the phone.
A `Field` with no kind is a text box now, so Rewards' *Which card do you
have?* is no longer a search box.

A row's verbs, disabled while their tool saves, dimmed to .4 on a finger, on
an opened travel record's number line and on the ledger's page, and under a
pointer stood at full ink, because the rule revealing them out-weighed the
disabled one; the ledger page's Record cash in or out did the same. They are
paused rather than gone, so they are dimmed to half with the ordinary cursor
wherever they show (UI-56), and still wait unseen at rest under a pointer.

The draft preview had loaded no stylesheet since 0.6.236: under
`<base href="../">` its link reached the server root. It links
`tests/panel-cascade.css`, and so do the whole panel's harness and the Settings
layout, which the UI-32 check never looked at because they are not named
`-preview`. The check now resolves every link on every page under `tests/`
and requires the file to exist.

Held by `tests/ui-rules.test.js`: a find-field check (nothing but `FindField`
asks for a search box, every tool's view draws its find field through it, the
Filter and touch sizes, and no sheet in either host sizes a text box with the
family's weight), a disabled-half check across both hosts' sheets, and the
rewritten UI-32 check — each shown failing against 0.6.285's sources. Reviewed
with synthetic data at 380px and 280px under a pointer, at desktop width on
the full-tab pages, and on the phone at 390px and 320px.

## Travel planning (0.6.288 / mobile 0.1.237)

Saved hotel and flight requests now carry comparisons with dated sources, exact room/fare evidence, full-trip totals, terms and separate conditional benefits. Research is scoped to the request and stale offers need a recheck. Provider sign-in checkpoints preserve where an assisted browser search resumes. The same records and pending edits work offline on mobile.

This is an agent-assisted browser workflow; refreshing saved research does not launch an unattended search. See [Travel planning](../docs/TRAVEL_PLANNING.md).

## Travel source coverage (0.6.289 / mobile 0.1.238)

Travel planning now lists portals, metasearch, agencies and deal sites in one
Source picker, with explicit unsearched coverage on both hosts. Parsed requests
survive sign-in and source retries without losing earlier criterion ids. Open
search dialogs take priority over long result lists. Session-bearing provider
URLs are stripped before research checkpoints are saved.

Travel passes also capture encountered Amex and Chase offers into Rewards,
with partial coverage, bounded reads and visible capture failures. Chase Offers
& Travel is now a supported catalogue. See [Travel planning](../docs/TRAVEL_PLANNING.md)
and [Rewards capture](../docs/REWARD_PROGRAMS.md).

## Cancelled reward accounts (0.6.290 / mobile 0.1.239)

Cancelled cards remain in Wallet history. Account-specific offers, linked credits,
benefit imports and payment recommendations exclude them. Other active accounts
of the same product and shared points balances remain usable. Travel offer capture
checks the saved wallet before importing offers.

## All-source travel research (0.6.291 / mobile 0.1.240)

Search all sources opens a dedicated results page, runs the supported providers
sequentially and saves source checkpoints. Exact observed offers carry quoted
product, scope, price and terms evidence; incomplete offers remain unverified.
See [Travel planning](../docs/TRAVEL_PLANNING.md) for limits and sign-in handling.

## Travel results-page follow-up (0.6.292)

Saved-trip query parameters no longer prevent the results page from accessing
its configured AI connection. Dynamic same-site search URL changes discard the
stale action and read the page again, within the existing step limit. Foreign
pages and other extensions remain rejected. These fixes were found by running
the live all-source flow. Publication is included in the subsequent combined
release after the concurrent navigation work completes.

## Travel model response recovery (0.6.293)

Malformed JSON and nonexistent control indexes get one correction attempt
before a source is marked blocked. No browser action runs from the invalid
response. Network failures are not retried. Covered by focused regression tests;
publication joins the next combined release.

## Travel field state (0.6.294)

Travel research focuses destination/date/guest fields before filling and reads
their labeled current values on the next step. Unrelated text and credential
values remain excluded. A changed field invalidates a stale action. Regression
tests cover focus, changed values, and private-field exclusion.

## Net worth from before the ledger (0.6.315 / mobile 0.1.258)

Net worth on dates before 2026 Q3 is kept as a stated total, one per date in
`finance_totals`, and draws the line back past the ledger's first reading. The
ledger's own figures take over from that reading, so the two never stand side by
side. A stated total has no figures under it and is added to nothing. Chart
dates are also spaced by where they fall in time, so two neighbouring quarters no
longer print over each other. Apply `finance-schema.sql` before deploying.
Checked in `tests/finance-data.test.js`, `tests/finance-overview.test.js` and
`tools-api/tests/finance.test.js`. Archive: `release/erics-sidebar-0.6.315.zip`.

## Reminders leads with Due soon (0.6.319 / mobile 0.1.262)

The first section of Reminders was headed Needs attention, the name of the
roundup on Today. It is now **Due soon**, and no section inside a tool may take
another tool's name (UI-72). No record or rule about what is due changed.
Checked in `tests/ui-rules.test.js`. Archive: `release/erics-sidebar-0.6.319.zip`.

## Needs attention goes to where each thing is done (0.6.320 / mobile 0.1.263)

Pressing any row goes to where it is dealt with (UI-73): a credit to use opens at
its issuer on the right card, as a benefit to set up already did; a stale portfolio
opens the account page of the firm holding most of it, or the tab figures are added
on; a renewal opens the provider's page; everything else opens its own record, in
view, rather than the top of a tool. The arrow still opens a row in place. Benefit
names with "Visits" or a plus sign are now found on Amex's page. Checked in
`tests/attention-tools.test.js` and `tests/card-update.test.js`. Archive:
`release/erics-sidebar-0.6.320.zip`.

## Photos of a passport or license (0.6.321 / mobile 0.1.264)

A Personal information record can hold a photo of a document's front and back,
with or without a number beside it. Each is redrawn on the device (no camera
location or time), encrypted there with the passkey's key, and stored where the
Worker cannot open it. Show opens them for a minute, Download saves a copy, and
they work offline once downloaded. They are not in the Drive backups. Apply
`personal-schema.sql` before deploying. The design is in
[docs/PROTECTED_SECTIONS.md](../docs/PROTECTED_SECTIONS.md#photos-of-a-document).
Checked in `tests/vault-gate.test.js`, `tools-api/tests/finance.test.js` and
`tools-api/tests/backup.test.js`. Archive: `release/erics-sidebar-0.6.321.zip`.

## Financial planning (0.6.322 / mobile 0.1.265)

A new section under Money. Give it a trust document — a file, a Google Drive
link, or a sentence — and it reads out what defines the trust, for review
before anything is saved. Each trust then shows its assets from Net worth, its
documents as Drive links, and its terms with the article each came from. A
second tab keeps the year's lifetime gift, GST, annual and New York figures,
with what each person has used and has left. See [docs/PLANNING.md](../docs/PLANNING.md).
Needs `planning-schema.sql` applied before the Worker is deployed.
Checked in `tests/planning-data.test.js`, `tests/planning-tool.test.js` and
`tools-api/tests/planning.test.js`. Archive: `release/erics-sidebar-0.6.322.zip`.

## Taxes: history (0.6.323 / mobile 0.1.266)

Taxes has a second tab, History, behind the passkey. It reads the amounts off
the documents already filed in Drive, when asked, and shows them by year, asset,
type or taxpayer with the years charted; every total opens to the documents it
rests on. An estimate gives way to its final form, a second copy counts once,
and what the reading was unsure of waits under Check. See
[docs/TAXES.md](../docs/TAXES.md#history).
Needs `tax-figures-schema.sql` applied before the Worker is deployed.
Checked in `tests/tax-history.test.js` and `tools-api/tests/tax-figures.test.js`.
Archive: `release/erics-sidebar-0.6.323.zip`.

## Financial planning: limits named as limits (0.6.325 / mobile 0.1.268)

The Exemptions tab headed the law's figures with the year alone, so they read as
an amount used or left. They are now headed as the year's limit per person, under
what each person has used. Whoever made a saved irrevocable trust is listed
there, with used as Not recorded until a gift or gift tax return is added.
`tools-api/scripts/planning.mjs` saves a record read outside the app. Checked in
`tests/planning-data.test.js`. Archive: `release/erics-sidebar-0.6.325.zip`.

## Subscriptions read from every card (0.6.326 / mobile 0.1.269)

Subscriptions has Read cards: it opens each issuer the wallet has an open card
with, reads about two years of charges over the session already there, and lists
what recurs. Each service says what its cards give back: refunded, not set up, on
a different card, or an offer not added. What needs setting up comes first. The
finding is done on the device, with no AI. The phone shows the list and has no
button. See [attention and subscriptions](../docs/ATTENTION.md#reading-the-cards).
Checked in `tests/recurring-data.test.js`, `tests/card-activity.test.js` and
`tests/subscriptions-tool.test.js`. Not yet run end to end on a live account.
Archive: `release/erics-sidebar-0.6.326.zip`.
