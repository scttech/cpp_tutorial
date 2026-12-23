#include "rle.hpp"

// Run-length encoding: {5, 5, 5, 2, 2, 9} becomes {5 x3, 2 x2, 9 x1}.
// Only ADJACENT equal values merge: {1, 2, 1} stays three runs.
std::vector<Run> encode(const std::vector<int>& data) {
    // TODO
    (void)data;
    return {};
}
