# Task 1: Two-sheet lifecycle and worksheet names

## Goal

Use `Violações` and `Jammers` as the only active worksheets.
New files must contain exactly those two worksheets.

## Read first

- `src/types/addon.ts`
- `src/services/chromeSpreadsheetService.ts`
- `src/services/googleSheetsService.ts`
- `src/services/googleDriveService.ts`
- `src/services/chromeSpreadsheetService.test.ts`
- `src/services/googleSheetsService.test.ts`

## Implementation

1. Add shared constants for the two active worksheet names. Keep internal
   operation IDs, API names, and column headers unchanged.
2. Change connection initialization to ensure only the two active worksheets.
   Remove creation and validation of `Violations Resolution` and
   `SuspiciousEvents Resolution`.
3. For existing files, inspect both rename pairs before modifying anything:
   - `Violations` → `Violações`
   - `SuspiciousEvents` → `Jammers`

   Rules:
   - Old exists, new missing: rename the existing sheet by ID.
   - New exists, old missing: reuse it.
   - Neither exists: create the active sheet.
   - Both exist: return a clear collision error before any migration changes.

   Preserve unrelated and legacy Resolution worksheets.
4. Ensure newly created files contain exactly the active worksheets.
   Preferred approach: create through the Sheets API with explicit sheets,
   avoiding a default worksheet entirely.

   If retaining Drive-based creation:
   - Identify the created default sheet by ID, not its localized title.
   - Delete it after the active sheets exist.
   - Ensure initialization retries also finish cleanup.

   Current trap: the file ID is stored before initialization finishes; a retry
   then treats the file as existing. Do not delete a default-looking worksheet
   from an existing file merely because it is blank.
5. Centralize A1 worksheet-title quoting in `googleSheetsService.ts`. Quote
   titles before URL encoding and escape embedded apostrophes. Apply to header
   ranges, ID reads, row reads, and append ranges.
6. Keep the intermediate application functional. If resolution-specific
   constants are temporarily needed by existing consumers, point them to the
   active names until task 3 removes them.

## Acceptance tests

- New file has only `Violações` and `Jammers`.
- Existing main sheets are renamed by ID, preserving contents.
- Already migrated and partially migrated files connect correctly.
- Collision in either pair is detected before migration mutations.
- Legacy Resolution and unrelated sheets remain untouched.
- Repeated connection is idempotent.
- Initialization failure followed by retry reaches the correct state.
- Unicode and quoted A1 ranges are correct.

Replace overly permissive API mocks where necessary: the existing connection
test mock does not accurately distinguish metadata from mutation requests.

## Checks and handoff

Run focused service tests and `npm run typecheck`.
Document the exported worksheet constants and any new lifecycle/range helpers
for tasks 2 and 3. Follow the completion-report requirements in
[00-execution-order.md](00-execution-order.md).
