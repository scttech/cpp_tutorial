# Characterization tests

> **Next week, someone will modernize `orders/pricing.cpp`.** It is 2009 code with macros, `malloc` and a global error buffer, and it prices every order in the shop. Before anyone touches it, you build a safety net: tests that record exactly what it does today.

This lesson builds the **test program** (`tests/pricing_test.cpp` plus the library, linked with GoogleTest's `main`), so `main.cpp` is not in the file tree. **Run** and **Run Tests** both build and run the tests.

## 1. What a characterization test is

You have met two kinds of test so far: one that checks the code against a *specification* ("12.5 means twelve dollars fifty"), and a *regression* test for a bug. A **characterization test** asks a different question: *what does this code do right now?* The answer is the specification, because customers and other teams have been living with it for years.

That changes how you write the expected values:

1. Write a call and a **guess**.
2. Run it and let it fail. The message shows the real value (`Which is: 629`).
3. Read it. If it looks plausible, **record it as it is**. If it looks wrong, record it anyway and add a comment. Fixing it is a separate ticket.

The starter test is wrong on purpose so that you see this cycle once. Replace its `0` with the real number.

> This is also the one time you are allowed to copy the answer from the program under test. The usual objection is that the test then proves nothing. Here it proves something: the behaviour does not *change*.

## 2. Find the behaviour to record

Read `orders/pricing.cpp` as a map. Each branch is a rule, and each rule needs at least one order that exercises it:

| Rule | What to cover |
|---|---|
| Bulk discount | 9 of one item against 10 of one item. Two bulk lines in one order. |
| Coupons | `SAVE10`, `SAVE5` (never more than the items cost), `FREESHIP`, an unknown code, lower case. |
| VIP customers | A `VIP-` prefix, with and without a coupon. `vip-ana` and `VIPana` are not VIPs. |
| Tax and rounding | Every total is in whole cents. |
| Shipping | Bands by weight (up to 500 g, up to 2000 g, above), and free at $50.00 of items. |
| Errors | Unknown SKU, bad quantity, too many lines, an empty order, and the error buffer. |

Use the helper `price("ana", {{"PEN", 3}}, "SAVE10")` and compare **cents**: `EXPECT_EQ(cents(...), 850LL)`. Comparing whole cents avoids comparing doubles with `==`.

## 3. Hunt the boundaries

Bugs live at the edges, and so do refactoring mistakes. A rewritten `>=` that becomes `>` changes nothing for 99 percent of orders. For each limit in the code, write the order **just below, exactly at, and just above** it:

- an order with exactly **$50.00** of items, and one with $49.99 (free shipping or not);
- a parcel of exactly **500 g**, and one of 515 g; the same around **2000 g**;
- **9** and **10** of one item;
- **20** lines and **21** lines.

To hit a weight or a price exactly you have to work out an order from `orders/catalog.hpp`. Use the search (**Ctrl+Shift+F**) to see which products there are, and add up the weights.

## 4. Record the quirks

Some behaviour will surprise you. Two examples, both real:

- The coupon `SAVE100` is accepted as `SAVE10`, and `SAVE50` as `SAVE5`, because the code compares only the first letters.
- `FREESHIPPING` is *not* accepted as `FREESHIP`: that one compares the whole word.

You might want to fix them, but not now. The modernization must keep every price identical, so the quirks go into the tests with a comment. If they ought to change, that is a decision for the people who own the pricing rules, in a ticket of its own.

## 5. The error paths

`price_order` reports errors in three places, and a rewrite could easily lose one of them:

- the return value (-1);
- the caller's `error` buffer, which is optional (`nullptr` is allowed), is never overrun, and is emptied on success;
- `last_pricing_error()`, a global that holds the latest message and is emptied on success.

Test the exact message text, because other teams may show it to customers.

## 6. How this is graded

Your tests are run against the real `pricing.cpp` and must all pass. Then they are run against hidden **altered copies** of the pricing code, each with exactly one change: a different tax rate, a boundary moved by one, a quirk smoothed out. Your tests must **fail** on each altered copy. That is the real measure of a safety net: not how many tests you wrote, but whether the net catches a change.

The hints say which behaviour a missed copy touches.

## Checklist

- [ ] Every expected value came from running the code, not from your own arithmetic.
- [ ] Each rule has at least one order. Each limit has a pair of orders around it.
- [ ] The quirks are recorded and commented, not fixed.
- [ ] Errors are tested for their message, the buffer, and `last_pricing_error()`.
- [ ] Tests are grouped in small `TEST`s with names that say what broke.
