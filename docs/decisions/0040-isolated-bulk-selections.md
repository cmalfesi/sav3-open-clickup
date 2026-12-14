# 0040 — Isolate task selections across bulk operations

The previous List and Table bulk controls retained successful task selections.
A later action could include the previous batch. There was also no synchronous
lock against a second submission while a bulk request was pending.

A shared BulkSelection controller captures a private copy of the selection and
action, locks immediately, and exposes pending/error state to the real controls.
Successful IDs are removed; only failed IDs remain selected after partial success.
A connection failure retains the selection and reports uncertainty. There is no
automatic retry of mutations. Selection toggles and clearing are blocked while
the current batch is in flight. Refresh completes before the controller unlocks.

For status changes, the browser captures the status of each selected task. The
service checks those expected statuses and includes them in the database UPDATE
predicate. Stale selections fail per task instead of overwriting a newer status.
Older clients remain compatible without the optional expectedStatusIds property.
This protects status edits; it does not promise atomic rollback of an entire bulk
batch. The API keeps its existing partial-success contract.

The server assigns a fresh operation ID and includes operation=bulk and the ID
in task activity records without changing the authenticated actor or channel.
The history labels these entries Actualización masiva. No old history is rewritten.

Use isolated controller tests, real D1 tests, compiled-route tests and browser QA
to verify successive selections, slow/double submissions, partial/network failure,
stale status rejection and activity attribution. Business-data recovery remains
a separately authorized operation, never an application migration or seed change.
