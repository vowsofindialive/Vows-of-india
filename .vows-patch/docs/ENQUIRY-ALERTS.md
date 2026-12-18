# Enquiry e-mail alerts — design, runbook and rollback

When a visitor's enquiry is genuinely saved, the owner receives one short e-mail at `hello@vowsofindia.live`:

> **New Wedding Enquiry | Vows of India** — reference (`VOI-XXXXXXXX`), received time (IST), status, and a link to `/owner/`.
> No name, phone, e-mail, message or other customer detail is ever included.

The enquiry never depends on the e-mail. The dashboard remains the only place enquiry details are shown.

## 1. How it works

1. `/api/enquiry` validates and rate-limits exactly as before.
2. The lead insert and its notification row are written in **one D1 batch (one transaction)**. The row is created only when *this request* inserted the lead (`created = now`, unique `lead_id`, created on/after the `enabled_from` baseline, alerts not disabled). Duplicates, ignored inserts, historical leads and failed inserts create nothing.
3. If that batch fails, the enquiry is still saved exactly as before (same response). The enqueue is retried once; if it still fails the code logs `enqueue_failed`, increments `enqueue_failures`, and the next cron sweep **adopts** the lead (any lead after the baseline, younger than 7 days, with no notification row). Health shows such leads as `unqueued_recent` until adopted.
4. Delivery is attempted immediately via `ctx.waitUntil()` and otherwise by the cron sweep (`*/5 * * * *`).
5. Every attempt first **claims** the row with one atomic `UPDATE` that also checks: alerts enabled, `attempts < 8`, row due, not leased by another worker, and the hourly cap. D1 executes statements one at a time, so overlapping requests and sweeps cannot double-claim or exceed the cap.
6. Backoff after failures: 1 min, 5 min, 15 min, 1 h, 3 h, 6 h, 12 h. After the 8th attempt the row is `failed`. Permanent request errors (`E_VALIDATION_ERROR`, header/size errors, `E_RECIPIENT_SUPPRESSED`, malformed call) fail immediately. Setup errors (domain not onboarded, recipient not verified) are retried so a fix within ~22 h still delivers.
7. **Hourly cap:** at most 20 distinct alerts claimed per rolling hour; the rest wait (`error='throttled'`, retried every 10 min) and are still visible in the dashboard. A row's own retries inside the same hour do not consume extra slots, so the worst case under repeated provider errors is bounded at 20 alerts × the attempts that fit in an hour.
8. Rows for leads deleted by the owner are `skipped / lead_removed`; rows for leads older than 7 days are `skipped / expired` (never sent late).

States: `queued`, `sending`, `retry`, `accepted`, `failed`, `skipped`. Only fixed error codes are stored (e.g. `E_RATE_LIMIT_EXCEEDED`, `E_UNKNOWN`, `throttled`, `not_configured`, `lease_expired`, `lead_removed`, `expired`, `discarded`, `adopted`).

### Delivery guarantee
**At-least-once, not exactly-once.** Cloudflare's `send()` has no documented idempotency key. A duplicate alert is possible when the provider accepted a message but the outcome was not recorded: the Worker stopped mid-send, or D1 refused the `accepted` write twice (logged `record_failed`, counted in `record_failures`). The row then stays `sending` and is retried only after its **2-minute lease** expires. Concurrency, repeated sweeps, resubmitted enquiries and already-accepted rows can never cause a duplicate (tested). `accepted` means Cloudflare accepted the message, not that it reached the inbox.

## 2. Monitoring (no customer data anywhere)

* **Owner health view:** `GET https://vowsofindia.live/api/owner/notifications` while signed in through Cloudflare Access. Returns: `disabled`, `enabled_from`, counts per state, `oldest_pending_minutes`, `unqueued_recent`, `last_sweep_at`, `last_sweep_ok_at`, `last_sweep_error_at`, `sweep_errors`, `enqueue_failures`, `record_failures`, `adopted_total`, limits, and the last 20 rows as `{ref,status,attempts,error,created,updated}`. The path is protected twice: by the Access application on `/api/owner/*` and by the Worker's own signed-JWT check (fails closed).
* **Structured logs:** one JSON line per event, prefix `{"vows_notify":...}` (`accepted`, `retry_scheduled`, `delivery_failed`, `throttled`, `not_configured`, `enqueue_failed`, `adopted`, `record_failed`, `sweep`, `sweep_error`, `alerts_disabled`, `alerts_enabled`, `sweep_crashed`). Fields are limited by code to fixed codes, counts and the `VOI-` reference. View live with `npx wrangler tail vows-of-india --format pretty` (filter `vows_notify`). Persistent Workers Logs require adding `"observability": {"enabled": true}` — **not enabled by this change**, because it would also record request metadata for every visitor; that is an owner privacy decision.
* **What to watch:** `last_sweep_ok_at` older than 15 min (cron not running); any `failed`; `unqueued_recent > 0` for more than 10 min; `oldest_pending_minutes > 30`; `record_failures` increasing.

