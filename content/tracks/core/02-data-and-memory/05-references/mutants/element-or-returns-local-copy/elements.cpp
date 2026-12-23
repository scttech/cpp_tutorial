// MUTANT: returns a reference to a local copy of the element.
#include "refs.hpp"

int& largest_in(std::vector<int>& v) {
    std::size_t best = 0;
    for (std::size_t i = 1; i < v.size(); ++i) {
        if (v[i] > v[best]) best = i;  // strictly greater: ties keep the first
    }
    return v[best];  // a reference to the element that lives inside the vector
}

int& element_or(std::vector<int>& v, std::size_t i, int& fallback) {
    int copy = i < v.size() ? v[i] : fallback;
    return copy;
}
