// Top k with a heap, the top k frequent words, and a running median.
#pragma once
#include <algorithm>
#include <cstddef>
#include <functional>
#include <queue>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

#include "score.hpp"

namespace interview {

// The k largest scores, largest first (all of them, sorted, if there are fewer than k).
// Fast tier: at most 5 comparisons per score for k = 10 (a heap of size k; a full sort needs about 20).
inline std::vector<Score> k_largest(const std::vector<Score>& values, std::size_t k) {
    // TODO
    (void)values;
    (void)k;
    return {};
}

// The k most frequent words, most frequent first; words with equal counts in alphabetical order.
inline std::vector<std::string> top_k_frequent(const std::vector<std::string>& words, std::size_t k) {
    // TODO
    (void)words;
    (void)k;
    return {};
}

// The median of every number added so far (the mean of the two middle values for an even count; 0 when empty).
// Fast tier: add is O(log n), median is O(1).
class RunningMedian {
public:
    void add(int x) {
        // TODO
        (void)x;
    }

    double median() const {
        // TODO
        return 0.0;
    }
};

}  // namespace interview
