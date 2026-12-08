// Parity bits on a serial line, and how similar two 64-bit image fingerprints are. Read-only. Press Run.
#include <cstdint>
#include <cstdio>

#include "bits.hpp"

int main() {
    // A UART with "7E1" framing sends 7 data bits plus a parity bit chosen so the total number of 1s is even.
    const char* message = "Hi!";
    for (const char* p = message; *p != '\0'; ++p) {
        const auto c = static_cast<std::uint32_t>(*p);
        const std::uint32_t frame = c | (bits::parity(c) ? 0x80u : 0u);
        std::printf("'%c' = 0x%02X has %d one bit(s); with the parity bit: 0x%02X (%d ones)\n", *p, c, bits::popcount_loop(c), frame, bits::popcount_table(frame));
    }

    // Perceptual hashes: similar images get fingerprints that differ in only a few bits.
    const std::uint64_t original = 0xF0E1D2C3B4A59687ull, resized = 0xF0E1D2C3B4A59787ull, other = 0x0123456789ABCDEFull;
    std::printf("original vs resized: %d bits differ\n", bits::hamming_distance(original, resized));
    std::printf("original vs other:   %d bits differ\n", bits::hamming_distance(original, other));
    std::printf("ones in 0xFFFF0000: loop %d, table %d, SWAR %d\n", bits::popcount_loop(0xFFFF0000u), bits::popcount_table(0xFFFF0000u), bits::popcount_swar32(0xFFFF0000u));
}
