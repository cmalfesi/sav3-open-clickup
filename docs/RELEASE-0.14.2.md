# 0.14.2 — Enrollment with retained provider configuration

- Fixes the remaining owner-login loop when the deployed Worker retains the old Alkan subject after its removal from Site settings.
- Explicit enrollment mode ignores that stale subject, enrolls only the preconfigured native ChatGPT account and stores Simplestate's own subject once.
- Existing ownership, authentication boundaries and user data remain unchanged. No Space is required to enter.
- Adds boolean-only owner diagnostics without returning or logging account addresses, subjects or secrets.

Regression checks reproduce production with both an unrelated old subject and enrollment enabled. They exercise empty Home, recognized-login redirection, original return destinations, later identity rejection, manual hierarchy setup and task attachments through the compiled Worker.

The instance remains public with app-level authorization. Alkan production is not deployed or modified by this release.
