// MUTANT: returns a reference to a local copy of the maximum.
#include "refs.hpp"

int& largest_in(std::vector<int>& v) {
    std::size_t best = 0;
    for (std::size_t i = 1; i < v.size(); ++i) {
        if (v[i] > v[best]) best = i;  // strictly greater: ties keep the first
    }
    int copy = v[best];
    return copy;
}

int& element_or(std::vector<int>& v, std::size_t i, int& fallback) {
    if (i < v.size()) return v[i];
    return fallback;
}
