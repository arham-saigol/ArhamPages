PRAGMA foreign_keys = ON;

CREATE TABLE pages (
  id TEXT PRIMARY KEY,
  short_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  current_revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE revisions (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  manifest_json TEXT NOT NULL,
  file_count INTEGER NOT NULL,
  total_bytes INTEGER NOT NULL,
  restored_from INTEGER,
  created_at TEXT NOT NULL,
  UNIQUE(page_id, revision)
);

CREATE INDEX revisions_page_created_idx ON revisions(page_id, revision DESC);
CREATE INDEX pages_updated_idx ON pages(updated_at DESC);
CREATE INDEX pages_pinned_idx ON pages(pinned DESC, updated_at DESC);

CREATE TABLE publishing_tokens (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  token_hint TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  scope TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);

CREATE INDEX publishing_tokens_active_idx ON publishing_tokens(token_hash, revoked_at);

CREATE TABLE auth_codes (
  code_hash TEXT PRIMARY KEY,
  code_challenge TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX auth_codes_expiry_idx ON auth_codes(expires_at);
