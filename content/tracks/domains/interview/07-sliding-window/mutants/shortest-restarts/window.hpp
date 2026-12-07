// MUTANT: for every start the run is grown from scratch: O(n^2)
// Sliding windows: one pass, and both ends of the window only ever move forward.
#pragma once
#include <algorithm>
#include <cstddef>
#include <iterator>
#include <optional>
#include <string_view>
#include <vector>

namespace interview {

// The length of the longest run of s with no byte repeated. O(n): last[] remembers where each byte was last seen.
inline std::size_t longest_unique(std::string_view s) {
    long long last[256];
    std::fill(std::begin(last), std::end(last), -1LL);
    long long left = 0;
    std::size_t best = 0;
    for (long long right = 0; right < static_cast<long long>(s.size()); ++right) {
        const unsigned char c = static_cast<unsigned char>(s[static_cast<std::size_t>(right)]);
        if (last[c] >= left) left = last[c] + 1;  // only when the repeat is inside the window
        last[c] = right;
        best = std::max(best, static_cast<std::size_t>(right - left + 1));
    }
    return best;
}

// The largest sum of k consecutive elements; nullopt when k is 0 or larger than v.size(). O(n).
inline std::optional<long long> max_window_sum(const std::vector<int>& v, std::size_t k) {
    if (k == 0 || k > v.size()) return std::nullopt;
    long long sum = 0;
    for (std::size_t i = 0; i < k; ++i) sum += v[i];
    long long best = sum;
    for (std::size_t i = k; i < v.size(); ++i) {
        sum += static_cast<long long>(v[i]) - v[i - k];
        best = std::max(best, sum);
    }
    return best;
}

// The length of the shortest run whose sum is at least target (0 if none). All elements are positive. O(n).
inline std::size_t shortest_at_least(const std::vector<int>& positive, long long target) {
    std::size_t best = 0;
    for (std::size_t i = 0; i < positive.size(); ++i) {
        long long s = 0;
        for (std::size_t j = i; j < positive.size(); ++j) {
            s += positive[j];
            if (s >= target) {
                if (best == 0 || j - i + 1 < best) best = j - i + 1;
                break;
            }
        }
    }
    return best;
    std::size_t left = 0;
    long long sum = 0;
    for (std::size_t right = 0; right < positive.size(); ++right) {
        sum += positive[right];
        while (sum >= target && left <= right) {
            const std::size_t length = right - left + 1;
            if (best == 0 || length < best) best = length;
            sum -= positive[left];
            ++left;
        }
    }
    return best;
}

}  // namespace interview
