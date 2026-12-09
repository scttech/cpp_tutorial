# ORD-402: Modernize orders/pricing.cpp

**Reporter:** Team lead   **Assignee:** you   **Component:** orders

`pricing.cpp` is the last file in the library written like C: macros for constants, `malloc` and `free` for a message,
`strncpy` and `strncmp`, a global character array, C casts, an index loop. The new hires cannot read it and the static
analyzer reports a pile of warnings on it. Bring it up to the standard of the rest of the library.

## What to do

Rewrite **only `orders/pricing.cpp`** in modern C++:

- constants as typed `constexpr` values in an unnamed namespace, not `#define`;
- `std::string` and `std::string_view` instead of `malloc`, `free`, `strncpy`, `strcmp` and `snprintf`;
- no global character array, no C-style casts, `nullptr` instead of `NULL`;
- range-based loops where you do not need the index.

`tidy.yaml` lists the checks the team's analyzer runs on this file. They must report nothing.

## What must NOT change

- **Not one cent of any price.** A characterization suite (lesson 4's tests, plus more) runs against your file. Quirks
  included: if `SAVE100` is accepted as `SAVE10` today, it must still be. If you think a quirk is a bug, say so in a
  comment and open a ticket, but do not change it here.
- **The public API:** `price_order(...)` and `last_pricing_error()` in `orders/pricing.hpp` keep their signatures and
  their behaviour: the optional `error` buffer, the 63-character limit of the stored message, the buffer cleared on
  success.
- **The other teams' code** in `partners/` must keep compiling and printing the same text.

## Hints from the team

- Do it in small steps and run the tests after every step. A modernization that is done in one go is a rewrite.
- `std::string_view::substr(0, n) == "SAVE10"` is a prefix test. `std::string::compare` and `rfind(x, 0)` also work.
