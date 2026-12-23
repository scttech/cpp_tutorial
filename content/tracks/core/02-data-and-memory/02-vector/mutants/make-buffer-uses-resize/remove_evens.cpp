#include <vector>

#include "rle.hpp"

void remove_evens(std::vector<int>& v) {
    std::erase_if(v, [](int x) { return x % 2 == 0; });  // the erase-remove idiom, in one call
}
