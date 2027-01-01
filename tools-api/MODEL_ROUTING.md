# Task-based model selection

Connections contain credentials and endpoint configuration, never a default model. Legacy encrypted `model` values are ignored, excluded from public records, and removed on the next save. No database migration is required. The playground uses an explicit model for that individual request only.

Features send a stable task ID, not a model name. `src/model-policy.js` owns task requirements and the reviewed candidate catalog. `routeTask` checks the selected connection's live model list and honors the owner's saved per-task model choice, or selects the lowest estimated-cost candidate that meets the task's capability floor, context requirement, and estimated-cost ceiling.

`GET /v1/ai-tasks` lists every registered action with its label, its saved choice, the automatic default, and the reviewed models that could run it; `PUT /v1/ai-tasks/:task` saves one, and an empty model clears it back to automatic. Choices live in `ai_task_models` and are read by `savedConnection`, never from the request — a caller cannot name the model that answers it. A saved choice overrides the capability floor, the cost ceiling and a pinned policy model, because it is the owner's call; it is refused when the model is unreviewed, unavailable on that connection, cannot search where the task searches, cannot read an image where one is sent, or cannot hold the request. The settings screen is the only place in the app where a model is named. Unknown tasks and unreviewed models fail closed. API model listings indicate account visibility; generation may still fail on permissions, quota, or tool access. Errors and timeouts are not automatically retried.

Current policies:

| Task | Requirement | Escalation |
| --- | --- | --- |
| `email.summary` | GPT-5.6 Terra by default, replaceable in Settings | No silent fallback; reasoning disabled |
| `restaurant.availability` | Level 2: structured extraction from booking pages | No automatic downgrade |
| `restaurant.research` | Level 2 plus native web search (legacy `{search}` requests) | Level 3 for category searches above 12 candidates |
| `restaurant.discovery` | Level 2 plus native web search; candidates with quoted claims for the Worker to read against their sources | Level 3 when the request carries an editorial requirement; a model chosen for `restaurant.research` carries over until discovery has its own |
| `restaurant.intent` | Level 2, no web tool, 600 output tokens, $0.01 ceiling; reads a typed request's day, hour, window, party and city and hands the rest of the words back untouched | No automatic downgrade. Level 2 rather than 1 because the date and party it reads are what every provider check then runs against: a misread weekday costs a whole research and availability pass on the wrong day, and the level-2 model answers without reasoning first |

The initial catalog covers the OpenAI connections used by these features. Other providers remain available for explicit playground requests; automatic cross-provider routing is not yet implemented. Selecting a different provider must never silently send content to another account or endpoint. Add reviewed provider candidates to the same catalog when integrating another automatic task.

## Cost and quality assumptions

Prices checked September 9, 2026, in USD per million uncached input/output tokens. The Terra entry is maintained by the concurrent email-summary update:

