# Fast path: the sprint week

- **Plan first.** Read `BOARD.md`; for each ticket note what counts as done, what must not change, and which files it touches. TKT-2 and TKT-3 both change `csv.cpp`: clean up before you add.
- **Per ticket:** test first (a bug test fails on today's code; a cleanup test passes on today's code; a feature test fails until it is written), then the smallest change, then **all** tests, then the gate, then the changelog line.
- **TKT-1:** `Ledger::total` skips negative amounts. The total must equal the sum of the category lines, also when it is negative or zero.
- **TKT-2:** `export_csv(ledger, month)`: header `date,category,amount,note`, one line per expense of the month, oldest first, quote a field with a comma, quote or line break (double the quotes). Command `export MONTH`; a bad month prints `usage: export MONTH (YYYY-MM)`. Round trip through `import_csv`. `help` lists it.
- **TKT-3:** pin down `split_csv_line` and `import_csv` (quirks included), then remove `malloc`/`free`, `NULL`, C casts and the unused variable. Behaviour must not change.
- **The gate:** no warnings (the whole project), clang-tidy (`tidy.yaml`), clang-format (`format.yaml`, tests too), no `NOLINT`, a changelog line per ticket.
- **Grading:** your tests must fail on each hidden altered copy of the code (refund bugs, wrong order, no quoting, import quirks).
