# Fast path: modernizing legacy code

- **Refactoring = same behaviour, better code.** Tests green before, tests green after, one small step at a time.
- **Target in `orders/pricing.cpp`:** `#define` → `constexpr` in an unnamed namespace; `malloc`/`snprintf`/`strncpy`/`strncmp` → `std::string` / `std::string_view`; `NULL` → `nullptr`; C casts → `static_cast`; index loop → range-for; global `char[64]` → `std::string` + `c_str()`.
- **Keep every quirk:** `SAVE100` counts as `SAVE10` (prefix test), `FREESHIPPING` does not count as `FREESHIP` (whole word), VIP discount comes after the coupon, `round2` stays `floor(x * 100 + 0.5) / 100`.
- **Keep the contract:** the stored message is cut at 63 characters; the caller's buffer is optional, never overrun, and emptied on success; `last_pricing_error()` is emptied on success. Do not touch `pricing.hpp`.
- **Grading:** a hidden suite compares prices to the cent; partners must still compile; clang-tidy (see `tidy.yaml`) must report nothing; no `NOLINT`.
