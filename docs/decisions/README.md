# Architecture Decision Records (ADRs)

This is where we write down **why** non-obvious technical choices were made, so a
future agent doesn't re-litigate them or accidentally undo a deliberate trade-off.

## When to write one

Write an ADR when you:
- choose one approach over a viable alternative for a non-trivial reason,
- deliberately *not* do something (e.g. "we did NOT use X because…"),
- adopt a convention others must follow,
- or change a previous decision (supersede the old ADR).

If a future contributor might look at the code and think "why is it like this?" —
that's an ADR.

## How

1. Copy `0000-template.md` to `NNNN-short-title.md` (next number).
2. Fill it in; keep it short (a screenful).
3. Link it from this index. Set status `Accepted` (or `Proposed`).
4. To reverse a decision, add a new ADR with status `Accepted` and mark the old
   one `Superseded by NNNN`.

## Index

| # | Title | Status |
|---|---|---|
| [0001](0001-prisma7-driver-adapter.md) | Prisma 7 with the `pg` driver adapter | Accepted |
| [0002](0002-client-safe-enum-barrel.md) | Client-safe enum barrel (`lib/enums`) | Accepted |
| [0003](0003-services-as-single-source-of-mutations.md) | Mutations go through service functions | Accepted |
| [0004](0004-in-process-sse-realtime.md) | Real-time via in-process SSE pub/sub | Accepted |
| [0005](0005-render-cap-over-virtualization.md) | Render caps instead of list virtualization | Accepted |
| [0006](0006-rbac-single-workspace.md) | Single-workspace RBAC via `requireRole` | Accepted |
| [0007](0007-no-ai-features.md) | No AI features | Accepted |

| [0008](0008-sites-lab.md) | Private Sites adaptation | Accepted |
| [0009](0009-sites-navigation-and-d1-lists.md) | Native navigation and bounded D1 reads | Accepted |

| [0010](0010-public-entry-private-workspace.md) | Public entry with protected workspace and attachments | Accepted |
# Navigation after import

- [0012 — Render restored workspaces immediately](0012-restored-workspace-initial-render.md)

- [0013 — Task save and list latency](0013-task-save-and-list-latency.md)

| [0029](0029-user-profiles-and-inactive-assignment.md) | User profiles and inactive assignment directory | Accepted |

| [0030](0030-compact-task-tags.md) | Compact task tags and explicit overflow | Accepted |

| [0031](0031-comment-documents-and-deletion.md) | Comment documents and deletion ownership | Accepted |

- [0032 — Menciones dentro del diálogo](0032-mention-dialog-boundary.md)

- [0033 — Progreso importado sin migrar datos](0033-imported-progress-values.md)

- [0034 — Capturar los archivos antes de iniciar la subida](0034-snapshot-file-input-before-mutation.md)

- [0035 — Independent empty instances](0035-independent-empty-instances.md)

- [0036 — Site-scoped owner enrollment](0036-site-scoped-owner-enrollment.md)

- [0037 — Explicit owner enrollment mode](0037-explicit-owner-enrollment-mode.md)

- [0038 — Scrollable task descriptions](0038-scrollable-task-description.md)

- [0039 — Recorded creator as an optional task-view column](0039-created-by-view-column.md)

- [0040 — Isolated bulk selections](0040-isolated-bulk-selections.md)
