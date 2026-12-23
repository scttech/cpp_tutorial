// MUTANT: >= instead of > lets the later (larger) value win ties.
#include <map>

#include "stats.hpp"

int mode(const std::vector<int>& values) {
    if (values.empty()) {
        return 0;
    }
    std::map<int, int> counts;  // ordered by value, so iterating finds the smallest first
    for (int v : values) {
        ++counts[v];
    }
    int best_value = counts.begin()->first;
    int best_count = 0;
    for (const auto& [value, count] : counts) {
        if (count >= best_count) {  // strictly greater: ties keep the smaller value
            best_value = value;
            best_count = count;
        }
    }
    return best_value;
}
