// MUTANT: reads a after it has been overwritten, so c gets the new a.
#include "refs.hpp"

void swap_values(int& a, int& b) {
    const int tmp = a;  // a temporary copy: works even if a and b are the same variable
    a = b;
    b = tmp;
}

void rotate3(int& a, int& b, int& c) {
    a = b;
    b = c;
    c = a;
}
