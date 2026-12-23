// MUTANT: the loop variable is a copy, so the vector is never changed.
#include "refs.hpp"

void clamp_all(std::vector<int>& v, int lo, int hi) {
    for (int x : v) {
        if (x < lo) {
            x = lo;
        } else if (x > hi) {
            x = hi;
        }
    }
}
