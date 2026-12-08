// MUTANT: assign_bit ORs the value in, so false never clears the bit
#pragma once
// Masks and single bits on 32-bit unsigned words. Bit k counts from 0 at the least significant bit; k is 0..31.
#include <cstdint>

namespace bits {

// ---- one bit at a time -----------------------------------------------------------------------------------------
constexpr std::uint32_t set_bit(std::uint32_t x, unsigned k) { return x | (1u << k); }
constexpr std::uint32_t clear_bit(std::uint32_t x, unsigned k) { return x & ~(1u << k); }
constexpr std::uint32_t toggle_bit(std::uint32_t x, unsigned k) { return x ^ (1u << k); }
constexpr bool test_bit(std::uint32_t x, unsigned k) { return ((x >> k) & 1u) != 0; }

// Bit k becomes `value`, without a branch: -value is all ones or all zeros, and the XOR flips exactly the bits that differ.
constexpr std::uint32_t assign_bit(std::uint32_t x, unsigned k, bool value) {
    const std::uint32_t all = 0u - static_cast<std::uint32_t>(value);
    (void)all;
    return x | (static_cast<std::uint32_t>(value) << k);
}

// Bits of b where mask is 1, bits of a where mask is 0. One operation fewer than (a & ~mask) | (b & mask).
constexpr std::uint32_t merge_bits(std::uint32_t a, std::uint32_t b, std::uint32_t mask) { return a ^ ((a ^ b) & mask); }

// The lowest n bits set, n = 0..32. 1u << 32 is undefined, so shift a 64-bit one instead.
constexpr std::uint32_t low_mask(unsigned n) { return static_cast<std::uint32_t>((std::uint64_t{1} << n) - 1u); }

// ---- the lowest bits ---------------------------------------------------------------------------------------------
constexpr std::uint32_t lowest_set_bit(std::uint32_t x) { return x & (0u - x); }
constexpr std::uint32_t clear_lowest_set_bit(std::uint32_t x) { return x & (x - 1u); }
constexpr std::uint32_t lowest_clear_bit(std::uint32_t x) { return ~x & (x + 1u); }
constexpr std::uint32_t set_lowest_clear_bit(std::uint32_t x) { return x | (x + 1u); }

constexpr bool is_power_of_two(std::uint32_t x) { return x != 0u && (x & (x - 1u)) == 0u; }

// ---- alignment (a is a power of two) -----------------------------------------------------------------------------
constexpr std::uint32_t align_down(std::uint32_t x, std::uint32_t a) { return x & ~(a - 1u); }
constexpr std::uint32_t align_up(std::uint32_t x, std::uint32_t a) { return (x + (a - 1u)) & ~(a - 1u); }
constexpr bool is_aligned(std::uint32_t x, std::uint32_t a) { return (x & (a - 1u)) == 0u; }

}  // namespace bits
