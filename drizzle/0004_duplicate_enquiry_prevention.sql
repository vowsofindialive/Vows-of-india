-- Additive migration: duplicate enquiry prevention by normalized email or normalized E.164 phone.
-- Preserves all existing enquiries and statuses; safely backfills only the latest active row per contact so unique indexes never conflict with historical duplicates.
ALTER TABLE vows_leads ADD COLUMN normalized_email TEXT;
--> statement-breakpoint
ALTER TABLE vows_leads ADD COLUMN normalized_phone TEXT;
--> statement-breakpoint
UPDATE vows_leads SET normalized_email = lower(trim(json_extract(payload, '$.contact')))
WHERE normalized_email IS NULL
  AND json_extract(payload, '$.method') = 'Email'
  AND trim(COALESCE(json_extract(payload, '$.contact'), '')) <> ''
  AND (
    status = 'Closed'
    OR NOT EXISTS (
      SELECT 1 FROM vows_leads AS newer
      WHERE newer.status <> 'Closed'
        AND json_extract(newer.payload, '$.method') = 'Email'
        AND lower(trim(json_extract(newer.payload, '$.contact'))) = lower(trim(json_extract(vows_leads.payload, '$.contact')))
        AND (newer.created > vows_leads.created OR (newer.created = vows_leads.created AND newer.id > vows_leads.id))
    )
  );
--> statement-breakpoint
UPDATE vows_leads SET normalized_phone = replace(replace(replace(replace(trim(json_extract(payload, '$.contact')), ' ', ''), '-', ''), '(', ''), ')', '')
WHERE normalized_phone IS NULL
  AND json_extract(payload, '$.method') = 'WhatsApp'
  AND replace(replace(replace(replace(trim(json_extract(payload, '$.contact')), ' ', ''), '-', ''), '(', ''), ')', '') GLOB '+[1-9][0-9]*'
  AND (
    status = 'Closed'
    OR NOT EXISTS (
      SELECT 1 FROM vows_leads AS newer
      WHERE newer.status <> 'Closed'
        AND json_extract(newer.payload, '$.method') = 'WhatsApp'
        AND replace(replace(replace(replace(trim(json_extract(newer.payload, '$.contact')), ' ', ''), '-', ''), '(', ''), ')', '') = replace(replace(replace(replace(trim(json_extract(vows_leads.payload, '$.contact')), ' ', ''), '-', ''), '(', ''), ')', '')
        AND (newer.created > vows_leads.created OR (newer.created = vows_leads.created AND newer.id > vows_leads.id))
    )
  );
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS vows_active_email ON vows_leads(normalized_email) WHERE normalized_email IS NOT NULL AND status <> 'Closed';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS vows_active_phone ON vows_leads(normalized_phone) WHERE normalized_phone IS NOT NULL AND status <> 'Closed';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS vows_leads_contact_created ON vows_leads(normalized_email, normalized_phone, created);
