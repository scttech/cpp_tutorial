#include "refs.hpp"

// Return a reference to the largest element of v, so the caller can read it OR change it:
//     largest_in(v) = 0;
// If several elements share the maximum, the FIRST one. v is never empty.
int& largest_in(std::vector<int>& v) {
    // TODO
    return v[0];
}

// A reference to v[i] if i is a valid index; otherwise a reference to `fallback`.
// The caller can write through the result to change whichever one it got.
int& element_or(std::vector<int>& v, std::size_t i, int& fallback) {
    // TODO
    (void)v;
    (void)i;
    return fallback;
}
