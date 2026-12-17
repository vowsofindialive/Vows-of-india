# Independent deployment

This is a migration candidate copied from Vows production source commit 6783cb18690efd0a8ef330bfaa998b93f2a92603. Public content and assets remain unchanged. The only functional migration change is owner authentication.

1. Create a private GitHub repository under your own account. Push this folder, excluding the database backup, secrets and local files.
2. Create a Cloudflare D1 database named vows-of-india and insert its actual database ID in wrangler.jsonc. Apply migrations using `npx wrangler d1 migrations apply DB --remote`. Use a separate staging DB for staging tests.
3. Create a Cloudflare Zero Trust Access self-hosted application protecting BOTH /owner and /owner/* and /api/owner and /api/owner/* on the intended hostname; allow only the owner email. Verify that all the paths use the same AUD. Configure the Worker variables ACCESS_TEAM_DOMAIN (https://TEAM.cloudflareaccess.com), ACCESS_AUD and VOWS_OWNER_EMAIL using the Cloudflare dashboard. Never put credentials in Git. The wrapper requires a signed Access JWT, including matching email, issuer, audience and expiration, even if the Access route is misconfigured.
4. Run `npm install`, `npm run build`, `npm test` and `npm run deploy`. Connect the private GitHub repo using Workers Builds (build command npm run build; deploy command npm run deploy) once initial deployment is verified. Verify exact routes, assets, mobile layout, enquiry flow, owner sign-in, consultation, links and privacy settings on staging.
5. Re-export the live DB close to cutover; import privately into the new D1 instance. Do not commit database contents to Git. Reconcile row counts. Avoid losing enquiries during DNS transition by arranging a write freeze or reconciliation.
6. Attach vowsofindia.live only after validation. Preserve original DNS settings and live deployment until new site, TLS, and data are verified. Remove legacy deployment only with explicit approval. R2 is not used.
7. Verify GA4, Search Console, consent and conversion tracking. Do not publish posts or launch ads.

Do not deploy with placeholder database ID, unset auth variables, or without working Access policies.
