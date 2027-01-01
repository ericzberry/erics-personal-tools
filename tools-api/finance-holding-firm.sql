-- Run once against a database created before an investment said where it is
-- held. `finance-schema.sql` carries the column for a fresh one; SQLite has no
-- ADD COLUMN IF NOT EXISTS, so running this twice fails with "duplicate column
-- name: firm" and has changed nothing.
--
-- Additive: every investment already there reads 0, which is what "nobody has
-- said" means, and the next reading of the institution's page fills it in.
-- Apply it, and finance-schema.sql for finance_years, before the Worker that
-- reads them.
ALTER TABLE finance_holdings ADD COLUMN firm INTEGER NOT NULL DEFAULT 0;
