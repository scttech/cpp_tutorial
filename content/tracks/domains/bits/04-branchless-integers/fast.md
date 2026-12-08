# Fast path: what's different in C++

- **C++20 fixed the representation:** signed integers are two's complement, `x >> n` on a negative value is an arithmetic shift, and converting an out-of-range value to a signed type wraps. Before C++20 all three were implementation-defined (but universal in practice).
- **Signed overflow is still undefined behavior**, and that includes `-INT_MIN`, `std::abs(INT_MIN)` and `INT_MAX + 1`. The optimizer assumes it never happens, so a check written after the overflow can be deleted. Do the risky arithmetic in the unsigned type and convert back.
- **`constexpr` evaluation rejects undefined behavior:** an overflowing expression in a constant expression is a compile error. Testing a function in a `constexpr` context is a cheap way to catch UB on the inputs you try.
- **`-fsanitize=undefined`** (GCC and Clang) reports signed overflow, bad shifts and more at run time. Use it in tests, as this lesson does.
- **Checked and saturating arithmetic:** `__builtin_add_overflow(a, b, &out)` (GCC, Clang) and C23 `ckd_add` return whether it overflowed; C++26 `<numeric>` adds `std::add_sat`, `std::sub_sat`, `std::mul_sat`, `std::div_sat` and `std::saturate_cast`. Rust has `checked_add`, `wrapping_add` and `saturating_add` on every integer.
- **`std::midpoint(a, b)`** (C++20) is overflow-free for integers, pointers and floating point, but for integers it rounds towards `a`, so it is not symmetric.
- **Mixed signed/unsigned comparisons** convert the signed side to unsigned: `-1 < 1u` is false. `std::cmp_less(-1, 1u)` (C++20 `<utility>`) compares the mathematical values.
