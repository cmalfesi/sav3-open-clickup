# Minute scheduler for a deployment without native scheduled invocations

Deploy this small standalone Worker in your Cloudflare account when your Site
host does not attach native Cron Triggers. It sends one authenticated POST per
minute; it does not invoke an LLM, read task content or require a browser tab.

1. Set `TARGET_ORIGIN` in wrangler.jsonc to your production HTTPS origin, with no
   path, query, userinfo or fragment. Use a separate worker/secret for each instance.
2. Generate a random secret of at least 32 bytes. Configure it as
   `SAV3_JOB_SECRET` in the Site's native production secrets and redeploy the Site.
3. From this directory, after authenticating to your Cloudflare account, run
   `pnpm exec wrangler secret put SAV3_JOB_SECRET` and enter that same secret
   through stdin; then `pnpm exec wrangler deploy`.
4. Verify an HTTP invocation through this same secret and read back the app's
   Settings → Notifications scheduler health. Confirm last execution advances.
   A cron expression in source alone does not prove a trigger was attached.
5. Keep only one primary scheduler. Existing D1 delivery leases protect overlapping
   push attempts; reminder and automation idempotency remain in the app.

The protected `/api/jobs/run` endpoint processes reminders/rules and push
outbox delivery. It rejects missing/incorrect service authorization. It can
also be invoked manually by an authorized administrator from the site.
Never store the secret in this file, a URL, a public repository or browser code.