SQL equivalents (read-only):
```sql
SELECT status, count(*) FROM vows_notifications GROUP BY status;
SELECT key, value FROM vows_notify_meta ORDER BY key;
SELECT lead_id, status, attempts, error, datetime(updated/1000,'unixepoch') AS updated FROM vows_notifications ORDER BY created DESC LIMIT 20;
```

## 3. Emergency switch (keeps every lead and all history)

* **Disable** (stops new scheduling and every future send, including retries already queued or in flight at the claim step):
  in the browser, on `https://vowsofindia.live/owner/` while signed in, open the developer console and run
  `fetch('/api/owner/notifications',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({disabled:true})}).then(r=>r.json()).then(console.log)`
  SQL alternative: `UPDATE vows_notify_meta SET value=1 WHERE key='disabled';`
* **Disable and drop the backlog:** `{disabled:true, discardPending:true}` marks queued/retry rows `skipped / discarded` (rows are kept).
* **Re-enable:** `{disabled:false}`. This moves `enabled_from` forward, so enquiries received while alerts were off are **not** backfilled. Alerts that were already pending before the switch resume (unless discarded; anything older than 7 days expires).
  SQL alternative: `UPDATE vows_notify_meta SET value=0 WHERE key='disabled'; UPDATE vows_notify_meta SET value=max(value, CAST(strftime('%s','now') AS INTEGER)*1000) WHERE key='enabled_from';`
* **Hard stop without D1:** remove the `send_email` binding (revert `wrangler.jsonc`) → rows wait as `not_configured`.

## 4. Provider: Cloudflare Email Sending (verified 18 Dec 2026)

Workers `send_email` binding: no API key or secret. Sends to a **verified destination address** are free on every plan and do not count toward quota or daily limits; on Workers Paid 3,000 sends/month are included, then $0.35 per 1,000. Email Sending is in **beta**.

Account state read on 18 Dec 2026 (read-only API): sending mode `verified_only`, no sending domain onboarded, Email Routing `unconfigured`, no destination addresses, **no `_dmarc` record**. Zoho records present: MX `mx/mx2/mx3.zoho.in`, SPF `v=spf1 include:zohomail.in ~all`, DKIM `zmail._domainkey`.

Binding in `wrangler.jsonc`: `{"name":"EMAIL","allowed_destination_addresses":["hello@vowsofindia.live"]}` — any other recipient is refused by the platform (`E_RECIPIENT_NOT_ALLOWED`). The sender `notifications@vowsofindia.live` is a constant; it needs no mailbox but its domain must be onboarded (deploy does not check this).

## 5. Owner setup (approval required, in this order)

1. **DMARC (DNS change).** No DMARC record exists, so onboarding would add `v=DMARC1; p=reject;`. Zoho mail is SPF-aligned (`include:zohomail.in`) and DKIM-signed (`zmail`), but any other service sending as `@vowsofindia.live` would be rejected. Add first:
   `_dmarc.vowsofindia.live  TXT  "v=DMARC1; p=none; rua=mailto:hello@vowsofindia.live"` — then tighten after reviewing reports.
2. **Verify the destination:** Dashboard → Compute → Email Service → Email Routing → *Destination Addresses* → add `hello@vowsofindia.live`, click the link Cloudflare sends (arrives in Zoho). This is account-level and **does not enable Email Routing or touch MX**. Required because the account is `verified_only`.
3. **Onboard the sending domain:** Compute → Email Service → **Email Sending** → *Onboard Domain* → `vowsofindia.live`. Adds only `cf-bounce.vowsofindia.live` MX ×3 + SPF TXT and `cf-bounce._domainkey` DKIM TXT (locked). Apex MX/SPF and `zmail._domainkey` are untouched.
   **Never click "Onboard/Enable Email Routing" for this zone** — it requires replacing the Zoho MX records.
4. **D1 migration** (§6), then **merge** (§7).

## 6. Production D1 migration (approval required)

Production has no `d1_migrations` journal, so `wrangler d1 migrations apply` would first try to re-run `0000` against the live schema. Wrangler 4.176.0 (current) lists `*.sql` names from `drizzle/`, reads `SELECT * FROM d1_migrations ORDER BY id`, and treats every file name not in that table as pending; it creates the table with the exact DDL used in `deploy/d1-migrations-baseline.sql`. Rehearsed on a disposable local D1 with 12 synthetic leads (`build/test-migration-baseline.sh`, output in the evidence folder).

