// MUTANT: floor_pow2 rebuilds the power from s >> 1, which gives 1 for x == 0
#pragma once
// Finding the lowest and highest set bit of a 32-bit word, powers of two around a value, and the number of decimal digits.
#include <array>
#include <cstddef>
#include <cstdint>

namespace bits {

// 0x077CB531 is a de Bruijn sequence: shifted left by 0..31 bits, its top 5 bits take 32 different values.
// Entry `pattern` of the table is the shift that produced it.
inline constexpr std::uint32_t kDeBruijn = 0x077CB531u;
constexpr std::array<std::uint8_t, 32> make_debruijn_table() {
    std::array<std::uint8_t, 32> t{};
    for (unsigned i = 0; i < 32; ++i) t[(kDeBruijn << i) >> 27] = static_cast<std::uint8_t>(i);
    return t;
}
inline constexpr std::array<std::uint8_t, 32> kDeBruijnTable = make_debruijn_table();

// Isolate the lowest set bit (a power of two, 2^k); multiplying by it shifts the sequence left by k; the top 5 bits name k.
constexpr int trailing_zeros(std::uint32_t x) {
    if (x == 0u) return 32;
    return kDeBruijnTable[((x & (0u - x)) * kDeBruijn) >> 27];
}

// Copy the highest set bit into every position below it: 0010 0100 -> 0011 1111.
constexpr std::uint32_t smear_right(std::uint32_t x) {
    x |= x >> 1;
    x |= x >> 2;
    x |= x >> 4;
    x |= x >> 8;
    x |= x >> 16;
    return x;
}

constexpr std::uint32_t floor_pow2(std::uint32_t x) {
    const std::uint32_t s = smear_right(x);
    return (s >> 1) + 1u;
}
constexpr std::uint32_t ceil_pow2(std::uint32_t x) { return x <= 1u ? 1u : smear_right(x - 1u) + 1u; }

constexpr int bit_width(std::uint32_t x) { return x == 0u ? 0 : trailing_zeros(floor_pow2(x)) + 1; }
constexpr int leading_zeros(std::uint32_t x) { return 32 - bit_width(x); }

// log10(2) is about 1233 / 4096, so (bit_width * 1233) >> 12 is the number of digits minus one, or one too many.
inline constexpr std::array<std::uint32_t, 10> kPowersOf10 = {1u, 10u, 100u, 1000u, 10000u, 100000u, 1000000u, 10000000u, 100000000u, 1000000000u};
constexpr int decimal_digits(std::uint32_t x) {
    const int t = (bit_width(x) * 1233) >> 12;
    return t - (x < kPowersOf10[static_cast<std::size_t>(t)] ? 1 : 0) + 1 + (x == 0u ? 1 : 0);
}

}  // namespace bits
