# Fast path: what's different in C++

- **`std::popcount`** (C++20, `<bit>`) is the answer in real code. It is `constexpr`, takes only unsigned integer types (a signed `int` does not compile, on purpose), and becomes one instruction with `-mpopcnt` / `-march=native` (x86) or always on AArch64. Rust: `count_ones()`, Java: `Integer.bitCount`, Python 3.10+: `int.bit_count()`.
- **Compile-time tables:** a `constexpr` function that fills a `std::array`, assigned to an `inline constexpr` variable in a header, gives one table built by the compiler, shared by every translation unit. No static-initialization order problems, nothing runs at start-up. C++20 `consteval` forces the function to run at compile time only.
- **`char` may be signed.** `static_cast<unsigned>(c)` on a `char` holding `0xE9` gives `0xFFFFFFE9` on x86 (24 extra ones). Go through `unsigned char` first.
- **64-bit constants need a 64-bit type.** `0x5555555555555555` without a suffix is fine (the literal picks a wide enough type), but `0x55555555u` in a 64-bit SWAR silently masks off the high half. `std::uint64_t{...}` or the `ull` suffix makes the intent explicit.
- **`std::bitset<N>::count()`** for fixed-size bitsets, `std::ranges::count` for a `std::vector<bool>` (slow: it checks bit by bit).
