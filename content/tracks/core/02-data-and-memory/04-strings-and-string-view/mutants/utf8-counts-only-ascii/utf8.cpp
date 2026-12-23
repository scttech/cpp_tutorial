// MUTANT: counts only single-byte characters.
#include "text.hpp"

std::size_t utf8_length(std::string_view s) {
    std::size_t n = 0;
    for (char c : s) {
        // Continuation bytes look like 10xxxxxx. Every other byte starts a new character.
        if ((static_cast<unsigned char>(c) & 0x80) == 0) ++n;
    }
    return n;
}
