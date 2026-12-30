-- What each card and membership the owner holds gives its holders, as looked up
-- on the public web by the Worker's own schedule. One encrypted document per
-- product, under the wallet entry's id. Reference data: a lookup replaces it,
-- and it goes when the wallet entry does. Additive.
CREATE TABLE IF NOT EXISTS perk_documents (
  id TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  revision TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
