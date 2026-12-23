// MUTANT: returns a reference to a local copy, which is destroyed on return (dangling).
#include "refs.hpp"

const int& larger(const int& a, const int& b) {
    int copy = b > a ? b : a;
    return copy;
}
