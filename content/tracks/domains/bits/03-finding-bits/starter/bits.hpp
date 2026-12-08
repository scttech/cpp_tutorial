#pragma once
// YOUR BIT FINDERS: where is the lowest 1, where is the highest 1, which powers of two are around x, how many digits.
// All functions work on 32-bit unsigned words.
//
//   kDeBruijn                  0x077CB531: a de Bruijn sequence (its 32 shifts by 0..31 have 32 different top-5-bit patterns)
//   make_debruijn_table()      entry ((kDeBruijn << i) >> 27) is i, for i = 0..31 (built at compile time into kDeBruijnTable)
//   trailing_zeros(x)          the number of 0 bits below the lowest 1; 32 for x == 0 (like std::countr_zero)
//                              isolate the lowest 1 (2^k), multiply kDeBruijn by it (a shift by k), look up the top 5 bits
//   smear_right(x)             the highest 1 copied into every position below it: 0010 0100 -> 0011 1111 (0 stays 0)
//   floor_pow2(x)              the largest power of two <= x; 0 for x == 0 (like std::bit_floor)
//   ceil_pow2(x)               the smallest power of two >= x; 1 for x == 0 and x == 1 (like std::bit_ceil); x <= 2^31
//   bit_width(x)               the number of bits needed to hold x: 1 + the index of the highest 1; 0 for x == 0
//   leading_zeros(x)           the number of 0 bits above the highest 1; 32 for x == 0 (like std::countl_zero)
//   decimal_digits(x)          how many characters std::to_string(x) has: 1 for 0..9, 2 for 10..99, ..., 10 for 4294967295
//                              use log10(2) ~ 1233 / 4096 and a table of powers of ten, no division and no loop
//
// Everything is constexpr, and nothing but make_debruijn_table has a loop. No <bit>, no builtins, no floating point.
#include <array>
#include <cstddef>
#include <cstdint>

namespace bits {

inline constexpr std::uint32_t kDeBruijn = 0x077CB531u;
constexpr std::array<std::uint8_t, 32> make_debruijn_table() {
    std::array<std::uint8_t, 32> t{};
    // TODO
    return t;
}
inline constexpr std::array<std::uint8_t, 32> kDeBruijnTable = make_debruijn_table();

constexpr int trailing_zeros(std::uint32_t x) {
    (void)x;
    return 0;  // TODO
}

constexpr std::uint32_t smear_right(std::uint32_t x) {
    return x;  // TODO
}

constexpr std::uint32_t floor_pow2(std::uint32_t x) {
    return x;  // TODO
}
constexpr std::uint32_t ceil_pow2(std::uint32_t x) {
    return x;  // TODO
}

constexpr int bit_width(std::uint32_t x) {
    (void)x;
    return 0;  // TODO
}
constexpr int leading_zeros(std::uint32_t x) {
    (void)x;
    return 0;  // TODO
}

inline constexpr std::array<std::uint32_t, 10> kPowersOf10 = {1u, 10u, 100u, 1000u, 10000u, 100000u, 1000000u, 10000000u, 100000000u, 1000000000u};
constexpr int decimal_digits(std::uint32_t x) {
    (void)x;
    return 1;  // TODO
}

}  // namespace bits
