# Fast path: fixing a bug from an issue

- **Reproduce first, as a test, on the unfixed code.** A red test proves that you understood the bug and that the test can see it. Here the test is a GoogleTest `TEST` in `tests/money_test.cpp`, and the bug is in `parse_money` in `tally/money.cpp` (`"12.5"` gives 1205 cents).
- **Assert the right value** (`EXPECT_EQ(..., Money{1250})`), not just "not the wrong one". An `EXPECT_NE` also passes when the parse is rejected.
- **Fix the cause where it is shared.** Typing and CSV import both go through `parse_money`; patching `cmd_add` fixes only one path.
- **Test the neighbours:** two decimals and whole amounts (already tested; keep those tests), negatives, and input that must still be rejected (`1.234`, `12.`).
- **Keep the diff small, and link it to the issue:** name the issue in the test (`..._Issue142`) and the commit (`Fix #142: ...`).
- **Grading:** your tests are run against hidden buggy versions of `money.cpp` and must fail on each one. Hidden checks also run on your `parse_money`.
