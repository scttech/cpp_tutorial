# #142 Amounts with one decimal are recorded wrong

**Opened by** a user · **Labels:** bug, money · **Assigned to:** you

I typed this:

```
add 2026-03-01 coffee 12.5
```

and tally answered:

```
added 12.05 to coffee on 2026-03-01
```

I paid twelve dollars fifty, not twelve dollars five. It's not just typing: my bank export has rows like
`2026-03-04,groceries,4.9,market` and they come in as 4.09.

Two decimals (`12.50`) work fine, and so do whole amounts (`12`).

**Expected:** `12.5` means 12.50.

---

**Comment from the maintainer:** Thanks! The amount parser lives in `tally/money.cpp`. Whoever takes this:
please start with a test in `tests/money_test.cpp` that fails because of this bug, then fix it, and keep
the fix small. We have been bitten by "fixes" that broke two-decimal amounts before.
