# 0037 — Explicit enrollment mode and retained provider bindings

Status: accepted.

Production still received `CLICKUP_BOOTSTRAP_OWNER_ID` after it was removed from the Site's declared settings. The settings API listed only the email and enrollment flag, while the deployed Worker reported `subjectPinned=true`. That retained subject was copied from Alkan and blocked Simplestate enrollment even though its new flag was enabled. The earlier tests omitted the retained binding and did not reproduce production.

Choose the mode explicitly. `CLICKUP_BOOTSTRAP_OWNER_ENROLL=1` selects one-time enrollment of the preauthorized native account and ignores any old subject binding. Otherwise a configured subject remains a strict pin. A completed owner is never replaced in either mode. This does not reset data, create Spaces or change the Site audience.

The read-only `/api/auth/owner-status` endpoint reports boolean configuration and request-identity flags, including whether an old subject is present but ignored. It never returns an email, subject, token or secret value. Enrollment does not log those values.

Tests and the compiled Worker smoke must supply both the enabled enrollment flag and an unrelated retained subject. They must open empty Home for the configured native account, reject anonymous/unrelated accounts, reject later re-enrollment under another subject, and preserve strict pin mode when enrollment is disabled.
