# Vows of India — Stage 1 Android Push: Approval and Deployment Runbook

## Scope & Branch Ancestry
- **Production branch (`main`):** `f50c1246c6ef36b782a3a1c190a2523dcf5c1057`
- **Superseded email-alerts branch (`feature/vows-enquiry-email-alerts`, PR #1):** `1a7fb5e00eba2aa50cc11440d99088f928cb479c`
- **Recommended Stage 1 review branch:** `feature/vows-android-push` (branched from `main`, replacing obsolete Cloudflare Email Sending with Android Web Push while keeping the audited queue, deduplication, retry, cron, and D1 baseline machinery).
- **Public website preserved:** No public pages, Atlas, destination pages, enquiry form fields/design, booking flow, SEO metadata, sitemap, Zoho Mail, or WhatsApp behavior were modified.

**Not production-deployed.** Do not merge into `main` without completing the prerequisites below and explicit owner approval (`main` auto-deploys via Cloudflare Workers Builds).

## Files Changed / Added / Deleted vs `main`
### Modified
- `package.json`: run `build/test-notifications.mjs` as part of `npm test`.
- `wrangler.jsonc`: add 5-minute cron trigger (`*/5 * * * *`); no `send_email` binding.
- `deploy/worker.js`: import `processNotifications`, add `scheduled()` cron handler, pass `ctx` to `app.fetch`.
- `server/index.js`: add durable `vows_notifications` queue, `vows_push_subscriptions` management (`/api/owner/push`), health/kill-switch endpoint (`/api/owner/notifications`), empty-payload ES256 VAPID Web Push delivery (`TTL: 86400`, `Urgency: high`), 404/410 cleanup, retries, deduplication, and `processNotifications` cron sweep.
- `build/package.mjs`: normalize Windows/Linux path separators and sort route keys for deterministic `dist/server/index.js` builds.
- `dist/server/index.js`: clean build output generated from `npm run build`.
- `dist/client/owner/index.html`: mobile layout polish + opt-in Android notifications card.
- `dist/client/owner/app.js`: opt-in Android Chrome push subscription management, `activeEndpointHash` verification against D1, stale local subscription cleanup, and queue status summary.

### Added
- `drizzle/0003_enquiry_notifications.sql`: additive migration creating `vows_notify_meta`, `vows_notifications`, and `vows_push_subscriptions` without touching existing tables or customer rows.
- `deploy/d1-migrations-baseline.sql`: one-time D1 migration journal baseline for `0000`–`0002`.
- `build/generate-vapid.mjs`: local P-256 VAPID key pair generator.
- `build/test-notifications.mjs`: comprehensive Web Push regression test suite.
- `build/test-migration-baseline.sh`: disposable local D1 rehearsal of baseline + `0003` migration.
- `dist/client/owner/push-sw.js`: owner-scoped service worker displaying `Vows of India — New Wedding Enquiry` with zero customer PII and opening `/owner/` on click.
- `docs/ANDROID-PUSH-APPROVAL.md`: this runbook.
- `.github/workflows/vows-enquiry-alerts-ci.yml`: read-only CI verification workflow.

### Deleted (relative to `feature/vows-enquiry-email-alerts`)
- `docs/ENQUIRY-ALERTS.md`: replaced by `docs/ANDROID-PUSH-APPROVAL.md`.

## Generate & Configure VAPID Keys (Cloudflare Dashboard — Never in Git)
1. Locally (outside the repo), run:
   ```bash
   node build/generate-vapid.mjs
   ```
2. In **Cloudflare Dashboard → Workers & Pages → `vows-of-india` → Settings → Variables and Secrets**:
   - Add **`VAPID_PUBLIC_KEY`** as a **Plaintext** environment variable (87-char base64url P-256 public key).
   - Add **`VAPID_PRIVATE_KEY`** as an **Encrypted Secret** (full PKCS#8 PEM including `-----BEGIN PRIVATE KEY-----` / `-----END PRIVATE KEY-----`; both real newlines and `\n`-escaped single-line PEM are accepted by the Worker).
3. Verify existing Access variables remain set: `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `VOWS_OWNER_EMAIL`.
4. **Never** commit `VAPID_PRIVATE_KEY` to Git or expose it to frontend assets.

## Database Migration & Rollback Plan (Production Safety)
Production D1 (`vows-of-india`, ID `00f633ba-60fc-4ec1-a2b5-b353b5e9679c`) was originally provisioned from `0000`–`0002` without Wrangler's `d1_migrations` journal. **Never run `wrangler d1 migrations apply` before baselining `d1_migrations`.**

### Approved Migration Sequence
1. **Back up production D1** to a private local file (excluded by `.gitignore`):
   ```bash
   npx wrangler d1 export vows-of-india --remote --output database-backup-$(date +%Y%m%d-%H%M%S).sql
   ```
2. **Record pre-migration lead count**:
   ```bash
   npx wrangler d1 execute vows-of-india --remote --command "SELECT count(*) AS leads FROM vows_leads;"
   ```
3. **Inspect current migration state** (verify whether `d1_migrations` exists):
   ```bash
   npx wrangler d1 migrations list vows-of-india --remote
   ```
4. **Apply the one-time journal baseline** (creates `d1_migrations` and records `0000`, `0001`, `0002` only — touches no `vows_*` table):
   ```bash
   npx wrangler d1 execute vows-of-india --remote --file deploy/d1-migrations-baseline.sql
   ```
5. **Confirm ONLY `0003_enquiry_notifications.sql` is pending**:
   ```bash
   npx wrangler d1 migrations list vows-of-india --remote
   ```
6. **Apply `0003_enquiry_notifications.sql`**:
   ```bash
   npx wrangler d1 migrations apply vows-of-india --remote
   ```
7. **Post-migration verification**:
   - Confirm `vows_leads` row count is unchanged.
   - Confirm `SELECT count(*) FROM vows_leads WHERE created >= (SELECT value FROM vows_notify_meta WHERE key='enabled_from');` returns `0` (historical enquiries will never notify).
   - Confirm `vows_notifications` and `vows_push_subscriptions` are empty (`0` rows).

### Rollback Plan
1. **Emergency stop (zero redeploy):** `POST /api/owner/notifications` (authenticated) with `{"disabled": true, "discardPending": true}` immediately halts enqueueing and cron delivery while keeping enquiry submission and D1 lead storage working.
2. **Code rollback:** Roll back to the previous Worker deployment or revert the merge commit on `main`.
3. **Database safety:** Keep the additive tables (`vows_notify_meta`, `vows_notifications`, `vows_push_subscriptions`) or leave them unused — **never** drop `vows_leads` or revert customer records.

## Android Owner Setup & Real-Device Verification
1. After approved deployment and migration, open `https://vowsofindia.live/owner/` in **Android Chrome** and sign in with Cloudflare Access.
2. Under **Android notifications**, tap **Enable notifications on this device** and grant Chrome notification permission.
3. Confirm Android OS settings allow notifications for Chrome (and disable overly aggressive battery optimization for Chrome if alerts are delayed).
4. Submit one controlled test enquiry on `https://vowsofindia.live/`:
   - Verify the enquiry appears in D1 and `/owner/`.
   - Verify the Android push notification arrives saying `Vows of India — New Wedding Enquiry`.
   - Tap the notification and verify it opens `/owner/` (prompting Cloudflare Access login if session expired).
   - Submit an identical duplicate enquiry and verify no duplicate lead or second push notification occurs.
   - Verify `/api/owner/notifications` shows `accepted: 1`.

## Operational Semantics & Limitations
- **Best-effort, at-least-once delivery:** HTTP `201` from FCM indicates the push provider accepted the message; actual display on Android depends on device network, Chrome background state, and OS notification/battery settings.
- **Single owner device:** Registering a new device replaces the previous subscription in `vows_push_subscriptions`. Re-opening `/owner/` on an older device detects the mismatch via `activeEndpointHash` and prompts to re-enable if desired.
- **No email/WhatsApp automation:** No emails or automatic WhatsApp replies are sent; personal follow-up remains manual via `/owner/`.
