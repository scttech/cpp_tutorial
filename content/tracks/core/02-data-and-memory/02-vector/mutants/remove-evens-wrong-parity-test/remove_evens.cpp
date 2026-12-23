// MUTANT: tests x % 2 != 1, which also removes negative odd numbers.
#include <vector>

#include "rle.hpp"

void remove_evens(std::vector<int>& v) {
    std::erase_if(v, [](int x) { return x % 2 != 1; });  // the erase-remove idiom, in one call
}
