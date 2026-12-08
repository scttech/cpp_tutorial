// Scanning text eight bytes at a time, and enumerating combinations and subsets with bits. Read-only. Press Run.
#include <cstdint>
#include <cstdio>
#include <string_view>

#include "bits.hpp"

int main() {
    constexpr std::string_view line = "id,name,price,quantity\n42,widget,9.99,1000\n";
    std::printf("first newline at %zu, first '9' at %zu, no '#': %s\n", bits::find_byte(line, '\n'), bits::find_byte(line, '9'),
                bits::find_byte(line, '#') == std::string_view::npos ? "yes" : "no");

    const std::uint64_t word = bits::load_le64(line.data());   // "id,name,"
    std::printf("the first 8 bytes hold %d comma(s); any control character: %s; any zero byte: %s\n", bits::count_byte(word, ','),
                bits::has_less(word, 0x20) ? "yes" : "no", bits::has_zero_byte(word) ? "yes" : "no");

    // Every way to pick 3 players out of 5 (bit i = player i), in increasing order: Gosper's hack.
    std::printf("teams of 3 out of 5:");
    std::uint32_t team = 0b00111;
    for (int i = 0; i < 10 && team < (1u << 5); ++i, team = bits::next_bit_permutation(team)) std::printf(" %c%c%c%c%c", "-E"[(team >> 4) & 1], "-D"[(team >> 3) & 1], "-C"[(team >> 2) & 1], "-B"[(team >> 1) & 1], "-A"[team & 1]);
    std::printf("\n");

    // Every subset of the permissions {read, write, exec} = 0b101 (read and exec): mask, ..., 0.
    std::printf("subsets of 0b101:");
    std::uint32_t s = 0b101;
    for (int i = 0; i < 8; ++i) {
        std::printf(" %u%u%u", (s >> 2) & 1u, (s >> 1) & 1u, s & 1u);
        if (s == 0) break;
        s = bits::next_subset(s, 0b101);
    }
    std::printf("\n");
}
