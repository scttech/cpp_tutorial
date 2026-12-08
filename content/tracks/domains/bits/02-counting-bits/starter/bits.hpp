#pragma once
// YOUR BIT COUNTERS: the same answer, "how many 1 bits?", four ways, plus parity and Hamming distance.
//
//   popcount_loop(x)          Kernighan's loop: clear the lowest set bit until x is 0, counting the steps (one step per 1 bit)
//   make_byte_counts()        a 256-entry table: entry i is the number of 1 bits in the byte i (built at COMPILE time)
//   kByteCounts               that table, as a constexpr variable
//   popcount_table(x)         four table lookups, one per byte of x
//   popcount_swar32(x)        no loop, no table: count in 2-bit groups, then 4-bit, then bytes, then add the bytes with a multiply
//   popcount_swar64(x)        the same for a 64-bit word
//   parity(x)                 true when x has an ODD number of 1 bits; fold with XOR, then use the 16-bit table 0x6996 (no loop)
//   hamming_distance(a, b)    how many bit positions differ between two 64-bit words (use one of your counters)
//
// Everything is constexpr. The SWAR counters, parity, hamming_distance and popcount_table have no loops and no branches.
// Do not use <bit>, <bitset> or compiler builtins: the tests compare you against them.
#include <array>
#include <cstddef>
#include <cstdint>

namespace bits {

constexpr int popcount_loop(std::uint32_t x) {
    (void)x;
    return 0;  // TODO
}

constexpr std::array<std::uint8_t, 256> make_byte_counts() {
    std::array<std::uint8_t, 256> t{};
    // TODO: fill t (hint: compare the byte i with the byte i / 2)
    return t;
}
inline constexpr std::array<std::uint8_t, 256> kByteCounts = make_byte_counts();

constexpr int popcount_table(std::uint32_t x) {
    (void)x;
    return 0;  // TODO
}

constexpr int popcount_swar32(std::uint32_t x) {
    (void)x;
    return 0;  // TODO
}
constexpr int popcount_swar64(std::uint64_t x) {
    (void)x;
    return 0;  // TODO
}

constexpr bool parity(std::uint32_t x) {
    (void)x;
    return false;  // TODO
}

constexpr int hamming_distance(std::uint64_t a, std::uint64_t b) {
    (void)a;
    (void)b;
    return 0;  // TODO
}

}  // namespace bits
