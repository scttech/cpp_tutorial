# Fast path: characterization tests

- **Purpose:** pin down what legacy code does *today* so a refactor can be proved to change nothing. They record behaviour; they do not judge it.
- **Method:** call, guess, run, read the real value from the failure, record it. Plain numbers, never a copy of the formula. Compare money in whole cents.
- **Cover each rule** in `orders/pricing.cpp` (bulk, coupons, VIP, tax, shipping bands, errors), then **each limit**: just below, exactly at, just above ($50.00, 500 g, 2000 g, 9/10 items, 20/21 lines).
- **Record quirks, do not fix them:** `SAVE100` counts as `SAVE10`, `SAVE50` as `SAVE5`, `FREESHIPPING` is rejected. Comment them; raise a ticket.
- **Errors have three channels:** the return value (-1), the caller's optional buffer, and `last_pricing_error()`. Test the exact text.
- **Grading:** your tests must pass on the real code and fail on every hidden altered copy of it.
