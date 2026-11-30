# Comment documents, ownership and preserved threads

Status: Accepted (2026-11-30).

Files and Google Drive links belong to a comment, not an uncommitted task-level
upload. The user explicitly selected “paste a Google Drive link” rather than an
OAuth picker. Use validated external links, never the owner's connector or a
shared Google credential, and retain Google permissions independently of task ACL.

Extend Attachment with nullable commentId and Comment with nullable deletedAt.
Keep new relation fields in Prisma and Drizzle, regenerate and ship migration
0014. Existing attachment/comment records remain compatible. Task-level attachment
panels filter commentId=null; comments include their own attachments. Export local
comment files through the existing backup machinery and preserve Drive URLs in
restores rather than rewriting them into nonexistent R2 keys.

The POST route accepts existing JSON and multipart with a validated JSON data
part and files. Bound count/total bytes, upload to private R2, then atomically
insert the comment, attachment metadata and activity in a D1 batch. If commit
acknowledgment is uncertain, verify existence before deleting uploaded objects.
Use a per-draft request ID and a content fingerprint including streaming SHA-256
file digests, scoped through existing idempotency infrastructure. Re-read the
committed comment on replay so deleted content cannot be replayed from a cache.
Notification delivery failure cannot turn a committed comment into a retryable
failed creation. No new dependency or public upload endpoint is needed.

Deleting requires current task read access plus author ownership or OWNER;
MEMBER/ADMIN cannot delete another author's comments and GUEST stays read-only.
The browser mirrors the policy, but the server enforces it. Blank the deleted
body, remove its attachment metadata/reactions, record the deletion without
copying its body and retain the thread identity. Preserve replies, including
nested ones; reject edits, new reactions and replies to a deleted comment.
File access resolves Attachment metadata first, so deletion immediately removes
download access independent of eventual object cleanup. Standalone removal of a
comment attachment also checks author/OWNER ownership.

The composer retains files/links/body on failure and locks in-flight submission.
Tiptap emits updates when editable state changes: ignore identical and empty
normalization updates so they cannot erase error feedback or reset the draft ID
on retry. Return focus explicitly to the clip after the Drive dialog. The same
composer is used in replies, and the task ID keys the top-level draft to prevent
accidental document submission to a newly opened task.

Validation covers D1 and real compiled Worker behavior, sanitized backup/restore,
client request serialization, ownership UI, and browser interaction in an isolated
fixture. These tests do not claim live Google access or production fixture writes.
