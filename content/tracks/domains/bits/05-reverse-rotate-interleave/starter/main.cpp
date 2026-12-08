// A big-endian packet header, the Z-order of a 4x4 grid, a rotary encoder in Gray code, and a rotate-and-XOR hash.
// Read-only. Press Run.
#include <cstdint>
#include <cstdio>

#include "bits.hpp"

int main() {
    // Network byte order is big-endian; a little-endian CPU must swap the bytes of every field it reads.
    const std::uint32_t as_read = 0x0A000001u;   // the bytes 01 00 00 0A on the wire, read on a little-endian machine
    std::printf("IPv4 address from the wire: 0x%08X -> 0x%08X (10.0.0.1)\n", as_read, bits::byte_swap32(as_read));

    // Z-order: numbering the cells of a grid by interleaving x and y keeps neighbours close together in memory.
    std::printf("Z-order of a 4x4 grid:\n");
    for (std::uint16_t y = 0; y < 4; ++y) {
        for (std::uint16_t x = 0; x < 4; ++x) std::printf("%4u", bits::morton_encode(x, y));
        std::printf("\n");
    }

    // A rotary encoder reports its position in Gray code, so a reading taken mid-step is never more than one off.
    for (std::uint32_t pos = 0; pos < 8; ++pos) {
        const std::uint32_t g = bits::to_gray(pos);
        std::printf("position %u -> Gray %u%u%u -> decoded %u\n", pos, (g >> 2) & 1u, (g >> 1) & 1u, g & 1u, bits::from_gray(g));
    }

    std::uint32_t h = 0x811C9DC5u;   // mix three words with rotate-and-XOR, the core of many fast hashes
    const std::uint32_t words[] = {0xDEADBEEFu, 0x12345678u, 0x0BADF00Du};
    for (std::uint32_t w : words) h =bits::rotate_left(h ^ w, 13) * 0x9E3779B1u;
    std::printf("hash 0x%08X, reversed bits 0x%08X\n", h, bits::reverse_bits(h));
}
