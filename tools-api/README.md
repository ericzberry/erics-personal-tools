# Eric’s AI settings service

Worker: `https://tools.ezberry.net`. Existing D1 database: `erics-personal-tools`, binding `DB`.

The extension-only settings page is `chrome-sidebar/settings.html`. Open it with the `ericberry` address-bar keyword (Tab, Enter), the extension’s Options menu, or Settings in its sidebar header. Chrome must have the extension installed and enabled. It is not a hosted website or a custom URL scheme.

The page uses extension messages. A service-worker bridge accepts only the exact installed settings and sidebar pages, keeps the extension access token in trusted local storage, and calls this fixed Worker. Other websites and content scripts cannot invoke settings operations. No `externally_connectable` or web-accessible page is declared.

## Storage and API

Every endpoint requires `Authorization: Bearer <API_TOKEN>`. This is a personal, single-owner API; a bearer token grants access to the owner’s connections. It is separate from a Cloudflare account token and from AI provider credentials.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/health` | Checks authentication and schema; reports version 2 |
| GET | `/v1/ai-connections` | Lists connections with `hasApiKey`; never returns a key |
| PUT | `/v1/ai-connections/<uuid>` | Creates or updates a connection |
| DELETE | `/v1/ai-connections/<uuid>` | Removes a connection and its key |

PUT accepts `{name, provider, model, baseUrl, apiKey?, revision}`. Supported providers come from the shared registry described in [AI integrations](PROVIDERS.md). Custom providers additionally accept `apiFormat`: `chat`, `responses` or `anthropic`. Revision is null for creation; use the returned revision to update or delete. DELETE accepts `{revision}`. Conflicts return 409; reload connections before editing again. API URLs, if supplied, must use HTTPS and exclude embedded credentials, query parameters and fragments.

Keys and connection fields are encrypted together with AES-256-GCM in `ai_connections.value`, with random nonces and the connection ID as authenticated additional data. IDs, revisions and timestamps remain available for querying. Encryption uses `SETTINGS_ENCRYPTION_KEY`, a separate 32-byte hex Worker secret. Blank/omitted keys on page edits keep the saved key; the remove-key toggle explicitly sends an empty string. Changing provider or API URL without a replacement key clears the old one. The Worker decrypts internally and only returns masked settings. Possession of the access token does not reveal saved keys through these endpoints, but permits replacement and deletion.

Bodies are limited to 64 KB, SQL uses bound parameters, responses disable caching, and no website CORS access is granted. The extension omits cookies and rejects redirects. Provider calls and credential testing are now implemented; see [AI integrations](PROVIDERS.md). It does not upload ESPN or Gmail data. The previous `/v1/records/*` endpoints are retired; any legacy rows are left untouched.

## Deployment

1. `npm ci`; sign in with `npx wrangler login --device` if necessary.
2. Copy `wrangler.example.jsonc` to ignored `wrangler.jsonc` and set the existing database ID/account ID. Do not create another database.
3. `npx wrangler d1 execute erics-personal-tools --remote --file=schema.sql` adds the table without dropping legacy data.
4. Set secrets with `npx wrangler secret put API_TOKEN` and `npx wrangler secret put SETTINGS_ENCRYPTION_KEY`. The first is a random access token of at least 32 characters; the second is 64 hex characters from 32 cryptographically random bytes. Do not change the encryption secret without decrypting/re-encrypting existing records first.
5. `npm test`, then `npm run deploy`. It first runs `scripts/check-config.mjs`, which stops the deploy if `wrangler.jsonc` lacks anything in the template; running `npx wrangler deploy` directly skips that check.
6. In `../chrome-sidebar`, run tests, `npm run build`, reload the unpacked extension and open Options.

The access token for this installation is in the ignored `.env.extension-token` file; the encryption key is in ignored `.env.settings-encryption-key`. Both are owner-readable only and excluded from extension builds. Retain the encryption key securely to preserve access to saved settings; do not paste it into the extension. Local emulator test secrets belong in ignored `.dev.vars`.

## Verification

Tests cover authentication, AES-GCM storage, masked responses, key retention/removal, destination changes, revision conflicts, validation and deletion. Node tests use SQLite and require Node 22.13+. The extension also tests the message boundary, page add/edit/delete flow and component architecture. Live checks use a temporary synthetic connection and remove it afterward; personal provider keys are not needed. Native Chrome registration of the options page and keyword requires reloading the installed extension.


## Rewards sync

`POST /v1/ai-connections/:uuid/card-benefits` accepts `{name}` — a rough or exact credit card name — and returns `{card, benefits}`: one wallet `card` entry and the benefits it carries, each already in the wallet's entry shape, or `{matches:[{name,note}]}` when the name fits more than one real product. It requires an OpenAI connection, web-search evidence, and the issuer page it cites to be one the search actually opened. It stores nothing; the owner reviews and saves. See [REWARDS.md](../docs/REWARDS.md).

`GET /v1/rewards` returns `{entries, revision, updatedAt}`; `PUT /v1/rewards` accepts `{entries, revision}`. This single-owner wallet lives in `rewards_wallet`, encrypted with the existing `SETTINGS_ENCRYPTION_KEY` and protected by `API_TOKEN`. A stale revision returns 409. Entries are validated, IDs must be unique, the request limit is 64 KB, and at most 500 entries are accepted. Emptying the list removes its saved entries. No bank or airline API connections are created.

`GET /v1/rewards/programs` (and `/snapshot`, for offline synchronization) returns `{records}` — one catalogue of published offers per reward program. `GET /v1/rewards/programs/:id` returns `{catalog}` or `{catalog: null}`; `PUT /v1/rewards/programs/:id` accepts a reading taken from the program's own site and returns the stored result. These live in `program_catalogs` (apply `npx wrangler d1 execute erics-personal-tools --remote --file programs-schema.sql`), encrypted with the same key and protected by the same token. The write folds the reading into what is already stored rather than replacing it, so simultaneous readings from two browsers cannot lose offers or reset how long the owner has had one, and a partial reading — one taken somewhere other than the program's full listing — may add and update but never retire an offer. The request limit is 256 KB because a whole catalogue is one document, and at most 500 offers are accepted. Only programs in the shared registry are addressable; anything else returns 404. See [reward programs](../docs/REWARD_PROGRAMS.md).

`GET /v1/perks` (and `/snapshot`) returns `{records}`, one document per card product or membership with its perks as sentences. `POST /v1/perks/next` looks up the next product that is due and returns `{record, remaining, added}`; the hourly trigger does the same, one product a run, each at most weekly. Apply `npx wrangler d1 execute erics-personal-tools --remote --file perks-schema.sql` before deploying.

The extension migrates legacy device records only after acknowledgement and refreshes the D1 wallet when opened and once a minute while visible outside editing. Apply the additive schema before deploying the Worker.

`/v1/wallet` is the wallet's records about itself — a binding from a page's card name to a saved account, an opportunity resolution, a per-currency valuation, a points goal — through the same generic record store over `wallet_records` (apply `npx wrangler d1 execute erics-personal-tools --remote --file wallet-schema.sql`): `GET /v1/wallet` and `/snapshot`, `GET/PUT/DELETE /v1/wallet/:uuid` with the usual revision and `operation` semantics, and `GET /v1/wallet/capabilities` for the schema version and record kinds. `chrome-sidebar/src/wallet-data.js` validates every record on both sides. See [REWARDS.md](../docs/REWARDS.md).

## Restaurant research

`POST /v1/ai-connections/<uuid>/restaurant-intent` reads one typed request — `{text, city, today, now}`, with today and the time on the destination's clock — into the outing it describes (the `restaurant.intent` task, no web search): `{reading:{mode, name, request, city, date, endDate, people, maxPeople, time, window}}`, where `request` is the words with only the day, hour, window and party taken out. The prompt lists the next fifteen days with their weekdays, so "this Saturday" is looked up rather than counted, and frames the words as untrusted data. `readingFromJSON` in `restaurant-data.js` checks every field and drops one that fails rather than guessing; words that are not a request for a meal at all come back at 422 in the model's own sentence. The model never decides a requirement: the client reads `request` deterministically, exactly as it read the whole text before.

`POST /v1/ai-connections/<uuid>/restaurants` accepts a legacy `{search}` (the `restaurant.research` task, answered as before) or a v2 `{intent}` (the `restaurant.discovery` task). Both use the saved OpenAI key and the central policy, require live web-search sources, and filter ungrounded restaurant and booking URLs. The v2 path returns candidates with typed claims: discovery quotes the sentence each fact was read in, then `src/source-fetch.js` reads up to eight of those pages itself — HTTPS only, public hosts, three revalidated redirects, ten seconds and one megabyte each, no credential of ours — and marks a claim `supported` only where the quoted passage, with its figure, is on the page near the restaurant's name; otherwise it stays `unknown` with the reason. Neither path returns live reservation inventory. The extension separately reads rendered booking pages, with `restaurant.availability` handling uncertain layouts through the existing generate endpoint. Research has a 120-second provider timeout plus the source reads; other requests retain their existing limits. See [restaurants](../chrome-sidebar/RESTAURANTS.md).
## Travel wallet

## Taxes and Google Drive

`/v1/drive/*` files tax documents into the owner's Drive. Apply
`npx wrangler d1 execute erics-personal-tools --remote --file drive-schema.sql`
and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` with `npx wrangler secret
put`; without them the routes report that Drive is not configured rather than
failing. The refresh token is encrypted with the same `SETTINGS_ENCRYPTION_KEY`
and never leaves the Worker. `GET /v1/drive/callback` is deliberately outside
the access-token check, because Google's redirect carries none; a single-use
`state` this Worker issued stands in for it. `POST /v1/drive/plan` resolves a
destination and returns a ticket, and `POST /v1/drive/upload` takes the file
itself with that ticket — the one route whose body is not JSON, capped at 20 MB
by its declared `Content-Length`. Consent, the scope and the one-time Google
Cloud setup are in [docs/TAXES.md](../docs/TAXES.md).

Apply `npx wrangler d1 execute erics-personal-tools --remote --file tax-figures-schema.sql` before deploying `/v1/tax-figures`, the same generic encrypted store over `tax_figures`, one record per filed document. `POST /v1/ai-connections/:id/tax-figures` reads the amounts off one document's passages and saves nothing. See [Taxes](../docs/TAXES.md#history).

Apply `npx wrangler d1 execute erics-personal-tools --remote --file travel-schema.sql` before deploying the travel endpoints. `GET /v1/travel` returns only record metadata; authenticated `GET /v1/travel/:id` retrieves a number and notes. Authenticated `GET /v1/travel/snapshot` returns full records for encrypted offline synchronization. `PUT` and `DELETE` require the current revision (null for new records). A `PUT` may also send `operation`, a lowercase UUID naming that write: it becomes the new revision, and repeating the same write after it landed returns the record instead of 409. An operation equal to the base revision, or one that is not a UUID, is ignored and a revision is minted as before. Records use the existing AES-GCM encryption key with travel-specific authenticated context. The phone and extension use the same authenticated endpoints. Service-worker caching excludes all API responses.

Apply `npx wrangler d1 execute erics-personal-tools --remote --file reminders-schema.sql` before deploying `/v1/reminders`, which is the same generic record store over `reminder_records`. It validates a reminder's anchor date and repeat interval and never computes a due date; the device works out what today means. `POST /v1/ai-connections/:id/capture` reads one short typed note into a record one of the record routes already accepts, and returns 422 with its own explanation when the note names nothing datable. `/v1/gifts` is the same again over `gift_records` (apply `gifts-schema.sql`), `/v1/sizes` once more over `size_records` (apply `sizes-schema.sql`), and `/v1/replacements` over `replacement_records` (apply `replacements-schema.sql`). See [reminders](../docs/REMINDERS.md), [gifts](../docs/GIFTS.md), [clothing sizes](../docs/SIZES.md), [the replacement drawer](../docs/REPLACEMENTS.md) and [quick add](../docs/QUICK_ADD.md).

Apply `npx wrangler d1 execute erics-personal-tools --remote --file planning-schema.sql` before deploying `/v1/planning`, the same generic store over `planning_records`. `POST /v1/ai-connections/:id/planning-intake` reads a trust document (up to 300,000 characters, an image, or a scan) and saves nothing. `POST /v1/ai-connections/:id/planning-scan` takes a raw PDF of up to 25 MB and returns the provider's id for it; the next intake reads and deletes it, and it expires in an hour regardless. See [financial planning](../docs/PLANNING.md).

`/v1/calendar/birthdays` reports whether the Google connection can read a
calendar and what the last birthday sweep did; `POST /v1/calendar/birthdays/scan`
runs one now, and `{restart:true}` makes it forget which events it has already
settled. Apply `npx wrangler d1 execute erics-personal-tools --remote --file
calendar-schema.sql` before deploying them, and reconnect Google so the consent
covers `calendar.readonly` — an existing connection keeps working and simply
reports that it cannot read a calendar. The sweep also rides the hourly
`triggers.crons` entry, where it runs at most once every thirty days. It writes
ordinary rows into `reminder_records` and never creates, moves or deletes a
calendar event. See [reminders](../docs/REMINDERS.md).

`/v1/clearing` keeps Clearing, the focus extension in `focus-mail/`, the same in every Chrome profile: four records at fixed ids (delivery times, work hours and sites, a running focus session, the pause count) in `clearing_records`, through the same generic store and encryption. Apply `npx wrangler d1 execute erics-personal-tools --remote --file clearing-schema.sql` and set `CLEARING_TOKEN` (`npx wrangler secret put CLEARING_TOKEN`, 32+ random characters). That token opens `/v1/clearing` and nothing else, so the extension, which has content scripts in Gmail, never holds `API_TOKEN`; `API_TOKEN` opens it too. The extension decides how two copies are reconciled. See [Clearing](../focus-mail/README.md#sync-between-profiles).

`/v1/push/*` delivers the combined Needs attention digest to a phone; reminder-only days retain the existing reminder wording. Apply `push-schema.sql`, set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` with `npx wrangler secret put`, and keep the hourly `triggers.crons` entry in the Wrangler config. `GET /v1/push/key` is public; `PUT`/`DELETE /v1/push/subscriptions/:id` and `POST /v1/push/test` need the bearer token. A subscription's endpoint is a capability URL: it is encrypted at rest and never returned by the listing. See [notifications](../docs/NOTIFICATIONS.md).

`GET /v1/storage` reports how much of Cloudflare's storage the account has used
against the limit its plan allows, and the Settings screen shows it. D1 refuses
a Worker's `PRAGMA page_count`, so the figure comes from Cloudflare's own API:
apply `storage-usage-schema.sql`, set `CLOUDFLARE_ACCOUNT_ID` as a var in
`wrangler.jsonc`, and set `CLOUDFLARE_API_TOKEN` — a Cloudflare API token scoped
to **Account · D1 · Read** only, and not this Worker's `API_TOKEN` — with
`npx wrangler secret put CLOUDFLARE_API_TOKEN`. Without them the route answers
503 naming what is missing. `CLOUDFLARE_PLAN=paid` switches the limits if the
account ever leaves the free plan. The hourly cron re-reads the figure and
notifies every subscribed device once when usage crosses 75%, 90% or 100%. See
[Cloudflare runtime](../docs/CLOUDFLARE.md#storage-against-the-limit).

`/v1/backup[/files|/run|/restore]` is the quarterly backup: every table, as one
versioned JSON file in the owner's backup folder in Google Drive, through the
same Google connection Taxes uses. Apply `npx wrangler d1 execute
erics-personal-tools --remote --file backup-schema.sql` before deploying it, and
keep the second `triggers.crons` entry (`0 8 * * *`, the backup's own daily
trigger) in the Wrangler config. A restore previews unless told `confirm:true`,
and writes a backup of what it replaces first. `node scripts/backup.mjs` drives
all of it from a terminal. See [backups](../docs/BACKUPS.md).

## Finance ledger

Apply `npx wrangler d1 execute erics-personal-tools --remote --file
finance-schema.sql` before deploying `/v1/finance`. A figure is five integers —
portfolio, asset class, firm, date, cents — and the primary key is all four of
the first: one amount per portfolio, class, firm and date. The firm is a code
from the registry in `chrome-sidebar/src/finance-data.js`, never a name, for the
same reason a portfolio's name is encrypted; 0 is a figure nobody read off a
page.

The firm joined that key after two firms holding the same trust's securities
turned out to be one row: both fold into the trust's portfolio, both are
marketable securities, both are read the same day, so saving the second reading
overwrote the first and did it without a conflict, since the device had just
written the first and held exactly the revision expected of it.

Changing that key on a populated database needs a one-time
`npx wrangler d1 execute erics-personal-tools --remote --file
finance-marks-rebuild.sql`. It drops and recreates `finance_marks` and keeps
nothing: a stored row cannot say which firm it came from, so every existing
figure would land at firm 0, and each is already the survivor of an overwrite.
Portfolios, investments, capital accounts, properties and valuations are
untouched, and the re-read figures land back into the portfolios that survived.
It is deliberately not part of `finance-schema.sql`, which is `CREATE TABLE IF
NOT EXISTS` throughout and is applied routinely.

Every dated finance row (`finance_marks`, `finance_capital`,
`finance_valuations`, `finance_flows`) carries `import_id`, the import that last
wrote it, and `finance_imports` holds one row per accepted reading at
`/v1/finance/i<ms>`: kind and firm as codes, a sixteen-hex-digit `print` of what
was read, and everything that names anything encrypted. An import takes one
`PUT` (a replay with its number as the revision is answered with what is on
file), has no `DELETE`, and is bounded to the newest 600 plus any a row still
points at. On a database made before it, apply `finance-schema.sql` and then,
once, `npx wrangler d1 execute erics-personal-tools --remote --file
finance-imports.sql`; run twice it stops at the first `ALTER` having changed
nothing. Apply it before deploying the Worker, whose reads name the column.

`finance_flows` holds the cash the owner put into a firm or took out of it:
firm, date and signed cents, one row per firm and day, at `/v1/finance/f<firm>-<date>`.
It moves no balance — the figures do that — and exists so each firm's return
can be stated net of it. It is additive: re-applying `finance-schema.sql` adds
the empty table to a database made before it existed and touches nothing else,
and it must be applied before a Worker that reads it is deployed, because the
ledger's read joins it.

`finance_years` holds what one partner paid in to an investment and was paid out
of it in a calendar year, from the Schedule K-1: investment, year and two
amounts in cents, at `/v1/finance/h<n>-<year>`. It is never added to the
inception-to-date figures in `finance_capital`, and a form's closing capital is a
tax basis and is not stored. `finance_holdings.firm` is the institution an
investment is held at, as the code a figure carries. Apply `finance-schema.sql`
for the table and then, once, `npx wrangler d1 execute erics-personal-tools
--remote --file finance-holding-firm.sql` for the column, both before deploying
the Worker, whose reads name them.

`finance_totals` holds net worth on dates before the ledger existed, as the
owner stated it: one row per date at `/v1/finance/t<date>`, with the total and,
where stated, the marked total and the total including TL. It only extends the
net worth line back past the ledger's first reading. Additive in the same way,
and also applied before the Worker that reads it.

## Subscriptions and attention

Apply the additive `subscriptions-schema.sql` upgrade to the existing D1 database
before deploying `/v1/subscriptions` and the `subscription-intake` /
`subscription-research` AI operations. Records use the generic encrypted store
with revision conflicts; statement intake accepts the same bounded image request
size as finance intake. See [attention and subscriptions](../docs/ATTENTION.md).

## Travel planning

See [Travel planning](../docs/TRAVEL_PLANNING.md) for saved requests, comparison evidence, provider checkpoints, shared offline access and the authenticated `/v1/trips` store. Apply `tools-api/trips-schema.sql` before deploying this capability.
