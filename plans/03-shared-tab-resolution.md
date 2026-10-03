# Task 3: Resolution uses the shared worksheets

## Dependencies and goal

Tasks 1 and 2 must be complete.
Resolution reads and writes the same worksheets used by extraction:
`Violações` and `Jammers`.

## Files

- `src/services/resolutionService.ts`
- `src/types/addon.ts`
- `src/components/ViolationResolutionFilters.vue`
- `src/components/SuspiciousResolutionFilters.vue`
- `src/services/resolutionService.test.ts`
- `src/App.test.ts` or focused component tests
- `README.md`

Consult `src/services/resolutionJournal.ts` for retry-tracking behavior.
Load applicable Vue guidance before editing Vue components.

## Implementation

1. Replace resolution-specific worksheet destinations with the shared
   active-name constants from task 1.
2. Remove obsolete resolution-only worksheet constants.
3. Quote worksheet names in error-column A1 ranges using the shared helper.
4. Skip error-column writes when there are no data rows. Current empty input
   can produce an invalid `P2:P1` range.
5. Update instructions:
   - Edit violation resolution fields directly in `Violações`.
   - Edit `HandleStatus` and `HandleDescription` directly in `Jammers`.
   - Remove instructions to copy rows into Resolution worksheets.
6. Keep the current action-specific validation and retry behavior. No legacy
   resolution-history migration is needed: the add-on is unshipped.
7. Keep clearing/extraction separate from retry-history storage.
8. Document the shared-sheet workflow, extraction replacement behavior,
   and callable clear method.

Do not introduce a new row-selection interface in this task. Current
resolution eligibility rules continue to apply to the shared rows. Mention
this behavior in the completion report for review, including that extracted
handling fields can already satisfy Jammers resolution eligibility.

## Acceptance tests

- Violation resolution ensures and reads `Violações`.
- Suspicious resolution ensures and reads `Jammers`.
- Error-column writes target `Violações`.
- Neither flow accesses a legacy Resolution worksheet.
- Header-only worksheets are handled without invalid range writes.
- Retrying skips successful steps and retries failed steps.
- Existing validation and action-specific behavior remains correct.
- UI instructions name the active worksheets and describe direct editing.

## Checks and handoff

Run resolution and affected component tests, then `npm run typecheck`.
After integration with all tasks, run the complete checks from
[00-execution-order.md](00-execution-order.md).
Follow that document's completion-report requirements.
