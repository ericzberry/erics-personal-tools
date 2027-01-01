# Financial planning

Each trust in one place: what its document says, where the document is, and what
it holds. Beside that, the lifetime exemptions and how much of them is used.

Files: [`planning-data.js`](../chrome-sidebar/src/planning-data.js),
`planning-document.js`, `planning-offline.js`, `planning.js`,
`components/planning.*`, and [`tools-api/src/planning.js`](../tools-api/src/planning.js).
It sits under Money, behind the passkey, on both hosts.

## Records

One table, `planning_records`, in the generic encrypted store. `row` says which:

- **trust** — name, date signed, revocable or not, how it is taxed, its
  documents, its `terms`, and the portfolios the owner chose.
- **gift** — from, to, date, amount, and the lifetime and GST exemption it used.
- **return** — a donor, a year, and the exemption used *through* that year.

`TRUST_TERMS` is the list of what defines a trust. Each term keeps the
document's own words in plain English, where it says so, and the date of the
document that said it. A term nobody stated is absent, never blank. A provision
that fits none is kept under `other` with a label. A Social Security or taxpayer
number is removed by the validator on both sides.

A document is stored as its Google Drive id; the file itself is never copied.

## Reading a document

**Add** takes a file, a Drive link or a sentence. A PDF or Word document becomes
text on the device. A scan — too little text per page to be a typed page — is
sent as the file, held by the provider for that reading and then deleted; that
needs the OpenAI connection. Nothing else goes with it: not the ledger, and not
any saved trust.

A linked file is read through `/v1/drive/document`. A dropped one is matched to
Drive by exact name and size; when there is not exactly one match, **Edit** has
a field for its link. Both use the Google connection made in Taxes.

Nothing is saved until the review is. A second document about a trust already
here adds to it: for each term the later-dated document governs, whichever was
handed over first, and a term that changes shows what it replaces.

## What a trust holds

Never stored. `trustAssets` reads the [net worth](../chrome-sidebar/README.md)
ledger every time, so a figure updated there is updated here. A trust is matched
to its portfolio by name, ignoring the words every trust has and reading `21` as
`2021`; two candidates match neither, and the owner picks under **Edit**. Trusts
in the ledger with no document yet are listed too. A portfolio two records name
counts once in **Held in trust**. Currencies are not added together.

## Exemptions

`EXEMPTIONS` holds the published figure for each year, federal and New York.
Add a year when the IRS and New York publish one; until then the newest stands
under its own year. GST has no figure of its own because section 2631(c) makes
it equal to the basic exclusion. New York's cliff is 105% of its exclusion.

Used is the newest return's figure plus gifts made in later years. A gift with
no stated exemption is **Not stated**, never zero, and what is left then reads
**at most**. The published figures are headed as the year's **limit per person**,
because alone they read as used or left. Whoever a saved irrevocable trust names
first as its grantor is listed with used as **Not recorded** until a gift or
return is added, and no remaining figure is shown.
A Form 709's prior and current amounts are read separately and added here.

These are records and arithmetic, not advice.

## Adding records from outside the app

`node tools-api/scripts/planning.mjs list | show UUID | save FILE [--confirm]`
puts a record through the same validator. The file carries its own UUID, stays
out of the repository, and is only checked until `--confirm`. Without the
revision `show` prints, a save creates and never overwrites. Read a trust's
terms from the document itself and keep the article each came from.

Checks: `tests/planning-data.test.js`, `tests/planning-tool.test.js`,
`tools-api/tests/planning.test.js`. Synthetic screens:
`chrome-sidebar/tests/planning-widths-preview.html`.
