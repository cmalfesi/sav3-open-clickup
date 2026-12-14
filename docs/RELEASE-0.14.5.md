# Release 0.14.5

- Clear successful task selections after each bulk operation in List and Table.
- Synchronous submission lock, pending feedback, and retained failed selections.
- Expected-status checks prevent stale bulk operations from overwriting changes.
- Server-generated batch identifiers and visible bulk attribution in task history.
- Business-data recovery is separate; no database resets, history rewrites or
  authentication changes are part of this deployment.

## Validation

- TypeScript and production builds pass for both native instances.
- Controller and D1 regressions cover isolated successive batches, synchronous
  locks, partial failures, connection failures, stale snapshots and bulk audit IDs.
- Compiled Worker tests cover successful bulk status changes, partial status
  conflicts, batch activity attribution, request validation and anonymous denial.
- Browser QA used the actual List/Table controls and hook against isolated sample
  data with delayed, partial-failure and disconnected responses. Confirmed that
  selecting B after updating A sends only B, pending actions are disabled, failed
  selections are retained and retries work by mouse/keyboard.
- Targeted lint: zero errors, one pre-existing effect warning.
- Physical-phone QA remains pending. No production fixtures were created.
