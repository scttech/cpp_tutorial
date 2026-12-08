// MUTANT: rotate_left does not take the count modulo 32
#pragma once
// Moving bits around: reverse, rotate, swap bytes, interleave two numbers (Morton / Z-order) and Gray code.
#include <cstdint>

namespace bits {

// Swap neighbouring bits, then pairs, nibbles, bytes and halves: five steps reverse 32 bits.
constexpr std::uint32_t reverse_bits(std::uint32_t x) {
    x = ((x >> 1) & 0x55555555u) | ((x & 0x55555555u) << 1);
    x = ((x >> 2) & 0x33333333u) | ((x & 0x33333333u) << 2);
    x = ((x >> 4) & 0x0F0F0F0Fu) | ((x & 0x0F0F0F0Fu) << 4);
    x = ((x >> 8) & 0x00FF00FFu) | ((x & 0x00FF00FFu) << 8);
    return (x >> 16) | (x << 16);
}

// Bits that fall off one end come back at the other. The count is taken modulo 32, and (32 - s) & 31 avoids a shift by 32.
constexpr std::uint32_t rotate_left(std::uint32_t x, int n) {
    const unsigned s = static_cast<unsigned>(n) < 32u ? static_cast<unsigned>(n) : 0u;
    return (x << s) | (x >> ((32u - s) & 31u));
}
constexpr std::uint32_t rotate_right(std::uint32_t x, int n) { return rotate_left(x, static_cast<int>((0u - static_cast<unsigned>(n)) & 31u)); }

constexpr std::uint32_t byte_swap32(std::uint32_t x) {
    return (x >> 24) | ((x >> 8) & 0x0000FF00u) | ((x << 8) & 0x00FF0000u) | (x << 24);
}
// The reverse_bits idea one level up: swap bytes, then 16-bit halves, then 32-bit halves.
constexpr std::uint64_t byte_swap64(std::uint64_t x) {
    x = ((x >> 8) & 0x00FF00FF00FF00FFull) | ((x & 0x00FF00FF00FF00FFull) << 8);
    x = ((x >> 16) & 0x0000FFFF0000FFFFull) | ((x & 0x0000FFFF0000FFFFull) << 16);
    return (x >> 32) | (x << 32);
}

// Put a zero between every two bits: abcd -> 0a0b0c0d. Each step moves the upper half of every group up by half the gap.
constexpr std::uint32_t spread_bits(std::uint16_t v) {
    std::uint32_t x = v;
    x = (x | (x << 8)) & 0x00FF00FFu;
    x = (x | (x << 4)) & 0x0F0F0F0Fu;
    x = (x | (x << 2)) & 0x33333333u;
    x = (x | (x << 1)) & 0x55555555u;
    return x;
}
// The inverse: keep the even bits and squeeze them together.
constexpr std::uint16_t compact_bits(std::uint32_t x) {
    x &= 0x55555555u;
    x = (x | (x >> 1)) & 0x33333333u;
    x = (x | (x >> 2)) & 0x0F0F0F0Fu;
    x = (x | (x >> 4)) & 0x00FF00FFu;
    x = (x | (x >> 8)) & 0x0000FFFFu;
    return static_cast<std::uint16_t>(x);
}
constexpr std::uint32_t morton_encode(std::uint16_t x, std::uint16_t y) { return spread_bits(x) | (spread_bits(y) << 1); }
constexpr std::uint16_t morton_x(std::uint32_t code) { return compact_bits(code); }
constexpr std::uint16_t morton_y(std::uint32_t code) { return compact_bits(code >> 1); }

// Consecutive Gray codes differ in exactly one bit.
constexpr std::uint32_t to_gray(std::uint32_t x) { return x ^ (x >> 1); }
// Bit i of the number is the XOR of Gray bits i and above: a prefix XOR, done in five doubling steps.
constexpr std::uint32_t from_gray(std::uint32_t g) {
    g ^= g >> 1;
    g ^= g >> 2;
    g ^= g >> 4;
    g ^= g >> 8;
    g ^= g >> 16;
    return g;
}

}  // namespace bits
