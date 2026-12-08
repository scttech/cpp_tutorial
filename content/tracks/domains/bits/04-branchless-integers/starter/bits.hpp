#pragma once
// YOUR BRANCH-FREE INTEGER TOOLKIT. No if, no ?:, no loops: masks made from comparisons and sign bits do the choosing.
// The tests run under UndefinedBehaviorSanitizer, so INT_MIN and overflowing sums must be handled WITHOUT signed overflow
// (do the risky arithmetic in std::uint32_t, which wraps by definition, and convert back).
//
//   sign(x)                  -1, 0 or +1
//   magnitude(x)             |x| as an UNSIGNED value, so magnitude(INT_MIN) is 2147483648 (std::abs(INT_MIN) is undefined)
//   min_of(a, b), max_of(a, b)
//   opposite_signs(a, b)     one is negative and the other is not (0 counts as not negative)
//   negate_if(x, negate)     -x when negate is true, x otherwise (x is never INT_MIN when negate is true)
//   sign_extend(v, width)    the low `width` bits of v (1..32) read as a two's complement number; the bits above are ignored
//                            sign_extend(0b1110, 4) == -2, sign_extend(0b0110, 4) == 6, sign_extend(0xFFFFFFFF, 32) == -1
//   average_floor(a, b)      floor((a + b) / 2) for unsigned a and b, even when a + b does not fit in 32 bits
//   add_overflows(a, b)      would a + b overflow an int32_t? (decide WITHOUT computing the overflowing signed sum)
//
// Everything is constexpr. Do not use <algorithm>, <cstdlib>, <cmath> or <numeric> (std::min, std::abs, std::midpoint):
// the tests compare you against them.
#include <cstdint>

namespace bits {

constexpr int sign(std::int32_t x) {
    (void)x;
    return 0;  // TODO
}

constexpr std::uint32_t magnitude(std::int32_t x) {
    (void)x;
    return 0;  // TODO
}

constexpr std::int32_t min_of(std::int32_t a, std::int32_t b) {
    (void)b;
    return a;  // TODO
}
constexpr std::int32_t max_of(std::int32_t a, std::int32_t b) {
    (void)b;
    return a;  // TODO
}

constexpr bool opposite_signs(std::int32_t a, std::int32_t b) {
    (void)a;
    (void)b;
    return false;  // TODO
}

constexpr std::int32_t negate_if(std::int32_t x, bool negate) {
    (void)negate;
    return x;  // TODO
}

constexpr std::int32_t sign_extend(std::uint32_t v, unsigned width) {
    (void)width;
    return static_cast<std::int32_t>(v);  // TODO
}

constexpr std::uint32_t average_floor(std::uint32_t a, std::uint32_t b) {
    (void)b;
    return a;  // TODO
}

constexpr bool add_overflows(std::int32_t a, std::int32_t b) {
    (void)a;
    (void)b;
    return false;  // TODO
}

}  // namespace bits
