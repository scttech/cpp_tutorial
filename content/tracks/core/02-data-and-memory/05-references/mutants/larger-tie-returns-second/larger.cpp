// MUTANT: returns b when the arguments are equal.
#include "refs.hpp"

const int& larger(const int& a, const int& b) {
    return b >= a ? b : a;  // both operands are lvalues of the same type, so the result is a reference, not a copy
}
