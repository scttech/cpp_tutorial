#include "text.hpp"

// The number of characters in UTF-8 text (code points), not bytes. Assume valid UTF-8.
std::size_t utf8_length(std::string_view s) {
    // TODO
    return s.size();
}
