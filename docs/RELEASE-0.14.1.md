# 0.14.1 — Owner login for a new Site

- Fixes Simplestate's initial owner enrollment: native identity IDs cannot be copied between Sites.
- A confirmed owner-private Site enrolls its own verified owner identity once, with an additional configured email check. Existing memberships are not replaced.
- Login sends recognized users directly to their intended view and explains missing app access.
- No Space, List or Dashboard is required to enter. The workspace remains empty for manual configuration.
- No changes to Alkan production, passwords, sessions, data or Site audiences.

Deployment configuration: remove the copied `CLICKUP_BOOTSTRAP_OWNER_ID` from Simplestate and enable `CLICKUP_BOOTSTRAP_OWNER_PRIVATE=1` only while its platform access is confirmed owner-only. Keep `CLICKUP_BOOTSTRAP_OWNER_EMAIL` unchanged. Initialization persists the new Site's own subject on first owner entry.

Verification includes D1 identity boundaries, duplicate-entry rejection, an empty Home request through the compiled Worker, signed-in Login redirection and destination preservation, plus the existing attachment and permission smoke tests.
