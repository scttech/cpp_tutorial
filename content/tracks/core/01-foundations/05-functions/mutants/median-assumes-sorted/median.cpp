// MUTANT: median never sorts its copy, so unsorted input gives the wrong middle.
#include <algorithm>
#include <cstddef>

#include "stats.hpp"

double median(const std::vector<double>& values) {
    if (values.empty()) {
        return 0.0;
    }
    std::vector<double> sorted = values;  // work on a copy: the caller's data stays untouched
    const std::size_t mid = sorted.size() / 2;
    if (sorted.size() % 2 == 1) {
        return sorted[mid];
    }
    return (sorted[mid - 1] + sorted[mid]) / 2.0;
}