- [GPT-5.6 Terra](https://developers.openai.com/api/docs/models/gpt-5.6-terra): $2 / $12. Explicit email-summary choice.
- [GPT-5 nano](https://developers.openai.com/api/docs/models/gpt-5-nano): $0.05 / $0.40. Focused summarization candidate.
- [GPT-4o mini](https://developers.openai.com/api/docs/models/gpt-4o-mini): $0.15 / $0.60. Focused-task alternative.
- [GPT-4.1 mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini): $0.40 / $1.60. Structured interpretation and research candidate.
- [GPT-5 mini](https://developers.openai.com/api/docs/models/gpt-5-mini): $0.25 / $2.00. More involved research candidate.

Capability tiers are initial application judgments informed by provider documentation, not measured guarantees of quality. Candidate eligibility should be maintained with representative task evaluations. No paid quality evaluation was run for this change.

Estimates use prompt characters / 3, output budgets, a reasoning allowance, and a one-search allowance for web tasks. GPT-4.1 mini includes the 8,000-token search-content charge. Multi-search runs, reasoning usage, actual tokenization, discounts, and provider price changes can change the bill. The cost ceiling filters estimates; it is not a hard billing cap. Results expose selected model, policy level, and estimated cost for diagnostics. No claim is made to the cheapest model across the entire market.

## Extending the system

1. Register a task ID, minimum capability level, required tools, output budget, and estimated-cost ceiling. Keep model IDs out of feature controllers.
2. Add current price, context, and API capability metadata for candidate models, with dated official sources.
3. Evaluate representative inputs and adversarial cases: faithful facts and deadlines for summaries; exact venue/date/party/time evidence for booking extraction; cited, current evidence for research. Define acceptance criteria before lowering the capability floor.
4. Test unavailable models, price ordering, context limits, unknown tasks, and request serialization. Validate quality with consented or synthetic fixtures before promoting a candidate.
5. Deploy the Worker before reloading the new extension. The old Worker does not understand task IDs. Retain manual model selection only in the playground.

Do not use a model's self-reported confidence as a quality gate, or blindly escalate after timeouts: the prior request may already be billable.
# Card rewards tasks

`cards.category` uses level 1, 600 output tokens, no web tool, and a $0.01 estimated request ceiling. It reads one free-text purchase description into a merchant, category, purchase method and stated amount; it never sees the owner's cards and cannot supply reward rates or pick a winner. `cards.research` uses level 3, 4,000 output tokens, live web search, and a $0.10 estimated request ceiling. Both use the existing reviewed catalog and availability checks. Issuer research is a draft requiring owner review, including caps and point values. Fixtures test ambiguous category handling, output validation and rejection of research without source evidence. The calculation suite covers cash/points equivalence, caps, ties, activation, channel restrictions, expiration and explicit eligibility confirmation.
# Finance reading task

A task whose input carries an image is automatically restricted to models
marked `vision` in the catalog, and each image adds `IMAGE_TOKENS` to the
estimated input so the cost ceiling is judged on what is actually sent. A model
is marked `vision` only where image input is known to be supported; an unmarked
model is simply never chosen for an image, which surfaces as a clear "no model
available" rather than a provider error.

`tax.figures` names `gpt-5.6-terra`, with 1,500 output tokens, no web tool and a
$0.08 estimated request ceiling. It reads one filed tax document at a time.

`planning.intake` names `gpt-5.6-terra`, with 8,000 output tokens, no web tool,
a 330,000-character input ceiling of its own and a $0.60 estimated request
ceiling. A scanned PDF travels as a stored file, counts as `FILE_TOKENS`, and
needs the OpenAI connection and a `vision` model.

`finance.intake` names `gpt-5.6-terra`, with 7,000 output tokens, no web tool,
and a $0.12 estimated request ceiling.

A task whose input carries an image is automatically restricted to models
marked `vision` in the catalog, and each image adds `IMAGE_TOKENS` to the
estimated input so the cost ceiling is judged on what is actually sent. A model
is marked `vision` only where image input is known to be supported; an unmarked
model is simply never chosen for an image, which surfaces as a clear "no model
available" rather than a provider error.

`finance.intake` names `gpt-5.6-luna`, with 7,000 output tokens, no web tool,
and a $0.03 estimated request ceiling. The output budget was raised from 2,500 on
2026-09-20: a wealth manager listing a household's joint account and its trusts
puts twenty-eight accounts on one page, each of which comes back named,
classified and dated, and that answer weighs some 2,800 output tokens. Against
the old ceiling the JSON stopped mid-account, and a page stating $26.9M was
reported to the owner as figures AI could not read. A reading that stops at the
ceiling is now refused in its own words rather than parsed, because half a
ledger is one quietly missing whatever came after the cut. It was raised from level 2 on 2026-09-20: reading a
broker dashboard means holding several accounts apart, recognizing the total
printed over them, and ignoring a table of day's gains and last prices that look
exactly like balances, and a level-2 model read E*TRADE's complete view by
filing every figure under the institution's name and reporting a column of gains
as the account's holdings. Both failures are ruled out in the instructions in as
many words. The device's fold is what caught them, and it should not have to.
The reasoning model the raised level selects costs about a tenth of a cent more
per read and stays inside the same ceiling.

A task's provider timeout is derived from that same output budget rather than
set per task: 15 ms per token the answer may run to, floored at the 25 seconds
every task had before and capped at the 120 seconds the research calls already
use. Raising the finance reading's budget without this only moved the failure —
the page was read, the figures were found, and the request was abandoned
mid-answer at 25 seconds with the provider still billing for it. The reading now
waits 113 seconds, inside the 130 the device itself allows, so the Worker gives
up first and can say why.

The model is named rather than left to whichever is cheapest, because the two
things this reading needs are the two things cheapest does not choose for. It
has to be current: selection by price landed on `gpt-4.1-mini`, a generation
behind everything else the app calls. And it has to be quick: the reasoning
models think before every answer, and thinking first and then writing
twenty-eight accounts is what made one press sit for the better part of two
minutes. `gpt-5.6-terra` is current, takes image input, and answers at
`reasoning.effort: none`.

The family's small model, `gpt-5.6-luna`, was tried here on 2026-09-20 and could
not hold the rules. A wealth manager's page groups its accounts under the title
that holds them, and the instructions say in as many words to carry that heading
in front of the account's own name — it is the only thing on the page saying
whose money an account number is. Luna returned the numbers alone, so twenty-
eight accounts had no holder between them, each proposed a portfolio of its own
named after an account number, and a family's four entities came apart into a
list. This prompt is rule-dense — classes, registrations, scope, a holder to
carry down, and a list of figures to leave out — and rule-density is what a
small model spends first. Terra costs about four cents for a page that size
against half a cent, which is the price of the rules holding.

A connection that cannot reach the named model is refused in words rather than
sent quietly to another, and Settings pins this one task to any reviewed model.

It reads one block of pasted text, or an image of a statement, into draft
figures and nothing else: the owner's saved records are never sent, so it
cannot match a figure to a record, and its instructions forbid totalling,
netting, annualizing and currency conversion. Drafts are matched to records and all arithmetic is
performed on the device. A draft without a usable as-of date is dropped rather
than dated today. Fixtures cover that drop, the untrusted-text framing, input
limits, and rejection of unparseable output.

# Subscription tasks

`subscriptions.intake` uses the existing reviewed level-2 catalog, up to 7,000
output tokens and a $0.05 estimated ceiling; images require vision support.
`subscriptions.research` requires level 3 and live web search, with 4,000 output
tokens and a $0.10 estimated ceiling. No model IDs live in feature controllers.
Synthetic evaluations cover missing evidence / dates / currencies, incomplete
reads, invalid source URLs and absent web search. No paid quality evaluation was
performed for this release; statement identification remains reviewable.

Family reference context is added centrally by `owner-context.js` when relevant. Year-based ages retain their reference year. `travel.browser` selects the model for bounded visible-page search actions and evidence extraction; it does not use server web search or accept a request model override.

Travel browser research reserves up to 6,000 output tokens for quoted room/fare offers and their scope evidence, using the existing central `travel.browser` action.

`capture.note` also reads people/places and subscription notes. It retains the
existing bounded task policy; clients declare the destinations they can store.
Subscription readings are forced to Review and cannot supply research or charges.
Synthetic evaluations cover reference-year ages, currency, destination compatibility
and invented-evidence rejection. No paid evaluation is claimed.
