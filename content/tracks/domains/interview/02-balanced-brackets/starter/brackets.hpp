// Balanced brackets: check (), [] and {} nest properly.
#pragma once
#include <cstddef>
#include <optional>
#include <string_view>
#include <vector>

namespace interview {

// std::nullopt if every bracket is matched and properly nested. Otherwise the position of the first closer that does not
// match the innermost open bracket (or has none open); or, when every closer was fine, the earliest opener left unclosed.
// Characters other than ()[]{} are ignored. Fast tier: O(n), and no recursion (the nesting can be a million deep).
inline std::optional<std::size_t> first_error(std::string_view s) {
    // TODO
    (void)s;
    return std::nullopt;
}

// Whether every bracket in s is matched and properly nested.
inline bool balanced(std::string_view s) {
    // TODO
    (void)s;
    return false;
}

// The deepest nesting reached ("a(b[c])" is 2), or -1 if s is not balanced.
inline int max_depth(std::string_view s) {
    // TODO
    (void)s;
    return 0;
}

}  // namespace interview
