# 0036 — Site-scoped owner enrollment

Status: accepted; supersedes the bootstrap identity assumption in 0035.

Mode precedence and retained provider bindings are covered by [0037](0037-explicit-owner-enrollment-mode.md). Enrollment must explicitly override an old subject binding.

Sites subjects are stable inside a Site and differ across Sites. Copying the Alkan owner's subject into Simplestate caused every authenticated request to fail the initialization check. The owner membership was never created, and Home redirected back to Login. Creating a Space cannot resolve missing membership.

For a new Site, `CLICKUP_BOOTSTRAP_OWNER_ENROLL=1` explicitly permits one-time enrollment only for the ChatGPT account whose native account email exactly matches the configured owner email. Sites must supply both authenticated identity headers; callers cannot supply their own trusted native headers. Anonymous visitors, other native account emails and service access without visitor identity cannot enroll. The enrollment email selects the preauthorized account; it is not the continuing identity key. Store the actual subject from the new Site in RestoreState and the owner membership. After enrollment, never replace it based on email or another identity. A known subject can still be pinned with `CLICKUP_BOOTSTRAP_OWNER_ID`, but it must belong to this Site, not a different deployment.

Enrollment does not depend on public versus private Site audience. Preserve the existing audience and only configure the owner account explicitly requested by the user. Missing enrollment configuration, missing native identity and an unrelated email do not create records. Conflicting or occupied state is not reset.

Login redirects a recognized app user directly to the validated destination. A native sign-in without app membership displays an access explanation instead of silently appearing to do nothing.

Regression verification starts with an empty database and no copied subject. The compiled Worker must open Home with zero Spaces, preserve the login return destination, create exactly one owner, and reject a second subject even when its contact email matches. Existing restore-mode deployments remain unchanged.
