// MUTANT: no empty check: 0.0 / 0 is NaN.
#include <numeric>

#include "stats.hpp"

double mean(const std::vector<double>& values) {
    return std::accumulate(values.begin(), values.end(), 0.0) / static_cast<double>(values.size());
}
