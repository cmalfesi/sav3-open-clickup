# Desktop Web Push and per-user preferences

The Worker cron expression is configured for every minute. Production requires
a host that actually attaches scheduled invocations; the expression alone is
not proof of activation. The notification panel reports last successful run.
For hosts without a native trigger, use the standalone HTTP scheduler described
in scheduler-worker/README.md. Reminders are
written to Inbox before transport dispatch. A push subscription belongs to one
user and browser cookie; local registrations also require the original session
to remain valid. Explicit logout detaches that browser. Account switches must
explicitly activate the other user's registration. ACL and account state are
checked again at delivery. Push never grants access to a task.

The six desktop categories are independent of the legacy Inbox preferences:
scheduler, watched task updates, AI claim, AI update/result, assignment and direct
mentions. AI recipients are requester, reviewer, assignees and watchers. Own
manual changes are excluded; agent-originated results can notify their human
connection owner. Existing Inbox behavior stays intact.

Schema-only migration 0018 installs an outbox with transactional triggers on
Notification, ChangeEvent and committed AI Activity. Deliveries have unique
(event, subscription) receipts, atomic leases, six bounded retries, 10s request
timeouts and seven-day retention. Overlapping cron runs cannot simultaneously
claim a delivery. Transport is at least once, not exactly once: stable browser
notification tags replace a retry. Events older than 24h and events preceding a
device's registration are not delivered. 404/410 remove expired registrations.
Disabled categories and revoked watcher membership cancel queued deliveries.

The established `@block65/webcrypto-web-push` library supplies the standard
protocol. VAPID_PRIVATE_KEY is a production secret. Keys and endpoint capability
URLs are never logged, exported or committed. Browser registrations and delivery
state are excluded from portable backups; users activate browsers again after
restore. Provider endpoints use an exact provider allowlist with HTTPS, no
credentials/custom ports and no redirects. Settings routes require a browser
session and same-origin mutation, never an integration token or client user ID.

`/push-sw.js` is a public script served directly by the Worker, with no fetch
handler or app cache. Notification clicks only navigate to this origin's Inbox
or task route. Permission is requested only from the activation button. Browser
and OS policy can delay or suppress popups; provider acceptance is not proof a
human saw a notification. This release does not add email or a native mobile app.

Committed events also dispatch after authenticated API mutations. This keeps
interactive assignment/mention/watcher/AI delivery independent of a cron tick;
future reminders and offline retries still require a verified timer.
