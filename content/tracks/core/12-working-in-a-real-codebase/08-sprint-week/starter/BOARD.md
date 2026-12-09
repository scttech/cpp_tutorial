# Sprint board: tally 1.5

Three tickets are open and the release is Friday. Each ticket has its own acceptance criteria. **Nothing is done until the
CI gate in `README.md` is green.**

| Ticket | Type | Title |
|---|---|---|
| **TKT-1** | Bug | The report total leaves out refunds |
| **TKT-2** | Feature | An `export` command, the inverse of `import` |
| **TKT-3** | Cleanup | Bring the CSV reader up to the team standard |

You may do them in any order. Think about which order costs the least: two of the tickets touch `tally/csv.cpp`.

---

## TKT-1: The report total leaves out refunds

**Reporter:** Support   **Component:** ledger

> "I returned a 10.00 item, entered it as a refund (`add 2026-03-09 groceries -10.00 returned cheese`), and the report
> shows the groceries line correctly, but the total at the bottom is still the old number. The total and the lines do not
> add up."

**Acceptance**

- A refund (a negative amount) reduces the total of its month, like any other amount.
- The total line of the report equals the sum of the category lines above it, also when the sum is negative or zero.
- A test that **fails on today's code** and passes after the fix, named after the ticket (`..._Tkt1`).

**Do not touch:** the report layout, the category lines, or how amounts are formatted.

---

## TKT-2: An `export` command

**Reporter:** Product   **Component:** commands, csv

> "Accounting wants to take a month out of tally and into a spreadsheet. We already read bank exports with `import`.
> Please add the opposite: `export MONTH` prints the month's expenses as CSV, in the format `import` reads, so that
> exporting and importing again gives back the same expenses."

**Acceptance**

- `export_csv(ledger, month)` in `tally/csv.cpp` (the declaration is in `tally/csv.hpp`, which you must not change) returns:
  - a header line `date,category,amount,note`;
  - then one line per expense of **that month**, oldest first: `2026-03-02,groceries,42.50,weekly shop`;
  - amounts with two decimals, refunds with a minus sign, an empty note as an empty last field;
  - a category or note that contains a comma, a quote or a line break is written in quotes, with each quote doubled
    (`"lunch, with team"`, `"the ""red"" one"`).
- The command `export MONTH` prints that text. A missing or malformed month (anything that is not `YYYY-MM`) prints
  `usage: export MONTH (YYYY-MM)` and a newline.
- `help` lists the new command. Every other command prints exactly what it printed before.
- Tests for all of it, named after the ticket (`..._Tkt2`), including the round trip through `import_csv`.

**Do not touch:** the CSV format that `import` reads. Other tools read the same files.

---

## TKT-3: Bring the CSV reader up to the team standard

**Reporter:** Tech lead   **Component:** csv

> "`csv.cpp` was written in a hurry for 1.0. It uses `malloc`, C casts and `NULL`, it has a variable nobody reads, and the
> compiler warns about it. CI now builds with warnings as errors, so it has to go. Do not change what it does."

**Acceptance**

- `split_csv_line` and `import_csv` behave **exactly** as before: same fields, same rows, same error messages with the same
  line numbers, quirks included. Write tests that pin that down **first**.
- No `malloc`/`free`, no `NULL`, no C-style casts, no unused variables. clang-tidy (`tidy.yaml`) reports nothing.
- Tests for the behaviour you pinned down, named after the ticket (`..._Tkt3`).

**Do not touch:** `csv.hpp` and the behaviour of the reader.

---

## When you are done

Add one line per ticket to `CHANGELOG.md`: `- TKT-1: what changed for the user.` Then run the tests: the CI gate decides.
