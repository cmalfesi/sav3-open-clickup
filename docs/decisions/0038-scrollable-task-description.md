# 0038 — Scrollable task descriptions with a visible format bar

Status: accepted.

Long task descriptions previously expanded without a height bound, moving the format controls out of reach while editing the last paragraphs. The task-description RichEditor now opts into an independently scrolling content wrapper. The format bar is its sibling and therefore remains outside that scroll area.

The content height is capped at the smaller of 28rem and 50dvh. Short descriptions retain their natural height; narrow or shorter viewports retain a usable text area. Overscroll containment keeps scrolling through the description from unexpectedly moving the surrounding task card. Other editor instances retain their existing sizing unless they opt in.

Formatting, links, mentions and save callbacks use the same Tiptap editor instance. No text is truncated or rebuilt while scrolling. The toolbar wraps when needed, and controls expose accessible labels, pressed states and keyboard focus indicators.

Verify with long content in an isolated fixture using the real editor: reach the last paragraph, apply formatting with the toolbar still visible, blur/save and confirm the complete HTML; also check a short description and a narrow layout. Never use production tasks for editor QA.
