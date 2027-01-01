-- What each filed tax document says, one row per document. Everything about it
-- — the source, the taxpayer and the amounts — is in `value`, encrypted; `id`
-- is a hash of Drive's own id, so a document read twice is one row.
--
-- Additive: applying this file to an existing database adds the table empty
-- and touches nothing else.
CREATE TABLE IF NOT EXISTS tax_figures (
  id TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  revision TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
