# 0039 — Recorded creator as an optional task-view column

## Decision

Expose Task.createdById and its existing User relation as a read-only List/Table
column. The bounded D1 reader loads creator projections in the same batch for
tasks and their children; Prisma include shapes stay equivalent. No migration or
backfill is necessary, and no identity is inferred from assignees or import owner.
Existing resource authorization remains in getListData and visibleTask.

The Columnas picker and header + offer built-in and custom columns. Name remains
mandatory. Created by defaults to hidden; other defaults are preserved. Personal
hiddenColumns flags merge per key through the existing durable preference queue
and D1 json_patch (missing sort.field defaults to null because JSON Merge Patch
removes null keys), independently of columnWidths and other users/views. Hiding a
column changes presentation only, not field permissions or stored task data.

Creator filters store user IDs, combine selected creators with OR and other
filters with AND, and permit an explicit unknown-creator selection. Filter
options include the workspace directory and creator relations from authorized
loaded task rows, preserving historical attribution after access revocation.
The creator is never editable from a view and remains independent of assignment.
The existing task-filter hierarchy behavior is retained: filters select top-level
rows; expanding a selected row shows its authorized children.

## Verification

Cover D1/Prisma relation parity (including children and null creators), creator
filter composition, fixed column alignment and visibility, and durable per-user/
per-view preferences. Validate typecheck, builds, full tests and UI interactions.
