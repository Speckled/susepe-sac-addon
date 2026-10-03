# Task 2: Clear methods and replacement extraction

## Dependency and goal

Task 1 must be complete.
Provide a callable method to clear both active worksheets.
Every extraction first clears only its target worksheet.

## Files

- `src/services/googleSheetsService.ts`
- `src/services/chromeSpreadsheetService.ts`
- `src/services/contracts.ts`
- `src/services/mockServices.ts`
- `src/services/chromeOperationService.ts`
- `src/composables/useAddonShell.test.ts`
- Corresponding service tests

## Clear contract

Add `SpreadsheetService.clear(spreadsheetId: string): Promise<void>`.
It clears values and formulas below row 1 in `Violações` and `Jammers`.

Preserve:
- Headers.
- Formatting.
- Worksheet IDs and dimensions.
- All other worksheets.
- Resolution retry history.

Provide a reusable lower-level helper supporting a selected active worksheet
so extraction does not clear both.

Implementation requirements:
- Cover every grid column, including columns outside the standard schema.
- Use values-only clearing, such as `spreadsheets.values.batchClear`.
- Preflight requested worksheets; report missing worksheets before clearing.
- Do not create or rename worksheets inside the clear helper.
- Skip header-only grids rather than constructing invalid ranges.
- Propagate API errors.

Add `clear` to `mockServices.ts` and typed service test doubles.
No UI clear button is required.

## Extraction sequence

Update `executeViolations` and `executeSuspicious` in
`chromeOperationService.ts`:

1. Validate filters.
2. Ensure the target worksheet.
3. Clear its data rows.
4. Fetch SAC24 records.
5. Map and deduplicate the fetched records.
6. Append results in existing batches.

Targets:
- Violations extraction: `Violações` only.
- Suspicious extraction: `Jammers` only.

Remove comparison against old worksheet IDs; extraction replaces old contents.
Retain deduplication within the fetched result set.

Update progress messages to describe replacement rather than comparison
against existing records.

If clear fails, stop before fetching or appending. If extraction fails after
clearing, the target remains empty. An empty successful extraction leaves
headers only.

## Acceptance tests

- Each extraction clears the correct target before its SAC24 request.
- The other active worksheet is not cleared.
- Public clear targets both active worksheets and no others.
- Headers and formatting are preserved.
- Columns beyond the schema and beyond Z are included.
- Empty results leave no old data.
- Repeated extraction replaces rather than accumulates rows.
- Duplicate fetched IDs are written once.
- Clear failures prevent source requests and appends.
- Source failures after clear do not append data.
- Existing batching behavior remains correct.

## Checks and handoff

Run affected service tests and `npm run typecheck`.
Follow the completion-report requirements in
[00-execution-order.md](00-execution-order.md).
