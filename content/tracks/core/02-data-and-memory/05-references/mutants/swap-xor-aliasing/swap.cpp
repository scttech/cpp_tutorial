// MUTANT: swaps with XOR, which zeroes the variable when both arguments are the same object.
#include "refs.hpp"

void swap_values(int& a, int& b) {
    a ^= b;
    b ^= a;
    a ^= b;
}

void rotate3(int& a, int& b, int& c) {
    const int first = a;
    a = b;
    b = c;
    c = first;
}
