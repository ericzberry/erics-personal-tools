CREATE TABLE IF NOT EXISTS personal_records (
  id TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  revision TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Photos of documents, sealed on the device with the owner's passkey before they
-- are sent. This table holds ciphertext the Worker has no key for; which record
-- a photo belongs to and which side it shows are the only readable parts.
CREATE TABLE IF NOT EXISTS personal_images (
  record_id TEXT NOT NULL,
  side TEXT NOT NULL,
  image TEXT NOT NULL,
  revision TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (record_id, side)
) WITHOUT ROWID;
