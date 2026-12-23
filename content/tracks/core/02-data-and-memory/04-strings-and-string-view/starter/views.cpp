#include "text.hpp"

// Whitespace is the usual ASCII set: space, \t, \n, \r, \v, \f.

// `s` without leading and trailing whitespace. Return a VIEW into `s`: no copy, no allocation.
std::string_view trim(std::string_view s) {
    // TODO
    return s;
}

// The first whitespace-delimited word of `s` (skipping leading whitespace), as a view into `s`.
// Empty if there is none.
std::string_view first_word(std::string_view s) {
    // TODO
    (void)s;
    return {};
}
