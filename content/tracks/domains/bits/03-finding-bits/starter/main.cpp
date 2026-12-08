// A scheduler that picks the most urgent ready queue, a hash table that grows in powers of two, and a column of numbers
// padded without converting them to text first. Read-only. Press Run.
#include <cstdint>
#include <cstdio>

#include "bits.hpp"

int main() {
    // Bit p of `ready` is set when some task with priority p is waiting; the highest priority wins.
    std::uint32_t ready = (1u << 3) | (1u << 17) | (1u << 9);
    for (int round = 0; ready != 0u && round < 32; ++round) {
        const int p = bits::bit_width(ready) - 1;
        if (p < 0 || p > 31) break;  // (only until bit_width works)
        std::printf("run a task of priority %2d (lowest ready: %d)\n", p, bits::trailing_zeros(ready));
        ready &= ~(1u << p);
    }

    // A hash table whose bucket count is a power of two, so `hash & (buckets - 1)` replaces `hash % buckets`.
    const std::uint32_t wanted[] = {0, 1, 5, 16, 17, 1000, 70000};
    for (std::uint32_t n : wanted) std::printf("%5u items -> %6u buckets (largest power of two <= n: %u)\n", n, bits::ceil_pow2(n), bits::floor_pow2(n));

    // Right-align numbers: the width comes from decimal_digits, with no text conversion.
    const std::uint32_t values[] = {7, 42, 65535, 4294967295u, 0};
    int width = 0;
    for (std::uint32_t v : values) width = bits::decimal_digits(v) > width ? bits::decimal_digits(v) : width;
    for (std::uint32_t v : values) std::printf("[%*u]  %d digit(s), %2d leading zero bit(s)\n", width, v, bits::decimal_digits(v), bits::leading_zeros(v));
}
