#pragma once
// YOUR BIT MOVERS: reverse, rotate, swap bytes, interleave and Gray code. No loops: each is a fixed sequence of
// shift-and-mask steps (the lesson works them out bit by bit).
//
//   reverse_bits(x)          bit 0 becomes bit 31, bit 1 becomes bit 30, ...      (no std function exists)
//   rotate_left(x, n)        like std::rotl: bits shifted out at the top come back at the bottom; n may be any int,
//   rotate_right(x, n)       like std::rotr; a negative n rotates the other way, and n is taken modulo 32 (no shift by 32!)
//   byte_swap32(x)           0x11223344 -> 0x44332211 (like std::byteswap)
//   byte_swap64(x)           0x1122334455667788 -> 0x8877665544332211
//   spread_bits(v)           put a 0 between the 16 bits of v: abcd -> 0a0b0c0d (32 bits)
//   compact_bits(x)          the inverse: the even bits of x (0, 2, 4, ...) squeezed together; the odd bits are ignored
//   morton_encode(x, y)      interleave: bits of x in the even positions, bits of y in the odd positions (Z-order)
//   morton_x(code), morton_y(code)   get x and y back
//   to_gray(x)               the reflected binary Gray code of x: consecutive numbers differ in exactly one bit
//   from_gray(g)             the inverse of to_gray
//
// Everything is constexpr. Do not use <bit> or compiler builtins: the tests compare you against them.
#include <cstdint>

namespace bits {

constexpr std::uint32_t reverse_bits(std::uint32_t x) {
    return x;  // TODO
}

constexpr std::uint32_t rotate_left(std::uint32_t x, int n) {
    (void)n;
    return x;  // TODO
}
constexpr std::uint32_t rotate_right(std::uint32_t x, int n) {
    (void)n;
    return x;  // TODO
}

constexpr std::uint32_t byte_swap32(std::uint32_t x) {
    return x;  // TODO
}
constexpr std::uint64_t byte_swap64(std::uint64_t x) {
    return x;  // TODO
}

constexpr std::uint32_t spread_bits(std::uint16_t v) {
    return v;  // TODO
}
constexpr std::uint16_t compact_bits(std::uint32_t x) {
    return static_cast<std::uint16_t>(x);  // TODO
}
constexpr std::uint32_t morton_encode(std::uint16_t x, std::uint16_t y) {
    (void)y;
    return x;  // TODO
}
constexpr std::uint16_t morton_x(std::uint32_t code) {
    (void)code;
    return 0;  // TODO
}
constexpr std::uint16_t morton_y(std::uint32_t code) {
    (void)code;
    return 0;  // TODO
}

constexpr std::uint32_t to_gray(std::uint32_t x) {
    return x;  // TODO
}
constexpr std::uint32_t from_gray(std::uint32_t g) {
    return g;  // TODO
}

}  // namespace bits
