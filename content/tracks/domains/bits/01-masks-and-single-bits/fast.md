# Fast path: what's different in C++

- **Do bit work on unsigned types.** `1 << 31` on an `int` is defined since C++20 but surprising; `-1 >> 1` keeps the sign; signed overflow is undefined. `std::uint32_t` and friends wrap modulo 2ᴺ by definition.
- **Shifting by the full width (or more, or a negative count) is undefined**, not 0. x86 masks the count, ARM does not, and the optimizer may assume it never happens. Build `low_mask(32)` from a wider type or a right shift of all ones.
- **Narrow types promote to `int`.** `~std::uint8_t{0x0F}` is the `int` `-16`, not `0xF0`; cast the result back (`static_cast<std::uint8_t>(~x)`).
- **Precedence trap:** `x & mask == 0` parses as `x & (mask == 0)`. Always write `(x & mask) == 0`.
- **C++20 `<bit>`** has the named versions: `std::has_single_bit`, `std::countr_zero`, `std::bit_width`, `std::bit_ceil`, `std::popcount`, `std::rotl`. They are `constexpr`, accept only unsigned types, and compile to single instructions where the CPU has them. Use them in real code; this module builds them by hand to show what they do.
- **`std::bitset<N>`** is a fixed-size array of bits with `set/reset/flip/test/count`, `to_ulong`, and string conversion. `std::vector<bool>` is a dynamic bitset in disguise (its elements are not `bool&`).
- **Flags:** prefer `enum class Perm : std::uint32_t { Read = 1u << 2, ... }` with your own `operator|` and `operator&` over plain `#define`s. C++23 adds `std::to_underlying` to get the integer back.
