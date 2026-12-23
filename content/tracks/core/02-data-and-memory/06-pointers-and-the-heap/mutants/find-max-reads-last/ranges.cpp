// MUTANT: includes the element at `last`, which is one past the end.
#include "list.hpp"

int* find_max(int* first, int* last) {
    if (first == last) return last;
    int* best = first;
    for (int* p = first + 1; p <= last; ++p) {
        if (*p > *best) best = p;
    }
    return best;
}

void increment_all(int* first, int* last) {
    for (int* p = first; p != last; ++p) ++*p;
}
