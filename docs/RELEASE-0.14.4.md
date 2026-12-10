# Release 0.14.4

- Optional read-only Created by column in List and Table views, with user name/avatar.
- Column visibility selector in the view toolbar and the column-header + menu.
- Creator filters with multiple selection and an explicit unknown-creator option.
- Personal visibility/width/filter persistence per user and view.
- Historical creator records retained even for users without active access.
- Restore personal preferences correctly after clearing sort (JSON Merge Patch removes null keys).
- Existing columns, data, field permissions, sign-in and instance separation preserved.

## Validation

- 264 tests in 43 files passed (including D1 relation parity, creator filtering,
  personal persistence/isolation and existing behavior).
- Both instance sources pass TypeScript and production build.
- Targeted ESLint: zero errors, four pre-existing effect/dependency warnings.
- Real-browser QA using actual List/Table/ColumnPicker/FilterMenu components and
  isolated sample data: add/hide columns, search the picker, keyboard activation/
  Escape, creator name/avatar on tasks/children, resize, historical creator,
  unknown creator, combined filter, clear, view/user separation and reload.
- Compiled Worker smoke exercises creator projections and persisted filters/
  visibility, including null sort and user/view isolation.
- No live task data was changed for QA. A physical phone was not tested.
