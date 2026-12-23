#include "rle.hpp"

std::vector<int> make_buffer(std::size_t n) {
    std::vector<int> v;
    v.reserve(n);  // reserve changes the capacity; resize would change the size
    return v;
}
