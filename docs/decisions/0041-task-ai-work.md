# 0041 — Task-scoped external AI work and persistent title

User-authorized scope change: track external LLM work, not an internal model runner.
The agreed functional contract is in `docs/PRD-trabajo-con-ia.md`.

## Persistence and concurrency

`AiTaskWork` stores the task-scoped aggregate (configuration, requests, executions,
messages, artifact versions, reviews and idempotency receipts). We use a revision
compare-and-swap in a D1 batch; conditional audit, change and notification inserts
share its write key. A failed CAS cannot emit successful mutation events. This
reuses the document/revision pattern used by configurable dashboards and avoids
Prisma transactions, which the D1 adapter does not support.

The aggregate is bounded at 900 KB with an explicit error; no history/receipts are
silently pruned. Attachments are stored separately. Continue large work in a
subtask; a future normalized event store can remove the aggregate-size bound.
References from AI history protect attachments against normal deletion. The CAS validates attachment existence inside the write, and the migration adds a delete trigger to close the concurrent attach/delete race; preserve that hand-authored trigger in later migrations. Backups
include the aggregate; restore disables execution and pauses pending requests.

## Execution contract

Task editor permissions allow human configuration/requests; the selected active
reviewer or administrator can approve. MCP/API executors require EDIT and a
write connection. Connection identity comes from authentication, not the supplied
agent/model/session labels, which remain reported provenance. Follow-ups target
the original connection, agent and session; switching requires human reassignment.
Generic existing task APIs retain their existing ACL; the AI tools do not grant
any additional generic or external-service permission.

Claims capture a prompt/context snapshot and require both the AI revision and the task timestamp; the D1 CAS also checks the captured task clock. The 10-minute renewable lease applies
to running work. Human questions can wait without expiring; replies are confirmed
by the executor's message query. Completion cannot alter title, description,
assignees or task status. Results wait for human review and version activation.

The initial transport is polling or manual chat activation. A chat URL is optional,
HTTPS-only and provider-allowlisted; it does not share the chat or promise push
delivery. No provider keys, chat scraping, or fabricated session identifiers.

## UI and title

The AI prompt is opt-in and precedes the title. Its default is provisional until
accepted/edited and saved; Tab acceptance is limited to an empty focused field,
excluding Shift+Tab and IME composition. Remote prompt changes conflict instead
of replacing a local draft. The title sticks within the task's content scroller,
below the permanent modal header, including on narrow layouts. Untouched title
fields follow remote values and never save a stale initial copy on blur.

## Verification

Pure policy tests, real D1/MCP integration tests and compiled Worker tests cover
exclusive claims, idempotency, question/reply, artifacts, reviews, follow-ups,
connection/session routing, cancellation and unchanged task content. Browser QA
uses actual React task components in an isolated fixture, not production records.
