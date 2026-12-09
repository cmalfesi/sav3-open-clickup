# 0035 — Independent instances with empty initialization

Status: accepted.

Bootstrap identity selection is corrected by [0036](0036-site-scoped-owner-enrollment.md): native IDs cannot be reused across Sites.

Alkan Clickup and Simplestate Clickup share application code, with independent Sites projects, databases, object storage and authentication settings. Internal workspace IDs remain local to each isolated database; this does not implement multiple tenants in one database.

`.openai/instance.json` selects a display name and either the existing restore initialization or empty initialization. Empty initialization requires the exact trusted Sites owner ID and email configured through runtime secrets. Anonymous users, other identities and missing configuration never claim ownership. A transactional, idempotent batch creates only the workspace, owner membership, enabled owner account and completed initialization marker. It does not copy passwords, sessions, integrations or team data. An existing conflicting workspace is not overwritten.

New empty deployments must exclude imported restore plans, historical documents and `public/restored-files/`. Keep a sanitized empty plan only for route compatibility. Do not reuse an existing Site project ID, data binding or credentials for another instance. New Site access stays private by default until the owner requests a different audience.

The common repository retains Alkan's restore configuration. Simplestate carries a deployment-specific instance configuration and Site identity. Future updates must preserve these overrides and its data bindings. No automatic import or Oportunidades dashboard generation runs for the empty instance.
