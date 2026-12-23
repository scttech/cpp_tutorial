// MUTANT: returns the byte count.
#include "text.hpp"

std::size_t utf8_length(std::string_view s) {
    return s.size();
}
