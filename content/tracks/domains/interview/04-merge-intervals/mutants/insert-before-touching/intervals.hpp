// MUTANT: an interval that ends exactly at x.start is copied as if it were before x
// Merge intervals: sort by start, then one sweep. Intervals are closed: [start, end] includes both ends.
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

// The union of the intervals as disjoint intervals sorted by start (touching intervals are merged). O(n log n).
inline std::vector<Interval> merge(std::vector<Interval> v) {
    std::vector<Interval> out;
    if (v.empty()) return out;
    std::sort(v.begin(), v.end(), [](const Interval& a, const Interval& b) { return a.start < b.start; });
    Interval cur = v[0];
    for (std::size_t i = 1; i < v.size(); ++i) {
        const Interval& x = v[i];
        if (x.start <= cur.end) {
            cur.end = std::max(cur.end, x.end);  // x may be nested inside cur
        } else {
            out.push_back(cur);
            cur = x;
        }
    }
    out.push_back(cur);
    return out;
}

// `sorted` is merged and sorted by start; add x and keep it that way. O(n), no sort.
inline std::vector<Interval> insert(const std::vector<Interval>& sorted, Interval x) {
    std::vector<Interval> out;
    out.reserve(sorted.size() + 1);
    std::size_t i = 0;
    while (i < sorted.size() && sorted[i].end <= x.start) out.push_back(sorted[i++]);  // entirely before x
    while (i < sorted.size() && sorted[i].start <= x.end) {                           // overlaps (or touches) x
        x.start = std::min(x.start, sorted[i].start);
        x.end = std::max(x.end, sorted[i].end);
        ++i;
    }
    out.push_back(x);
    while (i < sorted.size()) out.push_back(sorted[i++]);  // entirely after x
    return out;
}

// How many integer points the union covers. long long: [INT_MIN, INT_MAX] alone covers 2^32 points.
inline long long covered_length(std::vector<Interval> v) {
    long long total = 0;
    for (const Interval& x : merge(std::move(v))) total += static_cast<long long>(x.end) - x.start + 1;
    return total;
}

}  // namespace interview
