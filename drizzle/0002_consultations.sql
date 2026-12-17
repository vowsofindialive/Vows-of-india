CREATE TABLE vows_times (starts INTEGER PRIMARY KEY);
--> statement-breakpoint
CREATE UNIQUE INDEX vows_hold ON vows_leads(json_extract(payload,'$.hold')) WHERE json_extract(payload,'$.hold') IS NOT NULL;
