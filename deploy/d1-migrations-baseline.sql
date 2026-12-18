-- ONE-TIME production baseline for Wrangler's D1 migration journal. Reviewed for vows-of-india only.
-- Production was built from 0000-0002 without Wrangler tracking, so `wrangler d1 migrations apply` would otherwise re-run 0000.
-- This creates the journal table exactly as Wrangler does (same DDL, default table name d1_migrations) and records the three
-- migrations that are already reflected in the live schema. It does not read or change any vows_* table or row.
-- Run with:  npx wrangler d1 execute vows-of-india --remote --file deploy/d1-migrations-baseline.sql   (owner approval required)
CREATE TABLE IF NOT EXISTS d1_migrations(
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT UNIQUE,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0000_vows.sql'), ('0001_planning.sql'), ('0002_consultations.sql');
