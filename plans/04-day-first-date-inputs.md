# Task 4: Day-first dates in application fields

## Goal

All application date fields visibly display and accept `dd/mm/yyyy`, regardless
of browser or operating-system date order.

This task changes application input presentation only. Spreadsheet timestamps
and SAC24 request timestamps remain unchanged.
This task can run independently of tasks 1–3.

## Read first

- `src/components/DateRangeFields.vue`
- `src/components/ViolationFilters.vue`
- `src/components/SuspiciousFilters.vue`
- `src/utils/dateRange.ts`
- `src/utils/dateRange.test.ts`
- `src/composables/useAddonShell.ts`
- `src/services/chromeOperationService.ts`
- `index.html`

Load applicable Vue and Vue testing guidance.

## Current behavior

Both extraction forms share `DateRangeFields.vue`. It uses native
`input type="date"` controls.

Internal range values are `yyyy-MM-dd`. Native date controls choose visible
ordering according to browser/OS settings. The document already uses `pt-BR`;
setting language alone is insufficient.

## Implementation

1. Replace browser-dependent date presentation with controlled day-first
   fields or a date picker with explicitly controlled formatting. Do not add
   a dependency unless it is justified.
2. Keep the component contract:
   - Readonly `range` prop.
   - `update` event emitting `DateRangeFilters`.
   - Canonical `yyyy-MM-dd` values at the component boundary.
3. Display existing/default values as `dd/mm/yyyy`.
4. Parse user input explicitly:
   - Interpret `03/04/2026` as 3 April 2026.
   - Validate actual calendar dates, including leap years.
   - Preserve start/end ordering validation.
   - Handle partial, empty, and invalid edits without silently substituting
     today's date or treating stale values as the user's new selection.
   - Provide visible and accessible validation feedback.
   - Ensure extraction cannot silently run with stale valid dates while the
     visible input contains an invalid edit; integrate validation with parent
     forms if needed.
5. Avoid implicit Date parsing of slash-formatted strings and avoid timezone
   conversion when converting between display and canonical values.
6. Keep conversion helpers in `src/utils/dateRange.ts` if useful. Preserve the
   existing local-calendar default-range behavior.
7. Verify both parent forms use the updated shared component correctly.

## Files expected to change

- `src/components/DateRangeFields.vue`
- `src/components/DateRangeFields.test.ts` (new)
- `src/utils/dateRange.ts`, if helpers are extracted
- `src/utils/dateRange.test.ts`

Parent forms may need adjustments if validation integration requires them.

## Acceptance tests

- Initial and updated values display `dd/mm/yyyy`.
- Both extraction forms use the same presentation.
- Valid edits emit `yyyy-MM-dd` values.
- Ambiguous dates are interpreted day-first.
- Invalid dates and leap-year cases are handled correctly.
- Partial and empty edits have explicit behavior.
- Start/end ordering is enforced.
- Invalid visible input cannot silently execute with stale dates.
- SAC24 requests retain their existing canonical timestamp format.
- Spreadsheet mapper output is unchanged.

## Checks and handoff

Run affected tests and `npm run typecheck`.
Verify display, typing, keyboard interaction, and validation in a real browser,
including a browser configured for US-style dates.
Follow the completion-report requirements in
[00-execution-order.md](00-execution-order.md).
