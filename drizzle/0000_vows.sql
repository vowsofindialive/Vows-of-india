CREATE TABLE vows_links (id TEXT PRIMARY KEY, token TEXT NOT NULL, expires INTEGER NOT NULL, payload TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX links_expire ON vows_links(expires);
--> statement-breakpoint
CREATE TABLE vows_leads (id TEXT PRIMARY KEY, created INTEGER NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'New', notes TEXT NOT NULL DEFAULT '', followup TEXT NOT NULL DEFAULT '', fingerprint TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX lead_created ON vows_leads(created);
--> statement-breakpoint
CREATE TABLE vows_limits (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
