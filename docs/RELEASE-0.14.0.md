# 0.14.0 — Independent empty instances

- Instance configuration names Alkan Clickup and Simplestate Clickup independently.
- Empty initialization creates only a workspace and its explicitly configured administrator, using the verified Sites identity.
- Simplestate starts without spaces, lists, tasks, dashboards, custom fields, users from imports, historical documents or attachments.
- Database, object storage, credentials, sessions and integration tokens remain independent per deployment. Existing Alkan data is not migrated or reset.
- Includes the 0.13.5 task attachment fix.

Administration: use the same owner's ChatGPT account for first entry, then create spaces, lists, dashboards and users through Settings. Mail and Google OAuth configuration are per instance; email invitations retain manual activation links when no mail provider is configured. The new Site stays private during initial configuration.

Validation: D1 tests cover owner pinning, anonymous and unrelated identities, empty records, idempotence, conflicting initialization and unchanged restore-mode behavior. A compiled Worker smoke verifies the full empty-instance bootstrap and app APIs with isolated fixtures.
