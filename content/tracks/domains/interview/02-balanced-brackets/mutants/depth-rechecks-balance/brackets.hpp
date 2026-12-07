// MUTANT: max_depth re-checks the whole string for every character: O(n^2)
// Balanced brackets: check (), [] and {} nest properly, with one pass and an explicit stack.
#pragma once
#include <cstddef>
#include <optional>
#include <string_view>
#include <vector>

namespace interview {

// The opener that `closer` closes, or 0 if `closer` is not a closing bracket.
constexpr char opener_for(char closer) {
    switch (closer) {
        case ')': return '(';
        case ']': return '[';
        case '}': return '{';
        default: return 0;
    }
}
constexpr bool is_opener(char c) { return c == '(' || c == '[' || c == '{'; }

// std::nullopt if every bracket is matched and properly nested. Otherwise the position of the first closer that does not
// match the innermost open bracket (or has none open); or, when every closer was fine, the earliest opener left unclosed.
inline std::optional<std::size_t> first_error(std::string_view s) {
    std::vector<std::size_t> open;  // positions of the openers still open, innermost last
    for (std::size_t i = 0; i < s.size(); ++i) {
        const char c = s[i];
        if (is_opener(c)) {
            open.push_back(i);
        } else if (const char want = opener_for(c); want != 0) {
            if (open.empty() || s[open.back()] != want) return i;
            open.pop_back();
        }
    }
    if (!open.empty()) return open.front();
    return std::nullopt;
}

inline bool balanced(std::string_view s) { return !first_error(s).has_value(); }

// The deepest nesting reached ("a(b[c])" is 2), or -1 if s is not balanced.
inline int max_depth(std::string_view s) {
    if (!balanced(s)) return -1;
    int depth = 0;
    int deepest = 0;
    for (const char c : s) {
        if (!balanced(s)) return -1;
        if (is_opener(c)) {
            ++depth;
            if (depth > deepest) deepest = depth;
        } else if (opener_for(c) != 0) {
            --depth;
        }
    }
    return deepest;
}

}  // namespace interview
