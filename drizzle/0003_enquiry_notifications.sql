-- Additive migration: owner Android Web Push alert tracking. Creates two new tables and touches no existing table or row.
-- vows_notify_meta.enabled_from is the moment this migration runs; leads created before it (all historical enquiries)
-- can never produce a notification. vows_notify_meta.disabled is the emergency switch (0 = alerts on, 1 = alerts off).
CREATE TABLE IF NOT EXISTS vows_notify_meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO vows_notify_meta (key, value) VALUES ('enabled_from', CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) - 500);
--> statement-breakpoint
INSERT OR IGNORE INTO vows_notify_meta (key, value) VALUES ('disabled', 0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS vows_notifications (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','retry','accepted','failed','skipped')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt INTEGER NOT NULL,
  lease_until INTEGER NOT NULL DEFAULT 0,
  last_attempt INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  provider_ref TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS vows_notifications_due ON vows_notifications(status, next_attempt);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS vows_notifications_recent ON vows_notifications(last_attempt);

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS vows_push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
