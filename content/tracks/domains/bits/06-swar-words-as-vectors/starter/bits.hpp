#pragma once
// YOUR SWAR TOOLKIT: a 64-bit word is eight bytes, and one subtraction or AND works on all eight at once.
// Byte i of a word v is (v >> (8 * i)) & 0xFF: byte 0 is the lowest.
//
//   has_zero_byte(v)            is any byte of v zero?                                 no loop: (v - 0x0101..) & ~v & 0x8080..
//   zero_bytes(v)               EXACT: 0x80 in each byte of v that is zero, 0x00 in the others (no false alarms, see the lesson)
//   has_byte(v, b)              is any byte equal to b?
//   count_byte(v, b)            how many bytes are equal to b?
//   first_zero_byte(v)          the index (0..7) of the LOWEST zero byte, or 8 if there is none
//   has_less(v, n)              is any byte less than n? (0 <= n <= 128)
//   load_le64(p)                the 8 bytes p[0..7] as a number with p[0] as the lowest byte, on ANY machine (no casts)
//   find_byte(s, c)             like s.find(c): returns the index of the first c, or std::string_view::npos;
//                               check 8 bytes per step with your word functions, then the last few bytes one by one
//   next_bit_permutation(v)     Gosper's hack: the next larger 32-bit number with as many 1 bits as v
//                               (v != 0 and v is not the largest such number)
//   next_subset(subset, mask)   the next smaller subset of mask's bits: mask, ..., 0 visits every subset once
//
// Everything is constexpr. Use <bit> freely here (std::popcount, std::countr_zero): the standard library has no SWAR
// byte search, and that is the part you write. The word functions have no loops and no branches.
#include <bit>
#include <cstddef>
#include <cstdint>
#include <string_view>

namespace bits {

inline constexpr std::uint64_t kOnes = 0x0101010101010101ull;    // 0x01 in every byte
inline constexpr std::uint64_t kHighs = 0x8080808080808080ull;   // 0x80 in every byte
inline constexpr std::uint64_t kLows7 = 0x7F7F7F7F7F7F7F7Full;   // 0x7F in every byte

constexpr bool has_zero_byte(std::uint64_t v) {
    (void)v;
    return false;  // TODO
}
constexpr std::uint64_t zero_bytes(std::uint64_t v) {
    (void)v;
    return 0;  // TODO
}
constexpr bool has_byte(std::uint64_t v, std::uint8_t b) {
    (void)v;
    (void)b;
    return false;  // TODO
}
constexpr int count_byte(std::uint64_t v, std::uint8_t b) {
    (void)v;
    (void)b;
    return 0;  // TODO
}
constexpr int first_zero_byte(std::uint64_t v) {
    (void)v;
    return 8;  // TODO
}
constexpr bool has_less(std::uint64_t v, std::uint8_t n) {
    (void)v;
    (void)n;
    return false;  // TODO
}

constexpr std::uint64_t load_le64(const char* p) {
    (void)p;
    return 0;  // TODO
}
constexpr std::size_t find_byte(std::string_view s, char c) {
    (void)s;
    (void)c;
    return std::string_view::npos;  // TODO
}

constexpr std::uint32_t next_bit_permutation(std::uint32_t v) {
    return v;  // TODO
}
constexpr std::uint32_t next_subset(std::uint32_t subset, std::uint32_t mask) {
    (void)mask;
    return subset;  // TODO
}

}  // namespace bits
