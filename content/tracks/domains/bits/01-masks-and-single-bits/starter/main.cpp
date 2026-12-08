// File permissions as bits, the way Unix stores them, and a bump allocator that aligns its sizes. Read-only. Press Run.
#include <cstdint>
#include <cstdio>

#include "bits.hpp"

namespace {
// bits 0-2: others x w r, bits 3-5: group x w r, bits 6-8: user (owner) x w r
constexpr unsigned kOtherRead = 2, kGroupWrite = 4, kUserExec = 6;

void show(const char* what, std::uint32_t mode) {
    const char* letters = "xwr";
    char text[10] = {};
    for (unsigned k = 0; k < 9; ++k) text[8 - k] = bits::test_bit(mode, k) ? letters[k % 3] : '-';
    std::printf("%-28s %03o  %s\n", what, mode, text);
}
}  // namespace

int main() {
    std::uint32_t mode = 0644;  // rw-r--r--
    show("a new file", mode);
    mode = bits::set_bit(mode, kUserExec);
    show("chmod u+x", mode);
    mode = bits::clear_bit(mode, kOtherRead);
    show("chmod o-r", mode);
    mode = bits::assign_bit(mode, kGroupWrite, true);
    show("chmod g+w (branch-free)", mode);
    const std::uint32_t umask = 0022;  // a new file never gets these
    show("0777 with umask 022", 0777u & ~umask);
    show("group bits copied from 0070", bits::merge_bits(mode, 0070u, bits::low_mask(6) & ~bits::low_mask(3)));

    std::uint32_t next = 0;  // a bump allocator: every block starts at a multiple of its alignment
    const std::uint32_t sizes[] = {3, 8, 13, 1};
    for (std::uint32_t size : sizes) {
        const std::uint32_t align = bits::is_power_of_two(size) ? size : 4u;
        const std::uint32_t at = bits::align_up(next, align);
        std::printf("allocate %2u bytes aligned to %u: offset %2u\n", size, align, at);
        next = at + size;
    }
}
