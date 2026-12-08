// MUTANT: hamming_distance compares only the low 32 bits
#pragma once
// Counting the 1 bits of a word four ways, parity, and Hamming distance.
#include <array>
#include <cstddef>
#include <cstdint>

namespace bits {

// Kernighan: x & (x - 1) clears the lowest 1, so the loop runs once per set bit.
constexpr int popcount_loop(std::uint32_t x) {
    int n = 0;
    for (; x != 0u; x &= x - 1u) ++n;
    return n;
}

// The count of every byte value: a byte has the bits of i / 2 plus its own lowest bit.
constexpr std::array<std::uint8_t, 256> make_byte_counts() {
    std::array<std::uint8_t, 256> t{};
    for (std::size_t i = 1; i < t.size(); ++i) t[i] = static_cast<std::uint8_t>(t[i / 2] + (i & 1u));
    return t;
}
inline constexpr std::array<std::uint8_t, 256> kByteCounts = make_byte_counts();

constexpr int popcount_table(std::uint32_t x) {
    return kByteCounts[x & 0xFFu] + kByteCounts[(x >> 8) & 0xFFu] + kByteCounts[(x >> 16) & 0xFFu] + kByteCounts[x >> 24];
}

// SWAR: count in pairs, then nibbles, then bytes, then add the bytes with one multiply.
constexpr int popcount_swar32(std::uint32_t x) {
    x = x - ((x >> 1) & 0x55555555u);
    x = (x & 0x33333333u) + ((x >> 2) & 0x33333333u);
    x = (x + (x >> 4)) & 0x0F0F0F0Fu;
    return static_cast<int>((x * 0x01010101u) >> 24);
}
constexpr int popcount_swar64(std::uint64_t x) {
    x = x - ((x >> 1) & 0x5555555555555555ull);
    x = (x & 0x3333333333333333ull) + ((x >> 2) & 0x3333333333333333ull);
    x = (x + (x >> 4)) & 0x0F0F0F0F0F0F0F0Full;
    return static_cast<int>((x * 0x0101010101010101ull) >> 56);
}

// Fold the word onto its low nibble with XOR (XOR keeps parity), then look the nibble up in the 16-bit table 0x6996.
constexpr bool parity(std::uint32_t x) {
    x ^= x >> 16;
    x ^= x >> 8;
    x ^= x >> 4;
    return ((0x6996u >> (x & 0xFu)) & 1u) != 0u;
}

constexpr int hamming_distance(std::uint64_t a, std::uint64_t b) { return popcount_swar32(static_cast<std::uint32_t>(a ^ b)); }

}  // namespace bits
