// Merging intervals on a few examples. Read-only. Press Run.
#include <iostream>
#include <vector>

#include "intervals.hpp"

using interview::Interval;

static void print(const std::vector<Interval>& v) {
    for (const Interval& x : v) std::cout << "[" << x.start << "," << x.end << "] ";
    std::cout << "\n";
}

int main() {
    const std::vector<Interval> meetings = {{8, 10}, {1, 3}, {15, 18}, {2, 6}};
    const auto merged = interview::merge(meetings);
    print(merged);
    print(interview::insert(merged, {7, 9}));
    std::cout << "points covered: " << interview::covered_length(meetings) << "\n";
}
