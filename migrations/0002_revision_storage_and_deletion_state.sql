ALTER TABLE pages
  ADD COLUMN deleting INTEGER NOT NULL DEFAULT 0 CHECK (deleting IN (0, 1));

ALTER TABLE revisions
  ADD COLUMN storage_key TEXT;

UPDATE revisions
   SET storage_key = CAST(revision AS TEXT)
 WHERE storage_key IS NULL;

CREATE INDEX pages_active_updated_idx ON pages(deleting, updated_at DESC);
