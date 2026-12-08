// MUTANT: magnitude does the arithmetic in int32_t, which overflows for INT_MIN
#pragma once
// Integer tricks without branches. Anything that could overflow is computed in unsigned arithmetic, which wraps by definition.
#include <cstdint>

namespace bits {

// Two comparisons, each 0 or 1: no branch.
constexpr int sign(std::int32_t x) { return (x > 0) - (x < 0); }

// x >> 31 is all ones for a negative x (an arithmetic shift, guaranteed since C++20) and 0 otherwise.
// (x ^ mask) - mask is x for mask == 0 and ~x + 1 = -x for mask == all ones. Unsigned, so INT_MIN is fine.
constexpr std::uint32_t magnitude(std::int32_t x) {
    const auto mask = static_cast<std::uint32_t>(x >> 31);
    const auto m = static_cast<std::int32_t>(mask);
    return static_cast<std::uint32_t>((x ^ m) - m);
}

// -(a < b) is all ones when a < b: then b ^ (a ^ b) = a; otherwise the AND gives 0 and the result is b.
constexpr std::int32_t min_of(std::int32_t a, std::int32_t b) { return b ^ ((a ^ b) & -static_cast<std::int32_t>(a < b)); }
constexpr std::int32_t max_of(std::int32_t a, std::int32_t b) { return a ^ ((a ^ b) & -static_cast<std::int32_t>(a < b)); }

// The sign bit of a ^ b is set exactly when the sign bits differ.
constexpr bool opposite_signs(std::int32_t a, std::int32_t b) { return (a ^ b) < 0; }

// The magnitude trick with a mask from a bool. Precondition: x != INT_MIN when negate is true.
constexpr std::int32_t negate_if(std::int32_t x, bool negate) {
    const auto mask = 0u - static_cast<std::uint32_t>(negate);
    return static_cast<std::int32_t>((static_cast<std::uint32_t>(x) ^ mask) - mask);
}

// The low `width` bits of v are a two's complement number; widen it to 32 bits. m is the field's sign bit:
// XOR flips it and subtracting m takes 2 * m away exactly when it was set.
constexpr std::int32_t sign_extend(std::uint32_t v, unsigned width) {
    const std::uint32_t m = 1u << (width - 1u);
    const std::uint32_t field = v & (m | (m - 1u));
    return static_cast<std::int32_t>((field ^ m) - m);
}

// The common bits once, plus half of the bits that differ: never larger than either operand, so it cannot overflow.
constexpr std::uint32_t average_floor(std::uint32_t a, std::uint32_t b) { return (a & b) + ((a ^ b) >> 1); }

// Add in unsigned arithmetic (wraps, never undefined); the signed sum overflowed when it differs in sign from both inputs.
constexpr bool add_overflows(std::int32_t a, std::int32_t b) {
    const auto sum = static_cast<std::int32_t>(static_cast<std::uint32_t>(a) + static_cast<std::uint32_t>(b));
    return ((sum ^ a) & (sum ^ b)) < 0;
}

}  // namespace bits
