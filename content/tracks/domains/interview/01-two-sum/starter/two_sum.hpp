// Two Sum: find two positions whose numbers add up to a target.
#pragma once
#include <cstddef>
#include <optional>
#include <unordered_map>
#include <utility>
#include <vector>

namespace interview {

// The first pair of positions i < j with nums[i] + nums[j] == target: the smallest j, and for that j the smallest i.
// std::nullopt when there is none. Fast tier: O(n) (one pass with a hash map).
inline std::optional<std::pair<std::size_t, std::size_t>> two_sum(const std::vector<int>& nums, long long target) {
    // TODO
    (void)nums;
    (void)target;
    return std::nullopt;
}

// How many pairs of positions i < j have nums[i] + nums[j] == target. Fast tier: O(n).
inline long long count_pairs(const std::vector<int>& nums, long long target) {
    // TODO
    (void)nums;
    (void)target;
    return 0;
}

}  // namespace interview
