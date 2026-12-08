// MUTANT: find_byte builds the pattern from a signed char, so bytes of 0x80 and above are never found
#pragma once
// A 64-bit word as eight bytes processed at once (SWAR), a word-at-a-time byte search, and enumerating combinations with bits.
#include <bit>
#include <cstddef>
#include <cstdint>
#include <string_view>

namespace bits {

inline constexpr std::uint64_t kOnes = 0x0101010101010101ull;    // 0x01 in every byte
inline constexpr std::uint64_t kHighs = 0x8080808080808080ull;   // 0x80 in every byte
inline constexpr std::uint64_t kLows7 = 0x7F7F7F7F7F7F7F7Full;   // 0x7F in every byte

// Subtracting 1 from a zero byte borrows and sets its high bit; & ~v drops bytes whose high bit was already set.
constexpr bool has_zero_byte(std::uint64_t v) { return ((v - kOnes) & ~v & kHighs) != 0; }

// Exact: 0x80 in every zero byte and nowhere else. (x & 0x7F) + 0x7F sets the high bit when the low 7 bits are not all
// zero, OR v adds the byte's own high bit; never carries into the next byte.
constexpr std::uint64_t zero_bytes(std::uint64_t v) { return ~(((v & kLows7) + kLows7) | v | kLows7); }

// XOR with the byte repeated eight times turns every matching byte into a zero byte.
constexpr bool has_byte(std::uint64_t v, std::uint8_t b) { return has_zero_byte(v ^ (kOnes * b)); }
constexpr int count_byte(std::uint64_t v, std::uint8_t b) { return std::popcount(zero_bytes(v ^ (kOnes * b))); }

// The index (0 = lowest byte) of the first zero byte, or 8. The fast mask can flag a byte above a real zero byte (a borrow
// ripples into it), but never one below, so its LOWEST flag is always right.
constexpr int first_zero_byte(std::uint64_t v) { return std::countr_zero((v - kOnes) & ~v & kHighs) / 8; }

// Is any byte less than n? (0 <= n <= 128)
constexpr bool has_less(std::uint64_t v, std::uint8_t n) { return ((v - kOnes * n) & ~v & kHighs) != 0; }

// Eight bytes as a little-endian number (byte p[0] is the lowest), on any machine. Compilers turn this into one load.
constexpr std::uint64_t load_le64(const char* p) {
    std::uint64_t v = 0;
    for (int i = 7; i >= 0; --i) v = (v << 8) | static_cast<unsigned char>(p[i]);
    return v;
}

// Like s.find(c): eight bytes per step, then the leftover bytes one at a time.
constexpr std::size_t find_byte(std::string_view s, char c) {
    const auto pattern = kOnes * static_cast<std::uint64_t>(static_cast<std::int64_t>(c));
    std::size_t i = 0;
    for (; i + 8 <= s.size(); i += 8) {
        const int k = first_zero_byte(load_le64(s.data() + i) ^ pattern);
        if (k < 8) return i + static_cast<std::size_t>(k);
    }
    for (; i < s.size(); ++i)
        if (s[i] == c) return i;
    return std::string_view::npos;
}

// Gosper's hack: the next larger number with the same number of 1 bits. v != 0 and v is not the last such 32-bit number.
constexpr std::uint32_t next_bit_permutation(std::uint32_t v) {
    const std::uint32_t t = v | (v - 1u);   // v with its trailing zeros filled in
    return (t + 1u) | (((~t & (0u - ~t)) - 1u) >> (std::countr_zero(v) + 1));
}

// The next smaller subset of `mask` (counting down from mask itself to 0).
constexpr std::uint32_t next_subset(std::uint32_t subset, std::uint32_t mask) { return (subset - 1u) & mask; }

}  // namespace bits
