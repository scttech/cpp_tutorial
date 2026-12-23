// MUTANT: resize creates n elements, so the vector is not empty.
#include "rle.hpp"

std::vector<int> make_buffer(std::size_t n) {
    std::vector<int> v;
    v.resize(n);
    return v;
}
