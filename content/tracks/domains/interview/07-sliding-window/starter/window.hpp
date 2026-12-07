// Sliding windows.
#pragma once
#include <algorithm>
#include <cstddef>
#include <iterator>
#include <optional>
#include <string_view>
#include <vector>

namespace interview {

// The length of the longest run of s with no byte repeated ("abcabcbb" -> 3). Fast tier: O(n).
inline std::size_t longest_unique(std::string_view s) {
    // TODO
    (void)s;
    return 0;
}

// The largest sum of k consecutive elements; std::nullopt when k is 0 or larger than v.size(). Fast tier: O(n), not O(n * k).
inline std::optional<long long> max_window_sum(const std::vector<int>& v, std::size_t k) {
    // TODO
    (void)v;
    (void)k;
    return std::nullopt;
}

// The length of the shortest run of consecutive elements whose sum is at least target; 0 if there is none.
// All elements are positive. Fast tier: O(n).
inline std::size_t shortest_at_least(const std::vector<int>& positive, long long target) {
    // TODO
    (void)positive;
    (void)target;
    return 0;
}

}  // namespace interview
