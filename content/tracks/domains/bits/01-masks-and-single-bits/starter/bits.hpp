#pragma once
// YOUR MASK TOOLKIT: the building blocks of every other bit hack. All functions work on 32-bit unsigned words.
// Bit k counts from 0 at the least significant bit; k is always 0..31.
//
//   set_bit(x, k) / clear_bit(x, k) / toggle_bit(x, k)    x with bit k set to 1 / set to 0 / flipped
//   test_bit(x, k)                                        is bit k of x a 1?
//   assign_bit(x, k, value)                               bit k becomes `value`, WITHOUT a branch (no if, no ?:)
//   merge_bits(a, b, mask)                                the bits of b where mask has a 1, the bits of a where it has a 0
//   low_mask(n)                                           the lowest n bits set, for n = 0..32 (low_mask(32) is all ones)
//
//   lowest_set_bit(x)        only the lowest 1 of x (0 for x == 0)            12 = 1100 -> 0100
//   clear_lowest_set_bit(x)  x with its lowest 1 turned into a 0             12 = 1100 -> 1000
//   lowest_clear_bit(x)      only the lowest 0 of x, as a 1                  11 = 1011 -> 0100
//   set_lowest_clear_bit(x)  x with its lowest 0 turned into a 1             11 = 1011 -> 1111
//   is_power_of_two(x)       exactly one bit is set (0 is not a power of two)
//
//   align_down(x, a) / align_up(x, a)   x rounded down / up to a multiple of a, where a is a power of two
//   is_aligned(x, a)                    x is a multiple of a (a power of two)
//
// Every function must be constexpr (the tests use them in constant expressions) and free of branches and loops:
// the lesson shows a one-line formula for each. Do not use <bit> or <bitset>: the tests compare you against them.
#include <cstdint>

namespace bits {

constexpr std::uint32_t set_bit(std::uint32_t x, unsigned k) {
    (void)k;
    return x;  // TODO
}
constexpr std::uint32_t clear_bit(std::uint32_t x, unsigned k) {
    (void)k;
    return x;  // TODO
}
constexpr std::uint32_t toggle_bit(std::uint32_t x, unsigned k) {
    (void)k;
    return x;  // TODO
}
constexpr bool test_bit(std::uint32_t x, unsigned k) {
    (void)x;
    (void)k;
    return false;  // TODO
}

constexpr std::uint32_t assign_bit(std::uint32_t x, unsigned k, bool value) {
    (void)k;
    (void)value;
    return x;  // TODO: no if, no ?:
}

constexpr std::uint32_t merge_bits(std::uint32_t a, std::uint32_t b, std::uint32_t mask) {
    (void)b;
    (void)mask;
    return a;  // TODO
}

constexpr std::uint32_t low_mask(unsigned n) {
    (void)n;
    return 0;  // TODO: careful with n == 32
}

constexpr std::uint32_t lowest_set_bit(std::uint32_t x) {
    (void)x;
    return 0;  // TODO
}
constexpr std::uint32_t clear_lowest_set_bit(std::uint32_t x) {
    return x;  // TODO
}
constexpr std::uint32_t lowest_clear_bit(std::uint32_t x) {
    (void)x;
    return 0;  // TODO
}
constexpr std::uint32_t set_lowest_clear_bit(std::uint32_t x) {
    return x;  // TODO
}

constexpr bool is_power_of_two(std::uint32_t x) {
    (void)x;
    return false;  // TODO
}

constexpr std::uint32_t align_down(std::uint32_t x, std::uint32_t a) {
    (void)a;
    return x;  // TODO
}
constexpr std::uint32_t align_up(std::uint32_t x, std::uint32_t a) {
    (void)a;
    return x;  // TODO
}
constexpr bool is_aligned(std::uint32_t x, std::uint32_t a) {
    (void)x;
    (void)a;
    return false;  // TODO
}

}  // namespace bits
