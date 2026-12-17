CREATE TABLE vows_settings (id INTEGER PRIMARY KEY, preferences TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE vows_activity (date TEXT NOT NULL, action TEXT NOT NULL, campaign TEXT NOT NULL, source TEXT NOT NULL, page TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (date,action,campaign,source,page));
