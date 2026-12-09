# Fix a bug from an issue

> **Issue #142 is assigned to you.** A user typed `12.5` and tally recorded 12.05. Fixing it takes two lines. The job is to fix it so it stays fixed, without breaking anything next to it, and in a way your reviewer can check in a minute. Open `ISSUE.md` first.

This lesson builds tally's **test program** instead of the command-line tool. It is `tests/money_test.cpp` plus every `tally/*.cpp`, linked with GoogleTest's `main`. That is why `main.cpp` is not in the file tree here; the README explains the two programs. **Run** and **Run Tests** both build and run the tests.

## 1. Read the issue like an engineer

A good bug report gives you three things. Find each one in `ISSUE.md` before you touch code:

| | In #142 |
|---|---|
| **Steps** | `add 2026-03-01 coffee 12.5` |
| **Actual** | `added 12.05` (and `4.9` in a CSV import becomes 4.09) |
| **Expected** | 12.50 |

The report also says what *does* work: `12.50` and `12`. That tells you the bug is in a narrow case, one digit after the point, and it gives you behaviour you must not break. The maintainer's comment tells you where to start: `tally/money.cpp`.

Two inputs that both fail (typing *and* CSV import) point at code they share, not at either command. From lesson 1 you know both paths call `parse_money`.

## 2. Reproduce it with a test, before you fix it

Write the test first, and run it **on the unfixed code**. It must fail:

```cpp
// #142: one digit after the point is tenths. "12.5" was read as 12.05.
TEST(ParseMoney, OneDecimalIsTenths_Issue142) {
    EXPECT_EQ(parse_money("12.5"), Money{1250});
}
```

```
Expected equality of these values:
  parse_money("12.5")
    Which is: (1205 cents)
  Money{1250}
    Which is: 1250 cents
```

That red result is progress. It proves three things:
- you understood the bug;
- your test can see it;
- when the test turns green, it is your fix that made it green.

A test written *after* the fix that passes straight away proves none of that. It might pass whether or not the bug is there. (Run Tests here reports a failing test before your fix as a reproduced bug, not as a mistake.)

Check the *right* value, not just "not the wrong one". `EXPECT_NE(parse_money("12.5"), Money{1205})` also passes if the "fix" rejects `12.5` altogether.

## 3. Find the cause, then fix it there

`parse_money` splits `"12.5"` into `whole = "12"` and `frac = "5"`, then adds `to_int(frac)` cents: 5 cents. The digits after the point are a **fraction of a dollar**, so their value depends on how many there are: `"5"` is 50 cents and `"05"` is 5 cents.

Fix it **where the cause is**. You might be tempted to append a `0` to the text in `cmd_add`. That fixes the typed command, leaves CSV import broken, and hides the real problem from the next reader. The fix belongs in `parse_money`, and it is small:

- one digit after the point → that digit × 10 cents;
- two digits → that many cents.

## 4. Test the neighbours

Every fix changes code that other cases also go through. Before you call it done, try the cases next to the bug:

| Case | Why it matters |
|---|---|
| `42.50`, `0.07`, `12` | The issue says these work. A fix that multiplies every fraction by 10 breaks them, and the existing tests catch that. **Don't delete them.** |
| `-2.5` | Refunds are negative. Does your new path still apply the sign? |
| `0.5`, `4.9` | No whole part to speak of; the CSV example from the issue. |
| `1.234`, `12.` | Must still be rejected. A fix that loosens the checks is a new bug. |

Put the important ones in your test. The hidden checks here try all of them on your `parse_money`, and also run the issue's own steps through `dispatch`.

## 5. Leave a trail

Name the issue in the test, in its name or in a comment above it: `OneDecimalIsTenths_Issue142`. A year from now, someone who wonders "why does this test exist?" can find the whole story. The same goes for the commit message: `Fix #142: one decimal is tenths in parse_money` links and closes the issue on most hosting sites.

## Your task

Edit `tests/money_test.cpp` and `tally/money.cpp`. Everything else is read-only, as it would be outside your change.

- **Works:**
  - Your tests pass on your code.
  - They catch the reported bug, a "fix" that rejects `12.5`, and a "fix" that breaks two-decimal amounts.
  - Your `parse_money` reads one decimal as tenths.
- **Robust:**
  - Your tests also catch a fix that loses the minus sign.
  - Your `parse_money` handles negatives and still rejects bad input.
  - The issue's own steps (typing `12.5`, importing `4.9`) now work.
- **Clean:**
  - The existing tests are all still there.
  - Your new test names issue #142.
  - Everything compiles without warnings.
