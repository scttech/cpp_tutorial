// MUTANT: compares with the FIRST run instead of the last one.
#include "rle.hpp"

std::vector<Run> encode(const std::vector<int>& data) {
    std::vector<Run> runs;
    for (int x : data) {
        if (!runs.empty() && runs.front().value == x) {
            ++runs.back().count;  // extend the current run
        } else {
            runs.push_back({x, 1});  // start a new one
        }
    }
    return runs;
}
