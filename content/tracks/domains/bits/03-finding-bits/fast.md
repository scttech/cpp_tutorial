# Fast path: what's different in C++

- **C++20 `<bit>`** is the real-code answer: `std::countr_zero`, `std::countl_zero`, `std::countr_one`, `std::countl_one`, `std::bit_width`, `std::bit_floor`, `std::bit_ceil`. All `constexpr`, unsigned types only, defined for 0 (they return the width), and compiled to `tzcnt`/`lzcnt` where available. Rust: `trailing_zeros`, `leading_zeros`, `ilog2`, `next_power_of_two`; Java: `Integer.numberOfTrailingZeros`.
- **`__builtin_ctz(0)` and `__builtin_clz(0)` are undefined**, and the old x86 `bsf`/`bsr` instructions leave the destination unchanged for 0. The `<bit>` functions exist partly to remove that trap.
- **`std::bit_ceil(x)` is undefined when the answer does not fit** (x > 2³¹ for 32 bits). Check before growing a container to the next power of two.
- **There is no integer `log2` or `log10` in the standard library.** `std::bit_width(x) - 1` is floor(log2 x) for x > 0. `std::log2(double)` works for small values but rounds wrongly for large 64-bit ones; never use floating point for exact integer answers.
- **`std::bit_cast<To>(from)`** (C++20) reads the bits of a `double`, `float` or struct as an integer without undefined behavior (it replaces `memcpy` and union punning), and it is `constexpr`.
- **`x % n` with `n = bit_ceil(...)`** compiles to `x & (n - 1)` only if the compiler can see that n is a power of two; write the mask yourself in hot code.
