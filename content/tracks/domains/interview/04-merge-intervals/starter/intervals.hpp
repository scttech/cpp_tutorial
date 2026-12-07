// Merge intervals. Intervals are closed: [start, end] includes both ends, and start <= end.
#pragma once
#include <algorithm>
#include <cstddef>
#include <vector>

namespace interview {

struct Interval {
    int start;
    int end;
    bool operator==(const Interval&) const = default;
};

// The union of the intervals as disjoint intervals sorted by start (touching intervals are merged).
// The input may be in any order. Fast tier: O(n log n).
inline std::vector<Interval> merge(std::vector<Interval> v) {
    // TODO
    return v;
}

// `sorted` is merged and sorted by start; return it with x added, still merged and sorted. Fast tier: O(n), no sort.
inline std::vector<Interval> insert(const std::vector<Interval>& sorted, Interval x) {
    // TODO
    (void)x;
    return sorted;
}

// How many integer points the union covers ([1,3] covers 3 points).
inline long long covered_length(std::vector<Interval> v) {
    // TODO
    (void)v;
    return 0;
}

}  // namespace interview
