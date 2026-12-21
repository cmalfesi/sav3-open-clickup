# Notification system evolution — proposal

This proposal extends the six desktop categories approved for release 0.17.0.
Items below are planned, not a claim of existing product behavior.

## Product pattern

Use a personal Settings → Notifications page, reachable from Inbox. Each event
has independent channels: Inbox, browser/Web Push and email. Preferences belong
to the user in that instance; never share users, subscriptions or notification
content across deployments. Device permission/activation is separate from event
preferences. Show only functioning channels and events.

Provide searchable, collapsible groups, per-column enable/disable, enabled
counts, and presets with a preview before replacing existing settings. Start
with Recommended, Important only (mentions, assignments, reminders, AI questions
and results) and Custom. Save explicitly, show unsaved changes, and allow cancel
or reset. Use an accessible table on desktop and stacked event controls on small
screens, without a horizontal wall of checkboxes.

## Event catalog, adapted to current features

| Group | Events | Candidate recipients |
| --- | --- | --- |
| Reminders | Scheduled task message; approaching deadline; newly overdue | Reminder creator; assigned users for date events |
| Comments | Direct mention; reply to my comment; new comment on a followed task | Mentioned user; parent comment author; watchers |
| Assignment | Assigned/unassigned task or subtask; assigned checklist item | Affected user |
| Followed task | Status, description, dates, priority, assignees, custom fields, attachments, checklist changes | Explicit watchers with current access |
| AI execution | Agent claims; progress; asks human; artifact/result delivered; failure; lease expired; review requested/decided | Requester, reviewer, assignees, explicit watchers as appropriate |
| Sharing | Resource access granted/revoked or role changed | Affected user, with no inaccessible task content |

Do not notify on navigation, view preferences, autosave keystrokes or the user's
own edits. Native app mobile, Chat, Docs collaboration, sprints and integration
channels stay outside the initial catalog until those features actually exist.
Owner custom-field text is not an assignment source.

## Noise and privacy rules

- Deduplicate an event reaching the same person as assignee, requester and watcher.
- One bulk operation produces a grouped notice, with affected tasks accessible.
- Group short bursts of task edits and AI progress. Questions, results and timed
  reminders retain distinct actionable notices.
- Quiet hours by user timezone, days of week and temporary snooze. Inbox remains
  available; desktop/email deliver later. Let users explicitly choose any urgent
  exceptions and define overdue-summary behavior to prevent a backlog flood.
- Optional notification preview hides task title/message on locked/shared screens.
- Only suppress external alerts after confirmed reading of that exact event;
  being online alone must not suppress an important alert.
- Email is opt-in. Never include revoked/private task content or credentials.

## Delivery architecture

Evolve the event outbox into a versioned semantic event contract with event ID,
actor, task/resource, time, bulk-operation ID and minimal structured detail.
Recipient resolution, deduplication, ACL, preference and quiet-hour decisions
precede channel delivery. Store receipts per event/recipient/channel/device;
track queued, accepted, failed, expired and deliberately suppressed separately.
Provider acceptance is not a read receipt. Retries never replay old task writes.

Migrate legacy Inbox preferences without silently resetting user choices. Extend
the desktop catalog compatibly and keep old subscriptions working. Add email
through the established mail service with its own retry receipts, unsubscribe
settings and sender/domain readiness checks.

## Delivery stages and acceptance

1. Approved base: six desktop switches, device opt-in/test/disable, durable
   delivery, minute cron. Deploy first instance; validate; then deploy second.
2. Unified Inbox/Desktop matrix and catalog: split watcher changes by event,
   separate AI question/result/error, add comment replies and checklist assignment.
   Verify an event in UI, API, MCP and bulk operations, with correct recipients.
3. Noise controls: grouped bulk actions, progress throttling, presets, quiet
   hours/timezones, snooze and hidden previews. Verify no lost urgent reminders,
   no burst duplicates, DST/cross-midnight behavior and mobile keyboard access.
4. Email and diagnostics: optional immediate critical emails and daily digest,
   admin health screen without private payloads or device capability URLs.
   Verify provider failures, retry limits, unsubscribe and revoked accounts.

Every stage ships first to the first instance. The same code goes to the second
only after validation; preferences and subscriptions remain independent. Desktop
acceptance includes real user opt-in, a test popup, tab-closed delivery and a
notification click opening the correct authorized task.

## References

- https://help.clickup.com/hc/en-us/articles/6325918957335-Notification-settings
- https://help.clickup.com/hc/en-us/articles/16101057400471-Customize-your-Inbox
- https://help.clickup.com/hc/en-us/articles/6327922097047-Troubleshoot-notifications
