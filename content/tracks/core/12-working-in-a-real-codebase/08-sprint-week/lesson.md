# Capstone: a sprint week

> **Release is Friday and three tickets are open.** Open `BOARD.md`. You have a bug, a feature and a cleanup in tally, and a CI gate that decides what is done. Everything from the last seven lessons is in play: find your way around, reproduce before you fix, add without breaking, pin down before you clean, and let the tools check your work.

This lesson builds the **test program** (`tests/*.cpp` plus `tally/*.cpp`, linked with GoogleTest's `main`), like lesson 2. **Run Tests** is your CI: it builds the project, runs the tests, and runs the analyzers.

## 1. Plan before you type

Read the whole board first. Then ask three questions of each ticket:

| Question | Why |
|---|---|
| What exactly counts as done? | The acceptance list is the test list. |
| What must **not** change? | Other tools read the CSV files; the other commands must print the same text. |
| What does it touch? | Two tickets change `tally/csv.cpp`. Whichever you do second has to merge with the first. |

Order matters. A cleanup that changes how a file is written, done **after** a feature in the same file, makes you read and re-test the new code too. Done **before**, it only has to hold still the old code. And a cleanup needs its safety net first (lesson 4): pin down the behaviour, then change the code.

A reasonable plan: **TKT-1** (small, safe, builds confidence), then **TKT-3** (pin down, then clean up `csv.cpp`), then **TKT-2** (the feature lands on clean code). But the order is yours.

## 2. For each ticket, the same rhythm

1. **Write the test first.** For a bug it must fail on today's code. For a cleanup it must pass on today's code (it pins the behaviour). For a feature it fails until you write the feature.
2. **Make the change, as small as the ticket allows.**
3. **Run the tests, all of them.** Not only the ones for this ticket.
4. **Look at the gate:** warnings, clang-tidy, clang-format. Fix them now, while the change is fresh.
5. **Write the changelog line.**

Do not do all three tickets and look at the gate at the end. If clang-format has an opinion about your code, you want to know after ticket 1, not after ticket 3.

## 3. The CI gate

| Check | What it needs from you |
|---|---|
| **Warnings are errors** | The project builds without any warning. `csv.cpp` has one today: the compiler tells you which. A warning is a message you silence by fixing the code, never by hiding it. |
| **Tests** | Yours and the team's hidden ones. The hidden ones are about the **tickets**: if the ticket says "oldest first", they check it. |
| **clang-tidy** | `tidy.yaml` lists the checks, run on the three source files a ticket may touch. No `NOLINT`. |
| **clang-format** | `format.yaml` is the house style. Every file you edit must match it exactly, tests included. Lines are never re-wrapped (`ColumnLimit: 0`), so you choose where to break a long line, but indentation, braces and spacing are checked. Write new code like the code around it; each finding gives the line and column. |
| **Changelog** | One line per ticket, starting with its id, saying what changed for the user. |

## 4. How your tests are graded

Your tests are run against hidden **altered copies** of the code, each with exactly one change: the original refunds bug, a refund counted as an expense, an export in the wrong order, an export that does not quote a comma, an import that forgets the header. Your tests must **fail** on each altered copy. A ticket with no real test lets one of them through, and the message tells you which behaviour no test of yours looks at.

- **Works:** the three tickets do what the board says, the old commands print what they printed, and your tests catch the obvious mistakes.
- **Robust:** the edge cases (negative months, quoting, round trip, empty month, very long fields) and the subtle mistakes your tests must catch.
- **Clean:** the CI gate: no warnings, clang-tidy and clang-format report nothing, `csv.cpp` is free of C-isms, no `NOLINT`, a changelog line for each ticket.

## 5. A few notes on the tickets

- **TKT-1.** A report has two places that add things up. Which one is wrong, and does fixing it change anything else?
- **TKT-2.** The round trip is the whole spec: if `import` cannot read what `export` writes, the feature is wrong, however nice the text looks. A field with a comma or a quote is the test that finds the bug.
- **TKT-3.** Your tests describe what the reader does, not what you think it should do. If you find something odd (the category is trimmed but the note is not), record it, do not fix it.

## Checklist

- [ ] You read the board, ordered the tickets, and knew which files each touches.
- [ ] Every ticket has tests named after it. The bug test failed first; the cleanup tests passed first.
- [ ] You ran the tests and looked at the gate after each ticket.
- [ ] No warnings, clang-tidy and clang-format are silent, no `NOLINT`.
- [ ] `CHANGELOG.md` has a line for each ticket.
