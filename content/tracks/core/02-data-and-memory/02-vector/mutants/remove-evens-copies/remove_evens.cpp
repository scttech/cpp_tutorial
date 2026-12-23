// MUTANT: builds a second vector and copies it back (allocates; fails the Fast tier).
#include <vector>

#include "rle.hpp"

void remove_evens(std::vector<int>& v) {
    std::vector<int> kept;
    for (int x : v) {
        if (x % 2 != 0) kept.push_back(x);
    }
    v = kept;
}
