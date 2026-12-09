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
| `BOARD.md` | The sprint board: the tickets you are working on. |
| `CHANGELOG.md` | One line per change, for the people who use tally. |
| `format.yaml`, `tidy.yaml` | The CI configuration: the clang-format style and the clang-tidy checks. Read-only. |
| `tally/commands.*` | The command layer: one function per command (`add`, `budget`, `report`, `import`, `help`). |
| `tally/ledger.*` | The `Ledger`: every recorded expense, and the sums over them. |
| `tally/budget.*` | Monthly limits per category, and the check for categories that went over. |
| `tally/report.*` | Turns a month of the ledger into the text the `report` command prints. |
| `tally/csv.*` | Importing expenses from CSV text (bank exports). |
| `tally/money.*` | `Money`: amounts in whole cents, parsing and printing them. |
| `tally/date.*` | `Date`: parsing `YYYY-MM-DD`, and the month an expense belongs to. |
| `tests/` | Unit tests (GoogleTest), built into `tally_tests` together with `tally/*.cpp`. |

## Conventions

- Amounts are stored as whole cents (`std::int64_t`), never as floating point.
- A month is written `YYYY-MM` everywhere (see `month_key`).
- Functions that can fail on user input return `std::optional` or an error message; they do not throw.
- Every change comes with tests, and the tests name the ticket (`..._Tkt1`).

## The CI gate

A change is merged when the gate is green. The gate runs, in this order:

1. **Build with warnings as errors.** `-Wall -Wextra`, and any warning anywhere in the project fails the build.
2. **The tests.** Yours, and the team's hidden ones for each ticket.
3. **clang-tidy** with `tidy.yaml` on every source file you changed.
4. **clang-format** with `format.yaml` on every file you changed, test files included. Any difference fails.
5. **Changelog:** one line per ticket.

Run the tests after every ticket, not only at the end: a red gate on Friday afternoon is the expensive way to find out.

## Building and testing

There are two programs: `tally` (`main.cpp` + `tally/*.cpp`) and `tally_tests` (`tests/*.cpp` + `tally/*.cpp`, linked with
GoogleTest's `main`). This lesson builds the test program, so `main.cpp` is not in the tree.
