# Modernize the legacy code

> **Ticket ORD-402:** `orders/pricing.cpp` is the last file in the library written like C. Rewrite it in modern C++ and change **nothing** it does. Open `MODERNIZE.md`, then read `orders/pricing.cpp` from top to bottom before you touch it.

This is a **refactoring**: you change how the code is written and keep what it does. The hidden test suite is the safety net from the last lesson, with a few more checks. It runs the same orders through your file and compares to the cent. **Run Tests** builds the whole library, the partner code and `main.cpp`, then runs it.

## 1. Refactor in small steps

The rule of every refactoring: **change one thing, run the tests, repeat.** If a step breaks a test, you know which step did it. If you rewrite the whole file and *then* run the tests, a failure could be anywhere.

A good order for this file, from the safest to the riskiest:

1. **Constants.** `#define TAX_RATE 0.0825` becomes `constexpr double kTaxRate = 0.0825;` in an unnamed namespace. A macro is text that the preprocessor pastes, with no type, no scope and no name in the debugger. A `constexpr` constant has all three.
2. **`NULL` and casts.** `NULL` becomes `nullptr`. `(char*)malloc(64)` goes away with the next step, but any C cast you meet becomes `static_cast<...>`, which says what kind of conversion you mean and can be found with a search.
3. **The loop.** `for (size_t i = 0; i < o.lines.size(); i++)` with `o.lines[i]` becomes `for (const Line& l : o.lines)`. There is no index to get wrong.
4. **The helpers.** `round2` and the coupon tests are small: give them a name and a type you can read.
5. **The message.** The riskiest part. It is what the old code did with `malloc`, `snprintf`, `strncpy` and a global `char[64]`. Read it twice.

## 2. Say what the old code did, in the new vocabulary

| The C way | The C++ way |
|---|---|
| `strncmp(s, "SAVE10", 6) == 0` | `std::string_view(s).substr(0, 6) == "SAVE10"` (a *prefix* test: write a small `starts_with`) |
| `strcmp(s, "FREESHIP") == 0` | `s == "FREESHIP"` (a whole-word test) |
| `malloc` / `snprintf` / `free` | `std::string` and `+`: it frees itself, so no path can leak it |
| `static char g_last_error[64]` | `std::string g_last_error;` with `c_str()` for the `const char*` the function returns |
| `strncpy(error, msg, error_size - 1)` | `text.copy(error, n)` with `n = std::min(text.size(), room)`, then the terminating `'\0'` |

Notice what the table does **not** say: nothing changes the meaning. `SAVE100` was accepted as `SAVE10` because `strncmp` compared six characters, and a prefix test keeps that. If you "improve" it to an exact match the code is better, and the behaviour is different. The test fails, and it is right to.

## 3. The traps

- **The 63-character limit.** The old message went through a 64-byte buffer, so it was cut at 63 characters. Nothing in the signature says so, and the tests check it.
- **The caller's buffer.** It may be `nullptr`. Its size may be 0 or 1. It must never be written past `error_size - 1`, and it must be emptied on success. A `std::string` copy does not do any of that by itself.
- **Floating point.** `std::round` is not the same as `floor(x * 100.0 + 0.5)` for every value. Keep `round2` as it is unless a test proves the replacement identical, and in this lesson there is no reason to touch it.
- **Order of discounts.** The VIP discount is taken from what is left *after* the coupon. Moving a line can change that.

## 4. The analyzer

`tidy.yaml` lists the clang-tidy checks the team runs on this file (macros, C casts, C arrays, `malloc`, a loop that should be a range-for, ...). They must report nothing on your file. The analyzer reads the same source as the compiler, so a warning is a real finding, not a style quibble. Where a finding seems wrong, understand it before you decide that: `// NOLINT` is not on the menu in this lesson.

## 5. How this is graded

- **Works / Robust:** every price in the suite, the error messages, the buffer rules, the 20-line limit and the exact quirks match what the old code did. The partner code in `partners/` still compiles and prints the same text.
- **Clean:** no `#define`, no `malloc`/`free`, no C string functions, no `NULL`, no C casts, no index loop, no global character array, and clang-tidy reports nothing.

The starter passes every Works and Robust test already, since the code works. That is the point of the lesson: **green tests that stay green** while the code gets better.

## Checklist

- [ ] Small steps, tests run after each.
- [ ] Every quirk is still there. If something looks like a bug, add a comment and keep the behaviour.
- [ ] Only `orders/pricing.cpp` changed. `pricing.hpp` is a public API.
- [ ] clang-tidy is silent, without any `NOLINT`.