```bash
# 0. Restore point + private backup (contains customer data — never commit; database-backup*.sql is git-ignored)
npx wrangler d1 time-travel info vows-of-india
npx wrangler d1 export vows-of-india --remote --output database-backup-$(date +%F).sql
npx wrangler d1 execute vows-of-india --remote --command "SELECT count(*) AS leads, sum(created) AS checksum FROM vows_leads"
# 1. Baseline the journal (touches only d1_migrations)
npx wrangler d1 execute vows-of-india --remote --file deploy/d1-migrations-baseline.sql
npx wrangler d1 migrations list DB --remote        # MUST show only 0003_enquiry_notifications.sql — otherwise STOP
# 2. Apply only 0003
npx wrangler d1 migrations apply DB --remote
# 3. Verify
npx wrangler d1 execute vows-of-india --remote --command "SELECT count(*) AS leads, sum(created) AS checksum FROM vows_leads"   # identical to step 0
npx wrangler d1 execute vows-of-india --remote --command "SELECT count(*) AS n FROM vows_notifications"                           # 0
npx wrangler d1 execute vows-of-india --remote --command "SELECT count(*) AS eligible FROM vows_leads WHERE created >= (SELECT value FROM vows_notify_meta WHERE key='enabled_from')"  # 0
```
If `eligible` is not 0 (a lead arrived in the same second as the migration), that lead is genuinely new and will alert once. Historical leads are always older than `enabled_from`, and the sweep adopts nothing older than it or older than 7 days, so the existing leads can never be backfilled.

Run the migration **before** merging. Code deployed before the migration is also safe: enquiries save, `enqueue_failed` is logged, nothing is sent; after the migration, leads from that window are older than `enabled_from` and are not alerted.

`drizzle/meta/_journal.json` (drizzle-kit metadata, not read by Wrangler or the build) is intentionally unchanged.

## 7. Deployment checklist

- [ ] §5 steps 1–3 done; Email Sending → Settings shows the `cf-bounce` records configured; destination shows *Verified*.
- [ ] §6 done and verified (lead count/checksum unchanged, 0 notifications, 0 eligible).
- [ ] PR CI green (`npm run build && npm test` and the migration rehearsal).
- [ ] Merge the PR. **Merging to `main` deploys production** (Workers Builds: `npm run build && npm test`, then deploy). Only `main` is built; feature branches and PRs are not (verified: single trigger `branch_includes: ["main"]`, previews disabled).
- [ ] Note: `vows-key-refresh[bot]` commits to `main` daily at 04:17 UTC; rebase the PR if GitHub reports it behind (no conflicting files).
- [ ] Deployment shows bindings `EMAIL` (hello@vowsofindia.live) and a `*/5 * * * *` schedule.

## 8. Post-deployment verification (not yet authorised — owner performs)

1. Within 10 min: `GET /api/owner/notifications` → `installed:true`, `disabled:false`, `last_sweep_ok_at` recent, all counts 0.
2. Owner submits **one** enquiry from the live form using their own contact, with message `TEST — alert verification, please ignore`.
3. Within ~1 min `hello@vowsofindia.live` receives the alert (check Inbox and Spam). Confirm headers show `spf=pass dkim=pass dmarc=pass`. If it went to Spam, allow-list `notifications@vowsofindia.live` in Zoho.
4. Health shows `accepted: 1`, `failed: 0`, `unqueued_recent: 0`.
5. Optional switch drill: disable (§3) → health `disabled:true` → re-enable → health `disabled:false`.
6. **Cleanup:** delete the test enquiry in `/owner/` (its notification row then reads `accepted` with a dangling lead id and is pruned after 190 days). Re-run the §6 count/checksum query for leads older than `enabled_from` — it must still match the pre-migration values.
7. If anything is wrong: disable alerts (§3) first, then investigate with the health view.

## 9. Rollback

* **Alerts only:** emergency switch (§3). Site and enquiries are unaffected.
* **Code:** revert the merge commit on `main` (Workers Builds redeploys without the binding or cron) or roll back to the previous deployment in the dashboard (Workers → vows-of-india → Deployments). Keep the D1 database as it is.
* **Database:** not required. `0003` only added `vows_notify_meta` and `vows_notifications`; the old code ignores them. If removal is ever wanted, after the code rollback: `DROP TABLE vows_notifications; DROP TABLE vows_notify_meta; DELETE FROM d1_migrations WHERE name='0003_enquiry_notifications.sql';` (owner approval). D1 Time Travel restores are unnecessary and would discard enquiries received since.
* **Email Sending/DNS:** leaving the sending domain onboarded is harmless; it can be removed under Email Sending → Settings. The DMARC record can be edited or deleted.

## 10. Cost

$0 incremental: sends go to a verified destination address (free on every plan, outside quota). The cron adds ~288 small invocations/day, within Workers Free limits. GitHub Actions runs on this branch use a few minutes of the private-repo allowance.
