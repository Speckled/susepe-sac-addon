# Add-on changes: execution and review

## Location

Application root: `/home/speckled/git/susepe-sac/addon`.
All paths in these plans are relative to that directory.

## Execution order

Spreadsheet workflow:
1. [Two-sheet lifecycle](01-spreadsheet-lifecycle.md)
2. [Clear and replacement extraction](02-clear-and-replace-extraction.md)
3. [Shared-tab resolution](03-shared-tab-resolution.md)

Application dates:
4. [Day-first date inputs](04-day-first-date-inputs.md)

Task 4 can run independently of the spreadsheet tasks. Execute tasks 1–3
sequentially because they share service files and contracts.

## Agreed behavior

- Active worksheet names: `Violações` and `Jammers`.
- Extraction and resolution use the same two worksheets.
- New spreadsheets contain exactly those two worksheets, with no default tab.
- Existing main worksheets are renamed while preserving their data.
- Existing Resolution worksheets are left untouched but never used.
- Each extraction clears its target worksheet before fetching SAC24 data.
- Clearing preserves headers and formatting.
- A public clear method clears both active worksheets.
- Application date fields display `dd/mm/yyyy`.
- Spreadsheet date formats and SAC24 API date formats are unchanged.
- The add-on has not shipped; no resolution-history migration is required.
- No new clear button is requested.

## Agent completion report

Each agent must report:
- Files changed.
- Implemented behavior.
- Tests/checks executed and their results.
- Any unresolved issues or deviations.

Do not commit or deploy unless separately requested.

## Final review

After all tasks, run from the application root:

```bash
npm test
npm run typecheck
npm run build
```

Also:
- Verify date-field display in a real browser.
- Inspect final worksheet destinations and request ordering.
- Confirm no production path creates or accesses Resolution worksheets.
- Review the combined diff against the agreed behavior above.
