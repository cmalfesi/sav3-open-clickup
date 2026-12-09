# 0036 — Site-scoped owner enrollment

Status: accepted; supersedes the bootstrap identity assumption in 0035.

Sites subjects are stable inside a Site and differ across Sites. Copying the Alkan owner's subject into Simplestate caused every authenticated request to fail the initialization check. The owner membership was never created, and Home redirected back to Login. Creating a Space cannot resolve missing membership.

For a new Site with confirmed owner-only platform access, `CLICKUP_BOOTSTRAP_OWNER_PRIVATE=1` explicitly permits one-time enrollment of the native identity admitted by that Site. The configured contact email is an additional consistency check; platform access is the authorization boundary. Store the actual subject from the new Site in RestoreState and the owner membership. After enrollment, never replace it based on email or another identity. A known subject can still be pinned with `CLICKUP_BOOTSTRAP_OWNER_ID`, but it must belong to this Site, not a different deployment.

Only enable private enrollment after verifying that the Site audience contains only its owner, with no additional editors, viewers or groups. Preserve that audience while provisioning. Missing enrollment configuration, missing native identity and an unrelated email do not create records. Conflicting or occupied state is not reset.

Login redirects a recognized app user directly to the validated destination. A native sign-in without app membership displays an access explanation instead of silently appearing to do nothing.

Regression verification starts with an empty database and no copied subject. The compiled Worker must open Home with zero Spaces, preserve the login return destination, create exactly one owner, and reject a second subject even when its contact email matches. Existing restore-mode deployments remain unchanged.
