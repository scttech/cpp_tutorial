// Decoding a 12-bit signed sensor reading, clamping it without branches, and averaging two large counters. Read-only. Press Run.
#include <climits>
#include <cstdint>
#include <cstdio>

#include "bits.hpp"

int main() {
    // An accelerometer sends 12-bit two's complement samples packed in 16-bit words; the top 4 bits are status flags.
    const std::uint32_t raw[] = {0x07FF, 0x0800, 0xAFFF, 0x0123, 0xF000};
    for (std::uint32_t r : raw) {
        const std::int32_t sample = bits::sign_extend(r, 12);
        const std::int32_t clamped = bits::max_of(-1000, bits::min_of(sample, 1000));
        std::printf("raw 0x%04X -> %5d, clamped to %5d, |x| = %4u, sign %+d\n", r, sample, clamped, bits::magnitude(sample), bits::sign(sample));
    }

    const std::uint32_t a = 4000000000u, b = 3000000000u;   // a + b does not fit in 32 bits
    std::printf("average of %u and %u: naive %u, average_floor %u\n", a, b, (a + b) / 2, bits::average_floor(a, b));
    std::printf("INT_MAX + 1 overflows: %s; -5 + 7 overflows: %s\n", bits::add_overflows(INT_MAX, 1) ? "yes" : "no", bits::add_overflows(-5, 7) ? "yes" : "no");
    std::printf("|INT_MIN| = %u; -7 and 3 have opposite signs: %s\n", bits::magnitude(INT_MIN), bits::opposite_signs(-7, 3) ? "yes" : "no");
}
