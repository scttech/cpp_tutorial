// MUTANT: erases inside an iterator loop: skips elements and uses an invalidated iterator.
#include <vector>

#include "rle.hpp"

void remove_evens(std::vector<int>& v) {
    for (auto it = v.begin(); it != v.end(); ++it) {
        if (*it % 2 == 0) v.erase(it);
    }
}
