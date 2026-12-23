// MUTANT: only enforces the upper bound.
#include "refs.hpp"

void clamp_all(std::vector<int>& v, int lo, int hi) {
    for (int& x : v) {  // int&: x IS the element. (Plain `int x` would modify a copy.)
        if (x > hi) x = hi;
    }
}
