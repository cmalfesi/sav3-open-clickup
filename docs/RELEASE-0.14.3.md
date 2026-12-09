# 0.14.3 — Long task descriptions

- Task descriptions scroll inside a bounded text area while the format bar remains visible above it.
- Short descriptions keep their natural height. The bound adapts to viewport height.
- Formatting controls have accessible labels, pressed states and visible keyboard focus, and can wrap on narrow layouts.
- No change to stored descriptions, mentions, links, permissions or autosave callbacks.

Applied as a focused editor patch to Alkan Clickup and Simplestate Clickup, preserving each deployment's instance configuration and data.

Validation: both builds and TypeScript checks passed. Isolated browser QA used the actual RichEditor with 160 paragraphs: bounded content height 448px, toolbar still visible after scrolling to the final paragraph; adding and formatting a final marker then blur/saving preserved all 161 paragraphs. Short content retained 60px natural height. A narrow 298px content area had no horizontal overflow; Tab moved focus between format controls. This was a reduced-width desktop check, not a physical-phone test. Lint had no errors and retained two existing ref warnings. No production tasks were modified for QA.
