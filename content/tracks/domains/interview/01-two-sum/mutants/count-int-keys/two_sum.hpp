// MUTANT: the counting map is keyed by int, so a complement beyond the int range wraps around
// Two Sum: find two positions whose numbers add up to a target, in one pass with a hash map.
#pragma once
#include <cstddef>
#include <optional>
#include <unordered_map>
#include <utility>
#include <vector>

namespace interview {

// The first pair of positions i < j with nums[i] + nums[j] == target: the smallest j, and for that j the smallest i.
// std::nullopt when there is none. O(n) time on average, O(n) extra memory.
inline std::optional<std::pair<std::size_t, std::size_t>> two_sum(const std::vector<int>& nums, long long target) {
    std::unordered_map<long long, std::size_t> first_seen;  // value -> the first position it appeared at
    first_seen.reserve(nums.size());
    for (std::size_t j = 0; j < nums.size(); ++j) {
        const long long need = target - nums[j];
        if (const auto it = first_seen.find(need); it != first_seen.end()) return std::pair{it->second, j};
        first_seen.emplace(nums[j], j);  // does nothing if the value was seen before: keeps its first position
    }
    return std::nullopt;
}

// How many pairs of positions i < j have nums[i] + nums[j] == target. O(n) time on average.
inline long long count_pairs(const std::vector<int>& nums, long long target) {
    std::unordered_map<int, long long> seen;  // value -> how many times it appeared so far
    seen.reserve(nums.size());
    long long pairs = 0;
    for (const int x : nums) {
        if (const auto it = seen.find(static_cast<int>(target - x)); it != seen.end()) pairs += it->second;
        ++seen[x];
    }
    return pairs;
}

}  // namespace interview
