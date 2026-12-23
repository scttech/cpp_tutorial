// MUTANT: overwrites a before saving it, so both end up with b's value.
#include "refs.hpp"

void swap_values(int& a, int& b) {
    a = b;
    b = a;
}

void rotate3(int& a, int& b, int& c) {
    const int first = a;
    a = b;
    b = c;
    c = first;
}
