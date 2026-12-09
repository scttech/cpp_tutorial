# tally

A small command-line expense tracker. You type commands, one per line; tally keeps a ledger of
expenses, checks them against monthly budgets and prints reports.

```
add 2026-03-02 groceries 42.50 weekly shop
add 2026-03-05 transport 2.80
budget groceries 150
report 2026-03
```

## Layout

| Path | What lives there |
| --- | --- |
| `main.cpp` | Reads lines from standard input and hands each one to the command layer. |
| `tally/commands.*` | The command layer: one function per command (`add`, `budget`, `report`, `import`, `help`). |
| `tally/ledger.*` | The `Ledger`: every recorded expense, and the sums over them. |
| `tally/budget.*` | Monthly limits per category, and the check for categories that went over. |
| `tally/report.*` | Turns a month of the ledger into the text the `report` command prints. |
| `tally/csv.*` | Importing expenses from CSV text (bank exports). |
| `tally/money.*` | `Money`: amounts in whole cents, parsing and printing them. |
| `tally/date.*` | `Date`: parsing `YYYY-MM-DD`, and the month an expense belongs to. |
| `tally/strings.hpp` | Small string helpers used everywhere. |
| `tests/` | Unit tests (GoogleTest), built into the `tally_tests` program together with `tally/*.cpp`. |

## Conventions

- Amounts are stored as whole cents (`std::int64_t`), never as floating point.
- A month is written `YYYY-MM` everywhere (see `month_key`).
- Functions that can fail on user input return `std::optional` or an error message; they do not throw.

## Building and testing

There are two programs: `tally` (`main.cpp` + `tally/*.cpp`) and `tally_tests` (`tests/*.cpp` + `tally/*.cpp`,
linked with GoogleTest's `main`). Run the tests before you push.

## Known issues

See the issue tracker. Please add a test with every fix, and name the issue in it.
